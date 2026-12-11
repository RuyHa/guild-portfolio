import { sampleState } from './sample.ts';
import { amount, metrics, type Command, type State } from '../lib/domain.ts';
import type { ChatRequest, Turn } from '../lib/chatTypes.ts';

export type DemoRuntime = {
  state: State;
  account: {username: string; nickname: string; changeRequired: boolean; canReadLogins: boolean};
  submit: (command: Command) => Promise<State>;
  chatRequest: ChatRequest;
};

export function sampleAnswer(state: State, question: string): string {
  const rows = state.observations.filter(o => o.weekId === state.weeks[0].id && !o.invalid && state.members.some(m => m.id === o.memberId && m.active));
  const prefix = '샘플 계산 결과 · 최근 완료 주\n\n';
  if (question.includes('미참여')) {
    const absent = rows.filter(o => o.status === 'absent');
    return prefix + (absent.length ? absent.map(o => `- ${state.members.find(m => m.id === o.memberId)!.name}: ${metrics[o.metric]} 미참여`).join('\n') : '확인된 미참여 기록이 없습니다.') + '\n\n미확인 기록은 미참여로 세지 않습니다. AI 응답이 아닌 가상 데이터 계산입니다.';
  }
  if (question.includes('요약')) return prefix + `- 활동 길드원: ${state.members.filter(m => m.active).length}명\n- 미참여 기록: ${new Set(rows.filter(o => o.status === 'absent').map(o => o.memberId)).size}명\n- 조회 기간: 최근 완료 1주\n\nAI 응답이 아닌 가상 데이터 계산입니다.`;
  const metric = question.includes('전투력') ? 'power' : question.includes('대항') ? 'war' : question.includes('토벌') ? 'raid' : undefined;
  if (!metric) return '샘플 모드에서는 지난주 요약·미참여·전투력/토벌/대항 최고 기록을 계산할 수 있습니다. 자유 대화는 자신의 DB와 OpenAI를 연결한 모드에서 사용할 수 있습니다.';
  const sorted = rows.filter(o => o.metric === metric && o.status === 'participated' && o.value !== null)
    .sort((a,b) => BigInt(a.value!) > BigInt(b.value!) ? -1 : BigInt(a.value!) < BigInt(b.value!) ? 1 : 0);
  const first = sorted[0];
  return first ? prefix + `**${metrics[metric]} 최고 기록**은 **${state.members.find(m => m.id === first.memberId)!.name}**, **${amount(first.value)}**입니다.\n\nAI 응답이 아닌 가상 데이터 계산입니다.` : '비교할 샘플 기록이 없습니다.';
}

export function createDemoRuntime(now = Date.now()): DemoRuntime {
  let state = sampleState(now);
  state.audit = [{id:'sample-import',kind:'weekly_image_import',actor:'샘플 관리자',at:state.weeks[0].start,detail:'가상 주간 자료를 생성했습니다. 실제 이미지·사용자 기록은 포함되지 않습니다.'}];
  const turns: Turn[] = [];
  const otherTurns: Turn[] = [{request_id:'sample-other-turn',question:'지난주 길드 요약',answer:sampleAnswer(state,'지난주 길드 요약'),created_at:new Date(now).toISOString()}];
  const snapshot = () => structuredClone(state);
  return {
    state: snapshot(),
    account:{username:'admin',nickname:'샘플 관리자',changeRequired:false,canReadLogins:true},
    async submit(command) {
      const p = command.payload;
      if (command.kind === 'calendar') {
        if (p.version !== state.calendar?.version) throw Error('최신 샘플 일정을 다시 확인하세요.');
        state = {...state,calendar:{...(p as State['calendar'])!,version:Number(p.version)+1}};
      } else if (command.kind === 'blacklist_delete') {
        const row = state.blacklist.find(b => b.id === p.id);
        if (!row || row.active) throw Error('해제한 샘플 기록만 삭제할 수 있습니다.');
        state = {...state,blacklist:state.blacklist.filter(b => b.id !== p.id)};
      } else if (command.kind === 'blacklist') {
        if (p.id) {
          if (!state.blacklist.some(b => b.id === p.id)) throw Error('샘플 기록을 찾지 못했습니다.');
          state = {...state,blacklist:state.blacklist.map(b => b.id === p.id ? {...b,...p} : b)};
        } else {
          const name = String(p.name ?? '').trim();
          if (!name || state.blacklist.some(b => b.name === name)) throw Error('닉네임을 확인하세요.');
          state = {...state,blacklist:[...state.blacklist,{id:crypto.randomUUID(),name,reason:String(p.reason ?? ''),date:new Date().toISOString().slice(0,10),category:'기타',source:'샘플 입력',active:true}]};
        }
      } else throw Error('샘플 모드에서 지원하지 않는 작업입니다.');
      state.audit = [{id:command.requestId,kind:command.kind,actor:'샘플 관리자',at:new Date().toISOString(),detail:JSON.stringify(p,null,2)},...state.audit];
      return snapshot();
    },
    async chatRequest<T>(path: string, body?: object): Promise<T> {
      if (path === '/rooms') return [{owner:'sample-admin',nickname:'샘플 관리자',username:'admin'},{owner:'sample-operator',nickname:'샘플 운영진',username:'sample-operator'}] as T;
      if (!body) {
        const owner = new URL(path,'https://sample.invalid').searchParams.get('owner');
        if (owner !== 'sample-admin' && owner !== 'sample-operator') throw Error('없는 샘플 대화입니다.');
        return structuredClone(owner === 'sample-admin' ? turns : otherTurns) as T;
      }
      const {request_id,question} = body as {request_id:string; question:string};
      if (!request_id || !question?.trim()) throw Error('샘플 질문을 입력하세요.');
      const existing = turns.find(t => t.request_id === request_id);
      if (existing) return structuredClone(existing) as T;
      const turn = {request_id,question,answer:sampleAnswer(state,question),created_at:new Date().toISOString()};
      turns.push(turn);
      return structuredClone(turn) as T;
    },
  };
}
