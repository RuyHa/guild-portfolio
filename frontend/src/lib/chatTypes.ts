export type Turn = {request_id: string; question: string; answer: string; created_at: string};
export type Room = {owner: string; nickname: string; username: string};
export type ChatRequest = <T>(path: string, body?: object) => Promise<T>;
