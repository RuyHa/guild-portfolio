import {commandV2} from "./support/commandV2.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  growthPercent,
  latestDataDate,
  periodLabel,
  rangeStats,
  rangeBounds,
  memberAt,
  wasMember,
} from "../src/lib/periods.ts";
import { amount } from "../src/lib/domain.ts";
import type { State, Metric, Command } from "../src/lib/domain.ts";
function fixture(): State {
  return {
    members: [{ id: "m", name: "current", guild: "지존", active: true }],
    weeks: [
      {
        id: "a",
        label: "a",
        start: "2026-10-31T15:00:00Z",
        end: "2026-11-07T15:00:00Z",
      },
      {
        id: "b",
        label: "b",
        start: "2026-11-07T15:00:00Z",
        end: "2026-11-14T15:00:00Z",
      },
    ],
    observations: [],
    blacklist: [],
    audit: [],
    history: [
      {
        memberId: "m",
        name: "old",
        guild: "지존",
        active: true,
        at: "2026-10-31T15:00:00Z",
      },
    ],
    role: "admin",
  };
}
function add(
  s: State,
  w: string,
  metric: Metric,
  value: string | null,
  status = "participated",
  at?: string,
) {
  s.observations.push({
    id: crypto.randomUUID(),
    memberId: "m",
    weekId: w,
    metric,
    value,
    status: status as "participated",
    observedAt: at ?? s.weeks.find((x) => x.id === w)!.start,
    invalid: false,
    guild: "지존",
    source: "test",
  });
}
const now = +new Date("2026-12-01T00:00Z");
test("Korean dates inclusive/exclusive, year boundary, leap days", () => {
  assert.equal(periodLabel(fixture().weeks[0]), "11월 1일~7일");
  assert.equal(
    periodLabel({ start: "2026-12-30T15:00Z", end: "2027-01-02T15:00Z" }),
    "2026년 12월 31일~2027년 1월 2일",
  );
  assert.throws(() => rangeBounds("2026-11-31", "2026-12-01"));
  assert.throws(() => rangeBounds("2026-02-29", "2026-03-01"));
  assert.doesNotThrow(() => rangeBounds("2028-02-29", "2028-03-01"));
  assert.throws(() => rangeBounds("2026-11-03", "2026-11-02"));
});
test("period means count each season once, unequal denominator, common total", () => {
  const s = fixture();
  for (const w of s.weeks) add(s, w.id, "power", "100");
  add(s, "a", "raid", "100");
  add(s, "a", "raid", "50");
  add(s, "a", "war", "0");
  add(s, "b", "raid", "200");
  const r = rangeStats(s, "2026-11-01", "2026-11-30", now)[0];
  assert.equal(r.raidCount, 2);
  assert.equal(r.warCount, 1);
  assert.equal(r.commonCount, 1);
  assert.equal(r.raidMean, 1500000000000n);
  assert.equal(r.warMean, 0n);
  assert.equal(r.total, 500000000000n);
  assert.equal(r.eligible, false);
});
test("growth uses folder week order, one sample unknown and declines stay signed", () => {
  const s = fixture();
  add(s, "a", "power", "200", "participated", "2026-11-18T00:00:00Z");
  assert.equal(rangeStats(s, "2026-11-01", "2026-11-30", now)[0].growth, null);
  add(s, "b", "power", "100", "participated", "2026-11-18T00:00:00Z");
  assert.equal(rangeStats(s, "2026-11-01", "2026-11-14", now)[0].growth, -100n);
  assert.equal(rangeStats(s, "2026-11-01", "2026-11-30", now)[0].growth, -100n);
  assert.equal(amount("-1000000000000"), "−1조");
});
test("content deadlines and in-progress exclusions are independent", () => {
  const s = fixture();
  s.weeks[0].windows = {
    raid: { start: s.weeks[0].start, end: "2026-11-07T15:00Z" },
    war: { start: s.weeks[0].start, end: "2026-11-08T15:00Z" },
  };
  for (const metric of ["power", "raid", "war"] as Metric[])
    add(s, "a", metric, "100");
  const r = rangeStats(s, "2026-11-01", "2026-11-07", now)[0];
  assert.equal(r.raidCount, 1);
  assert.equal(r.warCount, 0);
  assert.equal(r.commonCount, 0);
  assert.equal(
    rangeStats(s, "2026-11-01", "2026-11-30", +new Date("2026-11-05T00:00Z"))[0]
      .expected,
    0,
  );
});
test("historical member identity excludes future joiners in season and range", () => {
  const s = fixture();
  s.history![0].at = "2026-11-20T00:00Z";
  assert.equal(wasMember(s, s.members[0], s.weeks[0]), false);
  assert.equal(rangeStats(s, "2026-11-01", "2026-11-14", now).length, 0);
  assert.equal(memberAt(s, s.members[0], "2026-11-21T00:00Z")?.name, "old");
});
const command = (kind: string, payload: Record<string, unknown>): Command => ({
  kind,
  payload,
  requestId: crypto.randomUUID(),
});
test("local batch is atomic and resolves new names; timestamps retained", () => {
  const s = fixture(),
    at = new Date("2026-11-09T00:00Z");
  s.weeks[0].start="2026-11-02T00:00:00+09:00";
  s.weeks[0].end="2026-11-09T00:00:00+09:00";
  const member = command("member", { name: "new", guild: "좀쓴" }),
    rec = command("record", {
      memberName: "new",
      weekId: "a",
      observedAt: "2026-11-01T23:00Z",
      entries: [{ metric: "power", status: "participated", value: "100" }],
    });
  const next = commandV2(s, command("batch", { commands: [member, rec] }), at);
  assert.equal(next.members.length, 2);
  assert.equal(next.observations[0].timeBasis, "captured");
  assert.throws(() =>
    commandV2(
      s,
      command("batch", {
        commands: [
          member,
          command("record", { ...rec.payload, weekId: "bad" }),
        ],
      }),
      at,
    ),
  );
  assert.equal(s.members.length, 1);
});
test("blacklist inactive import remains inactive; snapshot evidence immutable", () => {
  let s = fixture();
  s = commandV2(
    s,
    command("blacklist", {
      name: "old",
      active: false,
      date: "2026-08-10",
      source: "original",
    }),
  );
  assert.equal(s.blacklist[0].active, false);
  s = commandV2(
    s,
    command("snapshot", {
      from: "2026-11-01",
      to: "2026-11-30",
      choices: [{ memberId: "m", target: "좀쓴", reason: "검토" }],
    }),
  );
  const before = JSON.stringify(s.placements![0].evidence);
  s = commandV2(s, command("action", { id: "m", action: "좀쓴" }));
  assert.equal(JSON.stringify(s.placements![0].evidence), before);
  assert.equal(s.members[0].guild, "좀쓴");
});
test("local admin restriction and content lock", () => {
  const s = fixture();
  s.role = "operator";
  assert.throws(() => commandV2(s, command("snapshot", {})));
  s.role = "admin";
  s.weeks[0].windows = {
    raid: { start: s.weeks[0].start, end: "2026-11-01T16:00Z" },
  };
  assert.throws(() =>
    commandV2(
      s,
      command("record", {
        memberId: "m",
        weekId: "a",
        entries: [{ metric: "raid", status: "participated", value: "10" }],
      }),
      new Date("2026-11-02T00:00Z"),
    ),
  );
});

