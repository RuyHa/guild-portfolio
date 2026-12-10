import { index, evaluation, representative } from "./domain.ts";
import type { State, Member, Week, Metric } from "./domain.ts";
export const RULE_VERSION = "range-v1";
export const koreaDate = (value: string | number | Date) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
export function dayStart(day: string) {
  const d = new Date(`${day}T00:00:00+09:00`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(+d) ||
    koreaDate(d) !== day
  )
    throw Error("올바른 날짜를 선택하세요.");
  return +d;
}
export function rangeBounds(from: string, to: string) {
  const start = dayStart(from),
    end = dayStart(to) + 86400000;
  if (start >= end) throw Error("종료일은 시작일 이후여야 합니다.");
  return { start, end };
}
export function latestDataDate(state: State) {
  const recordedWeeks = new Set(state.observations.filter(o => !o.invalid).map(o => o.weekId));
  let latestEnd = -Infinity;
  for (const week of state.weeks) {
    if (recordedWeeks.has(week.id)) latestEnd = Math.max(latestEnd, Date.parse(week.end));
  }
  return Number.isFinite(latestEnd) ? koreaDate(latestEnd - 1) : null;
}

export function periodLabel(w?: { start: string; end: string }) {
  if (!w) return "기간 미설정";
  const a = koreaDate(w.start).split("-").map(Number),
    b = koreaDate(+new Date(w.end) - 1)
      .split("-")
      .map(Number);
  return `${a[0] !== b[0] ? `${a[0]}년 ` : ""}${a[1]}월 ${a[2]}일~${a[0] !== b[0] ? `${b[0]}년 ` : ""}${a[1] !== b[1] || a[0] !== b[0] ? `${b[1]}월 ` : ""}${b[2]}일`;
}
export function contentWindow(w: Week, metric: Metric) {
  return w.windows?.[metric] ?? { start: w.start, end: w.end };
}
export function identityAt(s: State, m: Member, at: string): Member | null {
  const hs = (s.history ?? [])
    .filter((h) => h.memberId === m.id && +new Date(h.at) <= +new Date(at))
    .sort((a, b) => +new Date(a.at) - +new Date(b.at));
  const h = hs.at(-1);
  if (h) return { ...m, name: h.name, guild: h.guild, active: h.active };
  const evidence = s.observations
    .filter(
      (o) => o.memberId === m.id && +new Date(o.observedAt) <= +new Date(at),
    )
    .sort((a, b) => +new Date(a.observedAt) - +new Date(b.observedAt))
    .at(-1);
  return evidence
    ? {
        ...m,
        name:
          typeof evidence.raw?.name === "string"
            ? evidence.raw.name
            : m.name + " (과거 이름 미확인)",
        guild: evidence.guild,
      }
    : null;
}
export function memberAt(s: State, m: Member, at: string): Member | null {
  const identity = identityAt(s, m, at);
  return identity?.active ? identity : null;
}
export function wasMember(s: State, m: Member, w: Week) {
  const start = +new Date(w.start),
    end = +new Date(w.end);
  const hs = (s.history ?? [])
    .filter((h) => h.memberId === m.id)
    .sort((a, b) => +new Date(a.at) - +new Date(b.at));
  return (
    hs.some(
      (h, i) =>
        h.active &&
        +new Date(h.at) < end &&
        (i + 1 === hs.length || +new Date(hs[i + 1].at) > start),
    ) || s.observations.some((o) => o.memberId === m.id && o.weekId === w.id)
  );
}
export function ruleAt(s: State, date: string) {
  return (
    [...(s.rules ?? [])]
      .filter((r) => r.effective <= date)
      .sort((a, b) => a.effective.localeCompare(b.effective))
      .at(-1) ?? {
      version: RULE_VERSION,
      effective: "1970-01-01",
      capacity: 30,
    }
  );
}
const mean = (v: bigint[]) =>
  v.length ? v.reduce((a, b) => a + b, 0n) / BigInt(v.length) : null;
