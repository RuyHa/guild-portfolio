import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {importWeek,verifyCoverage,sourceGuild} from '../../backend/scripts/import-weekly-local.mjs';

test('malformed source dates require explicit user-confirmed exact period',()=>{
  assert.equal(sourceGuild('꿀떡11_30_12_6/a.png','2026-11-30'),'꿀떡');
  const source='꿀떡_12_30_06/a.png';
  assert.throws(()=>sourceGuild(source,'2026-11-30'),/mismatch/);
  const period={guild:'꿀떡',start:'2026-11-30',end:'2026-12-06',confirmedBy:'user',confirmation:'11월 30일~12월 6일'};
  assert.equal(sourceGuild(source,'2026-11-30',{'꿀떡_12_30_06':period}),'꿀떡');
  for (const changed of [{start:'2026-12-07'},{end:'2026-12-07'},{confirmedBy:'inferred'},{confirmation:''},{guild:'지존'}])
    assert.throws(()=>sourceGuild(source,'2026-11-30',{'꿀떡_12_30_06':{...period,...changed}}),/Invalid/);
});

test('weekly import preserves affiliation, scores, first-week exemptions and retry state',async()=>{
  const db=new PGlite();
  try {
    await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key, encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,user_agent text);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;");
    const dir=new URL('../../backend/supabase/migrations/',import.meta.url);
    for (const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(f,dir),'utf8'));
    const weeks=(await db.query("select to_char(date_trunc('week',now() at time zone 'Asia/Seoul')-i*interval '7 days','YYYY-MM-DD') w from generate_series(1,3) i order by w")).rows.map(r=>r.w);
    const entry=(metric,value,guild='좀쓴')=>({name:'테스트',guild,metric,value,text:value??'-',imageHash:'a'.repeat(64),source:'sample.png',capturedAt:null});
    const first=[entry('raid','100000000000000001'),entry('war',null)];
    await assert.rejects(importWeek(db,weeks[0],first,true),/admin/);
    await db.exec("insert into auth.users values('00000000-0000-4000-8000-000000000001');insert into operators select id,'admin','admin',true from auth.users");
    assert.equal((await importWeek(db,weeks[0],first)).inserted,2);
    assert.equal((await db.query('select * from guild_members')).rows.length,0);
    const [lastWeek,thisWeek]=weeks.slice(1);
    assert.equal((await importWeek(db,lastWeek,first,true)).inserted,2);
    const moved=[entry('raid','200','지존'),entry('war',null,'지존')];
    assert.equal((await importWeek(db,thisWeek,moved,true)).inserted,2);
    assert.equal((await importWeek(db,lastWeek,first,true)).duplicate,2);
    assert.equal((await db.query('select guild from guild_members')).rows[0].guild,'지존');
    const obs=(await db.query("select o.guild,metric,value::text,status,raw_values->>'membership' kind from guild_observations o order by o.guild,metric")).rows;
    assert.deepEqual(obs.find(o=>o.guild==='좀쓴' && o.metric==='raid'),{guild:'좀쓴',metric:'raid',value:'100000000000000001',status:'participated',kind:lastWeek==='2026-11-02'?'기존':'신규'});
    assert.equal(obs.find(o=>o.guild==='지존').kind,'이동');
    assert.equal(obs.find(o=>o.guild==='좀쓴' && o.metric==='war').status,lastWeek==='2026-11-02'?'absent':'unknown');
    const batch=[{...first[0],name:'정상'},{...first[0],name:'미확인',hold:'이름 확인'}];
    await assert.rejects(importWeek(db,thisWeek,batch,true),/등록 보류/);
    assert.equal((await db.query("select count(*)::int n from guild_members where name='정상'")).rows[0].n,0);
    await assert.rejects(importWeek(db,lastWeek,[{...first[0],value:'5'}],true),/DB 불일치/);
  } finally {await db.close();}
});

test('coverage rejects omitted members and duplicate sources, and accepts documented gaps',()=>{
  const empty={members:[],unrecorded:[],additionalPowerReadings:{}};
  const coverage={지존:empty,좀쓴:empty,꿀떡:{...empty,members:['가상검증자084'],unrecorded:['boss','wanted']}};
  const rows=['power','raid','war','training'].map(metric=>({guild:'꿀떡',name:'가상검증자084',metric,imageHash:'a'}));
  verifyCoverage(rows,coverage);
  assert.throws(()=>verifyCoverage([],coverage),/누락/);
  assert.throws(()=>verifyCoverage([...rows,rows[0]],coverage),/중복/);
});
