import Modal from "./Modal";
import { useState } from "react";
import {
  initialEvents,
  rules,
  recurring,
  validEvent,
  weekSegments,
} from "../lib/calendar";
import type { Event, Kind } from "../lib/calendar";
import "./ContentCalendar.css";
import type { State } from "../lib/domain";
import type { Submit } from "./Operations";
const days = ["일", "월", "화", "수", "목", "금", "토"];
const kinds: Kind[] = ["토벌전", "대항전", "보스 대전", "수련장", "현상수배"];
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(
    new Date(),
  );
export default function ContentCalendar({
  admin,
  data,
  submit,
  busy,
}: {
  admin: boolean;
  data: State["calendar"];
  submit: Submit;
  busy: boolean;
}) {
  const saved = data ?? { events: initialEvents, rules, version: 0 };
  const [month, setMonth] = useState(today().slice(0, 7)),
    [selected, setSelected] = useState(today()),
    [filter, setFilter] = useState("전체"),
    [notice, setNotice] = useState(""),
    [editing, setEditing] = useState<Event | null>(null),
    [showForm, setShowForm] = useState(false);
  async function save(next: typeof saved) {
    if (!admin || busy) return false;
    try {
      await submit("calendar", next);
      setNotice("공유 일정을 저장했습니다.");
      return true;
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "일정을 저장하지 못했습니다.");
      return false;
    }
  }
  const events = [...recurring(month, saved.rules), ...saved.events]
    .filter((e) => filter === "전체" || e.kind === filter)
    .sort((a, b) => a.start.localeCompare(b.start));
  const selectedEvents = events.filter(
    (e) => e.start.slice(0, 10) <= selected && selected <= e.end.slice(0, 10),
  );
  const first = new Date(`${month}-01T00:00Z`);
  const dates = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(first);
    d.setUTCDate(1 - first.getUTCDay() + i);
    return d.toISOString().slice(0, 10);
  });
  function move(n: number) {
    const d = new Date(first);
    d.setUTCMonth(d.getUTCMonth() + n);
    const m = d.toISOString().slice(0, 7);
    setMonth(m);
    setSelected(m + "-01");
  }
  return (
    <section className="guild-calendar">
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      <div className="calendar-toolbar">
        <div>
          <button aria-label="이전 달" onClick={() => move(-1)}>
            ‹
          </button>
          <input
            aria-label="표시 월"
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) {
                setMonth(e.target.value);
                setSelected(e.target.value + "-01");
              }
            }}
          />
          <button aria-label="다음 달" onClick={() => move(1)}>
            ›
          </button>
          <button
            onClick={() => {
              setMonth(today().slice(0, 7));
              setSelected(today());
            }}
          >
            오늘
          </button>
        </div>
        <select
          aria-label="콘텐츠 필터"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {["전체", ...kinds].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        {admin && (
          <button
            className="primary"
            onClick={(event) => {
              event.currentTarget.focus();
              setEditing(null);
              setShowForm(true);
            }}
          >
            일정 추가
          </button>
        )}
      </div>
      <div className="calendar-legend">
        <span>● 확정 회차</span>
        <span>◌ 시간·개최 확인 필요</span>
        <span>한국 시간 (KST)</span>
      </div>
      <div className="calendar-scroll">
        <div className="calendar-grid">
          {days.map((d) => (
            <div className="calendar-weekday" key={d}>
              {d}
            </div>
          ))}
          {Array.from({ length: 6 }, (_, week) => {
            const weekDates = dates.slice(week * 7, week * 7 + 7);
            const segments = weekSegments(weekDates, events);
            const lanes = Math.max(1, ...segments.map((s) => s.lane + 1));
            return (
              <div
                className="calendar-week"
                key={weekDates[0]}
                style={{ gridTemplateRows: `36px repeat(${lanes}, 28px) 16px` }}
              >
                {weekDates.map((date, index) => (
                  <button
                    key={date}
                    aria-label={date}
                    aria-pressed={selected === date}
                    className={`calendar-day ${date.slice(0, 7) !== month ? "outside" : ""}`}
                    style={{
                      gridColumn: index + 1,
                      gridRow: `1 / ${lanes + 3}`,
                    }}
                    onClick={() => setSelected(date)}
                  >
                    <span className={date === today() ? "today" : ""}>
                      {Number(date.slice(8))}
                    </span>
                  </button>
                ))}
                {segments.map(
                  ({
                    event: e,
                    start,
                    end,
                    lane,
                    continuesBefore,
                    continuesAfter,
                  }) => (
                    <button
                      key={e.id}
                      className={`calendar-event kind-${kinds.indexOf(e.kind)} ${e.verified ? "" : "unverified"} ${continuesBefore ? "continues-before" : ""} ${continuesAfter ? "continues-after" : ""}`}
                      style={{
                        gridColumn: `${start + 1} / ${end + 2}`,
                        gridRow: lane + 2,
                      }}
                      aria-label={`${e.kind} ${e.start.replace("T", " ")}부터 ${e.end.replace("T", " ")}까지${e.verified ? "" : " · 확인 필요"}`}
                      title={`${e.kind} · ${e.start.replace("T", " ")} ~ ${e.end.replace("T", " ")}`}
                      onClick={(event) => {
                        event.currentTarget.focus();
                        setSelected(weekDates[start]);
                        if (admin && !e.id.startsWith("repeat-")) {
                          setEditing(e);
                          setShowForm(true);
                        }
                      }}
                    >
                      <span className="calendar-event-name">
                        {continuesBefore ? "‹ " : ""}
                        {e.verified ? "" : "◌ "}
                        {e.kind}
                        {!continuesBefore ? ` · ${e.start.slice(11)} 시작` : ""}
                      </span>
                      <span className="calendar-event-end">
                        {continuesAfter ? "›" : `${e.end.slice(11)} 마감`}
                      </span>
                    </button>
                  ),
                )}
              </div>
            );
          })}
        </div>
      </div>
      <section className="mobile-only calendar-agenda">
        <h2>{selected} 일정</h2>
        {selectedEvents.length ? (
          selectedEvents.map((e) => (
            <div key={e.id}>
              <strong>{e.kind}</strong>
              <span>
                {e.start.replace("T", " ")} ~ {e.end.replace("T", " ")}
              </span>
            </div>
          ))
        ) : (
          <p>예정된 일정이 없습니다.</p>
        )}
      </section>
      {showForm && (
        <Modal
          labelledBy="calendar-form-title"
          onClose={() => setShowForm(false)}
        >
          <form
            className="calendar-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const item: Event = {
                id: editing?.id || crypto.randomUUID(),
                kind: String(f.get("kind")) as Kind,
                start: String(f.get("start")),
                end: String(f.get("end")),
                source: String(f.get("source")),
                verified: f.get("verified") === "on",
              };
              if (!validEvent(item)) {
                setNotice("종료 시간은 시작 시간보다 뒤여야 합니다.");
                return;
              }
              if (
                await save({
                  ...saved,
                  events: [
                    ...saved.events.filter((x) => x.id !== item.id),
                    item,
                  ],
                })
              )
                setShowForm(false);
            }}
          >
            {notice && <p role="status">{notice}</p>}
            <h2 id="calendar-form-title">
              {editing ? "일정 수정" : "회차 일정 추가"}
            </h2>
            <label>
              콘텐츠
              <select name="kind" defaultValue={editing?.kind || "보스 대전"}>
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              시작 · 한국 시간
              <input
                name="start"
                type="datetime-local"
                defaultValue={editing?.start || selected + "T12:00"}
                required
              />
            </label>
            <label>
              종료 · 한국 시간
              <input
                name="end"
                type="datetime-local"
                defaultValue={editing?.end || selected + "T21:59"}
                required
              />
            </label>
            <label>
              공지 주소 또는 근거
              <input
                name="source"
                defaultValue={editing?.source || ""}
                placeholder="공지 링크 / 인게임 확인"
                required
              />
            </label>
            <label className="calendar-check">
              <input
                name="verified"
                type="checkbox"
                defaultChecked={editing?.verified}
              />
              실제 회차 일정을 확인했습니다
            </label>
            <div className="toolbar">
              <button type="button" onClick={() => setShowForm(false)}>
                취소
              </button>
              {editing && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      confirm("이 회차 일정을 삭제할까요?") &&
                      (await save({
                        ...saved,
                        events: saved.events.filter((e) => e.id !== editing.id),
                      }))
                    )
                      setShowForm(false);
                  }}
                >
                  삭제
                </button>
              )}
              <button className="primary" disabled={busy}>
                저장
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
