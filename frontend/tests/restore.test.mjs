import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { restoreData } from "../../backend/scripts/restore-data.mjs";
test("backup restore dry run, round trip, and nonempty-target protection", async () => {
  const db = new PGlite(),
    actor = crypto.randomUUID(),
    m = crypto.randomUUID(),
    w = crypto.randomUUID(),
    o = crypto.randomUUID();
  try {
    await db.exec(
      "create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key, encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,user_agent text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;",
    );
    for (const file of ["202611130001_core.sql", "202611130002_operations.sql"])
      await db.exec(
        await readFile(
          new URL("../../backend/supabase/migrations/" + file, import.meta.url),
          "utf8",
        ),
      );
    await db.query("insert into auth.users values($1)", [actor]);
    await db.query(
      "insert into operators values($1,'restore_admin','admin',true)",
      [actor],
    );
    const backup = {
      version: 2,
      state: {
        members: [{ id: m, name: "복원", guild: "지존", active: true }],
        weeks: [
          {
            id: w,
            label: "archive",
            start: "2026-10-01T00:00Z",
            end: "2026-10-08T00:00Z",
          },
        ],
        observations: [
          {
            id: o,
            memberId: m,
            weekId: w,
            metric: "power",
            value: "19072000000000000",
            status: "participated",
            observedAt: "2026-10-02T00:00Z",
            guild: "지존",
            invalid: false,
            source: "검수 이관",
          },
        ],
        blacklist: [],
        audit: [],
      },
    };
    assert.equal((await restoreData(db, backup, actor)).committed, false);
    assert.equal(
      (await db.query("select count(*) n from guild_members")).rows[0].n,
      0,
    );
    await restoreData(db, backup, actor, { commit: true });
    assert.equal(
      (await db.query("select value::text from guild_observations")).rows[0]
        .value,
      "19072000000000000",
    );
    await assert.rejects(restoreData(db, backup, actor, { commit: true }));
    assert.equal(
      (await db.query("select count(*) n from guild_observations")).rows[0].n,
      1,
    );
  } finally {
    await db.close();
  }
});
