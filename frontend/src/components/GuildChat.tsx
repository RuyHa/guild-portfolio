import type { Turn, Room, ChatRequest } from "../lib/chatTypes";
import { useEffect, useRef, useState } from "react";
import { client } from "../lib/api";
import NavigationIcon from "./NavigationIcon";

function emphasized(text: string) {
  return text.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) =>
    /^\*\*[^*\n]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}

function ChatAnswer({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  let block: (typeof blocks)[number] | undefined;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) {
      block = undefined;
      continue;
    }
    const bullet = /^\s*[-*]\s+/.exec(line);
    if (!block || block.list !== Boolean(bullet)) {
      block = { list: Boolean(bullet), lines: [] };
      blocks.push(block);
    }
    block.lines.push(line.slice(bullet?.[0].length ?? 0));
  }
  return <div className="chat-answer">{blocks.map(({ list, lines }, i) =>
    list ? <ul key={i}>{lines.map((line, j) => <li key={j}>{emphasized(line)}</li>)}</ul>
      : <p key={i}>{emphasized(lines.join("\n"))}</p>
  )}</div>;
}


async function chatRequest<T>(path: string, body?: object): Promise<T> {
  const token = (await client!.auth.getSession()).data.session?.access_token;
  if (!token) throw Error("다시 로그인해주세요.");
  const endpoint = __LOCAL_GUILD_CHAT__ ? "/api/guild-chat" : import.meta.env.VITE_SUPABASE_URL + "/functions/v1/guild-chat";
  const request = () =>
    fetch(endpoint + path, {
      method: body ? "POST" : "GET",
      headers: {
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  let response: Response;
  try {
    response = await request();
  } catch {
    // POST retries reuse the request_id so a saved turn is returned only once.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      response = await request();
    } catch {
      throw Error(
        `채팅 서버가 응답하지 않아요. 잠시 후 다시 시도해주세요.`,
      );
    }
  }
  const data = await response.json();
  if (!response.ok) throw Error(data.error ?? "채팅을 불러오지 못했습니다.");
  return data;
}

export default function GuildChat({
  userId,
  admin,
  request = chatRequest,
  demo = false,
}: {
  userId: string;
  admin: boolean;
  request?: ChatRequest;
  demo?: boolean;
}) {
  const [owner, setOwner] = useState(userId);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sendingQuestion, setSendingQuestion] = useState<string | null>(null);
  const sending = sendingQuestion !== null;
  const [error, setError] = useState("");
  const pending = useRef<{ request_id: string; question: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const shell = log.current?.closest<HTMLElement>(".shell");
    const viewport = window.visualViewport;
    if (!shell || !viewport) return;
    const mobile = window.matchMedia("(max-width: 720px)");
    let restingHeight = viewport.height;
    let lastWidth = viewport.width;
    let keyboardHeight = 0;
    let scrollFrame = 0;
    const update = () => {
      const focused = document.activeElement === composer.current && composer.current !== null;
      if (!focused || Math.abs(lastWidth - viewport.width) > 50) {
        restingHeight = viewport.height;
      }
      lastWidth = viewport.width;
      const obscured = Math.max(restingHeight, window.innerHeight) - viewport.height;
      const open = mobile.matches && focused && viewport.scale === 1 && obscured > 100;
      shell.toggleAttribute("data-chat-keyboard", open);
      if (open) {
        shell.style.setProperty("--chat-visible-height", viewport.height + "px");
        shell.style.setProperty("--chat-visible-top", viewport.offsetTop + "px");
        if (keyboardHeight !== viewport.height) {
          keyboardHeight = viewport.height;
          cancelAnimationFrame(scrollFrame);
          scrollFrame = requestAnimationFrame(() => {
            if (log.current) log.current.scrollTop = log.current.scrollHeight;
          });
        }
      } else {
        keyboardHeight = 0;
        cancelAnimationFrame(scrollFrame);
        shell.style.removeProperty("--chat-visible-height");
        shell.style.removeProperty("--chat-visible-top");
      }
    };
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    update();
    return () => {
      cancelAnimationFrame(scrollFrame);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      shell.removeAttribute("data-chat-keyboard");
      shell.style.removeProperty("--chat-visible-height");
      shell.style.removeProperty("--chat-visible-top");
    };
  }, []);
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const [messages, list] = await Promise.all([
          request<Turn[]>("/?owner=" + owner),
          admin ? request<Room[]>("/rooms") : Promise.resolve([]),
        ]);
        if (alive) {
          setTurns(messages);
          setRooms(list);
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => {
      alive = false;
    };
  }, [owner, admin, request]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, sending]);
  async function send(question: string) {
    if (sending || loading || !question.trim() || owner !== userId) return;
    setSendingQuestion(question);
    setError("");
    setInput("");
    if (pending.current?.question !== question)
      pending.current = { question, request_id: crypto.randomUUID() };
    try {
      const turn = await request<Turn>("/", pending.current);
      setTurns((prev) => [
        ...prev.filter((row) => row.request_id !== turn.request_id),
        turn,
      ]);
      pending.current = null;
    } catch (e) {
      setInput((draft) => draft || question);
      setError((e as Error).message);
    } finally {
      setSendingQuestion(null);
    }
  }
  return (
    <section className="guild-chat" aria-label="길드 챗봇 대화">
      {admin && (
        <label className="chat-room">
          대화 선택
          <select
            value={owner}
            disabled={sending}
            onChange={(e) => {
              setTurns([]);
              setError("");
              setLoading(true);
              setOwner(e.target.value);
            }}
          >
            <option value={userId}>내 대화</option>
            {rooms
              .filter((r) => r.owner !== userId)
              .map((r) => (
                <option key={r.owner} value={r.owner}>
                  {r.nickname} · {r.username}
                </option>
              ))}
          </select>
        </label>
      )}
      <div className="chat-log" role="log" aria-label="대화 기록" ref={log}>
        {loading ? (
          <p>대화를 불러오는 중…</p>
        ) : (
          !turns.length &&
          !sending && (
            <div className="chat-empty">
              <NavigationIcon title="길드 챗봇" />
              <strong>
                {owner === userId
                  ? "어떤 길드 기록을 살펴볼까요?"
                  : "아직 대화가 없어요."}
              </strong>
            </div>
          )
        )}
        {turns.map((t) => (
          <article key={t.request_id}>
            <p className="chat-question">{t.question}</p>
            <ChatAnswer text={t.answer} />
          </article>
        ))}
        {sending && (
          <>
            <p className="chat-question">{sendingQuestion}</p>
            <p className="chat-pending">답변 작성 중…</p>
          </>
        )}
      </div>
      {error && (
        <p className="chat-error" role="alert">
          {error}
        </p>
      )}
      {owner === userId ? (
        <div className="chat-footer">
          {demo && <p className="chat-demo-note">샘플 계산 체험 · 외부 AI 호출 없음</p>}
          <div className="chat-prompts">
            {["지난주 길드 요약", "지난주 미참여 조회"].map((q) => (
              <button
                key={q}
                disabled={loading || sending}
                onClick={() => void send(q)}
              >
                {q}
              </button>
            ))}
          </div>
          <form
            className="chat-compose"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input.trim());
            }}
          >
            <textarea
              ref={composer}
              aria-label="길드 운영 질문"
              rows={2}
              value={input}
              maxLength={500}
              onKeyDown={(e) => {
                if (
                  e.key !== "Enter" ||
                  e.shiftKey ||
                  e.nativeEvent.isComposing ||
                  e.nativeEvent.keyCode === 229
                )
                  return;
                e.preventDefault();
                if (!e.repeat && !sending && !loading && input.trim())
                  e.currentTarget.form?.requestSubmit();
              }}
              onChange={(e) => setInput(e.target.value)}
              placeholder="길드 운영에 대해 물어보세요"
            />
            <button
              className="primary"
              disabled={sending || loading || !input.trim()}
            >
              보내기
            </button>
          </form>
        </div>
      ) : (
        <small>이 운영진의 대화는 읽기 전용이에요.</small>
      )}
    </section>
  );
}
