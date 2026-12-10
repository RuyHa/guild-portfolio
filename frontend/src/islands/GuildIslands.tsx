import IslandMusic from "./IslandMusic";
import TodayVisits from "./TodayVisits";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { State } from "../lib/domain";
import { amount, metrics, statuses } from "../lib/domain";
import { completedWeeks } from "../lib/completedWeeks";
import { growthPercent, periodLabel, type rangeStats } from "../lib/periods";
import { differenceLabel, rankLabel, scoreMean } from "../lib/ranking";
import {
  islandGuilds,
  islandRecords,
  type IslandPeriod,
  type IslandDestination,
  type IslandRow,
} from "../lib/islands";
import CharacterPortrait from "../components/CharacterPortrait";
import CharacterSpec from "../components/CharacterSpec";
import { defaultDecor, titleColors, type IslandDecor } from "./decor";
import VillageWorld from "./VillageWorld";
import Modal from "../components/Modal";
import "./islands.css";

type Person = {
  record: ReturnType<typeof rangeStats>[number];
  ranked?: IslandRow;
};
const villages = {
  지존: { accent: "#bb7668" },
  좀쓴: { accent: "#4c929c" },
  꿀떡: { accent: "#b48b40" },
};

export default function GuildIslands({
  state,
  decor = defaultDecor,
}: {
  state: State;
  decor?: IslandDecor;
}) {
  const [destination, setDestination] = useState<IslandDestination>("통합");
  const guild = destination === "광산" ? "통합" : destination;
  const [visitKey, setVisitKey] = useState(0);
  const [period, setPeriod] = useState<IslandPeriod>("avg-2");
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState<"search" | "settings" | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);
  const data = useMemo(
    () => islandRecords(state, period, guild, clock),
    [state, period, guild, clock],
  );
  const people: Person[] = [
    ...data.rows.map((r) => ({ record: r, ranked: r })),
    ...data.newcomers.map((r) => ({ record: r })),
  ];
  const allData = useMemo(
    () => islandRecords(state, period, "통합", clock),
    [state, period, clock],
  );
  const worldResidents = [...allData.rows, ...allData.newcomers]
    .filter((r) => r.m.active && !r.departed)
    .map((r) => ({ id: r.m.id, name: r.m.name, guild: r.m.guild }));
  const detailData = allData;
  const selected = [
    ...allData.rows.map((r) => ({ record: r, ranked: r })),
    ...allData.newcomers.map((r) => ({ record: r, ranked: undefined })),
  ].find((p) => p.record.m.id === selectedId);
  const filtered = people.filter((p) =>
    p.record.m.name
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );
  function visit(next: IslandDestination) {
    setDestination(next);
    setVisitKey((k) => k + 1);
    setSelectedId(null);
  }
  function open(person: Person) {
    setSelectedId(person.record.m.id);
    setPanel(null);
  }
  const label = (p: Person) =>
    p.record.isNew
      ? "신규 · 순위 제외"
      : p.record.departed || !p.record.m.active
        ? "탈퇴 기록"
        : p.ranked?.contentRank == null
          ? "길컨 순위 없음"
          : `길컨 평균 ${p.ranked.contentRank}위`;
  return (
    <main
      className={`atlas island-experience ${paused ? "atlas-paused" : ""}`}
      aria-label="우리들의 섬"
      onKeyDown={(e) => {
        if (e.key === "Escape") setPanel(null);
      }}
    >
      <VillageWorld
        residents={worldResidents}
        decor={decor}
        guild={destination}
        visitKey={visitKey}
        paused={paused || selectedId !== null}
        onSelect={(id) => {
          setSelectedId(id);
          setPanel(null);
        }}
        onList={() => setPanel("search")}
        onVisit={visit}
      />
      <header className="island-hud">
        <div className="island-brand-block">
          <button
            className="island-brand"
            onClick={() => visit("통합")}
            aria-label="모두의 광장으로 이동"
          >
            <span aria-hidden="true">♧</span>
            <span>
              우리들의 섬<small>지존연합</small>
            </span>
          </button>
          <div className="island-brand-extras">
            <TodayVisits />
            <IslandMusic />
          </div>
        </div>
        <nav className="island-guilds" aria-label="섬 선택">
          {(["통합", ...islandGuilds, "광산"] as const).map((g) => (
            <button
              key={g}
              aria-pressed={destination === g}
              onClick={() => visit(g)}
              style={
                g === "통합" || g === "광산"
                  ? undefined
                  : ({ "--guild-color": villages[g].accent } as CSSProperties)
              }
            >
              {g !== "통합" && g !== "광산" && <i />}
              {g === "통합" ? "광장" : g}
            </button>
          ))}
        </nav>
        <div className="island-actions">
          <button
            aria-expanded={panel === "search"}
            aria-controls="island-search"
            onClick={() => setPanel(panel === "search" ? null : "search")}
          >
            검색
          </button>
          <button
            aria-expanded={panel === "settings"}
            aria-controls="island-settings"
            onClick={() => setPanel(panel === "settings" ? null : "settings")}
          >
            메뉴
          </button>
        </div>
      </header>
      {panel === "search" && (
        <section
          className="island-panel"
          id="island-search"
          aria-label="길드원 찾기"
        >
          <header>
            <h2>길드원 찾기</h2>
            <button onClick={() => setPanel(null)} aria-label="검색 닫기">
              ×
            </button>
          </header>
          <input
            autoFocus
            value={search}
            placeholder="닉네임 검색"
            aria-label="길드원 닉네임 검색"
            onChange={(e) => setSearch(e.target.value)}
          />
          <p className="island-panel-caption">
            {guild === "통합" ? "연합 전체" : guild} · {filtered.length}명
          </p>
          <div className="island-search-results">
            {filtered.map((p) => (
              <button
                key={p.record.m.id}
                onClick={() => open(p)}
                aria-label={`${p.record.m.name} 상세 보기`}
              >
                <CharacterPortrait name={p.record.m.name} decorative />
                <span>
                  <b>{p.record.m.name}</b>
                  <small>{p.record.m.guild}</small>
                </span>
                <span aria-hidden="true">↗</span>
              </button>
            ))}
            {!filtered.length && <p>이 기간에 일치하는 길드원이 없습니다.</p>}
          </div>
        </section>
      )}
      {panel === "settings" && (
        <section
          className="island-panel"
          id="island-settings"
          aria-label="마을 메뉴"
        >
          <header>
            <h2>마을 메뉴</h2>
            <button onClick={() => setPanel(null)} aria-label="메뉴 닫기">
              ×
            </button>
          </header>
          <label className="island-period">
            기록 기간
            <select
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value as IslandPeriod);
                setSelectedId(null);
              }}
            >
              <optgroup label="기간 평균">
                {[2, 3, 4].map((n) => (
                  <option key={n} value={`avg-${n}`}>
                    최근 {n}주 평균
                  </option>
                ))}
              </optgroup>
              <optgroup label="개별 주차">
                {completedWeeks(clock).map((w, i) => (
                  <option key={w.id} value={`week-${i + 1}`}>
                    {i + 1}주 전 · {periodLabel(w)}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          {!!data.missingWeeks.length && (
            <p className="island-data-note">
              {data.missingWeeks.map(periodLabel).join(", ")} 기록이 아직
              없습니다. 등록된 기록만 표시합니다.
            </p>
          )}
          <div className="island-menu-actions">
            <button aria-pressed={paused} onClick={() => setPaused(!paused)}>
              {paused ? "움직임 재생" : "움직임 멈추기"}
            </button>
          </div>
          <details className="island-about">
            <summary>조작과 기록 안내</summary>
            <p>
              드래그로 회전하고, 휠이나 두 손가락으로 확대합니다. 캐릭터를
              누르면 기록이 열립니다. 광장에서는 세 길드가 함께 놀고, 지도
              버튼으로 모든 섬을 볼 수 있습니다.
            </p>
            <p>
              길컨 평균순위 = (토벌 순위 + 대항 순위) ÷ 2. 순위 차이 = 전투력
              순위 − 길컨 평균순위. 연합 전체를 기준으로 계산하며 신규 인원은
              순위에서 제외합니다.
            </p>
            <p>
              마을의 움직임은 화면 연출이며 실제 게임 접속 상태를 뜻하지
              않습니다.
            </p>
          </details>
          <a
            className="island-credit"
            href="https://mkk.gg"
            target="_blank"
            rel="noreferrer"
          >
            캐릭터 이미지 · mkk.gg ↗
          </a>
        </section>
      )}
      {selected && (
        <Modal
          labelledBy="island-member-title"
          onClose={() => setSelectedId(null)}
        >
          <div className="atlas-detail">
            <header>
              <span className="atlas-eyebrow">
                {selected.record.m.guild} · SCANIA 2
              </span>
              <button
                onClick={() => setSelectedId(null)}
                aria-label="캐릭터 상세 닫기"
              >
                닫기 ×
              </button>
            </header>
            <div className="atlas-detail-hero">
              <CharacterPortrait name={selected.record.m.name} />
              <div>
                <h2 id="island-member-title">{selected.record.m.name}</h2>
                <p>{label(selected)} · 연합 통합 기준</p>
                {decor.titles[selected.record.m.id] && (
                  <p
                    className="atlas-member-title"
                    style={{
                      color:
                        titleColors[decor.titles[selected.record.m.id].color],
                    }}
                  >
                    {decor.titles[selected.record.m.id].text}
                  </p>
                )}
                <CharacterSpec name={selected.record.m.name} />
              </div>
            </div>
            <p className="atlas-detail-period">
              {detailData.range.from} ~ {detailData.range.to} ·{" "}
              {detailData.week ? "주간 기록" : "기간 평균"}
            </p>
            {!!detailData.missingWeeks.length && (
              <p className="island-data-note">
                미등록 주차:{" "}
                {detailData.missingWeeks.map(periodLabel).join(", ")}
              </p>
            )}
            <dl className="atlas-detail-scores">
              {[
                ["전투력", amount(selected.record.last?.value)],
                ["전투력 순위", rankLabel(selected.ranked?.powerRank)],
                ["길컨 평균순위", rankLabel(selected.ranked?.contentRank)],
                [
                  "전투력 대비 순위 차이",
                  differenceLabel(selected.ranked?.rankDifference ?? null),
                ],
                ["전투력 상승폭", amount(selected.record.growth?.toString())],
                [
                  "전투력 상승률",
                  growthPercent(
                    selected.record.first?.value,
                    selected.record.growth,
                  ),
                ],
                [
                  "토벌 점수",
                  scoreMean(selected.record, "raid") != null
                    ? amount(scoreMean(selected.record, "raid")!.toString())
                    : selected.record.absences.raid
                      ? "미참여"
                      : "—",
                ],
                ["토벌 순위", rankLabel(selected.ranked?.raidRank)],
                [
                  "대항 점수",
                  scoreMean(selected.record, "war") != null
                    ? amount(scoreMean(selected.record, "war")!.toString())
                    : selected.record.absences.war
                      ? "미참여"
                      : "—",
                ],
                ["대항 순위", rankLabel(selected.ranked?.warRank)],
                ["확인된 미참여", `${selected.record.absent}건`],
                [
                  "자료 충족",
                  `${selected.record.commonCount}/${selected.record.expected}주`,
                ],
              ].map(([title, value]) => (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <h3>참고 콘텐츠</h3>
            <dl className="atlas-detail-scores">
              {selected.record.references.map(({ metric, latest }) => (
                <div key={metric}>
                  <dt>{metrics[metric]}</dt>
                  <dd>
                    {!latest || latest.status === "unknown"
                      ? "—"
                      : latest.status === "participated"
                        ? metric === "wanted" && latest.value != null
                          ? BigInt(latest.value).toLocaleString("ko-KR")
                          : amount(latest.value)
                        : statuses[latest.status]}
                    <small>
                      {rankLabel(
                        detailData.referenceRankMaps[metric]?.get(
                          selected.record.m.id,
                        ),
                      )}
                    </small>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="atlas-detail-footnote">
              미등록 기록은 대시(—)로 표시합니다. 캐릭터 이미지는 mkk.gg의 현재
              모습이며, 과거 주차의 외형을 뜻하지 않습니다.
            </p>
          </div>
        </Modal>
      )}
    </main>
  );
}
