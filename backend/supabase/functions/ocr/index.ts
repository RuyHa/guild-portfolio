// Compatibility response for old browser tabs. OCR and paid API calls were removed.
const headers = {
 "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") || "http://127.0.0.1:5173",
 "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
 "Content-Type": "application/json",
};
Deno.serve((req: Request) => req.method === "OPTIONS"
 ? new Response("ok", {headers})
 : new Response(JSON.stringify({error:"이미지 등록 기능이 종료되었습니다. 수동 입력을 이용하세요.",code:"OCR_REMOVED"}), {status:410,headers}));
