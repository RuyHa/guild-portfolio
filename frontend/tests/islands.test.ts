import {test} from 'node:test';
import assert from 'node:assert/strict';
import {islandRecords,characterPortrait} from '../src/lib/islands.ts';
import type {State} from '../src/lib/domain.ts';
const now=Date.parse('2026-12-09T09:00:00+09:00');
function fixture():State {
  const s:State={members:[],weeks:[{id:'w',label:'11/23',start:'2026-11-23T00:00:00+09:00',end:'2026-11-30T00:00:00+09:00'}],observations:[],history:[],blacklist:[],audit:[]};
  for(const [i,values] of [[300,100,300],[200,300,200],[100,200,100]].entries()){
    const id=String(i),guild=i===0?'지존':'좀쓴';
    s.members.push({id,name:`길드원${i}`,guild,active:true});
    s.history!.push({memberId:id,name:`길드원${i}`,guild,active:true,at:'2026-11-01T00:00:00+09:00'});
    for(const [j,metric] of (['power','raid','war'] as const).entries())s.observations.push({id:id+metric,memberId:id,weekId:'w',metric,value:String(values[j]),status:'participated',observedAt:'2026-11-29T00:00:00+09:00',guild,invalid:false,source:'test'});
  }
  return s;
}
test('island adapter retains the exact existing ranking and reports an unregistered week',()=>{
  const s=fixture(),before=JSON.stringify(s);
  const data=islandRecords(s,'avg-2','통합',now);
  assert.deepEqual(data.rows.map(r=>[r.m.id,r.contentRank,r.rankDifference]),[['1',1.5,.5],['0',2,-1],['2',2.5,.5]]);
  assert.equal(data.missingWeeks.length,1);
  assert.equal(data.missingWeeks[0].label,'2026-11-30');
  assert.equal(JSON.stringify(s),before);
  const missing=islandRecords(s,'week-1','통합',now);
  assert.equal(missing.rows.length,0);
  assert.equal(missing.missingWeeks.length,1);
});
test('historical village follows recorded guild while averages follow current roster',()=>{
  const s=fixture();s.members[0].guild='좀쓴';
  s.history!.push({memberId:'0',name:'길드원0',guild:'좀쓴',active:true,at:'2026-12-01T00:00:00+09:00'});
  const old=islandRecords(s,'week-2','지존',now);
  assert.deepEqual(old.rows.map(r=>[r.m.id,r.m.guild,r.contentRank]),[['0','지존',2]]);
  assert.equal(islandRecords(s,'avg-2','지존',now).rows.length,0);
  assert.equal(islandRecords(s,'avg-2','좀쓴',now).rows.length,3);
});
test('newcomers stay visible without ranks and missing scores stay null',()=>{
  const s=fixture();s.observations[0].raw={membership:'신규'};
  s.observations=s.observations.filter(o=>o.id!=='2war');
  const data=islandRecords(s,'week-2','통합',now);
  assert.equal(data.newcomers[0].m.id,'0');
  assert.equal(data.rows.some(r=>r.m.id==='0'),false);
  const missing=data.rows.find(r=>r.m.id==='2')!;
  assert.equal(missing.warScore,null);assert.equal(missing.contentRank,null);
  assert.equal(missing.absent,0);
});
test('portrait links keep nicknames inside one Scania 2 path segment',()=>{
  const url=new URL(characterPortrait('길드원 /?#'));
  assert.equal(url.origin,'https://mkk.gg');
  assert.equal(url.pathname.split('/').length,4);
  assert.equal(decodeURIComponent(url.pathname.split('/').at(-1)!), '길드원 /?#');
  assert.equal(url.search,'?v=6');assert.equal(url.hash,'');
});

test('guild navigation keeps alliance ranks including ties, large values and reference content',()=>{
 const s=fixture();
 for(const m of s.members)s.observations.push({id:m.id+'wanted',memberId:m.id,weekId:'w',metric:'wanted',value:m.id==='2'?'19072000000000001':'19072000000000002',status:'participated',observedAt:'2026-11-29T00:00:00+09:00',guild:m.guild,invalid:false,source:'test'});
 const all=islandRecords(s,'avg-2','통합',now);
 for(const g of ['지존','좀쓴','꿀떡'] as const){const filtered=islandRecords(s,'avg-2',g,now);for(const r of filtered.rows){const a=all.rows.find(x=>x.m.id===r.m.id)!;assert.equal(r.contentRank,a.contentRank);assert.equal(r.powerRank,a.powerRank);assert.equal(filtered.referenceRankMaps.wanted.get(r.m.id),all.referenceRankMaps.wanted.get(r.m.id));}}
 assert.equal(all.referenceRankMaps.wanted.get('2'),3);
});


test('departed members stay out of current lists and ranks across historical weeks without erasing records',()=>{
  const s=fixture();
  s.members[0].active=false;
  s.history!.push({memberId:'0',name:'길드원0',guild:'지존',active:false,at:'2026-12-08T00:00:00+09:00'});
  const preserved=JSON.stringify(s);
  for(const period of ['avg-2','avg-3','avg-4','week-2'] as const){
    const result=islandRecords(s,period,'통합',now);
    assert.deepEqual(result.rows.map(r=>r.m.id).sort(),['1','2']);
    assert.equal(result.rows.find(r=>r.m.id==='1')!.contentRank,1);
    assert.equal(result.rows.find(r=>r.m.id==='1')!.powerRank,1);
    assert.equal(result.newcomers.some(r=>r.m.id==='0'),false);
  }
  s.observations[0].raw={membership:'신규'};
  assert.equal(islandRecords(s,'week-2','통합',now).newcomers.length,0);
  delete s.observations[0].raw;
  assert.equal(JSON.stringify(s),preserved);
});
