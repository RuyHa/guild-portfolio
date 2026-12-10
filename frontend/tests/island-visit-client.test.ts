import test from "node:test";
import assert from "node:assert/strict";
import {
  createVisitCounter,
  parseVisitCount,
  visitDateKst,
} from "../src/islands/visits.ts";

test("KST day rolls over at 15:00 UTC and large visit totals stay exact", () => {
  assert.equal(
    visitDateKst(Date.parse("2026-12-09T14:59:59.999Z")),
    "2026-12-09",
  );
  assert.equal(visitDateKst(Date.parse("2026-12-09T15:00:00Z")), "2026-12-10");
  const value = parseVisitCount({
    date: "2026-12-09",
    total: "9007199254740994",
  });
  assert.equal(
    BigInt(value.total).toLocaleString("ko-KR"),
    "9,007,199,254,740,994",
  );
  for (const total of [-1, "-1", "NaN", "<script>", null])
    assert.throws(() => parseVisitCount({ date: "2026-12-09", total }));
});
test("remounts share one increment; polling and preview never add visits", async () => {
  const calls: boolean[] = [];
  const request = async (record: boolean) => {
    calls.push(record);
    return { date: "2026-12-09", total: "1" };
  };
  const counter = createVisitCounter(request, true);
  await Promise.all([counter.enter(), counter.enter(), counter.enter()]);
  await counter.refresh();
  await counter.refresh();
  assert.deepEqual(calls, [true, false, false]);
  const preview = createVisitCounter(request, false);
  await preview.enter();
  assert.equal(calls.at(-1), false);
});
test("a lost increment response is not retried and a later read recovers the total", async () => {
  let writes = 0;
  const counter = createVisitCounter(async (record) => {
    if (record) {
      writes++;
      throw Error("response lost");
    }
    return { date: "2026-12-09", total: "1" };
  }, true);
  await assert.rejects(counter.enter());
  await assert.rejects(counter.enter());
  assert.equal(writes, 1);
  assert.equal((await counter.refresh()).total, "1");
});
