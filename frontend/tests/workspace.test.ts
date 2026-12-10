import test from 'node:test';
import assert from 'node:assert/strict';
import {connectionLabel,navigation} from '../src/config/workspace.ts';
test('local and remote DB share one navigation and identify the connection accurately',()=>{
 assert.equal(connectionLabel('http://127.0.0.1:54321'),'로컬 DB');
 assert.equal(connectionLabel('http://localhost:54321'),'로컬 DB');
 assert.equal(connectionLabel('https://example.supabase.co'),'운영 DB');
 assert.equal(connectionLabel(),'연결 미설정');
 assert.equal(navigation.filter(p=>p.title.includes('평가')).length,1);
 assert.ok(!navigation.some(p=>p.title.includes('OCR')));
});
