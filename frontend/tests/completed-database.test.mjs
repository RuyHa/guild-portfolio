import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('database generates closed cycles, accepts last-season captures, rejects current and old cycles',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key, encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,user_agent text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
 for(const file of ['202611130001_core.sql','202611130002_operations.sql','202611140010_remove_contribution.sql','202611140011_honey_guild.sql','202611160001_completed_weeks.sql','202611160002_record_guild.sql'])await db.exec(await readFile(new URL('../../backend/supabase/migrations/'+file,import.meta.url),'utf8'));
 const uid='00000000-0000-4000-8000-000000000001';
 await db.exec(`insert into auth.users values('${uid}');insert into operators values('${uid}','admin','admin',true);select set_config('request.jwt.claim.sub','${uid}',false);select ensure_completed_weeks();select ensure_completed_weeks();`);
 const weeks=(await db.query('select * from guild_weeks order by end_at desc')).rows;
 assert.equal(weeks.length,4);
 const send=(kind,payload)=>db.query('select guild_command($1::jsonb)',[JSON.stringify({kind,payload,requestId:crypto.randomUUID()})]);
 await send('member',{name:'sample',guild:'꿀떡'});
 const memberId=(await db.query('select id from guild_members')).rows[0].id;
 await send('record',{memberId,weekId:weeks[0].id,entries:[{metric:'raid',status:'participated',value:'123'}]});
 const obs=(await db.query('select * from guild_observations')).rows[0];
 assert.ok(+new Date(obs.observed_at)<+new Date(weeks[0].end_at));
 assert.ok(+new Date(obs.registered_at)>=+new Date(weeks[0].end_at));
 await send('record',{memberId,weekId:weeks[0].id,recordGuild:'지존',entries:[{metric:'war',status:'participated',value:'222'}]});
 assert.equal((await db.query("select guild from guild_observations where metric='war'")).rows[0].guild,'지존');
 assert.equal((await db.query('select guild from guild_members')).rows[0].guild,'꿀떡');
 await send('member',{id:memberId,name:'sample',guild:'좀쓴',expectedGuild:'꿀떡'});
 await assert.rejects(send('member',{id:memberId,name:'sample',guild:'지존',expectedGuild:'꿀떡'}));
 assert.equal((await db.query("select guild from guild_observations where metric='war'")).rows[0].guild,'지존');
 await assert.rejects(send('batch',{commands:[
 {kind:'member',requestId:crypto.randomUUID(),payload:{id:memberId,name:'sample',guild:'지존',expectedGuild:'좀쓴'}},
 {kind:'record',requestId:crypto.randomUUID(),payload:{memberId,weekId:weeks[0].id,recordGuild:'invalid',entries:[{metric:'raid',status:'participated',value:'333'}]}}
 ]}));
 assert.equal((await db.query('select guild from guild_members')).rows[0].guild,'좀쓴');
 assert.equal((await db.query('select count(*)::int as n from guild_observations')).rows[0].n,2);
 const invalid=(await db.query("insert into guild_weeks(label,start_at,end_at) values('current',date_trunc('week',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul',(date_trunc('week',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')+interval '7 days') returning id")).rows[0];
 await assert.rejects(send('record',{memberId,weekId:invalid.id,entries:[{metric:'raid',status:'participated',value:'456'}]}));
 }finally{await db.close();}
});
