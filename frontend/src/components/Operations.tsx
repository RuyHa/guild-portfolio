import CharacterSpec from "./CharacterSpec";
import MemberNotes from "./MemberNotes";
import GuildBadge from "./GuildBadge";
import Modal from "./Modal";
import MemberDetail from "./MemberDetail";
import MobileRanking from "./MobileRanking";
import {sortEvaluation, defaultDirection, type EvaluationSort, type Direction} from "../lib/tableSort";
import { contentScoreLabel, rankPerformance, referenceRanks, sortReferences } from "../lib/ranking";
import { useState, useSyncExternalStore } from "react";
import { weeklyRecordState } from "../lib/completedWeeks";
import type { State, Week } from "../lib/domain";
import {
  amount,
  metrics,
  statuses,
} from "../lib/domain";
import {
  growthPercent,
  referenceMetrics,
  rangeStats,
  activeStats,
} from "../lib/periods";
export type Range = { from: string; to: string };


export type Submit = (
  kind: string,
  p: Record<string, unknown>,
) => Promise<void>;
const mobileQuery = "(max-width: 720px)";
function subscribeMobile(notify: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
export function Statistics({
  state,
  range,
  week,
}: {
  state: State;
  range: Range;
  week?: Week;
}) {
  const mobile = useSyncExternalStore(subscribeMobile, () => window.matchMedia(mobileQuery).matches, () => false);
  const [referenceSort, setReferenceSort] = useState<"boss" | "training" | "wanted" | "boss-rank" | "training-rank" | "wanted-rank" | "name">("boss");
  const [referenceDirection, setReferenceDirection] = useState<"desc" | "asc">("desc");
  const [guild, setGuild] = useState("통합"),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState<EvaluationSort>("contentRank"),
    [sortDirection, setSortDirection] = useState<Direction>("asc"),
    [status, setStatus] = useState("all");
  let data: ReturnType<typeof rangeStats> = [];
  let invalid = "";
  try {
    data = activeStats(rangeStats(week ? weeklyRecordState(state, week, guild) : state, range.from, range.to, undefined, state.members));
  } catch (e) {
    invalid = (e as Error).message;
  }
  const inGuild = (m: {guild:string}) => guild === "통합" || m.guild === guild;
  const scopedData = data.filter(r => inGuild(r.m));
  const newcomers = scopedData.filter(r => r.isNew && r.m.name.includes(search) && status === "all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const displayData = rankPerformance(data, guild);
  const detail = displayData.find(r => r.m.id === detailId);
  const referenceRankMaps = Object.fromEntries(referenceMetrics.map(metric => [metric, referenceRanks(displayData, metric)]));
  const filteredRows = displayData
    .filter(
      (r) =>
        (guild === "통합" || r.m.guild === guild) &&
        r.m.name.includes(search) &&
        (status === "all" ||
          (status === "absent"
            ? r.absent > 0
            : status === "ready"
              ? r.eligible
              : !r.eligible)),
    )
    ;
  const rows = sortEvaluation(filteredRows, sort, sortDirection);
  const referenceIsRank = referenceSort.endsWith("-rank");
  const referenceKey = referenceSort.replace("-rank", "") as "boss" | "training" | "wanted" | "name";
  const referenceRows = sortReferences(filteredRows, referenceKey, referenceIsRank ? (referenceDirection === "asc" ? "desc" : "asc") : referenceDirection);
  function heading(key: EvaluationSort, label: string) {
    return <button type="button" className={`sort-heading ${sort === key ? "active" : ""}`} onClick={() => {
      setSortDirection(sort === key ? (sortDirection === "asc" ? "desc" : "asc") : defaultDirection(key)); setSort(key);
    }}>{label}{sort === key && <span aria-hidden="true">{sortDirection === "asc" ? " ↑" : " ↓"}</span>}</button>;
  }
  function headingCell(key: EvaluationSort, label: string) {
    return <th scope="col" aria-sort={sort === key ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>{heading(key,label)}</th>;
  }
  function referenceHeading(key: typeof referenceSort, label: string) {
    return <th key={key} scope="col" aria-sort={referenceSort === key ? (referenceDirection === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className={`sort-heading ${referenceSort === key ? "active" : ""}`} onClick={() => {
        setReferenceDirection(referenceSort === key ? (referenceDirection === "asc" ? "desc" : "asc") : defaultDirection(key)); setReferenceSort(key);
      }}>{label}{referenceSort === key && <span aria-hidden="true">{referenceDirection === "asc" ? " ↑" : " ↓"}</span>}</button>
    </th>;
  }
  return (
    <>
      {invalid && (
        <div role="alert" className="notice error">
          {invalid}
        </div>
      )}
      <div className="toolbar">
        <select
          aria-label="통계 소속"
          value={guild}
          onChange={(e) => setGuild(e.target.value)}
        >
          {["통합", "지존", "좀쓴", "꿀떡"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input
          aria-label="길드원 닉네임 검색" placeholder="닉네임 검색"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="통계 상태"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">전체 상태</option>
          <option value="absent">미참여 있음</option>
          <option value="ready">비교 가능</option>
          <option value="missing">검토 필요</option>
        </select>
      </div>
      {newcomers.length > 0 && <section className="panel" aria-label="뉴비 길드원">
        <h2>뉴비 길드원</h2>
        <ul className="newcomer-list">
          {newcomers.map(({ m, departed }) => <li key={m.id} className="member-identity">
            <GuildBadge guild={m.guild} departed={departed} />
            <strong>{m.name}</strong><MemberNotes id={m.id} name={m.name} />
          </li>)}
        </ul>
      </section>}
      {mobile ? <MobileRanking rows={filteredRows} referenceRankMaps={referenceRankMaps} /> : <>
      <section className="panel evaluation-table-panel">
        <h2>
          {range.from} ~ {range.to} · {range.to && (+new Date(range.to)-+new Date(range.from))===6*86400000 ? "시즌 최고값" : "기간 평균"}
        </h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col" className="row-number">번호</th>
                {headingCell("name", week ? "당시 소속 / 길드원" : "현재 소속 / 길드원")}
                {headingCell("powerValue", "전투력 처음 → 마지막")}
                <th scope="col" aria-sort={sort === "growth" || sort === "growthRate" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
                  {heading("growth", "상승폭")} / {heading("growthRate", "상승률")}
                </th>
                {headingCell("raidScore", "토벌 점수")}
                {headingCell("warScore", "대항 점수")}
                {headingCell("powerRank", "전투력 순위")}
                {headingCell("raidRank", "토벌 순위")}
                {headingCell("warRank", "대항 순위")}
                {headingCell("contentRank", "길컨 평균순위")}
                {headingCell("rankDifference", "순위 차이")}
                {headingCell("commonCount", "자료 충족")}
                {headingCell("absent", "미참여")}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, index) => (
                <tr key={r.m.id}>
                  <td className="row-number">{index + 1}</td>
                  <td>
                    <button className="member-identity detail-trigger" type="button" aria-haspopup="dialog"
                      aria-label={r.m.name + " 상세 보기"} onClick={() => setDetailId(r.m.id)}>
                      <GuildBadge guild={r.m.guild} departed={r.departed} />
                      <span className="name">{r.m.name}</span>
                    </button>
                  </td>
                  <td>
                    {amount(r.first?.value)} → {amount(r.last?.value)}

                  </td>
                  <td>
                    {r.growth === null
                      ? "—"
                      : (r.growth > 0n ? "+" : "") +
                        amount(r.growth.toString())}
                    {r.growth !== null && r.first?.value && BigInt(r.first.value) !== 0n && <small>{growthPercent(r.first.value, r.growth)}</small>}
                  </td>
                  <td><span className="reference-value">{contentScoreLabel(r, "raid")}</span></td>
                  <td><span className="reference-value">{contentScoreLabel(r, "war")}</span></td>
                  <td><span className="reference-value">{r.powerRank ?? "—"}</span></td>
                  <td><span className="reference-value">{r.raidRank ?? "—"}</span></td>
                  <td><span className="reference-value">{r.warRank ?? "—"}</span></td>
                  <td>
                    <span className="reference-value">{r.contentRank ?? "—"}</span>
                    
                  </td>
                  <td><span className="reference-value">{r.rankDifference===null?"—":`${r.rankDifference>0?"+":""}${r.rankDifference}`}</span></td>
                  <td>
                    {r.commonCount}/{r.expected}회{" "}
                    <span className="pill">
                      {r.eligible ? "비교 가능" : "검토 필요"}
                    </span>
                  </td>
                  <td>
                    <span className={"pill " + (r.absent ? "red" : "")}>
                      {r.absent}건
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="empty">조회할 기록이 없습니다.</p>}
      </section>
      <section className="panel" aria-label="기간별 참고 지표">
        <h2>다른 길드 콘텐츠</h2>
          <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {referenceHeading("name", week ? "당시 소속 / 길드원" : "현재 소속 / 길드원")}
                {referenceMetrics.flatMap((metric) => [
                  referenceHeading(metric, `${metrics[metric]} 점수`),
                  referenceHeading(`${metric}-rank`, `${metrics[metric]} 순위`)
                ])}
              </tr>
            </thead>
            <tbody>
              {referenceRows.map((r) => (
                <tr key={r.m.id}>
                  <td>
                    <button className="member-identity detail-trigger" type="button" aria-haspopup="dialog"
                      aria-label={r.m.name + " 상세 보기"} onClick={() => setDetailId(r.m.id)}>
                      <GuildBadge guild={r.m.guild} departed={r.departed} />
                      <span className="name">{r.m.name}</span>
                    </button>
                  </td>
                  {r.references.flatMap(({ metric, latest }) => [
                    <td key={metric}>
                      <span className="reference-value">
                        {!latest || latest.status === "unknown" ? "—"
                          : latest.status === "participated"
                            ? latest.value == null ? "—"
                              : metric === "wanted"
                                ? BigInt(latest.value).toLocaleString("ko-KR")
                                : amount(latest.value)
                            : statuses[latest.status]}
                      </span>
                    </td>,
                    <td key={`${metric}-rank`}>
                      <span className="reference-value">{referenceRankMaps[metric].get(r.m.id) ?? "—"}</span>
                    </td>
                  ])}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {detail && <Modal labelledBy="member-detail-title" onClose={() => setDetailId(null)}>
        <div className="member-detail-header">
          <h2 id="member-detail-title"><GuildBadge guild={detail.m.guild} departed={detail.departed} /> {detail.m.name} <CharacterSpec name={detail.m.name} /></h2>
          <button type="button" onClick={() => setDetailId(null)}>닫기</button>
        </div>
        <p className="detail-period">{range.from} ~ {range.to}</p>
        <MemberDetail row={detail} referenceRankMaps={referenceRankMaps} />
      </Modal>}
      </>}
    </>
  );
}
