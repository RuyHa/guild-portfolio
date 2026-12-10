import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("public daily counter increments exactly one, reads without writing and keeps tables inaccessible", async () => {
  const db = new PGlite();
  try {
    await db.exec("create role anon; create role authenticated;");
    await db.exec(
      await readFile(
        new URL(
          "../../backend/supabase/migrations/202612090004_island_visits.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec("set time zone 'Pacific/Honolulu'");
    const today = (
      await db.query(
        "select (statement_timestamp() at time zone 'Asia/Seoul')::date::text as d",
      )
    ).rows[0].d;
    await db.exec(
      "insert into island_daily_visits values ((statement_timestamp() at time zone 'Asia/Seoul')::date-1,99),((statement_timestamp() at time zone 'Asia/Seoul')::date+1,33)",
    );
    await db.exec("set role anon");
    const read = async (record = false) =>
      (await db.query("select island_visit_count($1) as c", [record])).rows[0]
        .c;
    assert.deepEqual(await read(), { date: today, total: "0" });
    assert.deepEqual(await read(true), { date: today, total: "1" });
    assert.deepEqual(await read(), { date: today, total: "1" });
    for (let i = 0; i < 9; i++) await read(true);
    assert.deepEqual(await read(), { date: today, total: "10" });
    for (const sql of [
      "select * from island_daily_visits",
      "update island_daily_visits set total=0",
      "delete from island_daily_visits",
      "insert into island_daily_visits values(current_date,100)",
    ])
      await assert.rejects(db.query(sql), undefined, sql);
    await db.exec("reset role");
    assert.equal(
      (
        await db.query(
          "select total::text as n from island_daily_visits where visit_date=$1::date-1",
          [today],
        )
      ).rows[0].n,
      "99",
    );
    assert.equal(
      (await db.query("select count(*)::int as n from island_daily_visits"))
        .rows[0].n,
      3,
    );
    await db.query(
      "update island_daily_visits set total=9007199254740993 where visit_date=$1",
      [today],
    );
    await db.exec("set role authenticated");
    assert.deepEqual(await read(true), {
      date: today,
      total: "9007199254740994",
    });
    await assert.rejects(db.query("select * from island_daily_visits"));
  } finally {
    await db.close();
  }
});
