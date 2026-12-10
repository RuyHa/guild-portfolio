export type VisitCount = { date: string; total: string };
export const visitDateKst = (now = Date.now()) =>
  new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

export function parseVisitCount(value: unknown): VisitCount {
  const count = value as Partial<VisitCount> | null;
  if (
    !count ||
    typeof count.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(count.date) ||
    typeof count.total !== "string" ||
    !/^\d{1,19}$/.test(count.total)
  )
    throw Error("방문 수 응답을 확인할 수 없습니다.");
  return { date: count.date, total: count.total };
}

// One increment attempt for this document, even through React remounts/retries.
// A lost response may already have committed; subsequent polls only read.
export function createVisitCounter(
  request: (record: boolean) => Promise<VisitCount>,
  record: boolean,
) {
  let opening: Promise<VisitCount> | undefined;
  return {
    enter: () => (opening ??= request(record)),
    refresh: () => request(false),
  };
}
