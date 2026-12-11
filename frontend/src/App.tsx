import { MemberNotesProvider } from "./components/MemberNotes";
import GuildChat from "./components/GuildChat";
import TransferHistory from "./components/TransferHistory";
import Settings from "./components/Settings";
import { useThemePreference } from "./useThemePreference";
import NavigationIcon from "./components/NavigationIcon";
import ThemeControl from "./components/ThemeControl";
import {
  completedRange,
  completedWeeks,
  withCompletedWeeks,
} from "./lib/completedWeeks";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Command, State } from "./lib/domain";
import { client, loadRemote, login, mutateRemote } from "./lib/api";
import "./App.css";
import { PasswordForm, type Account } from "./components/OperatorAccount";
import { latestDataDate, periodLabel } from "./lib/periods";
import { Statistics } from "./components/Operations";
import ContentCalendar from "./components/ContentCalendar";
import BlacklistPanel from "./components/Blacklist";
import { navigation, connectionLabel } from "./config/workspace";
import type { DemoRuntime } from "./demo/runtime";
const pages = navigation.map((p) => p.title);
const connection = connectionLabel(import.meta.env.VITE_SUPABASE_URL);
const errorText = (e: unknown) =>
  e instanceof Error
    ? e.message
    : typeof e === "object" && e && "message" in e
      ? String(e.message)
      : "작업에 실패했습니다.";
