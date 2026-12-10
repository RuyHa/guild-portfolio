import { useState } from 'react';
import { sampleState } from './sample';
import GuildIslands from '../islands/GuildIslands';
import { defaultDecor } from '../islands/decor';
import './demo.css';
export default function DemoIsland(){
  const [state]=useState(()=>sampleState());
  return <><a className="demo-island-banner" href="/">← 운영실 · 샘플 마을 / 실제 기록 아님</a><GuildIslands state={state} decor={{...defaultDecor,prisoners:state.members.slice(2,4).map(m=>m.id),titles:{[state.members[0].id]:{text:'샘플 성장왕',color:'gold'}}}}/></>;
}
