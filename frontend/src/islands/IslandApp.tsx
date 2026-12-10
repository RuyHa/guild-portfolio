import { useEffect, useState } from "react";
import type { State } from "../lib/domain";
import { defaultDecor, type IslandDecor } from "./decor";
import GuildIslands from "./GuildIslands";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export default function IslandApp() {
  const [decor, setDecor] = useState<IslandDecor>(defaultDecor);
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      setBusy(true);
      setError("");
      try {
        if (!url || !key) throw Error("마을 데이터 연결 설정이 필요합니다.");
        // Always use the public projection, even if an operator has a saved session.
        // No authentication token, session storage, or privileged client is used here.
        const response = await fetch(`${url}/rest/v1/rpc/island_public_state`, {
          method: "POST",
          headers: { apikey: key, "Content-Type": "application/json" },
          body: "{}",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok)
          throw Error(
            "마을 소식을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
          );
        const data = (await response.json()) as State;
        if (!Array.isArray(data.members) || !Array.isArray(data.observations))
          throw Error("마을 데이터 형식을 확인할 수 없습니다.");
        if (!controller.signal.aborted) {
          setState(data);
        }
      } catch (e) {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error ? e.message : "마을 소식을 불러오지 못했습니다.",
          );
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void read();
    return () => controller.abort();
  }, [revision]);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function readDecor() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const response = await fetch(`${url}/rest/v1/rpc/island_decor`, {
          method: "POST",
          headers: { apikey: key, "Content-Type": "application/json" },
          body: "{}",
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.ok) {
          const value = await response.json();
          if (!controller.signal.aborted) setDecor(value);
        }
      } catch {
        /* Keep the last public presentation on a transient network error. */
      } finally {
        pending = false;
      }
    }
    void readDecor();
    const timer = setInterval(() => void readDecor(), 30000);
    const visible = () => {
      if (!document.hidden) void readDecor();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [revision]);
  if (state)
    return (
      <>
        {error && (
          <p className="island-refresh-error" role="alert">
            {error}
          </p>
        )}
        <GuildIslands state={state} decor={decor} />
      </>
    );
  return (
    <div className="atlas atlas-login">
      <section className="atlas-login-panel">
        <p className="atlas-eyebrow">JIJON ALLIANCE</p>
        <h1>우리들의 섬</h1>
        {busy ? (
          <p role="status">마을 소식을 불러오고 있어요…</p>
        ) : (
          <>
            <p className="atlas-error" role="alert">
              {error}
            </p>
            <button onClick={() => setRevision((n) => n + 1)}>
              다시 불러오기
            </button>
          </>
        )}
      </section>
    </div>
  );
}
