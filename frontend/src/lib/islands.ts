import type { Guild, State, Week } from "./domain.ts";
import {
  completedRange,
  completedWeeks,
  weeklyRecordState,
  withCompletedWeeks,
} from "./completedWeeks.ts";
import { rangeStats, activeStats } from "./periods.ts";
import { rankPerformance, referenceRanks } from "./ranking.ts";

export const islandGuilds: Guild[] = ["지존", "좀쓴", "꿀떡"];
export type IslandDestination = Guild | "통합" | "광산";
export type IslandPeriod =
  "avg-2" | "avg-3" | "avg-4" | "week-1" | "week-2" | "week-3" | "week-4";
export type IslandRow = ReturnType<typeof rankPerformance>[number];

// Portrait is the public og:image published by mkk.gg's Scania 2 character pages.
export function islandName(name: string) {
  return name;
}
export function characterPortrait(name: string) {
  if (/^샘플모험가\d{2}$/.test(name)) return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="80" viewBox="0 0 64 80"><circle cx="32" cy="23" r="17" fill="#e8bc87"/><path d="M14 66V50a18 18 0 0 1 36 0v16" fill="#689e9a"/><path d="M19 66v12m26-12v12" stroke="#484e62" stroke-width="9"/><text x="32" y="57" text-anchor="middle" font-size="14" fill="white">${name.slice(-2)}</text></svg>`);
  return `https://mkk.gg/portrait/scania2/${encodeURIComponent(islandName(name))}?v=6`;
}
export function islandRecords(
  state: State,
  period: IslandPeriod,
  guild: Guild | "통합",
  now = Date.now(),
) {
  state = {
    ...state,
    members: state.members.map((m) => ({ ...m, name: islandName(m.name) })),
    history: state.history?.map((h) => ({ ...h, name: islandName(h.name) })),
  };
  const [mode, value] = period.split("-");
  const count = Number(value);
  const single = mode === "week";
  const complete = withCompletedWeeks(state, now);
  const weeks = completedWeeks(now);
  const week: Week | undefined = single ? weeks[count - 1] : undefined;
  const range = completedRange(count, now, single);
  const source = week ? weeklyRecordState(complete, week, "통합") : complete;
  const stats = activeStats(rangeStats(source, range.from, range.to, now, state.members));
  const ranked = rankPerformance(stats, "통합").sort(
    (a, b) =>
      (a.contentRank ?? Infinity) - (b.contentRank ?? Infinity) ||
      a.m.name.localeCompare(b.m.name, "ko"),
  );
  const rows = ranked.filter((r) => guild === "통합" || r.m.guild === guild);
  const newcomers = stats.filter(
    (r) => r.isNew && (guild === "통합" || r.m.guild === guild),
  );
  const referenceRankMaps = Object.fromEntries(
    (["boss", "training", "wanted"] as const).map((metric) => [
      metric,
      referenceRanks(ranked, metric),
    ]),
  );
  const selectedWeeks = single ? [week!] : weeks.slice(0, count);
  const missingWeeks = selectedWeeks.filter((w) => {
    const ids = new Set(
      complete.weeks
        .filter((x) => Date.parse(x.start) === Date.parse(w.start))
        .map((x) => x.id),
    );
    return !state.observations.some(
      (o) =>
        !o.invalid &&
        ids.has(o.weekId) &&
        (o.metric === "raid" || o.metric === "war") &&
        (guild === "통합" || o.guild === guild),
    );
  });
  return { rows, newcomers, referenceRankMaps, range, missingWeeks, week };
}
