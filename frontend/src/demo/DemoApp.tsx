import { useState } from 'react';
import { sampleState } from './sample';
import DemoChat from './DemoChat';
import { Statistics } from '../components/Operations';
import { MemberNotesProvider } from '../components/MemberNotes';
import TransferHistory from '../components/TransferHistory';
import BlacklistPanel from '../components/Blacklist';
import ContentCalendar from '../components/ContentCalendar';
import ThemeControl from '../components/ThemeControl';
import { useThemePreference } from '../useThemePreference';
import { completedRange } from '../lib/completedWeeks';
import type { State } from '../lib/domain';
import '../App.css';
import './demo.css';

const pages=['길드원 평가','길드원 관리','길드 챗봇','길컨 일정표','설정'];
export default function DemoApp(){
  const [now]=useState(Date.now);
  const [state,setState]=useState(()=>sampleState(now));
  const [page,setPage]=useState(pages[0]);
  const [weeks,setWeeks]=useState(2);
  const [single,setSingle]=useState(false);
  const [view,setView]=useState('이동 이력');
  const theme=useThemePreference();
  async function submit(kind:string,p:Record<string,unknown>){
    setState(s=>{
      if(kind==='calendar')return {...s,calendar:p as State['calendar']};
      if(kind==='blacklist_delete')return {...s,blacklist:s.blacklist.filter(b=>b.id!==p.id)};
      if(kind==='blacklist')return {...s,blacklist:p.id?s.blacklist.map(b=>b.id===p.id?{...b,...p}:b):[...s.blacklist,{id:crypto.randomUUID(),name:String(p.name),reason:String(p.reason??''),date:new Date().toISOString(),active:true}]};
      return s;
    });
  }
  return <div className="shell demo-shell">
    <aside className="sidebar"><div className="brand">길드 운영실 · Portfolio</div><nav aria-label="운영 메뉴">{pages.map(p=><button key={p} aria-current={p===page?'page':undefined} onClick={()=>setPage(p)}>{p}</button>)}</nav><a href="/island-site/index.html">길드섬 체험 ↗</a></aside>
    <nav className="mobile-tabbar" aria-label="모바일 운영 메뉴">{pages.map(p=><button key={p} aria-current={p===page?'page':undefined} onClick={()=>setPage(p)}>{p.replace('길드원 ','').replace('길드 ','')}</button>)}</nav>
    <main className="content"><header><h1>{page}</h1><ThemeControl {...theme}/></header>
      <p className="notice">가상 데이터 체험 · DB·API 키 불필요 · 변경은 메모리에만 저장되며 새로고침하면 초기화됩니다. <a href="/island-site/index.html">길드섬 열기</a></p>
      {page==='길드원 평가'&&<><label className="demo-period">조회 기간<select value={`${single?'week':'avg'}-${weeks}`} onChange={e=>{const [mode,n]=e.target.value.split('-');setSingle(mode==='week');setWeeks(Number(n));}}><optgroup label="기간 평균">{[2,3,4].map(n=><option key={n} value={`avg-${n}`}>최근 {n}주 평균</option>)}</optgroup><optgroup label="개별 주차">{[1,2,3,4].map(n=><option key={n} value={`week-${n}`}>{n}주 전</option>)}</optgroup></select></label><MemberNotesProvider demo><Statistics state={state} range={completedRange(weeks,now,single)} week={single?state.weeks[weeks-1]:undefined}/></MemberNotesProvider></>}
      {page==='길드원 관리'&&<><div className="toolbar">{['이동 이력','블랙리스트'].map(v=><button key={v} onClick={()=>setView(v)} aria-pressed={view===v}>{v}</button>)}</div>{view==='이동 이력'?<TransferHistory state={state}/>:<BlacklistPanel state={state} submit={submit} busy={false} canDelete/>}</>}
      {page==='길드 챗봇'&&<DemoChat state={state}/>}
      {page==='길컨 일정표'&&<ContentCalendar admin data={state.calendar} submit={submit} busy={false}/>}
      {page==='설정'&&<section><h2>공개 포트폴리오</h2><p>실제 사용자·채팅·운영 기록이 포함되지 않은 합성 데이터입니다. 실제 로그인과 서버 저장은 README의 연결 모드 안내를 따르세요.</p><button onClick={()=>{setState(sampleState());setPage(pages[0]);}}>샘플 초기화</button></section>}
    </main>
  </div>;
}
