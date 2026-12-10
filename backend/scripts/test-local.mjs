import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createClient } from "../../frontend/node_modules/@supabase/supabase-js/dist/index.mjs";
const config = process.env.LOCAL_CONNECTION_FILE
  ? JSON.parse(await readFile(process.env.LOCAL_CONNECTION_FILE, "utf8"))
  : {
      url: process.env.SUPABASE_URL,
      publishable: process.env.SUPABASE_PUBLISHABLE_KEY,
      secret: process.env.SUPABASE_SERVICE_ROLE_KEY,
    };
if (!config.publishable || !config.secret)
  throw Error(
    "Set local Supabase keys or LOCAL_CONNECTION_FILE before running.",
  );
if (config.url !== "http://127.0.0.1:54321")
  throw Error("This test only runs against local Supabase.");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(config.url, config.secret, options);
const anon = createClient(config.url, config.publishable, options);
const prefix = "test_" + Date.now();
const users = [],
  members = [];
const must = (r) => {
  if (r.error) throw Error(r.error.message);
  return r.data;
};
async function account(role) {
  const username = prefix + "_" + role,
    password = crypto.randomUUID() + "Aa!9";
  const u = must(
    await service.auth.admin.createUser({
      email: username + "@guild.invalid",
      password,
      email_confirm: true,
    }),
  ).user;
  users.push(u.id);
  if (role !== "outsider")
    must(
      await service.from("operators").insert({ user_id: u.id, username, role }),
    );
  const c = createClient(config.url, config.publishable, options);
  must(
    await c.auth.signInWithPassword({
      email: username + "@guild.invalid",
      password,
    }),
  );
  return c;
}
const cmd = (kind, payload, requestId = crypto.randomUUID()) => ({
  kind,
  payload,
  requestId,
});
try {
  const admin = await account("admin"),
    operator = await account("operator"),
    outsider = await account("outsider");
  console.log("PASS: local Auth password login (3 roles)");
  assert.ok((await anon.rpc("guild_state")).error);
  assert.ok((await outsider.rpc("guild_state")).error);
  assert.ok((await operator.from("guild_members").select()).error);
  console.log("PASS: anonymous, nonoperator and direct-table access denied");
  must(await admin.rpc("ensure_completed_weeks"));
  const initial = must(await admin.rpc("guild_state"));
  const week = initial.weeks.filter(w => new Date(w.end) <= new Date()).sort((a,b)=>b.end.localeCompare(a.end))[0];
  if (!week) throw Error("No completed local test period");
  must(
    await admin.rpc("guild_command", {
      command: cmd("member", { name: prefix, guild: "지존" }),
    }),
  );
  let state = must(await admin.rpc("guild_state"));
  const m = state.members.find((m) => m.name === prefix);
  members.push(m.id);
  const record = cmd("record", {
    memberId: m.id,
    weekId: week.id,
    entries: [
      { metric: "power", status: "participated", value: "19072000000000000" },
      { metric: "raid", status: "participated", value: "722096440000" },
    ],
  });
  const duplicates = await Promise.all([
    operator.rpc("guild_command", { command: record }),
    operator.rpc("guild_command", { command: record }),
  ]);
  duplicates.forEach(must);
  state = must(await admin.rpc("guild_state"));
  let obs = state.observations.filter((o) => o.memberId === m.id);
  assert.equal(obs.length, 2);
  assert.equal(
    obs.find((o) => o.metric === "power").value,
    "19072000000000000",
  );
  console.log(
    "PASS: REST numeric-string precision and concurrent duplicate requests",
  );
  assert.ok(
    (
      await operator.rpc("guild_command", {
        command: cmd("action", { id: m.id, action: "강퇴" }),
      })
    ).error,
  );
  assert.ok(
    (
      await operator.rpc("guild_command", {
        command: cmd("member", { id: m.id, name: prefix, guild: "좀쓴" }),
      })
    ).error,
  );
  const bad = cmd("record", {
    memberId: m.id,
    weekId: week.id,
    entries: [
      { metric: "war", status: "participated", value: "10" },
      { metric: "bad", status: "participated", value: "20" },
    ],
  });
  assert.ok((await operator.rpc("guild_command", { command: bad })).error);
  state = must(await admin.rpc("guild_state"));
  assert.equal(state.observations.filter((o) => o.memberId === m.id).length, 2);
  console.log("PASS: role restrictions and multi-row rollback");
  must(
    await admin.rpc("guild_command", {
      command: cmd("invalidate", {
        id: obs.find((o) => o.metric === "raid").id,
        reason: "통합 테스트",
      }),
    }),
  );
  must(
    await admin.rpc("guild_command", {
      command: cmd("action", { id: m.id, action: "좀쓴" }),
    }),
  );
  state = must(await admin.rpc("guild_state"));
  assert.equal(state.members.find((r) => r.id === m.id).guild, "좀쓴");
  assert.equal(
    state.observations.find((o) => o.memberId === m.id && o.metric === "power")
      .guild,
    "지존",
  );
  assert.ok(
    state.observations.find((o) => o.memberId === m.id && o.metric === "raid")
      .invalid,
  );
  console.log("PASS: correction and historical affiliation preservation");
  must(await admin.rpc("guild_command", {command:cmd("member", {id:m.id,name:prefix,guild:"꿀떡",expectedGuild:"좀쓴"})}));
  state=must(await admin.rpc("guild_state"));
  assert.equal(state.members.find(r=>r.id===m.id).guild,"꿀떡");
  assert.ok((await admin.rpc("guild_command",{command:cmd("member",{id:m.id,name:prefix,guild:"지존",expectedGuild:"좀쓴"})})).error);
  must(await operator.rpc("guild_command",{command:cmd("record",{memberId:m.id,weekId:week.id,recordGuild:"지존",entries:[{metric:"boss",status:"participated",value:"100"}]})}));
  state=must(await admin.rpc("guild_state"));
  assert.equal(state.observations.find(o=>o.memberId===m.id&&o.metric==="boss").guild,"지존");
  assert.ok((await operator.rpc("guild_command",{command:cmd("record",{memberId:m.id,weekId:week.id,entries:[{metric:"contribution",status:"participated",value:"100"}]})})).error);
  assert.ok((await anon.rpc("guild_calendar_state")).error);
  assert.deepEqual(must(await admin.rpc("guild_calendar_state")),must(await operator.rpc("guild_calendar_state")));
  assert.ok((await operator.rpc("save_guild_calendar",{payload:{events:[],rules:[]},expected_version:0})).error);
  console.log("PASS: three guilds, stale membership rejection, historical record guild, retired contribution and shared calendar permissions");
  const planCommand = cmd("snapshot", {
    from: new Date().toISOString().slice(0, 10),
    to: new Date().toISOString().slice(0, 10),
    choices: [{ memberId: m.id, target: "지존", reason: "로컬 통합 검수" }],
  });
  must(await admin.rpc("guild_command", { command: planCommand }));
  state = must(await admin.rpc("guild_state"));
  const plan = state.placements.find((p) =>
    p.choices.some((c) => c.memberId === m.id),
  );
  assert.ok(plan.actor);
  assert.equal(state.role, "admin");
  assert.ok(state.history.some((h) => h.memberId === m.id));
  const evidence = JSON.stringify(plan.evidence);
  must(
    await admin.rpc("guild_command", {
      command: cmd("placement_done", { id: plan.id, memberId: m.id }),
    }),
  );
  state = must(await admin.rpc("guild_state"));
  assert.equal(
    JSON.stringify(state.placements.find((p) => p.id === plan.id).evidence),
    evidence,
  );
  assert.equal(state.members.find((r) => r.id === m.id).guild, "지존");
  console.log(
    "PASS: placement snapshot, author, membership history and completion",
  );
  must(await operator.auth.signOut());
  assert.ok((await operator.rpc("guild_state")).error);
  console.log("PASS: logout blocks further RPC");
} finally {
  // Remove only random, locally created test fixtures, never user records.
  if (users.length)
    must(await service.from("guild_placements").delete().in("actor", users));
  for (const table of ["guild_observations", "guild_member_history"])
    if (members.length)
      must(await service.from(table).delete().in("member_id", members));
  if (members.length)
    must(await service.from("guild_members").delete().in("id", members));
  for (const table of ["guild_audit", "guild_requests", "ocr_usage"])
    if (users.length)
      must(await service.from(table).delete().in("actor", users));
  if (users.length)
    must(await service.from("operators").delete().in("user_id", users));
  for (const id of users) must(await service.auth.admin.deleteUser(id));
  console.log("Local test fixtures removed.");
}
