import type { State, Member, Observation, Week } from '../../src/lib/domain.ts';
export type CaptureBatch = { members: Member[]; observations: Observation[]; weeks: Week[] };
// Idempotent, additive import: preserve user edits, exclusions, roster decisions and old records.
export function mergeCaptures(state: State, batch: CaptureBatch): State {
  const next = structuredClone(state);
  const ids = new Map<string, string>();
  for (const member of batch.members) {
    const existing = next.members.find(m => m.id === member.id || m.name === member.name);
    ids.set(member.id, existing?.id ?? member.id);
    if (!existing) next.members.push(structuredClone(member));
  }
  for (const week of batch.weeks) {
    if (!next.weeks.some(w => w.id === week.id)) next.weeks.push(structuredClone(week));
  }
  next.weeks.sort((a,b) => a.start.localeCompare(b.start));
  const known = new Set(next.observations.map(o => o.id));
  let added = 0;
  for (const observation of batch.observations) {
    if (known.has(observation.id)) continue;
    next.observations.push({...structuredClone(observation), memberId: ids.get(observation.memberId)!});
    known.add(observation.id); added++;
  }
  if (added) next.audit.push({id:'capture-import-20261113',at:'2026-11-13T18:13:55+09:00',actor:'운영진',kind:'import',detail:`캡처 기록 ${added}건 추가 · 원본 보존 · 누락 인원 상태 유지`});
  return next;
}
