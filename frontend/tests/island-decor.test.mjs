import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('island decor is public but writes require an active registered operator, validate IDs, and reject stale saves',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
   create table auth.users(id uuid primary key,encrypted_password text);create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,user_agent text);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  const root=new URL('../../backend/supabase/migrations/',import.meta.url);
  for(const f of (await readdir(root)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,root),'utf8'));
  const admin=crypto.randomUUID(),operator=crypto.randomUUID(),pending=crypto.randomUUID(),member=crypto.randomUUID();
  for(const [id,username,role,change] of [[admin,'admin','admin',false],[operator,'viewer','operator',false],[pending,'pending','admin',true]]){
   await db.query('insert into auth.users(id) values($1)',[id]);await db.query('insert into operators(user_id,username,role,password_change_required) values($1,$2,$3,$4)',[id,username,role,change]);
  }
  await db.query("insert into guild_members(id,name,guild) values($1,'길드원','지존')",[member]);
  const payload={prisoners:[member],statue:{style:'star',material:'bronze',label:'이주의 영웅',honoreeId:member},titles:{[member]:{text:'광장의 수호자',color:'mint'}}};
  await db.exec('set role anon');
  const initial=(await db.query('select island_decor() as value')).rows[0].value;assert.equal(initial.version,1);assert.deepEqual(initial.titles,{});
  await assert.rejects(db.query('select island_admin_state()'));await assert.rejects(db.query('select save_island_decor($1,1)',[payload]));await assert.rejects(db.query('select * from island_decor_settings'));
  await db.exec('reset role;set role authenticated');
  for(const actor of [crypto.randomUUID(),pending]){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);await assert.rejects(db.query('select island_admin_state()'));await assert.rejects(db.query('select save_island_decor($1,1)',[payload]));}
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);
  const saved=(await db.query('select save_island_decor($1,1) as value',[payload])).rows[0].value;assert.equal(saved.version,2);assert.deepEqual(saved.titles,payload.titles);
  await assert.rejects(db.query('select save_island_decor($1,1)',[payload]),e=>e.code==='40001');
  for(const invalid of [
   {...payload,prisoners:[member,member]},
   {...payload,prisoners:[crypto.randomUUID()]},
   {...payload,statue:{...payload.statue,honoreeId:crypto.randomUUID()}},
   {...payload,statue:{...payload.statue,label:''}},
   {...payload,titles:{[member]:{text:'가'.repeat(21),color:'gold'}}},
   {...payload,titles:{[member]:{text:'칭호',color:'url(javascript:bad)'}}},
   {...payload,titles:{[member]:{text:'칭호',color:'gold',privateNote:'forbidden'}}}
  ])await assert.rejects(db.query('select save_island_decor($1,2)',[invalid]));
  assert.equal((await db.query('select island_admin_state() as value')).rows[0].value.version,2);
  await assert.rejects(db.query("update island_decor_settings set titles='{}'"));
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[operator]);
  assert.equal((await db.query('select is_admin() as value')).rows[0].value,false);
  assert.equal((await db.query('select island_admin_state() as value')).rows[0].value.version,2);
  assert.equal((await db.query('select save_island_decor($1,2) as value',[payload])).rows[0].value.version,3);
  await assert.rejects(db.query('select save_island_decor($1,2)',[payload]),e=>e.code==='40001');
  await assert.rejects(db.query("update island_decor_settings set titles='{}'"));
  await db.exec('reset role');await db.query('update operators set active=false where user_id=$1',[operator]);await db.exec('set role authenticated');
  await assert.rejects(db.query('select island_admin_state()'));await assert.rejects(db.query('select save_island_decor($1,3)',[payload]));
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);

  await db.exec('reset role');await db.query('update operators set active=false where user_id=$1',[admin]);await db.exec('set role authenticated');
  await assert.rejects(db.query('select save_island_decor($1,2)',[payload]));
  await db.exec('reset role;set role anon');const published=(await db.query('select island_decor() as value')).rows[0].value;
  assert.deepEqual(Object.keys(published).sort(),['prisoners','statue','titles','version']);assert.equal(JSON.stringify(published).includes(admin),false);assert.equal(published.statue.honoreeId,member);
 }finally{await db.close();}
});

