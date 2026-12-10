import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("blacklist duplicates, deletion and audit are enforced by the RPCs", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key, encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,user_agent text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
    );
    const root = new URL("../../backend/supabase/migrations/", import.meta.url);
    for (const f of (await readdir(root))
      .filter((f) => f.endsWith(".sql"))
      .sort())
      await db.exec(await readFile(new URL(f, root), "utf8"));
    const admin = "00000000-0000-4000-8000-000000000001",
      op = "00000000-0000-4000-8000-000000000002";
    await db.exec(
      `insert into auth.users values('${admin}'),('${op}');insert into operators values('${admin}','admin','admin',true),('${op}','operator','operator',true);`,
    );
    const uid = (id) =>
      db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    const send = (kind, payload, requestId = crypto.randomUUID()) =>
      db.query("select guild_command($1::jsonb)", [
        JSON.stringify({ kind, payload, requestId }),
      ]);
    const state = async () =>
      (await db.query("select guild_state() as state")).rows[0].state;
    await uid(op);
    const request = crypto.randomUUID();
    await send("blacklist", { name: "Sample", reason: "사유" }, request);
    await send("blacklist", { name: "Sample", reason: "사유" }, request);
    const entry = (await state()).blacklist[0];
    await send("blacklist", { id: entry.id, active: false });
    await assert.rejects(send("blacklist", { name: "sample" }), /이미 등록/);
    assert.equal((await state()).blacklist[0].reason, "사유");
    assert.deepEqual((await state()).audit, []);
    await assert.rejects(send("blacklist_delete", { id: entry.id }), /admin/);
    await db.exec(
      "update operators set role='admin' where username='operator'",
    );
    assert.deepEqual((await state()).audit, []);
    await assert.rejects(send("blacklist_delete", { id: entry.id }), /admin/);
    await uid(admin);
    await send("blacklist", { id: entry.id, active: true });
    await assert.rejects(send("blacklist_delete", { id: entry.id }), /해제된 기록/);
    assert.equal((await state()).blacklist[0].active, true);
    await send("blacklist", { id: entry.id, active: false });
    const deletion = crypto.randomUUID();
    await send("blacklist_delete", { id: entry.id }, deletion);
    await send("blacklist_delete", { id: entry.id }, deletion);
    assert.deepEqual((await state()).blacklist, []);
    assert.equal(
      (await state()).audit.filter((row) => row.kind === "blacklist_delete")
        .length,
      1,
    );
  } finally {
    await db.close();
  }
});
