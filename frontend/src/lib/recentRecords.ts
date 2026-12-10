import type { State } from './domain.ts';
export function recentTwoMonths(today: string) {
  const [year, month, day] = today.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 3, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, lastDay));
  return { from: first.toISOString().slice(0, 10), to: today };
}
// Fixed legacy boundary; never expires records created after development started.
export function cleanLegacyRecords(state: State): State {
  const cutoff = Date.parse('2026-09-13T00:00:00+09:00');
  const observations = state.observations.filter(o => !o.id.startsWith('sheet-') || Date.parse(o.observedAt) >= cutoff);
  const populated = new Set(observations.map(o => o.weekId));
  return {...state, observations, weeks: state.weeks.filter(w => !w.id.startsWith('sheet-') || populated.has(w.id) || Date.parse(w.start) >= cutoff)};
}
