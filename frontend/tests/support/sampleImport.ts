import type { State } from '../../src/lib/domain.ts';
import { mergeCaptures } from './captureImport.ts';
import type { CaptureBatch } from './captureImport.ts';
// One-time batch marker: a later user deletion must not silently restore records.
export function importSample(state: State, batch: CaptureBatch, marker: string): State {
  if (state.audit.some(a => a.id === marker)) return state;
  const next = mergeCaptures(state, batch);
  next.audit = [...state.audit, {id:marker, at:new Date().toISOString(), actor:'운영진', kind:'import', detail:`11월 2일~8일 이미지 기록 · ${batch.members.length}명 · ${batch.observations.length}건 등록`}];
  return next;
}
