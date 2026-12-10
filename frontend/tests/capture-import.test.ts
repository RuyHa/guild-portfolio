import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeCaptures} from './support/captureImport.ts';
import type {State} from '../src/lib/domain.ts';
test('synthetic import is additive and idempotent',()=>{
 const s:State={members:[],weeks:[],observations:[],blacklist:[],audit:[]};
 const b={members:[{id:'test',name:'테스트',guild:'지존' as const,active:true}],weeks:[],observations:[]};
 const n=mergeCaptures(s,b);assert.equal(n.members.length,1);assert.equal(s.members.length,0);
 n.members[0].active=false;assert.deepEqual(mergeCaptures(n,b),n);
});
