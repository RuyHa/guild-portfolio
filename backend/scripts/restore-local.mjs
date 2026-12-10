import { readFile } from "node:fs/promises";
import pg from "pg";
import { restoreData } from "./restore-data.mjs";
const url = new URL(
  process.env.LOCAL_DATABASE_URL ??
    "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
);
if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.port !== "54322")
  throw Error("Only local Supabase port 54322 is allowed.");
const file = process.argv[2];
if (!file)
  throw Error(
    "Usage: node scripts/restore-local.mjs backup.json [--commit]. Default: validate and rollback.",
  );
const db = new pg.Client({ connectionString: url.toString() });
try {
  await db.connect();
  const actor = process.env.LOCAL_ADMIN_ID;
  if (!actor)
    throw Error("Set LOCAL_ADMIN_ID to an existing local admin UUID.");
  console.log(
    await restoreData(db, JSON.parse(await readFile(file, "utf8")), actor, {
      commit: process.argv.includes("--commit"),
    }),
  );
} finally {
  await db.end();
}
