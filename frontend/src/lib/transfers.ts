import type { Guild, State, Week } from "./domain.ts";

export type Transfer = {
  memberId: string;
  name: string;
  from: Guild;
  to: Guild;
  week: Week;
};

export function weeklyTransfers(state: State): Transfer[] {
  const weeks = new Map(state.weeks.map(w => [w.id, w]));
  const names = new Map(state.members.map(m => [m.id, m.name]));
  const moves = new Map<string, Transfer>();
  const affiliations = new Map<string, Map<string, Set<Guild>>>();
  for (const record of state.observations) {
    if (record.invalid || !weeks.has(record.weekId)) continue;
    let roster = affiliations.get(record.weekId);
    if (!roster) affiliations.set(record.weekId, roster = new Map());
    let guilds = roster.get(record.memberId);
    if (!guilds) roster.set(record.memberId, guilds = new Set());
    guilds.add(record.guild);
    if (record.raw?.membership !== "이동") continue;
    const from = record.raw.previousGuild;
    const week = weeks.get(record.weekId);
    if (!week || (from !== "지존" && from !== "좀쓴" && from !== "꿀떡") || from === record.guild) continue;
    const name = typeof record.raw.name === "string" ? record.raw.name : names.get(record.memberId);
    if (!name) continue;
    const key = [week.id, record.memberId, from, record.guild].join("/");
    moves.set(key, { memberId: record.memberId, name, from, to: record.guild, week });
  }
  // Older weekly imports recorded affiliations without an explicit transfer marker.
  const explicit = new Set([...moves.values()].map(m => [m.week.id, m.memberId].join("/")));
  const previous = new Map<string, Guild>();
  for (const week of [...weeks.values()].sort((a,b) => Date.parse(a.start) - Date.parse(b.start))) {
    for (const [memberId, guilds] of affiliations.get(week.id) ?? []) {
      if (guilds.size !== 1) {
        previous.delete(memberId);
        continue;
      }
      const [to] = guilds;
      const from = previous.get(memberId);
      const name = names.get(memberId);
      const key = [week.id, memberId, from, to].join("/");
      if (from && from !== to && name && !explicit.has([week.id, memberId].join("/")))
        moves.set(key, {memberId, name, from, to, week});
      previous.set(memberId, to);
    }
  }
  return [...moves.values()].sort((a,b) =>
    Date.parse(b.week.start) - Date.parse(a.week.start) || a.name.localeCompare(b.name, "ko"));
}
