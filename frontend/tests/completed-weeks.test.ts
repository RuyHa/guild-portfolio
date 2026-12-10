import {commandV2} from "./support/commandV2.ts";
import test from 'node:test';
import assert from 'node:assert/strict';
import {completedWeeks,completedRange,withCompletedWeeks,weeklyRecordState,canRegisterCompleted} from '../src/lib/completedWeeks.ts';
import {rangeStats} from '../src/lib/periods.ts';
import type {State} from '../src/lib/domain.ts';
const now=Date.parse('2026-11-16T00:00:00+09:00');
test('KST Monday boundary, complete weeks and no fallback for missing data',()=>{
 assert.deepEqual(completedRange(2,now),{from:'2026-11-02',to:'2026-11-15'});
 assert.deepEqual(completedRange(1,now-1),{from:'2026-11-02',to:'2026-11-08'});
 assert.deepEqual(completedRange(4,now),{from:'2026-10-19',to:'2026-11-15'});
 const s:State={members:[],weeks:[],observations:[],audit:[],blacklist:[]};
 assert.equal(withCompletedWeeks(s,now).weeks.length,4);
 assert.deepEqual(withCompletedWeeks(withCompletedWeeks(s,now),now),withCompletedWeeks(s,now));
 assert.equal(canRegisterCompleted(completedWeeks(now)[0],now),true);
 assert.equal(canRegisterCompleted(completedWeeks(now)[3],now+7*86400000),false);
});
test('closed-season capture keeps registration time separate and averages valid content only',()=>{
 let s:State={members:[{id:'m',name:'member',guild:'지존',active:true}],weeks:completedWeeks(now),observations:[],audit:[],blacklist:[]};
 for(const [i,value] of ['100','300'].entries())s=commandV2(s,{kind:'record',requestId:crypto.randomUUID(),payload:{memberId:'m',weekId:s.weeks[i].id,observedAt:new Date(now).toISOString(),entries:[{metric:'boss',status:'participated',value}]}},new Date(now));
 const stats=rangeStats(s,'2026-10-19','2026-11-15',now);
 assert.equal(stats[0].references.find(r=>r.metric==='boss')!.latest!.value,'200');
 assert.equal(stats[0].references.find(r=>r.metric==='boss')!.count,2);
 assert.equal(stats[0].absent,0);
 assert.equal(s.observations[0].observedAt,new Date(+new Date(s.weeks[0].end)-1).toISOString());
 assert.equal(s.observations[0].raw!.capturedAt,new Date(now).toISOString());
 assert.equal(s.observations[0].registeredAt,new Date(now).toISOString());
});

test('individual weeks use recorded affiliation and preserve gaps',()=>{
 const weeks=completedWeeks(now);
 assert.deepEqual(completedRange(4,now,true),{from:'2026-10-19',to:'2026-10-25'});
 const member={id:'m',name:'길드원',guild:'지존' as const,active:true};
 const state:State={weeks,members:[member],blacklist:[],audit:[],observations:[
  {id:'old',memberId:'m',weekId:weeks[1].id,guild:'좀쓴',metric:'raid',status:'participated',value:'22',source:'test',invalid:false,observedAt:new Date(now).toISOString()}
 ]};
 const range = completedRange(2,now,true);
 const historical = weeklyRecordState(state,weeks[1],'통합');
 const stats = () => rangeStats(historical,range.from,range.to,now,state.members)[0];
 assert.equal(stats().m.guild,'좀쓴');
 assert.equal(stats().departed,false);
 state.members[0].active=false;
 assert.equal(stats().departed,true);
 assert.equal(stats().m.active,true);
 assert.equal(weeklyRecordState(state,weeks[1],'지존').members.length,0);
 assert.equal(weeklyRecordState(state,weeks[3],'통합').observations.length,0);
});
