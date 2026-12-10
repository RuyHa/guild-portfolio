// Historical browser reducer, retained only to construct regression fixtures.
import {canRegisterCompleted} from "../../src/lib/completedWeeks.ts";
import {metrics,statuses,parseAmount} from "../../src/lib/domain.ts";
import type {State,Command,Guild,Metric,Status} from "../../src/lib/domain.ts";
export function localCommand(s: State, cmd: Command, now = new Date()): State {
  const n = structuredClone(s),
    p = cmd.payload;
  if (cmd.kind === "member") {
    const name = String(p.name ?? "").trim(),
      guild = p.guild as Guild;
    if (!name || name.length > 40 || !["지존", "좀쓴", "꿀떡"].includes(guild))
      throw Error("닉네임과 길드를 확인하세요.");
    if (n.members.some((m) => m.name === name && m.id !== p.id))
      throw Error("이미 등록된 닉네임입니다.");
    const existing = n.members.find((m) => m.id === p.id);
    if (existing && p.expectedGuild !== undefined && existing.guild !== p.expectedGuild) throw Error("소속이 변경되었습니다. 다시 검수하세요.");
    if (existing)
      Object.assign(existing, { name, guild, active: p.active !== false });
    else n.members.push({ id: crypto.randomUUID(), name, guild, active: true });
  } else if (cmd.kind === "record") {
    const w = n.weeks.find((w) => w.id === p.weekId),
      m = n.members.find((m) => m.id === p.memberId && m.active);
    if (!w || !canRegisterCompleted(w, +now))
      throw Error("마감된 최근 4주에만 등록할 수 있습니다.");
    if (!m) throw Error("활동 중인 길드원을 선택하세요.");
    const recordGuild = (p.recordGuild ?? m.guild) as Guild;
    if (!["지존","좀쓴","꿀떡"].includes(recordGuild)) throw Error("기록 소속을 확인하세요.");
    const entries = p.entries as {
      metric: Metric;
      status: Status;
      value: string | null;
    }[];
    if (!entries?.length) throw Error("등록할 항목이 없습니다.");
    for (const e of entries) {
      if (!(e.metric in metrics) || !(e.status in statuses))
        throw Error("항목을 확인하세요.");
      if (e.metric === "power" && e.status !== "participated")
        throw Error("전투력은 숫자로 입력하세요.");
      if (e.status === "participated" && e.value === null)
        throw Error("점수를 입력하세요.");
      n.observations.push({
        id: crypto.randomUUID(),
        memberId: m.id,
        weekId: w.id,
        metric: e.metric,
        status: e.status,
        value: e.status === "participated" ? parseAmount(e.value!) : null,
        guild: recordGuild,
        observedAt: new Date(+new Date(w.end)-1).toISOString(),
        invalid: false,
        source: String(p.source || "수동 입력"),
      });
    }
  } else if (cmd.kind === "invalidate") {
    const o = n.observations.find((o) => o.id === p.id);
    if (!o) throw Error("기록을 찾지 못했습니다.");
    if (!String(p.reason || "").trim()) throw Error("정정 사유를 입력하세요.");
    o.invalid = true;
  } else if (cmd.kind === "blacklist") {
    const name = String(p.name || "").trim();
    if (!name) throw Error("닉네임을 입력하세요.");
    const b = n.blacklist.find((b) => b.id === p.id);
    if (b)
      Object.assign(b, {
        reason: String(p.reason || ""),
        active: p.active !== false,
      });
    else
      n.blacklist.push({
        id: crypto.randomUUID(),
        name,
        reason: String(p.reason || ""),
        date: now.toISOString().slice(0, 10),
        active: true,
      });
  } else if (cmd.kind === "action") {
    const m = n.members.find((m) => m.id === p.id);
    if (!m) throw Error("길드원을 찾지 못했습니다.");
    if (p.action === "강퇴") m.active = false;
    else if (p.action === "지존" || p.action === "좀쓴" || p.action === "꿀떡") m.guild = p.action;
    else throw Error("조치를 선택하세요.");
  } else throw Error("지원하지 않는 작업입니다.");
  n.audit.unshift({
    id: crypto.randomUUID(),
    at: now.toISOString(),
    actor: "로컬 시연",
    kind: cmd.kind,
    detail: JSON.stringify(p),
  });
  return n;
}
