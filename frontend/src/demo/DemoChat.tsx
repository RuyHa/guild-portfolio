import { useState, type FormEvent, type KeyboardEvent } from 'react';
import type { State } from '../lib/domain';
import { amount } from '../lib/domain';

export default function DemoChat({state}: {state:State}) {
  const [input,setInput] = useState('');
  const [turns,setTurns] = useState<{question:string;answer:string}[]>([]);
  function send(e?:FormEvent) {
    e?.preventDefault();
    const question=input.trim(); if(!question)return;
    setInput('');
    const metric=question.includes('전투력')?'power':question.includes('대항')?'war':'raid';
    const rows=state.observations.filter(o=>o.weekId===state.weeks[0].id&&o.metric===metric&&o.status==='participated'&&o.value&&state.members.some(m=>m.id===o.memberId&&m.active));
    rows.sort((a,b)=>BigInt(a.value!)>BigInt(b.value!)?-1:BigInt(a.value!)<BigInt(b.value!)?1:0);
    const first=rows[0],member=state.members.find(m=>m.id===first?.memberId);
    const answer=first&&member?`샘플 조회 예시: 최근 완료 주의 ${metric==='power'?'전투력':metric==='war'?'대항전':'토벌전'} 최고 기록은 ${member.name}, ${amount(first.value)}입니다. 이 답변은 샘플을 코드로 계산한 결과이며 AI 응답이 아닙니다.`:'비교할 샘플 기록이 없습니다.';
    setTurns(t=>[...t,{question,answer}]);
  }
  function key(e:KeyboardEvent<HTMLTextAreaElement>){
    if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();send();}
  }
  return <section className="demo-chat" aria-label="샘플 채팅">
    <p className="notice">샘플 체험 · 외부 AI 호출 없음. 전투력·토벌·대항 중 하나의 최고 기록을 확인해 보세요. 실제 자유 대화는 별도 Supabase와 OpenAI 설정이 필요합니다.</p>
    <div aria-live="polite">{turns.map((t,i)=><article key={i}><p><strong>질문</strong> {t.question}</p><p>{t.answer}</p></article>)}</div>
    <form onSubmit={send}><label htmlFor="demo-question">샘플 기록 질문</label><textarea id="demo-question" value={input} onChange={e=>setInput(e.target.value)} onKeyDown={key} placeholder="전투력이 가장 높은 사람은?"/><button disabled={!input.trim()}>보내기</button></form>
  </section>;
}