export const referenceMetrics = [
  "wanted",
  "boss",
  "training",
] as const;
export function growthPercent(
  first: string | null | undefined,
  growth: bigint | null,
): string {
  if (!first || BigInt(first) === 0n || growth === null) return "비교 불가";
  const negative = growth < 0n;
  const scaled =
    ((negative ? -growth : growth) * 1000n + BigInt(first) / 2n) /
    BigInt(first);
  return `${scaled === 0n ? "" : negative ? "−" : "+"}${scaled / 10n}.${scaled % 10n}%`;
}
export function rangeStats(
  s: State,
  from: string,
  to: string,
  now = Date.now(),
  currentMembers = s.members,
) {
  const { start, end } = rangeBounds(from, to);
  const included = (w: Week, metric: Metric) => {
    const close = +new Date(contentWindow(w, metric).end);
    return close - 1 >= start && close - 1 < end && close <= now;
  };
  const powerWeeks = s.weeks.filter(w => {
    const close = Date.parse(w.end);
    return close > start && close <= end && close <= now;
  }).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const weekIds = new Set(powerWeeks.map(w => w.id));
  const inactiveIds = new Set(currentMembers.filter(m => !m.active).map(m => m.id));
  const departedIds = new Set(s.observations
    .filter(o => !o.invalid && weekIds.has(o.weekId) && inactiveIds.has(o.memberId))
    .map(o => o.memberId));
  const endingWeekIds = new Set(powerWeeks.filter(w => Date.parse(w.end) === end).map(w => w.id));
  const newMemberIds = new Set(s.observations
    .filter(o => !o.invalid && endingWeekIds.has(o.weekId) && o.raw?.membership === "신규")
    .map(o => o.memberId));
  const roundKey = (o: State["observations"][number]) => JSON.stringify([o.guild, o.weekId, o.metric]);
  const startedRounds = new Set(s.observations
    .filter(o => !o.invalid && o.status === "participated" && o.value !== null)
    .map(roundKey));
  const totalSlots = s.weeks.filter(
    (w) => included(w, "raid") || included(w, "war"),
  ).length;
  return s.members
    .filter(
      (m) =>
        !!memberAt(s, m, new Date(start).toISOString()) ||
        (s.history ?? []).some(
          (h) =>
            h.memberId === m.id &&
            h.active &&
            +new Date(h.at) >= start &&
            +new Date(h.at) < end,
        ) ||
        s.observations.some(
          (o) =>
            o.memberId === m.id &&
            !o.invalid && weekIds.has(o.weekId),
        ),
    )
    .map((m) => {
      const all = s.weeks
        .filter((w) => wasMember(s, m, w) || s.observations.some(o=>o.memberId===m.id&&o.weekId===w.id&&!o.invalid))
        .map((w) => ({
          w,
          r: evaluation(s, m, w),
          raid: included(w, "raid"),
          war: included(w, "war"),
        }));
      const selected = all.filter((x) => x.raid || x.war);
      const raid = selected
        .filter((x) => x.raid && x.r.ri !== null)
        .map((x) => x.r.ri!);
      const war = selected
        .filter((x) => x.war && x.r.wi !== null)
        .map((x) => x.r.wi!);
      const common = selected.filter((x) => x.raid && x.war && x.r.complete);
      const absences = { raid: 0, war: 0 };
      let guildAttempts = 0;
      let guildAbsences = 0;
      for (const slot of selected) {
        for (const metric of ["raid", "war"] as const) {
          const record = slot.r[metric];
          if (!slot[metric] || !record || !startedRounds.has(roundKey(record))) continue;
          if (record.status !== "absent" && !(record.status === "participated" && record.value !== null)) continue;
          if (record.status === "absent") absences[metric]++;
          if (record.guild === m.guild) {
            guildAttempts++;
            if (record.status === "absent") guildAbsences++;
          }
        }
      }
      const power = powerWeeks
        .map(w => representative(s, m.id, w.id, "power"))
        .filter(o => o !== undefined && o.status === "participated" && o.value !== null);
      const first = power[0],
        last = power.at(-1);
      const absent = absences.raid + absences.war;
      const eligible =
        m.active &&
        selected.length > 0 &&
        selected.length === totalSlots &&
        selected.every((x) => x.raid && x.war && x.r.complete) &&
        !absent;
      return {
        m,
        departed: departedIds.has(m.id),
        isNew: newMemberIds.has(m.id),
        selected,
        references: referenceMetrics.map((metric) => {
          const records = s.weeks
            .filter((w) => included(w, metric))
            .map((w) => representative(s, m.id, w.id, metric))
            .filter(o => o !== undefined)
            .filter(o => startedRounds.has(roundKey(o)))
            .sort((a, b) => a.observedAt.localeCompare(b.observedAt));
          const latestRecord = records.at(-1);
          const valid=records.filter(o=>o.status==="participated"&&o.value!==null);
          const average=valid.length?mean(valid.map(o=>BigInt(o.value!))):null;
          const latest = average!==null && latestRecord ? {...latestRecord,value:String(average),status:"participated" as const} : latestRecord;
          const power = latest ? representative(s, m.id, latest.weekId, "power") : undefined;
          const referenceIndex = (metric === "boss" || metric === "training") && latest?.status === "participated" && power?.status === "participated"
            ? index(latest, power) : null;
          return {
            metric,
            latest,
            referenceIndex,
            count: records.filter(
              (o) => o.status === "participated" && o.value !== null,
            ).length,
          };
        }),
        raidMean: mean(raid),
        warMean: mean(war),
        total: mean(common.map((x) => x.r.total!)),
        raidCount: raid.length,
        warCount: war.length,
        commonCount: common.length,
        expected: selected.length,
        absences,
        absent,
        guildAttempts,
        guildAbsences,
        eligible,
        first,
        last,
        growth:
          first && last && first.weekId !== last.weekId
            ? BigInt(last.value!) - BigInt(first.value!)
            : null,
      };
    });
}
export function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function snapshotName(
  plan: { evidence: unknown },
  memberId: string,
): string {
  const evidence = plan.evidence as
    { members?: { id: string; name: string }[] } | undefined;
  return evidence?.members?.find((m) => m.id === memberId)?.name ?? memberId;
}

// Presentation lists use current membership; historical observations remain unchanged.
export function activeStats(rows: ReturnType<typeof rangeStats>) {
  return rows.filter(row => row.m.active && !row.departed);
}
