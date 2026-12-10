import {localCommand} from "./support/localCommand.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseAmount,
  representative,
  evaluation,
  indexText,
} from "../src/lib/domain.ts";
import type { State, Command } from "../src/lib/domain.ts";
const now = new Date("2026-11-13T10:00:00Z");
const initial = (): State => ({
  members: [{ id: "m", name: "test", guild: "지존", active: true }],
  weeks: [
    {
      id: "w",
      label: "test",
      start: "2026-11-02T00:00:00+09:00",
      end: "2026-11-09T00:00:00+09:00",
    },
  ],
  observations: [],
  blacklist: [],
  audit: [],
});
function record(
  s: State,
  metric: string,
  value: string | null,
  status = "participated",
) {
  const c: Command = {
    kind: "record",
    payload: {
      memberId: "m",
      weekId: "w",
      entries: [{ metric, value, status }],
    },
    requestId: crypto.randomUUID(),
  };
  return localCommand(s, c, now);
}
test("Korean units preserve integers above JS safe limit", () => {
  assert.equal(parseAmount("1경 9072조"), "19072000000000000");
  assert.equal(parseAmount("5059조2018억"), "5059201800000000");
  assert.throws(() => parseAmount("1조1경"));
  assert.throws(() => parseAmount("-1"));
  assert.throws(() => parseAmount("1.5조"));
  assert.throws(() => parseAmount("1".repeat(39)));
});
test("highest record survives lower scores, absence and missing data", () => {
  let s = record(initial(), "raid", "300");
  s = record(s, "raid", "200");
  s = record(s, "raid", null, "absent");
  assert.equal(representative(s, "m", "w", "raid")?.value, "300");
  const id = s.observations[0].id;
  s = localCommand(
    s,
    {
      kind: "invalidate",
      payload: { id, reason: "오입력" },
      requestId: crypto.randomUUID(),
    },
    now,
  );
  assert.equal(representative(s, "m", "w", "raid")?.value, "200");
});
test("ratio and 50:50 total are precise, zero score is participation", () => {
  let s = record(initial(), "power", "5000000000000000");
  s = record(s, "raid", "3000000000000000");
  s = record(s, "war", "0");
  const r = evaluation(s, s.members[0], s.weeks[0]);
  assert.equal(indexText(r.ri), "600,000.00");
  assert.equal(indexText(r.total), "300,000.00");
  assert.equal(r.absent, false);
});
test("missing/zero power cannot produce ranked score", () => {
  let s = record(initial(), "raid", "100");
  s = record(s, "war", "100");
  assert.equal(evaluation(s, s.members[0], s.weeks[0]).total, null);
  s = record(s, "power", "0");
  assert.equal(evaluation(s, s.members[0], s.weeks[0]).total, null);
});
test("only four completed weeks accept records", () => {
  const c: Command = {
    kind: "record",
    payload: {
      memberId: "m",
      weekId: "w",
      entries: [{ metric: "raid", value: "1", status: "participated" }],
    },
    requestId: crypto.randomUUID(),
  };
  assert.throws(() =>
    localCommand(initial(), c, new Date("2026-12-07T00:00:00+09:00")),
  );
  assert.throws(() =>
    localCommand(initial(), c, new Date("2026-11-08T14:59:59Z")),
  );
});
test("guild movement preserves recorded affiliation", () => {
  let s = record(initial(), "raid", "1");
  s = localCommand(
    s,
    {
      kind: "action",
      payload: { id: "m", action: "좀쓴" },
      requestId: crypto.randomUUID(),
    },
    now,
  );
  assert.equal(s.members[0].guild, "좀쓴");
  assert.equal(evaluation(s, s.members[0], s.weeks[0]).guild, "지존");
});
