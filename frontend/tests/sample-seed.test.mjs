import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {sampleState} from '../src/demo/sample.ts';
import {seedSample} from '../../backend/scripts/seed-sample-core.mjs';
test('sample seeding preserves exact values and cannot overwrite existing data',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
      create table auth.users(id uuid primary key,encrypted_password text);
      create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,user_agent text);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
    const root=new URL('../../backend/supabase/migrations/',import.meta.url);
    for(const f of (await readdir(root)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,root),'utf8'));
    const state=sampleState();
    await assert.rejects(seedSample(db,state),/admin/);
    const actor=crypto.randomUUID();
    await db.query('insert into auth.users(id) values($1)',[actor]);
    await db.query("insert into operators(user_id,username,role,password_change_required) values($1,'admin','admin',false)",[actor]);
    const result=await seedSample(db,state);
    assert.equal(result.members,18);
    assert.equal((await db.query('select count(*)::int n from guild_observations')).rows[0].n,state.observations.length);
    const first=state.observations[0];
    const stored=(await db.query('select value::text from guild_observations where member_id=$1 and week_id=$2 and metric=$3',[first.memberId,first.weekId,first.metric])).rows[0];
    assert.equal(stored.value,first.value);
    await assert.rejects(seedSample(db,state),/nonempty/);
    assert.equal((await db.query('select count(*)::int n from guild_members')).rows[0].n,18);
  }finally{await db.close();}
});
