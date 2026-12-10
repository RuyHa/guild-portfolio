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
