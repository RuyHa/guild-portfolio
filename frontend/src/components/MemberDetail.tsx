import MemberNotes from "./MemberNotes";
import { amount, metrics, statuses } from "../lib/domain";
import { contentScoreLabel, rankLabel, differenceLabel, type rankPerformance } from "../lib/ranking";
import { growthPercent } from "../lib/periods";

export default function MemberDetail({ row: r, referenceRankMaps }: {
  row: ReturnType<typeof rankPerformance>[number];
  referenceRankMaps: Record<string, Map<string, number>>;
}) {
  return (
    <div className="rank-detail">
      <h3>평가 지표</h3>
      <dl>
        {[
          ["전투력 순위", rankLabel(r.powerRank)],
          ["길컨 평균순위", rankLabel(r.contentRank)],
          ["투력 대비", differenceLabel(r.rankDifference)],
          [
            "전투력",
            amount(r.first?.value) + " → " + amount(r.last?.value),
          ],
          ["상승폭", amount(r.growth?.toString())],
          [
            "상승률",
            r.growth !== null &&
            r.first?.value &&
            BigInt(r.first.value) !== 0n
              ? growthPercent(r.first.value, r.growth)
              : "—",
          ],
          ["토벌 점수", contentScoreLabel(r, "raid")],
          ["토벌 순위", rankLabel(r.raidRank)],
          ["미참여", r.absent + "건"],
          ["대항 점수", contentScoreLabel(r, "war")],
          ["대항 순위", rankLabel(r.warRank)],
          ["평가 가능 주차", r.commonCount + "/" + r.expected + "주"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3>참고 지표</h3>
      <dl>
        {r.references.map(({ metric, latest }) => (
          <div key={metric}>
            <dt>{metrics[metric]}</dt>
            <dd>
              {!latest || latest.status === "unknown"
                ? "—"
                : latest.status !== "participated"
                  ? statuses[latest.status]
                  : latest.value == null
                    ? "—"
                    : (metric === "wanted"
                        ? BigInt(latest.value).toLocaleString("ko-KR")
                        : amount(latest.value)) +
                      " · " +
                      rankLabel(referenceRankMaps[metric].get(r.m.id))}
            </dd>
          </div>
        ))}
      </dl>
      <section className="rank-notes" aria-label={r.m.name + " 메모"}>
        <h3>메모</h3>
        <MemberNotes id={r.m.id} name={r.m.name} expanded />
      </section>
    </div>
  );
}
