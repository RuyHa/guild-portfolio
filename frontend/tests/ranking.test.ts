import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contentScoreLabel,rankPerformance,placementCandidates,referenceRanks,sortReferences} from '../src/lib/ranking.ts';
import {rangeStats} from '../src/lib/periods.ts';
import type {State} from '../src/lib/domain.ts';
function fixture(){
 const s:State={members:[],weeks:[{id:'w',label:'w',start:'2026-11-01T00:00:00+09:00',end:'2026-11-08T00:00:00+09:00'}],observations:[],audit:[],blacklist:[]};
 for(const [i,values] of [[300,100,300],[200,300,200],[100,200,100]].entries()){
 const id=String(i);s.members.push({id,name:id,guild:i===0?'지존':'좀쓴',active:true});
 for(const [j,metric] of (['power','raid','war'] as const).entries())s.observations.push({id:id+metric,memberId:id,weekId:'w',metric,value:String(values[j]),status:'participated',observedAt:'2026-11-05T00:00:00+09:00',guild:'지존',invalid:false,source:'test'});
 }
 return s;
}
test('actual scores define rank, average and signed difference',()=>{
 const rows=rankPerformance(rangeStats(fixture(),'2026-11-01','2026-11-08',Date.parse('2026-11-10')));
 assert.deepEqual(rows.map(r=>[r.powerRank,r.raidRank,r.warRank,r.contentRank,r.rankDifference]),[[1,3,1,2,-1],[2,1,2,1.5,0.5],[3,2,3,2.5,0.5]]);
 const p=placementCandidates(rows,2);
 assert.equal(p.tied,false);assert.equal(p.selectedCount,2);
 assert.deepEqual(p.rows.map(r=>[r.m.id,r.target]),[['1','지존']]);
});
test('missing records do not become zero ranks; ties share competition rank',()=>{
 const s=fixture();s.observations.find(o=>o.id==='1power')!.value='300';
 s.observations=s.observations.filter(o=>o.id!=='2war');
 const rows=rankPerformance(rangeStats(s,'2026-11-01','2026-11-08',Date.parse('2026-11-10')));
 assert.equal(rows[0].powerRank,1);assert.equal(rows[1].powerRank,1);assert.equal(rows[2].contentRank,null);
 assert.equal(placementCandidates(rows,1).tied,true);
});
test('guild filter defines ranking population before ranking; search is independent',()=>{
 const stats=rangeStats(fixture(),'2026-11-01','2026-11-08',Date.parse('2026-11-10'));
 const jijon=rankPerformance(stats,'지존');
 assert.equal(jijon.length,1);assert.deepEqual([jijon[0].powerRank,jijon[0].raidRank,jijon[0].warRank,jijon[0].contentRank],[1,1,1,1]);
 const others=rankPerformance(stats,'좀쓴');assert.equal(others.length,2);assert.ok(others.every(r=>r.m.guild==='좀쓴'));
 assert.equal(rankPerformance(stats,'통합').length,3);
});

test('reference ranks are independent of main participation, preserve zero and scope guilds',()=>{
 const s=fixture();
 s.observations=s.observations.filter(o=>o.metric!=='war');
 for(const [i,value] of ['100','100','0'].entries()) s.observations.push({id:'boss'+i,memberId:String(i),weekId:'w',metric:'boss',value,status:'participated',observedAt:'2026-11-05T00:00:00+09:00',guild:'지존',invalid:false,source:'test'});
 const stats=rangeStats(s,'2026-11-01','2026-11-08',Date.parse('2026-11-10'));
 assert.deepEqual([...referenceRanks(stats,'boss').values()],[1,1,3]);
 assert.deepEqual([...referenceRanks(rankPerformance(stats,'좀쓴'),'boss').values()],[1,2]);
 assert.equal(referenceRanks(stats,'training').size,0);
 s.observations.find(o=>o.id==='boss1')!.status='absent';
 const updated=rangeStats(s,'2026-11-01','2026-11-08',Date.parse('2026-11-10'));
 assert.equal(referenceRanks(updated,'boss').has('1'),false);
 assert.equal(referenceRanks(updated,'boss').get('2'),2);
});

test('reference sorting keeps missing last in both directions and does not mutate input',()=>{
 const rows=rangeStats(fixture(),'2026-11-01','2026-11-08',Date.parse('2026-11-10'));
 for(const [i,value] of ['9007199254740993','9007199254740992'].entries()) {
  rows[i].references.find(x=>x.metric==='boss')!.latest={id:'b'+i,memberId:String(i),weekId:'w',metric:'boss',value,status:'participated',observedAt:'2026-11-05',guild:'지존',invalid:false,source:'test'};
 }
 assert.deepEqual(sortReferences(rows,'boss','desc').map(r=>r.m.id),['0','1','2']);
 assert.deepEqual(sortReferences(rows,'boss','asc').map(r=>r.m.id),['1','0','2']);
 assert.deepEqual(rows.map(r=>r.m.id),['0','1','2']);
});

test('wanted ranks use exact scores, ties and selected guild population',()=>{
 const s=fixture();
 for(const metric of ['wanted'] as const) {
  for(const [i,value] of ['10610','9830','9830'].entries()) s.observations.push({id:metric+i,memberId:String(i),weekId:'w',metric,value,status:'participated',observedAt:'2026-11-05T00:00:00+09:00',guild:'지존',invalid:false,source:'test'});
 }
 const stats=rangeStats(s,'2026-11-01','2026-11-08',Date.parse('2026-11-10'));
 for(const metric of ['wanted'] as const) {
  assert.deepEqual([...referenceRanks(stats,metric).values()],[1,2,2]);
  assert.deepEqual([...referenceRanks(rankPerformance(stats,'좀쓴'),metric).values()],[1,1]);
 }
});

test('new member with complete scores is excluded from performance and reference rankings', () => {
 const s = fixture();
 s.observations[0].raw = {membership:'신규'};
 for (const o of s.observations.filter(o => o.metric === 'power')) {
   s.observations.push({...o, id:o.id+'boss', metric:'boss'});
 }
 const stats = rangeStats(s,'2026-11-01','2026-11-07',Date.parse('2026-11-10'));
 const rows = rankPerformance(stats);
 assert.deepEqual(rows.map(r => [r.m.id,r.powerRank]), [['1',1],['2',2]]);
 assert.deepEqual([...referenceRanks(stats,'boss')], [['1',1],['2',2]]);
 assert.equal(rankPerformance(stats,'지존').length,0);
});

test('one missed event preserves ranks for the other event and power', () => {
 const s = fixture();
 const raid = s.observations.find(o => o.id === '0raid')!;
 raid.value = null;
 raid.status = 'absent';
 const [row] = rankPerformance(rangeStats(s,'2026-11-01','2026-11-07',Date.parse('2026-11-10')));
 assert.deepEqual([row.powerRank,row.raidRank,row.warRank,row.contentRank,row.rankDifference], [1,null,1,null,null]);
 assert.equal(contentScoreLabel(row,'raid'),'미참여');
});