test("membership interval includes a join and departure inside a season", () => {
  const s = fixture();
  s.history!.push({
    memberId: "m",
    name: "old",
    guild: "지존",
    active: false,
    at: "2026-11-03T00:00Z",
  });
  assert.equal(wasMember(s, s.members[0], s.weeks[0]), true);
});
test("overlapping evaluation periods allow nonoverlapping per-content windows", () => {
  const s = fixture();
  s.weeks = [
    {
      id: "old",
      label: "old",
      start: "2099-01-01T00:00Z",
      end: "2099-01-09T00:00Z",
      windows: {
        raid: { start: "2099-01-01T00:00Z", end: "2099-01-08T00:00Z" },
        war: { start: "2099-01-04T00:00Z", end: "2099-01-09T00:00Z" },
      },
    },
  ];
  const w = {
    label: "next",
    start: "2099-01-08T00:00Z",
    end: "2099-01-16T00:00Z",
    windows: {
      raid: { start: "2099-01-08T00:00Z", end: "2099-01-15T00:00Z" },
      war: { start: "2099-01-11T00:00Z", end: "2099-01-16T00:00Z" },
    },
  };
  assert.equal(commandV2(s, command("period", w)).weeks.length, 2);
});

test("identity remains historical after departure and renamed rejoin", async () => {
  const { identityAt } = await import("../src/lib/periods.ts");
  const s = fixture();
  s.members[0].name = "renamed";
  s.members[0].guild = "좀쓴";
  s.history!.push(
    {
      memberId: "m",
      name: "old",
      guild: "지존",
      active: false,
      at: "2026-11-03T00:00Z",
    },
    {
      memberId: "m",
      name: "renamed",
      guild: "좀쓴",
      active: true,
      at: "2026-11-20T00:00Z",
    },
  );
  assert.equal(
    identityAt(s, s.members[0], "2026-11-07T14:59:59Z")?.name,
    "old",
  );
  assert.equal(
    identityAt(s, s.members[0], "2026-11-07T14:59:59Z")?.guild,
    "지존",
  );
});

