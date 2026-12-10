import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('calendar is shared, authenticated, admin-only, versioned, and validates schedules',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key, encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,user_agent text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
 const root=new URL('../../backend/supabase/migrations/',import.meta.url);
 for(const f of (await readdir(root)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,root),'utf8'));
 const admin='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000002';
 await db.exec(`insert into auth.users values('${admin}'),('${op}');insert into operators values('${admin}','admin','admin',true),('${op}','operator','operator',true);`);
 const uid=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 const read=async()=>(await db.query('select guild_calendar_state() as data')).rows[0].data;
 const payload={events:[{id:'event1',kind:'보스 대전',start:'2026-11-20T12:00',end:'2026-11-25T21:59',verified:true,source:'테스트'}],rules:[{kind:'토벌전',day:1,endDay:0,time:'00:00',endTime:'23:59'},{kind:'대항전',day:4,endDay:1,time:'12:00',endTime:'21:59'}]};
 const save=(p,v)=>db.query('select save_guild_calendar($1::jsonb,$2)',[JSON.stringify(p),v]);
 await assert.rejects(read());await uid(admin);assert.equal(await read(),null);
 await save(payload,0);assert.equal((await read()).version,1);
 await uid(op);assert.deepEqual((await read()).events,payload.events);await assert.rejects(save(payload,1));
 await uid(admin);await assert.rejects(save(payload,0));
 await assert.rejects(save({...payload,events:[{...payload.events[0],end:'2026-11-19T12:00'}]},1));
 await assert.rejects(save({...payload,rules:[{...payload.rules[0],day:9},payload.rules[1]]},1));
 await save({...payload,events:[]},1);assert.equal((await read()).version,2);
 }finally{await db.close();}
});
