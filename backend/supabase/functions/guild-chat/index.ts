import { replyToQuestion } from "../../../chat/answers.mjs";

const get = (key: string) => Deno.env.get(key) ?? "";
const base = get("SUPABASE_URL");
const anon = get("SUPABASE_ANON_KEY");
const service = get("SUPABASE_SERVICE_ROLE_KEY");
const modelEnv = {
  OPENAI_API_KEY: get("GUILD_CHAT_OPENAI_API_KEY"),
  OPENAI_CHAT_MODEL: get("GUILD_CHAT_MODEL"),
  OPENAI_SHARE_GUILD_EVIDENCE: "true",
};
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fields = "request_id,question,answer,created_at";
const headers = {
  "access-control-allow-origin": get("APP_ORIGIN") || "http://localhost:5173",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type",
  "cache-control": "no-store",
};
const reply = (data: unknown, status = 200) => Response.json(data, { headers, status });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers, status: 204 });
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply({ error: "로그인이 필요합니다." }, 401);
  async function api(path: string, options: RequestInit = {}, privileged = false) {
    return fetch(base + "/" + path, { ...options, headers: {
      apikey: privileged ? service : anon,
      Authorization: privileged ? "Bearer " + service : authorization!,
      "Content-Type": "application/json", ...options.headers,
    } });
  }
  async function json(path: string, options: RequestInit = {}, privileged = false) {
    const res = await api(path, options, privileged);
    if (!res.ok) throw Error("DB 요청 실패");
    return res.json();
  }
  try {
    const auth = await api("auth/v1/user");
    if (!auth.ok) return reply({ error: "다시 로그인해주세요." }, 401);
    const { id } = await auth.json();
    const post = { method: "POST" };
    const account = await json("rest/v1/rpc/my_operator_account", post);
    if (!account?.username || account.changeRequired) return reply({ error: "활성 운영진 로그인이 필요합니다." }, 403);
    const admin = account.username === "admin" && account.canReadLogins === true;
    const url = new URL(req.url);
    const route = url.pathname.replace(/\/+$/, "").split("/").pop();
    if (route === "rooms" && req.method === "GET")
      return admin ? reply(await json("rest/v1/rpc/guild_chat_rooms", post)) : reply({ error: "admin 전용입니다." }, 403);
    if (route !== "guild-chat") return reply({ error: "없는 경로입니다." }, 404);
    const owner = url.searchParams.get("owner") ?? id;
    if (!uuid.test(owner) || (owner !== id && (!admin || req.method !== "GET")))
      return reply({ error: "조회 권한이 없습니다." }, 403);
    const turns = "rest/v1/guild_chat_turns";
    const history = turns + "?owner=eq." + owner;
    if (req.method === "GET") {
      const rows = [];
      for (let offset = 0; ; offset += 500) {
        const page = await json(history + "&select=" + fields + "&order=created_at.asc,request_id.asc&limit=500&offset=" + offset);
        rows.push(...page);
        if (page.length < 500) return reply(rows);
      }
    }
    if (req.method !== "POST") return reply({ error: "지원하지 않는 요청입니다." }, 405);
    const body = await req.json().catch(() => null);
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    if (!question || question.length > 500 || !uuid.test(body?.request_id ?? "")) return reply({ error: "잘못된 질문입니다." }, 400);
    const requestId = body.request_id;
    const lease = crypto.randomUUID();
    const prior = async () => (await json(history + "&select=" + fields + "&request_id=eq." + requestId))[0];
    const saved = await prior();
    if (saved) return reply(saved);
    const claimed = await json("rest/v1/rpc/claim_guild_chat", { ...post, body: JSON.stringify({ p_owner: id, p_lease: lease }) }, true);
    if (!claimed) return reply({ error: "이전 답변을 작성 중입니다." }, 409);
    try {
      const existing = await prior();
      if (existing) return reply(existing);
      const recent = await json(history + "&select=question,answer&order=created_at.desc&limit=3");
      const answer = await replyToQuestion(question, recent.reverse(), modelEnv, () => json("rest/v1/rpc/guild_state", post));
      const [row] = await json(turns + "?select=" + fields, { ...post, headers: { Prefer: "return=representation" },
        body: JSON.stringify({ owner: id, request_id: requestId, question, answer }) }, true);
      return reply(row);
    } finally {
      await api("rest/v1/guild_chat_leases?owner=eq." + id + "&lease=eq." + lease, { method: "DELETE" }, true);
    }
  } catch {
    return reply({ error: "대화 처리에 실패했습니다. 잠시 후 다시 시도해주세요." }, 503);
  }
});
