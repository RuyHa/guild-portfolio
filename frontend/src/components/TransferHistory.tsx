import { useState } from "react";
import type { State } from "../lib/domain";
import { koreaDate, periodLabel } from "../lib/periods";
import { weeklyTransfers, type Transfer } from "../lib/transfers";
import GuildBadge from "./GuildBadge";

const arrivalGroups = [
  { to: "지존", from: ["좀쓴", "꿀떡"], title: "지존으로 올라옴" },
  { to: "좀쓴", from: ["꿀떡"], title: "좀쓴으로 올라옴" },
  { to: "좀쓴", from: ["지존"], title: "좀쓴으로 내려옴" },
  { to: "꿀떡", from: ["지존", "좀쓴"], title: "꿀떡으로 내려옴" },
];

export default function TransferHistory({ state }: { state: State }) {
  const [search, setSearch] = useState("");
  const [guild, setGuild] = useState("");
  const filtered = Boolean(search.trim() || guild);
  const recordedIds = new Set(state.observations.filter(r => !r.invalid).map(r => r.weekId));
  const recordedWeeks = state.weeks.filter(w => recordedIds.has(w.id))
    .sort((a,b) => Date.parse(b.start) - Date.parse(a.start));
  const groups = new Map<string, Transfer[]>();
  if (!filtered) for (const week of recordedWeeks) groups.set(week.id, []);
  for (const move of weeklyTransfers(state)) {
    if (guild && move.from !== guild && move.to !== guild) continue;
    if (!move.name.toLowerCase().includes(search.trim().toLowerCase())) continue;
    const entries = groups.get(move.week.id);
    if (entries) entries.push(move);
    else groups.set(move.week.id, [move]);
  }

  return <section aria-label="주간 길드원 이동 기록">
    <div className="toolbar">
      <input type="search" aria-label="닉네임 검색" placeholder="닉네임 검색" value={search} onChange={e => setSearch(e.target.value)} />
      <select aria-label="출발 또는 도착 길드" value={guild} onChange={e => setGuild(e.target.value)}>
        <option value="">전체 길드</option>
        {["지존","좀쓴","꿀떡"].map(g => <option key={g}>{g}</option>)}
      </select>
    </div>
    {recordedWeeks.filter(week => groups.has(week.id)).map(week => {
      const moves = groups.get(week.id)!;
      return <section key={week.id} className="panel transfer-week">
      <h2>{koreaDate(week.start).slice(0,4)}년 {periodLabel(week)} 자료 <small>{moves.length}건</small></h2>
      {!moves.length && <p>{week.id === recordedWeeks.at(-1)?.id ? "최초 기준 명단" : "확인된 길드 이동 없음"}</p>}
      {arrivalGroups.map(group => {
        const arrivals = moves.filter(move => move.to === group.to && group.from.includes(move.from));
        if (!arrivals.length) return null;
        return <section key={group.title} className="transfer-arrivals">
          <h3>{group.title} <small>{arrivals.length}명</small></h3>
          <ul>{arrivals.map(move => <li key={[move.memberId,move.from,move.to].join("/")}>
            <strong>{move.name}</strong>
            <span className="transfer-route"><GuildBadge guild={move.from}/><span aria-label="에서">→</span><GuildBadge guild={move.to}/></span>
          </li>)}</ul>
        </section>;
      })}
    </section>;})}
    {!groups.size && <p className="empty">{search.trim() || guild ? "조건에 맞는 이동 기록이 없습니다." : "등록된 길드 이동 기록이 없습니다."}</p>}
  </section>;
}
