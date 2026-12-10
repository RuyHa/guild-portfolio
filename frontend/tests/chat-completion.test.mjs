import assert from "node:assert/strict";
import test from "node:test";
import { replyToQuestion } from "../../backend/chat/answers.mjs";

test("출력 한도에 도달한 분류 요청은 예산을 늘려 한 번만 재시도한다", async (t) => {
  const budgets = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    budgets.push(JSON.parse(options.body).max_output_tokens);
    return Response.json({
      status: "incomplete",
      incomplete_details: { reason: "max_output_tokens" },
    });
  });
  await assert.rejects(
    replyToQuestion("지난주 순위", [], { OPENAI_API_KEY: "test" }, () =>
      assert.fail(),
    ),
    /출력 한도/,
  );
  assert.equal(budgets.length, 2);
  assert.ok(budgets[1] > budgets[0]);
});

test("첫 조회 결과로 추가 조회하고 같은 DB 스냅샷을 사용한다", async (t) => {
  const questions = [];
  let loads = 0;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.text?.format?.name === "guild_scope") return scopeResponse(true);
    questions.push(body);
    const step = questions.length;
    const output =
      step < 3
        ? [
            {
              type: "function_call",
              name: "lookup_guild",
              call_id: "call" + step,
              arguments: JSON.stringify({
                source: "transfers",
                guild: "통합",
                weeks: step,
                single: true,
                missed: "all",
                names: [],
                view: "members",
              }),
            },
          ]
        : [
            {
              type: "message",
              content: [
                { type: "output_text", text: "두 주 모두 이동 기록이 없어요." },
              ],
            },
          ];
    return Response.json({ status: "completed", output });
  });
  const result = await replyToQuestion(
    "지난주랑 그 전주 이동 비교해줘",
    [],
    { OPENAI_API_KEY: "test", OPENAI_SHARE_GUILD_EVIDENCE: "true" },
    () => {
      loads++;
      return { weeks: [], members: [], observations: [] };
    },
  );
  assert.equal(result, "두 주 모두 이동 기록이 없어요.");
  assert.equal(loads, 1);
  assert.deepEqual(
    questions[2].input
      .filter((i) => i.type === "function_call_output")
      .map((i) => i.call_id),
    ["call1", "call2"],
  );
});

test("연합 명단 차집합은 내부 이동자를 제외하고 누락 주차를 구분한다", async () => {
  const { allianceRosterDiff } = await import("../../backend/chat/answers.mjs");
  const weeks = [
    { id: "a", start: "2026-11-08T15:00:00Z", label: "2026-11-09" },
    { id: "b", start: "2026-11-15T15:00:00Z", label: "2026-11-16" },
  ];
  const observations = weeks.flatMap(({ id }) => ["지존", "좀쓴", "꿀떡"].map(guild =>
    ({ weekId: id, guild, memberId: guild })));
  observations.push({ weekId: "a", guild: "좀쓴", memberId: "가상검증자021" },
    { weekId: "b", guild: "지존", memberId: "가상검증자021" },
    { weekId: "a", guild: "꿀떡", memberId: "left" });
  const state = { weeks, observations, members: [{ id: "left", name: "이전주만" }] };
  assert.deepEqual(allianceRosterDiff(state, weeks[1]).missingFromRoster, ["이전주만"]);
  assert.equal(allianceRosterDiff({ ...state, observations: observations.filter(o => o.weekId === "a") }, weeks[1]).incomplete, true);
});

function scopeResponse(allowed) {
  return Response.json({ status: "completed", output: [{ type: "message",
    content: [{ type: "output_text", text: JSON.stringify({ allowed }) }] }] });
}

test("범위 밖 입력은 답변 생성과 DB 조회 전에 종료한다", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    calls++;
    const body = JSON.parse(options.body);
    assert.equal(body.tools, undefined);
    assert.equal(body.text.format.name, "guild_scope");
    return scopeResponse(false);
  });
  const result = await replyToQuestion("오늘 날씨는?", [], { OPENAI_API_KEY: "test" }, () => assert.fail());
  assert.match(result, /지존연합 운영/);
  assert.equal(calls, 1);
});

test("입력이 통과해도 범위 밖 후보 답변은 반환하지 않는다", async (t) => {
  let checks = 0;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.text?.format?.name === "guild_scope") return scopeResponse(++checks === 1);
    return Response.json({ status: "completed", output: [{ type: "message",
      content: [{ type: "output_text", text: "어느 지역 날씨를 볼까요?" }] }] });
  });
  const result = await replyToQuestion("안녕", [], { OPENAI_API_KEY: "test" }, () => assert.fail());
  assert.match(result, /지존연합 운영/);
  assert.equal(checks, 2);
});

test("참고 콘텐츠 최고점은 주간 기록에서 동점자를 모두 반환하고 결측을 제외한다", async () => {
  const { evidence } = await import("../../backend/chat/answers.mjs");
  const now = Date.parse("2026-11-29T00:00:00Z");
  const week = { id: "w", start: "2026-11-15T15:00:00Z", end: "2026-11-22T15:00:00Z" };
  const members = ["a", "b", "c", "d"].map(id => ({ id, name: id, active: true, guild: "지존" }));
  for (const source of ["boss", "wanted", "training"]) {
    const observations = members.map(({id, guild}, i) => ({
      id, weekId: week.id, memberId: id, guild, metric: source, observedAt: week.start,
      status: i === 3 ? "absent" : "participated",
      value: ["9007199254740993", "9007199254740993", "9007199254740992", null][i],
    }));
    const result = evidence({members, observations, weeks: [week]}, {
      source, weeks: 1, single: true, names: [], missed: "all", view: "highest_score", guild: "통합",
    }, now);
    assert.equal(result.scoredCount, 3);
    assert.deepEqual(result.members.map(m => [m.name, m.rank]), [["a", 1], ["b", 1]]);
  }
});
