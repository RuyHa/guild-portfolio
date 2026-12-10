import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const admin = "00000000-0000-4000-8000-000000000001",
  operator = "00000000-0000-4000-8000-000000000002";
await db.exec(
  `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key, encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,user_agent text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
);
await db.exec(
  await readFile(
    new URL(
      "../../backend/supabase/migrations/202611130001_core.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
await db.exec(
  await readFile(
    new URL(
      "../../backend/supabase/migrations/202611130002_operations.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
await db.exec(
  `insert into auth.users values('${admin}'),('${operator}');insert into public.operators values('${admin}','admin','admin',true),('${operator}','operator','operator',true);insert into public.guild_weeks(label,start_at,end_at) values('current',now()-interval '1 day',now()+interval '1 day'),('past',now()-interval '8 day',now()-interval '7 day');`,
);
const uid = async (id) => {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
};
const send = async (kind, payload, requestId = crypto.randomUUID()) =>
  db.query("select guild_command($1::jsonb)", [
    JSON.stringify({ kind, payload, requestId }),
  ]);
await uid(admin);
await send("member", { name: "테스트", guild: "지존" });
const memberId = (await db.query("select id from guild_members")).rows[0].id;
const weekId = (
  await db.query("select id from guild_weeks where label='current'")
).rows[0].id;
const payload = {
  memberId,
  weekId,
  entries: [
    { metric: "power", status: "participated", value: "19072000000000000" },
  ],
};
test("transactional record, numeric-string transport, idempotency", async () => {
  const id = crypto.randomUUID();
  await send("record", payload, id);
  await send("record", payload, id);
  const s = (await db.query("select guild_state() as s")).rows[0].s;
  assert.equal(s.observations.length, 1);
  assert.equal(s.observations[0].value, "19072000000000000");
  await assert.rejects(send("record", { ...payload, source: "different" }, id));
});
test("invalid batch rolls back all rows", async () => {
  const before = (await db.query("select count(*) from guild_observations"))
    .rows[0].count;
  await assert.rejects(
    send("record", {
      ...payload,
      entries: [
        { metric: "raid", status: "participated", value: "100" },
        { metric: "bad", status: "participated", value: "200" },
      ],
    }),
  );
  assert.equal(
    (await db.query("select count(*) from guild_observations")).rows[0].count,
    before,
  );
});
test("past and decimal input rejected by server", async () => {
  const past = (await db.query("select id from guild_weeks where label='past'"))
    .rows[0].id;
  await assert.rejects(send("record", { ...payload, weekId: past }));
  await assert.rejects(
    send("record", {
      ...payload,
      entries: [{ metric: "raid", status: "participated", value: "1.5" }],
    }),
  );
});
test("ordinary operator cannot escalate through member command or invalidate", async () => {
  await uid(operator);
  await assert.rejects(
    send("member", {
      id: memberId,
      name: "테스트",
      guild: "좀쓴",
      active: true,
    }),
  );
  await assert.rejects(send("action", { id: memberId, action: "강퇴" }));
  await assert.rejects(send("invalidate", { id: memberId, reason: "x" }));
  await uid(admin);
});
test("anonymous and nonoperator denied; no direct table writes", async () => {
  await uid("");
  await assert.rejects(db.query("select guild_state()"));
  await assert.rejects(send("member", { name: "침입", guild: "지존" }));
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select * from public.guild_members"));
  await db.exec("reset role");
  await uid(admin);
});
test("OCR quota rejects the sixth call within a minute", async () => {
  await uid(operator);
  for (let i = 0; i < 5; i++) await db.query("select reserve_ocr()");
  await assert.rejects(db.query("select reserve_ocr()"));
  await uid(admin);
});
test.after(async () => {
  await db.close();
});

test("v2 roles, period creation, overlap and admin enforcement", async () => {
  await uid(admin);
  await send("period", {
    label: "future",
    start: "2099-01-01T00:00:00+09:00",
    end: "2099-01-08T00:00:00+09:00",
    windows: {
      raid: {
        start: "2099-01-01T00:00:00+09:00",
        end: "2099-01-07T00:00:00+09:00",
      },
    },
  });
  await assert.rejects(
    send("period", {
      label: "overlap",
      start: "2099-01-02T00:00:00+09:00",
      end: "2099-01-09T00:00:00+09:00",
    }),
  );
  assert.equal(
    (await db.query("select guild_state() as s")).rows[0].s.role,
    "admin",
  );
  await uid(operator);
  await assert.rejects(
    send("snapshot", { from: "2026-11-01", to: "2026-11-30", choices: [] }),
  );
  await db.exec("set role authenticated");
  await assert.rejects(
    db.query("select guild_command_v1($1::jsonb)", [
      JSON.stringify({ kind: "x" }),
    ]),
  );
  await db.exec("reset role");
  await uid(admin);
});
test("v2 atomic roster + records with name resolution and retry", async () => {
  const child = (kind, payload) => ({
    kind,
    payload,
    requestId: crypto.randomUUID(),
  });
  const batch = {
    commands: [
      child("member", { name: "OCR 신규", guild: "좀쓴" }),
      child("record", {
        memberName: "OCR 신규",
        weekId,
        entries: [
          {
            metric: "power",
            status: "participated",
            value: "99999999999999999999",
          },
        ],
        imageHash: "abc",
        raw: { power: "원문" },
      }),
    ],
  };
  const requestId = crypto.randomUUID();
  await send("batch", batch, requestId);
  await send("batch", batch, requestId);
  const row = (
    await db.query("select * from guild_observations where image_hash='abc'")
  ).rows;
  assert.equal(row.length, 1);
  assert.equal(row[0].value, "99999999999999999999");
  assert.deepEqual(row[0].raw_values, { power: "원문" });
  await assert.rejects(
    send("batch", {
      commands: [
        child("member", { name: "롤백 신규", guild: "지존" }),
        child("record", {
          memberName: "롤백 신규",
          weekId,
          entries: [{ metric: "bad", status: "participated", value: "1" }],
        }),
      ],
    }),
  );
  assert.equal(
    (
      await db.query(
        "select count(*) from guild_members where name='롤백 신규'",
      )
    ).rows[0].count,
    0,
  );
});
test("v2 captured time validation and content lock", async () => {
  await assert.rejects(
    send("record", { ...payload, observedAt: "2099-01-01T00:00Z" }),
  );
  await db.query(
    "update guild_weeks set windows=jsonb_build_object('raid',jsonb_build_object('start',now()-interval '2 days','end',now()-interval '1 hour')) where id=$1",
    [weekId],
  );
  await assert.rejects(
    send("record", {
      ...payload,
      entries: [{ metric: "raid", status: "participated", value: "10" }],
    }),
  );
  await db.query("update guild_weeks set windows='{}' where id=$1", [weekId]);
});
test("v2 inactive blacklist imports and immutable placement snapshot", async () => {
  await send("blacklist", {
    name: "해제기록",
    active: false,
    date: "2026-08-10",
    source: "원문",
  });
  assert.equal(
    (await db.query("select * from guild_blacklist where name='해제기록'"))
      .rows[0].active,
    false,
  );
  await send("snapshot", {
    from: "2026-11-01",
    to: "2026-11-30",
    choices: [{ memberId, target: "좀쓴", reason: "검수" }],
  });
  const plan = (await db.query("select * from guild_placements")).rows[0];
  const evidence = JSON.stringify(plan.evidence);
  await send("placement_done", { id: plan.id, memberId });
  await send("placement_done", { id: plan.id, memberId });
  const after = (
    await db.query("select * from guild_placements where id=$1", [plan.id])
  ).rows[0];
  assert.equal(JSON.stringify(after.evidence), evidence);
  assert.deepEqual(after.done, [memberId]);
  assert.equal(
    (await db.query("select guild from guild_members where id=$1", [memberId]))
      .rows[0].guild,
    "좀쓴",
  );
});

test("v2 blank reference date preserved; rule version and metric capture bounds", async () => {
  await uid(admin);
  await send("blacklist", { name: "날짜미기재", date: "", active: false });
  const s = (await db.query("select guild_state() s")).rows[0].s;
  assert.equal(s.blacklist.find((b) => b.name === "날짜미기재").date, "");
  await send("rule", {
    effective: "2099-01-01",
    capacity: 30,
    version: "reviewed-v2",
  });
  await uid(operator);
  await assert.rejects(
    send("rule", { effective: "2099-01-02", capacity: 30, version: "bad" }),
  );
  await uid(admin);
  await db.query(
    "update guild_weeks set windows=jsonb_build_object('raid',jsonb_build_object('start',now()-interval '1 hour','end',now()+interval '1 hour')) where id=$1",
    [weekId],
  );
  await assert.rejects(
    send("record", {
      ...payload,
      observedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
      entries: [{ metric: "raid", status: "participated", value: "10" }],
    }),
  );
});
