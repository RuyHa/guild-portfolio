import { createClient } from "@supabase/supabase-js";
import type { Command, State } from "./domain";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = import.meta.env.VITE_APP_MODE === "remote" && url && key ? createClient(url, key) : null;
export async function loadRemote(): Promise<State> {
  if (!client) throw Error("Supabase 연결 설정이 필요합니다.");
  const ensured = await client.rpc("ensure_completed_weeks");
  if (ensured.error) throw ensured.error;
  const { data, error } = await client.rpc("guild_state");
  if (error) throw error;
  const calendar = await client.rpc("guild_calendar_state");
  if(calendar.error) throw Error("일정 DB 연결을 확인하세요. 최신 DB 마이그레이션이 필요합니다.");
  return {...data, calendar:calendar.data??undefined, observations: data.observations.filter((o: {metric:string}) => o.metric !== "contribution")};
}
export async function mutateRemote(command: Command) {
  if (!client) throw Error("연결되지 않았습니다.");
  const { error } = command.kind === "calendar"
    ? await client.rpc("save_guild_calendar", {payload:command.payload,expected_version:command.payload.version})
    : await client.rpc("guild_command", { command });
  if (error) throw error;
  return loadRemote();
}
export async function login(username: string, password: string) {
  if (!client) throw Error("Supabase 설정이 필요합니다.");
  if (!/^[a-z0-9_.-]{3,40}$/.test(username))
    throw Error("발급받은 영문 아이디를 입력하세요.");
  const { error } = await client.auth.signInWithPassword({
    email: `${username}@guild.invalid`,
    password,
  });
  if (error) throw Error("아이디 또는 비밀번호를 확인하세요.");
}
