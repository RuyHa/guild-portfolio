import { useEffect, useState, type FormEvent } from 'react';
import { client } from '../lib/api';
import { validPassword } from '../lib/password';

export type Account = { username: string; nickname: string; changeRequired: boolean; canReadLogins: boolean };

export function PasswordForm({ required, onChanged, demo = false }: { required: boolean; onChanged: () => void; demo?: boolean }) {
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (demo) return;
    const form=event.currentTarget, fields=new FormData(form);
    const password=String(fields.get('password'));
    if(!validPassword(password)) { setMessage('공백 없이 6자 이상 입력해 주세요.'); return; }
    if(password!==fields.get('repeat')) { setMessage('두 비밀번호가 다릅니다.'); return; }
    if(!client) return;
    setBusy(true);
    try {
      const {error}=await client.auth.updateUser({password});
      if(error) throw error;
      form.reset();
      setMessage('비밀번호를 변경했습니다.');
      onChanged();
    } catch(error) { setMessage(error instanceof Error?error.message:'비밀번호 변경에 실패했습니다.'); }
    finally { setBusy(false); }
  }
  return <section className="panel account-panel"><h2>비밀번호 변경</h2>
    {required && <p>첫 로그인입니다. 사용할 비밀번호를 설정해 주세요.</p>}
    {demo && <p>샘플 계정입니다. 비밀번호 변경은 자신의 DB를 연결한 모드에서 사용할 수 있습니다.</p>}
    <form onSubmit={submit}><fieldset disabled={demo}><label>새 비밀번호 (공백 없이 6자 이상)<input name="password" type="password" minLength={6} required autoComplete="new-password"/></label>
    <label>새 비밀번호 확인<input name="repeat" type="password" required autoComplete="new-password"/></label>
    <button className="primary" disabled={busy}>비밀번호 변경</button></fieldset></form>
    {message && <p role="status">{message}</p>}</section>;
}

type Entry={event_kind:string;username:string;nickname:string;signed_in_at:string;user_agent:string|null};
function device(agent:string|null) {
  if(!agent) return '기기 정보 없음';
  const os=[[/iPhone/,'iPhone'],[/iPad/,'iPad'],[/Android/,'Android'],[/Windows/,'Windows'],[/Macintosh|Mac OS/,'Mac'],[/Linux/,'Linux']] as const;
  const browsers=[[/Edg/i,'Edge'],[/SamsungBrowser/,'삼성 인터넷'],[/Firefox|FxiOS/,'Firefox'],[/Chrome|CriOS/,'Chrome'],[/Safari/,'Safari']] as const;
  const label=[os.find(([pattern])=>pattern.test(agent))?.[1],browsers.find(([pattern])=>pattern.test(agent))?.[1]].filter(Boolean).join(' · ');
  return label || '기기 식별 불가';
}
type Activity = {id:string;kind:string;at:string;agent:string|null};
type UserActivity = {username:string;nickname:string;events:Activity[]};
const koreanTime = (at:string) => new Date(at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"});

function LastAccessByUser({demo = false}: {demo?: boolean}) {
  const [users,setUsers] = useState<UserActivity[] | null>(() => demo ? [{username:"sample-admin",nickname:"샘플 관리자",events:[{id:"sample-visit",kind:"샘플 접속",at:new Date().toISOString(),agent:"Sample Chrome"}]}] : null);
  const [error,setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!demo && client) void client.rpc("operator_activity_by_user").then(({data,error}) => {
      if (active) { setUsers(data ?? []); setError(error?.message ?? ""); }
    });
    return () => { active = false; };
  }, [demo]);
  return <section className="panel"><h2>사용자별 마지막 접속</h2>
    {error ? <p role="alert">{error}</p> : users === null ? <p>불러오는 중…</p> :
      users.map(user => {
        const latest = user.events[0];
        const name = user.nickname + " (" + user.username + ")";
        if (!latest) return <p key={user.username}><strong>{name}</strong> · 접속 기록 없음</p>;
        return <details className="audit" key={user.username}>
          <summary><strong>{name}</strong><span>{koreanTime(latest.at)} · {device(latest.agent)}</span></summary>
          <ol>{user.events.map(event => <li key={event.kind + event.id}>
            <time dateTime={event.at}>{koreanTime(event.at)}</time> · {event.kind} · {device(event.agent)}
          </li>)}</ol>
        </details>;
      })}
  </section>;
}

export function LoginHistory({demo = false}: {demo?: boolean}) {
  const [offset,setOffset]=useState(0), [rows,setRows]=useState<Entry[]|null>(() => demo ? [{event_kind:"샘플 접속",username:"sample-admin",nickname:"샘플 관리자",signed_in_at:new Date().toISOString(),user_agent:"Sample Chrome"}] : null),[error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    if(!demo && client) void client.rpc('operator_access_history',{page_offset:offset}).then(({data,error})=>{
      if(active){setError(error?.message??'');setRows(error?[]:data);}
    });
    return ()=>{active=false;};
  },[offset,demo]);
  function go(next:number){setRows(null);setError('');setOffset(next);}
  return <><LastAccessByUser demo={demo}/><section className="panel"><h2>전체 접속 기록</h2>
    {error?<p role="alert">{error}</p>:rows===null?<p>불러오는 중…</p>:rows.length===0?<p>표시할 기록이 없습니다.</p>:
    <div className="table-scroll"><table><thead><tr><th>운영진</th><th>구분</th><th>시간 (한국)</th><th>기기 · 브라우저</th></tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}><td>{r.nickname} ({r.username})</td><td>{r.event_kind}</td><td>{new Date(r.signed_in_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</td><td title={r.user_agent??undefined}>{device(r.user_agent)}</td></tr>)}</tbody></table></div>}
    {offset>0 && <button onClick={()=>go(offset-50)}>이전</button>}
    {rows?.length===50 && <button onClick={()=>go(offset+50)}>다음</button>}</section></>;
}
