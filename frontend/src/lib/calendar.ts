export type Kind = "토벌전" | "대항전" | "보스 대전" | "수련장" | "현상수배";
export type Event = {
  id: string;
  kind: Kind;
  start: string;
  end: string;
  source: string;
  verified: boolean;
};
export type Rule = {
  kind: Kind;
  day: number;
  time: string;
  endDay: number;
  endTime: string;
  verified: boolean;
  source: string;
};
export const rules: Rule[] = [
  {
    kind: "토벌전",
    day: 1,
    time: "00:00",
    endDay: 0,
    endTime: "23:59",
    verified: false,
    source: "주간 반복 운영안 · 정확한 게임 시간 미확인",
  },
  {
    kind: "대항전",
    day: 4,
    time: "12:00",
    endDay: 1,
    endTime: "21:59",
    verified: true,
    source:
      "https://forum.nexon.com/maplestoryidle-kr/board_view?board=6633&thread=3535860",
  },
];
const bossSource =
  "https://www.inven.co.kr/board/mapleidle/6554/772?iskin=mapleidle";
const trainingSource = rules[1].source;
export const initialEvents: Event[] = [
  ...[6, 13, 20].map((d) => ({
    id: `boss-202611${d}`,
    kind: "보스 대전" as Kind,
    start: `2026-11-${String(d).padStart(2, "0")}T12:00`,
    end: `2026-11-${d + 5}T21:59`,
    source: bossSource,
    verified: true,
  })),
  ...[4, 11, 18].map((d) => ({
    id: `training-202609${d}`,
    kind: "수련장" as Kind,
    start: `2026-09-${String(d).padStart(2, "0")}T12:00`,
    end: `2026-09-${String(d + 5).padStart(2, "0")}T21:59`,
    source: trainingSource,
    verified: true,
  })),
];
export function recurring(month: string, rs: Rule[]): Event[] {
  const first = new Date(`${month}-01T00:00:00Z`);
  const result: Event[] = [];
  for (let offset = -7; offset < 49; offset++) {
    const date = new Date(first);
    date.setUTCDate(date.getUTCDate() + offset);
    const day = date.toISOString().slice(0, 10);
    for (const rule of rs) {
      if (date.getUTCDay() !== rule.day) continue;
      const end = new Date(date);
      let span = (rule.endDay - rule.day + 7) % 7;
      if (span === 0 && rule.endTime <= rule.time) span = 7;
      end.setUTCDate(end.getUTCDate() + span);
      result.push({
        id: `repeat-${rule.kind}-${day}`,
        kind: rule.kind,
        start: `${day}T${rule.time}`,
        end: `${end.toISOString().slice(0, 10)}T${rule.endTime}`,
        source: rule.source,
        verified:
          rule.verified &&
          (rule.kind !== "대항전" ||
            (day >= "2026-09-03" && day <= "2026-11-19")),
      });
    }
  }
  return result;
}
function validDate(value: string) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(value)
  )
    return false;
  const date = new Date(value + "Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === value
  );
}
export function validEvent(e: Event) {
  return (
    !!e &&
    typeof e.id === "string" &&
    ["토벌전", "대항전", "보스 대전", "수련장", "현상수배"].includes(e.kind) &&
    validDate(e.start) &&
    validDate(e.end) &&
    e.start < e.end &&
    typeof e.source === "string" &&
    typeof e.verified === "boolean"
  );
}

// Split multi-day events at week boundaries, then pack nonoverlapping bars into lanes.
export function weekSegments(dates: string[], events: Event[]) {
  const occupied: number[] = [];
  return events
    .filter(
      (e) => e.start.slice(0, 10) <= dates[6] && e.end.slice(0, 10) >= dates[0],
    )
    .sort(
      (a, b) =>
        a.start.localeCompare(b.start) ||
        b.end.localeCompare(a.end) ||
        a.id.localeCompare(b.id),
    )
    .map((event) => {
      const start = Math.max(
        0,
        dates.findIndex((d) => d >= event.start.slice(0, 10)),
      );
      const last = dates.findLastIndex((d) => d <= event.end.slice(0, 10));
      let lane = occupied.findIndex((end) => end < start);
      if (lane < 0) lane = occupied.length;
      occupied[lane] = last;
      return {
        event,
        start,
        end: last,
        lane,
        continuesBefore: event.start.slice(0, 10) < dates[0],
        continuesAfter: event.end.slice(0, 10) > dates[6],
      };
    });
}
