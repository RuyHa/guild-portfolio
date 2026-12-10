import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('anonymous village exposes only allowed recent scores while management reads and writes remain denied',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create schema auth;create table auth.users(id uuid primary key,encrypted_password text);
   create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,user_agent text);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  const root=new URL('../../backend/supabase/migrations/',import.meta.url);
  for(const f of (await readdir(root)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,root),'utf8'));
  const member=crypto.randomUUID(),actor=crypto.randomUUID();
  await db.query('insert into auth.users(id) values($1)',[actor]);
  await db.query("insert into guild_members(id,name,guild) values($1,'주민','지존')",[member]);
  await db.query("insert into guild_member_notes values($1,$2,$3,'PRIVATE_AUTHOR','PRIVATE_NOTE',now())",[crypto.randomUUID(),member,actor]);
  await db.exec("insert into guild_blacklist(name,reason) values('PRIVATE_PERSON','PRIVATE_REASON')");
  for(const [offset,invalid] of [[1,false],[0,false],[5,false],[2,true],[4,false]]){
   const week=crypto.randomUUID();
   await db.query(`insert into guild_weeks(id,label,start_at,end_at,windows)
    select $1,'PRIVATE_LABEL',m-$2::int*interval '7 days',m-($2::int-1)*interval '7 days','{"private":"PRIVATE_WINDOW"}'::jsonb
    from (select date_trunc('week',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' m) b`,[week,offset]);
   await db.query(`insert into guild_observations(member_id,week_id,metric,value,status,guild,source,invalid,raw_values)
    values($1,$2,'power',19072000000000001,'participated','지존','PRIVATE_PATH',$3,'{"membership":"신규","note":"PRIVATE_RAW"}')`,[member,week,invalid]);
  }
  for(const days of [60,50,10])await db.query(`insert into guild_member_history(member_id,name,guild,active,actor,at) values($1,'주민','지존',true,$2,now()-$3::int*interval '1 day')`,[member,actor,days]);
  await db.exec('set role anon');
  const publicState=(await db.query('select island_public_state() as state')).rows[0].state;
  assert.deepEqual(Object.keys(publicState).sort(),['audit','blacklist','history','members','observations','weeks']);
  assert.equal(publicState.observations.length,2);
  assert.equal(publicState.observations[0].value,'19072000000000001');
  assert.deepEqual(publicState.observations[0].raw,{membership:'신규'});
  assert.equal(publicState.history.length,2);
  assert.equal(publicState.members.length,1);
  assert.equal(JSON.stringify(publicState).includes('PRIVATE_'),false);
  assert.equal(JSON.stringify(publicState).includes(actor),false);
  assert.deepEqual(publicState.blacklist,[]);assert.deepEqual(publicState.audit,[]);
  for(const sql of ['select guild_state()','select * from operators','select * from guild_member_notes','select * from guild_observations',"update guild_members set name='changed'",'select ensure_completed_weeks()',"select guild_command('{}'::jsonb)"]){
   await assert.rejects(db.query(sql),undefined,sql);
  }
  await db.exec('reset role');
  assert.equal((await db.query('select name from guild_members')).rows[0].name,'주민');
 }finally{await db.close();}
});
