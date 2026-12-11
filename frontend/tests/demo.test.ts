import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleState} from '../src/demo/sample.ts';
import {islandRecords, characterPortrait} from '../src/lib/islands.ts';
import {localUrl} from '../../backend/scripts/local-url.mjs';

test('synthetic demo stays populated over year and week boundaries',()=>{
  for(const date of ['2026-12-11T00:00:00Z','2027-01-01T00:00:00Z','2030-06-17T00:00:00Z']){
    const now=Date.parse(date),s=sampleState(now);
    assert.equal(s.members.length,18);
    assert.equal(s.weeks.length,4);
    assert.ok(s.members.every(m=>/^샘플모험가\d{2}$/.test(m.name)));
    assert.ok(s.weeks.every(w=>Date.parse(w.end)<=now));
    for(const period of ['avg-2','avg-4','week-1','week-4'] as const){
      const result=islandRecords(s,period,'통합',now);
      assert.ok(result.rows.length>0);
      assert.ok(result.rows.every(r=>r.m.active&&!r.departed));
    }
    const recent=islandRecords(s,'week-1','통합',now);
    assert.equal(recent.newcomers.length,1);
    const absent=s.observations.find(o=>o.status==='absent');
    const missing=s.observations.find(o=>o.status==='unknown');
    assert.equal(absent?.value,null);assert.equal(missing?.value,null);
    assert.ok(s.observations.some(o=>o.value&&BigInt(o.value)>BigInt(Number.MAX_SAFE_INTEGER)));
    assert.ok(s.members.every(m=>characterPortrait(m.name).startsWith('data:image/svg+xml,')));
  }
});
test('sample/import database guard rejects remote destinations',()=>{
  assert.ok(localUrl().includes('127.0.0.1'));
  for(const url of ['postgresql://user:pass@db.example.com:54322/postgres','postgresql://user:pass@127.0.0.1:5432/postgres'])assert.throws(()=>localUrl(url));
});

test('demo admin actions update only their runtime and retain an audit trail',async()=>{
  const {createDemoRuntime}=await import('../src/demo/runtime.ts');
  const a=createDemoRuntime(), b=createDemoRuntime();
  const added=await a.submit({kind:'blacklist',requestId:'add-1',payload:{name:'샘플검증',reason:'가상 검증'}});
  const row=added.blacklist.find(r=>r.name==='샘플검증')!;
  assert.ok(row);
  assert.equal(added.audit[0].kind,'blacklist');
  assert.equal(b.state.blacklist.length,1);
  await assert.rejects(a.submit({kind:'blacklist_delete',requestId:'bad-delete',payload:{id:row.id}}));
  await a.submit({kind:'blacklist',requestId:'release',payload:{id:row.id,active:false}});
  const removed=await a.submit({kind:'blacklist_delete',requestId:'delete',payload:{id:row.id}});
  assert.ok(!removed.blacklist.some(r=>r.id===row.id));
  await assert.rejects(a.submit({kind:'member',requestId:'unsupported',payload:{}}));
});
test('shared chat transport retains turns, deduplicates requests and distinguishes missing data',async()=>{
  const {createDemoRuntime,sampleAnswer}=await import('../src/demo/runtime.ts');
  const a=createDemoRuntime(),b=createDemoRuntime();
  const req={request_id:'q-1',question:'전투력이 가장 높은 사람은?'};
  await a.chatRequest('/',req);await a.chatRequest('/',req);
  const turns=await a.chatRequest<{answer:string}[]>('/?owner=sample-admin');
  assert.equal(turns.length,1);
  assert.match(turns[0].answer,/샘플모험가01/);
  assert.deepEqual(await b.chatRequest('/?owner=sample-admin'),[]);
  assert.match(sampleAnswer(a.state,'지난주 미참여 조회'),/샘플모험가04/);
  assert.doesNotMatch(sampleAnswer(a.state,'지난주 미참여 조회'),/샘플모험가06/);
  assert.match(sampleAnswer(a.state,'날씨는?'),/샘플 모드/);
});
