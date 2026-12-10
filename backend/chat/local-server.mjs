import { createRequire } from "node:module";
import { chatModel, replyToQuestion } from "./answers.mjs";
const requireBackend = createRequire(
  new URL("../package.json", import.meta.url),
);
const { Pool } = requireBackend("pg");
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const busy = new Set();

export function localChat(env, publicKey) {
  const pool = new Pool({
    connectionString: "postgres://postgres:postgres@127.0.0.1:54322/postgres",
    max: 4,
  });
  return {
    name: "local-guild-chat",
    apply: "serve",
    configureServer(server) {
      server.httpServer?.once("close", () => pool.end());
      server.middlewares.use("/api/guild-chat", async (req, res) => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Guild-Chat-Model", chatModel(env));
        function reply(status, data) {
          res.statusCode = status;
          res.end(JSON.stringify(data));
        }
        try {
          const authorization = req.headers.authorization;
          if (!authorization?.startsWith("Bearer "))
            return reply(401, { error: "로그인이 필요합니다." });
          const headers = { Authorization: authorization, apikey: publicKey };
          async function supabase(path, method = "GET") {
            const r = await fetch("http://127.0.0.1:54321/" + path, {
              method,
              headers,
              signal: AbortSignal.timeout(10000),
            });
            return r.ok ? r.json() : null;
          }
          const [user, account] = await Promise.all([
            supabase("auth/v1/user"),
            supabase("rest/v1/rpc/my_operator_account", "POST"),
          ]);
          if (!user?.id || !account || account.changeRequired)
            return reply(403, { error: "활성 운영진 로그인이 필요합니다." });
          const admin =
            account.username === "admin" && account.canReadLogins === true;
          const url = new URL(req.url, "http://localhost");
          if (req.method === "GET" && url.pathname === "/rooms") {
            if (!admin) return reply(403, { error: "admin 전용입니다." });
            const { rows } = await pool.query(
              "select t.owner,coalesce(o.nickname,o.username,t.owner::text) as nickname,o.username,max(t.created_at) as latest from public.guild_chat_turns t left join public.operators o on o.user_id=t.owner group by t.owner,o.nickname,o.username order by latest desc",
            );
            return reply(200, rows);
          }
          if (url.pathname !== "/")
            return reply(404, { error: "없는 경로입니다." });
          const owner = url.searchParams.get("owner") ?? user.id;
          if (
            !uuid.test(owner) ||
            (owner !== user.id && (!admin || req.method !== "GET"))
          )
            return reply(403, { error: "조회 권한이 없습니다." });
          if (req.method === "GET") {
            const { rows } = await pool.query(
              "select request_id,question,answer,created_at from public.guild_chat_turns where owner=$1 order by created_at,request_id",
              [owner],
            );
            return reply(200, rows);
          }
          if (req.method !== "POST")
            return reply(405, { error: "지원하지 않는 요청입니다." });
          let raw = "";
          for await (const part of req) {
            raw += part;
            if (Buffer.byteLength(raw) > 5000)
              return reply(413, { error: "질문이 너무 깁니다." });
          }
          let body;
          try {
            body = JSON.parse(raw);
          } catch {
            return reply(400, { error: "잘못된 요청입니다." });
          }
          const q = body?.question?.trim?.();
          if (
            typeof q !== "string" ||
            !q ||
            q.length > 500 ||
            !uuid.test(body.request_id)
          )
            return reply(400, { error: "질문은 1~500자로 입력하세요." });
          if (busy.has(owner))
            return reply(409, { error: "이전 답변을 작성 중입니다." });
          busy.add(owner);
          try {
            const prior = await pool.query(
              "select * from public.guild_chat_turns where owner=$1 and request_id=$2",
              [owner, body.request_id],
            );
            if (prior.rowCount) return reply(200, prior.rows[0]);
            const history = await pool.query(
              "select question,left(answer,1000) as answer from public.guild_chat_turns where owner=$1 order by created_at desc limit 3",
              [owner],
            );
            const result = await replyToQuestion(
              q,
              history.rows.reverse(),
              env,
              async () => {
                const state = await supabase("rest/v1/rpc/guild_state", "POST");
                if (!state) throw Error("길드 자료를 불러오지 못했습니다.");
                return state;
              },
            );
            const { rows } = await pool.query(
              "insert into public.guild_chat_turns(owner,request_id,question,answer) values($1,$2,$3,$4) returning request_id,question,answer,created_at",
              [owner, body.request_id, q, result],
            );
            return reply(200, rows[0]);
          } finally {
            busy.delete(owner);
          }
        } catch (error) {
          return reply(503, {
            error: error.message?.startsWith("OpenAI")
              ? error.message
              : "채팅 서버 연결을 확인해주세요. 질문은 다시 보낼 수 있어요.",
          });
        }
      });
    },
  };
}
