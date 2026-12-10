import { useEffect, useState } from "react";
import {
  createVisitCounter,
  parseVisitCount,
  visitDateKst,
  type VisitCount,
} from "./visits";

const visits = createVisitCounter(async (record) => {
  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/island_visit_count`,
    {
      method: "POST",
      headers: {
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_record: record }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) throw Error("방문 수를 불러오지 못했습니다.");
  return parseVisitCount(await response.json());
}, import.meta.env.VITE_ENABLE_VISIT_COUNTER === "true");

export default function TodayVisits() {
  const [count, setCount] = useState<VisitCount | null>(null);
  const [today, setToday] = useState(visitDateKst);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (import.meta.env.VITE_APP_MODE !== "remote") return;
    let alive = true,
      pending = false;
    async function read(opening = false) {
      setToday(visitDateKst());
      if (pending || (!opening && document.hidden)) return;
      pending = true;
      try {
        const next = await (opening ? visits.enter() : visits.refresh());
        if (alive) {
          setCount(next);
          setFailed(false);
        }
      } catch {
        if (alive) setFailed(true);
      } finally {
        pending = false;
      }
    }
    void read(true);
    const timer = setInterval(() => void read(), 60000);
    const visible = () => {
      if (!document.hidden) void read();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  if (import.meta.env.VITE_APP_MODE !== "remote") return <p className="island-today"><span>SAMPLE</span><strong>DEMO</strong></p>;
  const value =
    count?.date === today ? BigInt(count.total).toLocaleString("ko-KR") : "—";
  return (
    <p
      className="island-today"
      title="오늘 방문 수 · 한국 시간 기준 · 재방문과 새로고침 포함"
      aria-label={`오늘 방문 수 ${value === "—" ? (failed ? "확인할 수 없음" : "불러오는 중") : `${value}회`}`}
    >
      <span>TODAY</span>
      <strong>{value}</strong>
    </p>
  );
}