test("placement display uses the name preserved at confirmation", async () => {
  const { snapshotName } = await import("../src/lib/periods.ts");
  const s = fixture();
  const next = commandV2(
    s,
    command("snapshot", {
      from: "2026-11-01",
      to: "2026-11-30",
      choices: [{ memberId: "m", target: "좀쓴", reason: "검수" }],
    }),
  );
  next.members[0].name = "after rename";
  assert.equal(snapshotName(next.placements![0], "m"), "current");
});

test("growth percentage handles increases, declines, zero baseline and missing samples", () => {
  assert.equal(growthPercent("30000000000000000", 10000000000000000n), "+33.3%");
  assert.equal(growthPercent("200", -50n), "−25.0%");
  assert.equal(growthPercent("200", 0n), "0.0%");
  assert.equal(growthPercent("0", 100n), "비교 불가");
  assert.equal(growthPercent("200", null), "비교 불가");
});
test("reference metrics preserve highest per period and do not enter total", () => {
  const s = fixture();
  add(s, "a", "boss", "900");
  add(s, "a", "boss", "500");
  add(s, "b", "training", null, "absent");
  const r = rangeStats(s, "2026-11-01", "2026-11-14", Date.parse("2026-11-16T00:00:00Z"))[0];
  assert.equal(r.references.find(x=>x.metric==="boss")?.latest?.value, "900");
  assert.equal(r.references.find(x=>x.metric==="training")?.latest, undefined);
  assert.equal(r.references.find(x=>x.metric==="wanted")?.latest, undefined);
  assert.equal(r.total, null);
});

test('boss and training indices use matching period power without affecting total', () => {
  const s = fixture();
  add(s, 'a', 'power', '1000000000000');
  add(s, 'b', 'power', '9000000000000');
  add(s, 'a', 'boss', '200000000');
  add(s, 'a', 'training', '0');
  const read = () => rangeStats(s, '2026-11-01', '2026-11-14', Date.parse('2026-11-16T00:00:00Z'))[0];
  assert.equal(read().references.find(x => x.metric === 'boss')?.referenceIndex, 200000000n);
  assert.equal(read().references.find(x => x.metric === 'training')?.referenceIndex, 0n);
  assert.equal(read().total, null);
  s.observations = s.observations.filter(o => !(o.weekId === 'a' && o.metric === 'power'));
  assert.equal(read().references.find(x => x.metric === 'boss')?.referenceIndex, null);
  add(s, 'a', 'power', '0');
  assert.equal(read().references.find(x => x.metric === 'training')?.referenceIndex, null);
});

test("new badge follows the final folder week and its imported membership", () => {
  const s = fixture();
  add(s, "a", "power", "100");
  const record = s.observations[0];
  const badge = (to: string) => rangeStats(s, "2026-11-01", to, now)[0].isNew;
  record.raw = { membership: "신규" };
  assert.equal(badge("2026-11-07"), true);
  assert.equal(badge("2026-11-14"), false);
  record.invalid = true;
  assert.equal(badge("2026-11-07"), false);
  record.invalid = false;
  for (const membership of ["기존", "이동"]) {
    record.raw = { membership };
    assert.equal(badge("2026-11-07"), false);
  }
});

test("data date follows the latest populated folder week, ignoring capture dates and invalid records", () => {
  const s = fixture();
  assert.equal(latestDataDate(s), null);
  add(s, "a", "power", "100", "participated", "2026-12-01T00:00:00Z");
  assert.equal(latestDataDate(s), "2026-11-07");
  add(s, "b", "power", "120");
  assert.equal(latestDataDate(s), "2026-11-14");
  s.observations[1].invalid = true;
  assert.equal(latestDataDate(s), "2026-11-07");
});

test("only scored rounds in the recorded guild and week confirm absences", () => {
  const s = fixture();
  add(s, "a", "raid", null, "absent");
  add(s, "b", "raid", null, "absent");
  add(s, "a", "training", null, "absent");
  const peer = { ...s.observations[0], id: "peer-score", memberId: "peer", value: "0", status: "participated" as const };
  s.observations.push({ ...peer, guild: "꿀떡" }, { ...peer, invalid: true });
  const read = () => rangeStats(s, "2026-11-01", "2026-11-14", Date.parse("2026-11-16"))[0];
  assert.equal(read().absent, 0);
  s.observations.push(peer, { ...peer, metric: "training" });
  assert.equal(read().absent, 1);
  assert.equal(read().guildAttempts, 1);
  assert.equal(read().references.find(x => x.metric === "training")?.latest?.status, "absent");
});
