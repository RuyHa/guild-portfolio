import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@supabase/supabase-js";
import type { Member } from "../lib/domain";
import { islandName } from "../lib/islands";
import {
  defaultDecor,
  titleColors,
  type IslandDecor,
  type TitleColor,
  type Statue,
} from "./decor";
import "./islands.css";
import "./admin.css";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client =
  url && key
    ? createClient(url, key, { auth: { storageKey: "jijon-islands-admin" } })
    : null;
export default function IslandAdmin() {
  const [authenticated, setAuthenticated] = useState(false),
    [allowed, setAllowed] = useState(false),
    [busy, setBusy] = useState(!!client);
  const [saved, setSaved] = useState<IslandDecor>(defaultDecor),
    [draft, setDraft] = useState<IslandDecor>(defaultDecor),
    [members, setMembers] = useState<Member[]>([]);
  const [message, setMessage] = useState(""),
    [search, setSearch] = useState(""),
    [error, setError] = useState(client ? "" : "마을 연결 설정이 없습니다.");
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  async function load() {
    if (!client) return;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await client.rpc("island_admin_state");
      if (error)
        throw Error(
          "기존 사이트의 활성 계정이 필요합니다. 최초 비밀번호 변경은 기존 사이트에서 완료해 주세요.",
        );
      const response = await fetch(`${url}/rest/v1/rpc/island_public_state`, {
        method: "POST",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: "{}",
        cache: "no-store",
      });
      if (!response.ok) throw Error("길드원 목록을 불러오지 못했습니다.");
      const state = await response.json();
      setMembers(
        state.members.map((m: Member) => ({ ...m, name: islandName(m.name) })),
      );
      setSaved(data);
      setDraft(data);
      setAllowed(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "설정을 불러오지 못했습니다.");
      setAllowed(false);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!client) return;
    let live = true;
    void client.auth.getSession().then(({ data }) => {
      if (!live) return;
      setAuthenticated(!!data.session);
      if (data.session) void load();
      else setBusy(false);
    });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setAuthenticated(false);
        setAllowed(false);
        setDraft(defaultDecor);
        setSaved(defaultDecor);
      } else if (event === "TOKEN_REFRESHED" && !session) {
        setAllowed(false);
      }
    });
    return () => {
      live = false;
      subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const before = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [dirty]);
  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!client) return;
    const f = new FormData(e.currentTarget);
    const username = String(f.get("username")).trim();
    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
      setError("발급받은 영문 아이디를 입력해 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    const { error } = await client.auth.signInWithPassword({
      email: `${username}@guild.invalid`,
      password: String(f.get("password")),
    });
    if (error) {
      setError("아이디 또는 비밀번호를 확인해 주세요.");
      setBusy(false);
      return;
    }
    setAuthenticated(true);
    await load();
  }
  async function save() {
    if (!client) return;
    setBusy(true);
    setError("");
    setMessage("");
    const titles = Object.fromEntries(
      Object.entries(draft.titles)
        .filter(([, t]) => t.text.trim())
        .map(([id, t]) => [id, { ...t, text: t.text.trim() }]),
    );
    const { data, error } = await client.rpc("save_island_decor", {
      payload: {
        statue: { ...draft.statue, label: draft.statue.label.trim() },
        titles,
        prisoners: draft.prisoners,
      },
      expected_version: saved.version,
    });
    if (error)
      setError(
        error.code === "40001"
          ? "다른 관리자가 먼저 저장했습니다. 최신 설정을 불러온 뒤 다시 수정해 주세요."
          : error.message,
      );
    else {
      setSaved(data);
      setDraft(data);
      setMessage("저장했습니다. 공개 마을에도 반영됩니다.");
    }
    setBusy(false);
  }
  function title(id: string, text: string, color: TitleColor) {
    setDraft((d) => ({ ...d, titles: { ...d.titles, [id]: { text, color } } }));
  }
  function statue<K extends keyof Statue>(k: K, v: Statue[K]) {
    setDraft((d) => ({ ...d, statue: { ...d.statue, [k]: v } }));
  }
  return (
    <main className="island-admin">
      <header>
        <div>
          <a href="/">← 마을로 돌아가기</a>
          <h1>마을 관리</h1>
          <p>동상과 길드원의 칭호를 꾸며보세요.</p>
        </div>
        {authenticated && (
          <button
            disabled={busy}
            onClick={async () => {
              if (
                dirty &&
                !window.confirm("저장하지 않은 변경을 버리고 로그아웃할까요?")
              )
                return;
              await client?.auth.signOut({ scope: "local" });
              setMessage("로그아웃했습니다.");
            }}
          >
            로그아웃
          </button>
        )}
      </header>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="admin-success" role="status">
          {message}
        </p>
      )}
      {!authenticated ? (
        <section className="admin-login">
          <h2>관리자 로그인</h2>
          <p>기존 사이트에 등록된 모든 활성 계정으로 로그인할 수 있습니다.</p>
          <form onSubmit={signIn}>
            <label>
              아이디
              <input
                name="username"
                required
                autoComplete="username"
                disabled={busy}
              />
            </label>
            <label>
              비밀번호
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                disabled={busy}
              />
            </label>
            <button disabled={busy}>{busy ? "확인 중…" : "로그인"}</button>
          </form>
        </section>
      ) : !allowed ? (
        <section>
          <p>
            {busy
              ? "관리 권한을 확인하고 있어요."
              : "이 계정에서는 마을 설정을 변경할 수 없습니다."}
          </p>
          <button disabled={busy} onClick={() => void load()}>
            다시 확인
          </button>
        </section>
      ) : (
        <>
          <div className="admin-savebar">
            <span>
              {dirty ? "저장하지 않은 변경이 있습니다." : "최신 설정입니다."}
            </span>
            <button
              disabled={busy}
              onClick={() => {
                if (
                  !dirty ||
                  window.confirm(
                    "수정 중인 내용을 버리고 최신 설정을 불러올까요?",
                  )
                )
                  void load();
              }}
            >
              최신 설정 불러오기
            </button>
            <button
              className="primary"
              disabled={busy || !dirty || !draft.statue.label.trim()}
              onClick={() => void save()}
            >
              {busy ? "저장 중…" : "변경 저장"}
            </button>
          </div>
          <section>
            <div className="admin-section-heading">
              <h2>광장 동상</h2>
              <span>광장 중앙에 표시됩니다.</span>
            </div>
            <div className="admin-statue-grid">
              <div>
                <label>
                  동상 형태
                  <select
                    value={draft.statue.style}
                    onChange={(e) =>
                      statue("style", e.target.value as Statue["style"])
                    }
                  >
                    <option value="hero">검을 든 수호자</option>
                    <option value="trophy">우승 트로피</option>
                    <option value="star">빛나는 별</option>
                  </select>
                </label>
                <label>
                  재질
                  <select
                    value={draft.statue.material}
                    onChange={(e) =>
                      statue("material", e.target.value as Statue["material"])
                    }
                  >
                    <option value="gold">금빛</option>
                    <option value="bronze">청동</option>
                    <option value="stone">석상</option>
                  </select>
                </label>
              </div>
              <div>
                <label>
                  명판 문구
                  <input
                    value={draft.statue.label}
                    maxLength={30}
                    onChange={(e) => statue("label", e.target.value)}
                  />
                </label>
                <label>
                  기념할 길드원
                  <select
                    value={draft.statue.honoreeId ?? ""}
                    onChange={(e) =>
                      statue("honoreeId", e.target.value || null)
                    }
                  >
                    <option value="">연합 전체</option>
                    {members
                      .filter((m) => m.active)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} · {m.guild}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            </div>
            <div className={`admin-plaque ${draft.statue.material}`}>
              <span aria-hidden="true">
                {draft.statue.style === "hero"
                  ? "⚔"
                  : draft.statue.style === "trophy"
                    ? "🏆"
                    : "★"}
              </span>
              <strong>{draft.statue.label}</strong>
              <small>
                {members.find((m) => m.id === draft.statue.honoreeId)?.name ??
                  "지존연합"}
              </small>
            </div>
          </section>
          <section>
            <div className="admin-section-heading">
              <h2>이름 아래 칭호</h2>
              <span>최대 20자 · 비우면 제거됩니다.</span>
            </div>
            <label className="admin-search">
              길드원 검색
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="닉네임 또는 길드"
              />
            </label>
            <div className="admin-title-list">
              {members
                .filter(
                  (m) =>
                    m.active &&
                    `${m.name} ${m.guild}`
                      .toLocaleLowerCase()
                      .includes(search.trim().toLocaleLowerCase()),
                )
                .map((m) => {
                  const t = draft.titles[m.id] ?? {
                    text: "",
                    color: "gold" as const,
                  };
                  return (
                    <div className="admin-title-row" key={m.id}>
                      <div>
                        <strong>{m.name}</strong>
                        <small>{m.guild}</small>
                        {t.text && (
                          <span
                            className="admin-title-preview"
                            style={{ color: titleColors[t.color] }}
                          >
                            {t.text}
                          </span>
                        )}
                      </div>
                      <label>
                        <span className="sr-only">{m.name} 칭호</span>
                        <input
                          aria-label={`${m.name} 칭호`}
                          maxLength={20}
                          value={t.text}
                          placeholder="칭호 없음"
                          onChange={(e) => title(m.id, e.target.value, t.color)}
                        />
                      </label>
                      <label>
                        <span className="sr-only">{m.name} 칭호 색상</span>
                        <select
                          aria-label={`${m.name} 칭호 색상`}
                          value={t.color}
                          onChange={(e) =>
                            title(m.id, t.text, e.target.value as TitleColor)
                          }
                        >
                          {Object.entries({
                            gold: "금빛",
                            mint: "민트",
                            rose: "장미",
                            sky: "하늘",
                            violet: "보라",
                          }).map(([v, l]) => (
                            <option value={v} key={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  );
                })}
            </div>
          </section>
          <section>
            <div className="admin-section-heading">
              <h2>광산 작업</h2>
              <span>최대 4명 · 체크를 해제하면 마을 생활로 돌아갑니다.</span>
            </div>
            <p>
              지정한 길드원은 광석을 캐고 운반하며 세 가지 다짐을 번갈아
              외칩니다.
            </p>
            <div className="admin-prison-list">
              {members
                .filter((m) => m.active)
                .map((m) => (
                  <label key={m.id}>
                    <input
                      type="checkbox"
                      checked={draft.prisoners.includes(m.id)}
                      disabled={
                        !draft.prisoners.includes(m.id) &&
                        draft.prisoners.length >= 4
                      }
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          prisoners: e.target.checked
                            ? [...d.prisoners, m.id]
                            : d.prisoners.filter((id) => id !== m.id),
                        }))
                      }
                    />
                    <span>
                      {m.name}
                      <small>{m.guild}</small>
                    </span>
                  </label>
                ))}
            </div>
          </section>
          <p className="admin-footnote">
            마을의 순위는 연합 통합 기준입니다. 광산 작업 대상은 관리자가 직접
            선택하며 점수로 자동 배치하지 않습니다.
          </p>
        </>
      )}
    </main>
  );
}
