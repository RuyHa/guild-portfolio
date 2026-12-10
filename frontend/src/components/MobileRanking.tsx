import CharacterSpec from "./CharacterSpec";
import MemberDetail from "./MemberDetail";
import { useState } from "react";
import { rankLabel, differenceLabel, type rankPerformance } from "../lib/ranking";
import {
  defaultDirection,
  sortEvaluation,
  type Direction,
} from "../lib/tableSort";
import GuildBadge from "./GuildBadge";

const mobileSortLabels = {
  contentRank: "길컨 평균순위",
  powerRank: "전투력 순위",
  raidRank: "토벌 순위",
  warRank: "대항 순위",
  rankDifference: "투력 대비",
};
type MobileSort = keyof typeof mobileSortLabels;
export default function MobileRanking({
  rows,
  referenceRankMaps,
}: {
  rows: ReturnType<typeof rankPerformance>;
  referenceRankMaps: Record<string, Map<string, number>>;
}) {
  const [sort, setSort] = useState<MobileSort>("contentRank");
  const [direction, setDirection] = useState<Direction>("asc");
  const [difference, setDifference] = useState("all");
  const list = sortEvaluation(
    rows.filter(
      (r) =>
        difference === "all" ||
        (r.rankDifference !== null &&
          Math.sign(r.rankDifference) === Number(difference)),
    ),
    sort,
    direction,
  );
  return (
    <section className="panel mobile-ranking">
      <h2>
        길드원 순위 <small>{list.length}명</small>
      </h2>
      <div className="rank-settings" role="group" aria-label="정렬 및 필터">
        <label>
          정렬 기준
          <select
            value={sort}
            onChange={(e) => {
              const next = e.target.value as MobileSort;
              setSort(next);
              setDirection(defaultDirection(next));
            }}
          >
            {Object.entries(mobileSortLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          정렬 방향
          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value as Direction)}
          >
            <option value="asc">오름차순</option>
            <option value="desc">내림차순</option>
          </select>
        </label>
        <label>
          전투력 대비 길컨 순위
          <select
            value={difference}
            onChange={(e) => setDifference(e.target.value)}
          >
            <option value="all">전체</option>
            <option value="1">전투력보다 높음 (+)</option>
            <option value="0">같음 (0)</option>
            <option value="-1">전투력보다 낮음 (−)</option>
          </select>
        </label>
      </div>
      <div className="rank-columns">
        <span className="row-number">번호</span>
        <span>길드원</span>
        <span>
          {sort === "rankDifference" ? "길컨 평균순위" : mobileSortLabels[sort]}
        </span>
        <span>투력 대비</span>
      </div>
      {list.map((r, index) => (
        <details className="member-rank" key={r.m.id}>
          <summary>
            <span className="row-number" aria-label={`목록 ${index + 1}번`}>{index + 1}</span>
            <span className="member-identity">
              <span className="rank-badges"><GuildBadge guild={r.m.guild} departed={r.departed} /></span>
              <span className="rank-nickname">{r.m.name}</span>
              <CharacterSpec name={r.m.name} />
            </span>
            <b>{rankLabel(sort === "rankDifference" ? r.contentRank : r[sort])}</b>
            <span>{differenceLabel(r.rankDifference)} ›</span>
          </summary>
          <MemberDetail row={r} referenceRankMaps={referenceRankMaps} />
        </details>
      ))}
      {!list.length && <p className="empty">조회할 기록이 없습니다.</p>}
    </section>
  );
}