export default function App({ demo }: { demo?: DemoRuntime }) {
  const [memberView, setMemberView] = useState("이동 이력");
  const sessionUser = useRef(demo ? "sample-admin" : "");
  const lastVisit = useRef<{user: string; id: string} | null>(null);
  const themePreference = useThemePreference();
  const [signingOut, setSigningOut] = useState(false);
  const [account, setAccount] = useState<Account | null>(demo?.account ?? null);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<State | null>(demo?.state ?? null),
    [page, setPage] = useState<string>(pages[0]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [session, setSession] = useState(demo ? "sample-admin" : "");
  const [singleWeek, setSingleWeek] = useState(false);
  const [averageWeeks, setAverageWeeks] = useState(2);
  const [weekOffset, setWeekOffset] = useState(1);

  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (demo || !client) return;
    let alive = true;
    client.auth.getSession().then(({ data }) => {
      if (alive) {
        sessionUser.current = data.session?.user.id ?? "";
        setSession(sessionUser.current);
      }
    });
    const { data } = client.auth.onAuthStateChange((_e, s) => {
      const id = s?.user.id ?? "";
      if (sessionUser.current !== id) {
        setState(null);
        setAccount(null);
        setMemberView("이동 이력");
        setPage(pages[0]);
        setMessage("");
      }
      sessionUser.current = id;
      setSession(id);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [demo]);
  useEffect(() => {
    if (demo || !session) return;
    let alive = true;
    Promise.resolve(client!.rpc("my_operator_account"))
      .then(async ({ data, error }) => {
        if (!alive) return;
        if (error || !data)
          throw Error(error?.message ?? "활성 운영진 계정이 필요합니다.");
        setAccount(data);
        if (data.changeRequired) return;
        const next = await loadRemote();
        if (alive) setState(next);
      })
      .catch((e) => {
        if (alive) setMessage(errorText(e));
      });
    return () => {
      alive = false;
    };
  }, [session, revision, demo]);
  useEffect(() => {
    if (demo || !session) { lastVisit.current = null; return; }
    function record() {
      if (document.visibilityState !== "visible" || !client) return;
      if (lastVisit.current?.user === session) return;
      const visit = {user: session, id: crypto.randomUUID()};
      lastVisit.current = visit;
      void client.rpc("record_operator_visit", {visit_id: visit.id}).then(({error}) => {
        if (error && lastVisit.current === visit) {
          lastVisit.current = null;
          console.warn("접속 기록 저장 실패", error.code);
        }
      });
    }
    function visibilityChanged() {
      if (document.hidden) lastVisit.current = null;
      else record();
    }
    record();
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("online", record);
    return () => {
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("online", record);
    };
  }, [session, demo]);
  const s = withCompletedWeeks(
    state ?? {
      members: [],
      weeks: [],
      observations: [],
      blacklist: [],
      audit: [],
    },
    clock,
  );
  const dataDate = latestDataDate(s);
  const count = singleWeek ? weekOffset : averageWeeks;
  const evaluationRange = completedRange(count, clock, singleWeek);
  const weeks = completedWeeks(clock);
  const scoredIds = new Set(
    s.observations
      .filter((o) => !o.invalid && (o.metric === "raid" || o.metric === "war"))
      .map((o) => o.weekId),
  );
  const weekRecords = weeks.map((w) =>
    s.weeks.find(
      (x) =>
        Date.parse(x.start) === Date.parse(w.start) &&
        Date.parse(x.end) === Date.parse(w.end),
    ),
  );
  const missingWeeks = weeks
    .slice(0, averageWeeks)
    .filter((_, i) => !scoredIds.has(weekRecords[i]?.id ?? ""));
  const send = async (command: Command) => {
    const requestUser = sessionUser.current;
    setBusy(true);
    setMessage("");
    try {
      const next = await (demo ? demo.submit(command) : mutateRemote(command));
      if (requestUser !== sessionUser.current) return;
      setState(next);
      setMessage(demo ? "샘플에 저장했습니다. 새로고침하면 초기화됩니다." : "저장했습니다.");
    } catch (e) {
      setMessage(errorText(e));
      throw e;
    } finally {
      setBusy(false);
    }
  };
  const command = (
    kind: string,
    payload: Record<string, unknown>,
  ): Command => ({ kind, payload, requestId: crypto.randomUUID() });
  const submitStrict = (kind: string, payload: Record<string, unknown>) =>
    send(command(kind, payload));
  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await login(String(f.get("username")).trim(), String(f.get("password")));
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    if (demo) { window.location.reload(); return; }
    if (!client || signingOut) return;
    setSigningOut(true);
    setMessage("");
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSigningOut(false);
    }
  }
  if (session && account?.changeRequired)
    return (
      <main className="content standalone">
        <ThemeControl {...themePreference} />
        <PasswordForm required onChanged={() => setRevision((v) => v + 1)} />
        <button disabled={signingOut} onClick={() => void signOut()}>
          로그아웃
        </button>
        {message && <p role="alert">{message}</p>}
      </main>
    );
  if (!state || !account)
    return (
      <div className="login">
        <div className="login-art">
          <h1>
            지존연합
            <br /> 운영실
          </h1>
          <ul className="alliance-roster" aria-label="소속 길드">
            {["지존", "좀쓴", "꿀떡"].map((guild) => (
              <li key={guild}>{guild}</li>
            ))}
          </ul>
        </div>
        <section className="login-form">
          <ThemeControl {...themePreference} />
          <h2>운영진 로그인</h2>
          <p>관리자에게 발급받은 계정으로 접속하세요.</p>
          {session ? (
            <button onClick={() => setRevision((v) => v + 1)}>다시 연결</button>
          ) : (
            <form onSubmit={signIn}>
              <label>
                아이디
                <input
                  name="username"
                  autoComplete="username"
                  required
                  placeholder="발급받은 아이디"
                />
              </label>
              <label>
                비밀번호
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                />
              </label>
              <button className="primary" disabled={busy || !client}>
                로그인
              </button>
            </form>
          )}
          {!client && (
            <div className="notice">
              DB 연결 설정이 필요합니다. 로컬 개발도 Supabase 계정으로
              로그인합니다.
            </div>
          )}
          {message && (
            <div role="alert" className="notice error">
              {message}
            </div>
          )}
        </section>
      </div>
    );

  const admin = s.role === "admin";
  const mainAdmin = admin && account.username === "admin";
  const menuPages = [
    ...pages.filter((p) => (p !== "변경 이력" || mainAdmin)),
    "설정",
  ];
  const mobileTabs = navigation.filter((item) =>
    menuPages.includes(item.title),
  );
  function navigate(target: string) {
    setPage(target);
    window.scrollTo(0, 0);
  }
  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">
        본문으로 이동
      </a>
      <aside className="sidebar">
        <div className="brand">
          <span>지존연합 운영실</span>
        </div>
        <nav aria-label="운영 메뉴">
          {menuPages.map((p) => (
            <button
              aria-current={page === p ? "page" : undefined}
              key={p}
              className={page === p ? "active" : ""}
              onClick={() => navigate(p)}
            >
              {p}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="dot" />
          {demo ? "샘플 데이터" : connection + " 연결"}
          <small>
            {account.nickname} · {admin ? "관리자" : "운영진"}
          </small>
        </div>
      </aside>
      <nav className="mobile-tabbar" aria-label="모바일 운영 메뉴">
        {mobileTabs.map(({ title }) => (
          <button
            key={title}
            aria-label={title}
            aria-current={page === title ? "page" : undefined}
            onClick={() => navigate(title)}
          >
            <NavigationIcon title={title} />
            {title === "길드원 평가"
              ? "평가"
              : title === "길컨 일정표"
                ? "일정"
                : title === "길드원 관리" ? "길드원" : title === "길드 챗봇" ? "챗봇" : title}
          </button>
        ))}
        <button
          aria-current={page === "설정" ? "page" : undefined}
          onClick={() => navigate("설정")}
        >
          <NavigationIcon title="설정" />
          설정
        </button>
      </nav>
      <main key={session} className="content" id="main-content" tabIndex={-1}>
        <header>
          <div>
            <h1>{page}</h1>
            {demo && <p className="data-as-of">가상 데이터 데모 · <a href="/island-site/index.html">길드섬 ↗</a></p>}
            {page === "길드원 평가" && dataDate && (
              <p className="data-as-of">
                <span>최신 데이터</span>{" "}
                <time dateTime={dataDate}>
                  {Number(dataDate.slice(5, 7))}월 {Number(dataDate.slice(8))}일
                  기준
                </time>
              </p>
            )}
          </div>
        </header>
        {page === "길드 챗봇" && <GuildChat userId={session} admin={mainAdmin} request={demo?.chatRequest} demo={Boolean(demo)} />}
        {message && (
          <div role="status" className="notice dismiss">
            {message}
            <button onClick={() => setMessage("")} aria-label="알림 닫기">
              ×
            </button>
          </div>
        )}
        {page === "길드원 평가" && (
          <section className="evaluation-controls">
            <label className="mobile-only period-choice">
              조회 방식
              <select
                value={
                  singleWeek ? "week-" + weekOffset : "avg-" + averageWeeks
                }
                onChange={(e) => {
                  const [mode, n] = e.target.value.split("-");
                  setSingleWeek(mode === "week");
                  if (mode === "week") setWeekOffset(Number(n));
                  else setAverageWeeks(Number(n));
                }}
              >
                <optgroup label="기간 평균">
                  {[2, 3, 4].map((n) => (
                    <option key={n} value={"avg-" + n}>
                      최근 {n}주 평균
                    </option>
                  ))}
                </optgroup>
                <optgroup label="개별 주차">
                  {weeks.map((w, i) => (
                    <option key={w.id} value={"week-" + (i + 1)}>
                      {i + 1}주 전 · {periodLabel(w)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <div
              className="evaluation-periods"
              role="group"
              aria-labelledby="average-label"
            >
              <span id="average-label">기간 평균</span>
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  aria-pressed={!singleWeek && averageWeeks === n}
                  onClick={() => {
                    setAverageWeeks(n);
                    setSingleWeek(false);
                  }}
                >
                  최근 {n}주
                </button>
              ))}
            </div>
            <div
              className="evaluation-periods"
              role="group"
              aria-labelledby="week-label"
            >
              <span id="week-label">개별 주차</span>
              {weeks.map((w, i) => (
                <button
                  key={w.id}
                  aria-pressed={singleWeek && weekOffset === i + 1}
                  onClick={() => {
                    setWeekOffset(i + 1);
                    setSingleWeek(true);
                  }}
                >
                  <strong>{i + 1}주 전</strong> {periodLabel(w)}
                </button>
              ))}
            </div>
            <div className="evaluation-range-summary">
              <span>조회 기간</span>
              <div className="evaluation-range-values">
                <strong>
                  {periodLabel({
                    start: evaluationRange.from + "T00:00:00+09:00",
                    end: new Date(
                      new Date(
                        evaluationRange.to + "T00:00:00+09:00",
                      ).getTime() + 86400000,
                    ).toISOString(),
                  })}
                </strong>
                {!singleWeek && !!missingWeeks.length && (
                  <span role="status">
                    자료 미등록:{" "}
                    {missingWeeks.map((w) => periodLabel(w)).join(", ")}
                  </span>
                )}
              </div>
            </div>
          </section>
        )}
        <MemberNotesProvider demo={Boolean(demo)}>
        {page === "길드원 평가" && (
          <Statistics
            key={`${singleWeek}-${count}`}
            week={singleWeek ? weeks[weekOffset - 1] : undefined}
            state={s}
            range={evaluationRange}
          />
        )}
        {page === "길드원 관리" && <div className="member-views" role="group" aria-label="길드원 관리 메뉴">
          {["이동 이력", "블랙리스트"].map(view => <button key={view} aria-pressed={memberView === view} onClick={() => setMemberView(view)}>{view}</button>)}
        </div>}
        {page === "길드원 관리" && memberView === "이동 이력" && <TransferHistory state={s} />}
        </MemberNotesProvider>
        {page === "설정" && (
          <Settings
            account={account}
            demo={Boolean(demo)}
            admin={admin}
            themeControl={<ThemeControl {...themePreference} />}
            onSignOut={signOut}
            busy={signingOut}
          />
        )}
        {page === "길드원 관리" && memberView === "블랙리스트" && (
          <BlacklistPanel
            canDelete={mainAdmin}
            state={s}
            submit={submitStrict}
            busy={busy}
          />
        )}
        {page === "변경 이력" && mainAdmin && (
          <section className="panel">
            <h2>
              최근 운영 기록 <small>{Math.min(s.audit.length, 500)}건</small>
            </h2>
            {s.audit.slice(0, 500).map((a) => (
              <details className="audit" key={a.id}>
                <summary>
                  <strong>
                    {(
                      {
                        weekly_image_import: "주간 자료 등록",
                        record: "점수 등록",
                        member: "명부 변경",
                        action: "운영 조치",
                        blacklist: "블랙리스트 변경",
                        blacklist_delete: "블랙리스트 삭제",
                        invalidate: "기록 정정",
                      } as Record<string, string>
                    )[a.kind] || a.kind}
                  </strong>
                  <span>
                    {a.actor} ·{" "}
                    {new Date(a.at).toLocaleString("ko-KR", {
                      timeZone: "Asia/Seoul",
                    })}
                  </span>
                </summary>
                <pre>{a.detail}</pre>
              </details>
            ))}
            {!s.audit.length && <Empty text="아직 변경 이력이 없습니다." />}
          </section>
        )}
        {page === "길컨 일정표" && (
          <ContentCalendar
            admin={admin}
            data={s.calendar}
            submit={submitStrict}
            busy={busy}
          />
        )}
      </main>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>;
}
