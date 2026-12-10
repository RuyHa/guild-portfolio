// Historical browser reducer, not a production write path.
import {localCommand} from "./localCommand.ts";
import {dayStart,koreaDate,contentWindow,rangeBounds,ruleAt} from "../../src/lib/periods.ts";
import type {State,Command,Week} from "../../src/lib/domain.ts";
export function commandV2(s: State, c: Command, now = new Date()): State {
  let n = structuredClone(s);
  const p = { ...c.payload };
  if (c.kind === "record" && !p.memberId && p.memberName)
    p.memberId = n.members.find((m) => m.name === p.memberName && m.active)?.id;
  c = { ...c, payload: p };
  if (
    n.role === "operator" &&
    [
      "period",
      "snapshot",
      "placement_done",
      "invalidate",
      "action",
      "restore",
      "rule",
    ].includes(c.kind)
  )
    throw Error("관리자 권한이 필요합니다.");
  if (c.kind === "batch") {
    const commands = p.commands as Command[];
    if (
      !commands?.length ||
      commands.length > 500 ||
      commands.some(
        (x) => !["member", "record", "action", "blacklist"].includes(x.kind),
      )
    )
      throw Error("일괄 입력 항목을 확인하세요.");
    for (const child of commands) n = commandV2(n, child, now);
    return n;
  }
  if (c.kind === "rule") {
    const effective = String(p.effective),
      capacity = Number(p.capacity);
    dayStart(effective);
    if (
      effective < koreaDate(now) ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 200 ||
      !String(p.version ?? "").trim() ||
      (n.rules ?? []).some((r) => r.effective === effective)
    )
      throw Error("적용일·정원·버전을 확인하세요.");
    n.rules ??= [];
    n.rules.push({ effective, capacity, version: String(p.version) });
  } else if (c.kind === "period") {
    const w = p as unknown as Week;
    if (
      !w.label?.trim() ||
      !Number.isFinite(+new Date(w.start)) ||
      !Number.isFinite(+new Date(w.end)) ||
      +new Date(w.start) >= +new Date(w.end)
    )
      throw Error("평가 기간을 확인하세요.");
    if (
      n.weeks.some((x) =>
        (["raid", "war"] as const).some((metric) => {
          const a = contentWindow(x, metric),
            b = contentWindow(w, metric);
          return (
            +new Date(a.start) < +new Date(b.end) &&
            +new Date(a.end) > +new Date(b.start)
          );
        }),
      )
    )
      throw Error("동일 콘텐츠 입력 기간이 겹칩니다.");
    for (const window of Object.values(w.windows ?? {}))
      if (
        window &&
        (!Number.isFinite(+new Date(window.start)) ||
          !Number.isFinite(+new Date(window.end)) ||
          +new Date(window.start) < +new Date(w.start) ||
          +new Date(window.end) > +new Date(w.end) ||
          +new Date(window.start) >= +new Date(window.end))
      )
        throw Error("콘텐츠 일정은 입력 기간 안이어야 합니다.");
    n.weeks.push({ ...w, id: crypto.randomUUID() });
    n.weeks.sort((a, b) => a.start.localeCompare(b.start));
  } else if (c.kind === "snapshot") {
    const choices = p.choices as {
      memberId: string;
      target: string;
      reason: string;
    }[];
    if (
      !choices?.length ||
      new Set(choices.map((x) => x.memberId)).size !== choices.length ||
      choices.some(
        (x) =>
          !n.members.some((m) => m.id === x.memberId && m.active) ||
          !["지존", "좀쓴"].includes(x.target) ||
          !x.reason.trim(),
      )
    )
      throw Error("배치 대상과 검토 사유를 확인하세요.");
    rangeBounds(String(p.from), String(p.to));
    n.placements ??= [];
    n.placements.unshift({
      id: crypto.randomUUID(),
      at: now.toISOString(),
      from: String(p.from),
      to: String(p.to),
      rule: p.rule === "score-rank-v2" ? "score-rank-v2" : ruleAt(n, String(p.to)).version,
      choices,
      done: [],
      evidence: JSON.parse(JSON.stringify({ ...n, placements: [] })),
    });
  } else if (c.kind === "placement_done") {
    const plan = n.placements?.find((x) => x.id === p.id);
    if (!plan) throw Error("배치안을 찾지 못했습니다.");
    const choice = plan.choices.find((x) => x.memberId === p.memberId);
    if (!choice) throw Error("배치 대상이 아닙니다.");
    if (!plan.done.includes(choice.memberId)) {
      n = commandV2(
        n,
        {
          kind: "action",
          payload: { id: choice.memberId, action: choice.target },
          requestId: crypto.randomUUID(),
        },
        now,
      );
      n.placements!.find((x) => x.id === plan.id)!.done.push(choice.memberId);
    }
  } else {
    if (c.kind === "record") {
      const w = n.weeks.find((x) => x.id === p.weekId);
      if (!w) throw Error("기간을 확인하세요.");
      if(p.observedAt && (!Number.isFinite(+new Date(String(p.observedAt))) || +new Date(String(p.observedAt)) > +now))
        throw Error("촬영 시각은 현재 이전이어야 합니다.");
    }
    if (c.kind === "member" && n.role === "operator" && p.id) {
      const m = n.members.find((x) => x.id === p.id);
      if (m && (m.guild !== p.guild || m.active !== (p.active !== false)))
        throw Error("소속·상태 변경은 관리자만 가능합니다.");
    }
    const ids = new Set(n.observations.map((o) => o.id));
    n = localCommand(n, c, now);
    if (c.kind === "record")
      for (const o of n.observations)
        if (!ids.has(o.id)) {
          o.registeredAt = now.toISOString();
          // Score belongs to the closed season; capture time is provenance only.
          o.raw = {...(p.raw as Record<string, unknown> ?? {}), capturedAt: p.observedAt ?? null};
          o.timeBasis = p.observedAt ? "captured" : "registered";
          o.imageHash = String(p.imageHash || "");

        }
    if (c.kind === "member" || c.kind === "action") {
      const m =
        n.members.find((x) => x.id === p.id) ||
        n.members.find((x) => x.name === p.name);
      if (m) {
        n.history ??= [];
        n.history.push({
          memberId: m.id,
          name: m.name,
          guild: m.guild,
          active: m.active,
          at: now.toISOString(),
        });
      }
    }
    if (c.kind === "blacklist") {
      const b =
        n.blacklist.find((x) => x.id === p.id) ||
        n.blacklist.find((x) => x.name === p.name);
      if (b) {
        b.active = p.active !== false;
        b.source = String(p.source ?? b.source ?? "운영진 입력");
        b.category = String(p.category ?? b.category ?? "미분류");
        b.date = String(p.date ?? b.date);
      }
    }
    return n;
  }
  n.audit.unshift({
    id: crypto.randomUUID(),
    at: now.toISOString(),
    actor: "로컬 시연",
    kind: c.kind,
    detail: JSON.stringify(p),
  });
  return n;
}
