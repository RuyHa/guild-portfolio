// Explicit opt-in for an empty local database only; caller enforces local URL.
export async function seedSample(db, state) {
  await db.query('begin');
  try {
    await db.query('lock table guild_members,guild_observations,guild_weeks in exclusive mode');
    if ((await db.query('select count(*)::int n from guild_members')).rows[0].n) throw Error('Refusing to overwrite a nonempty member roster');
    const actor=(await db.query("select user_id from operators where username='admin' and role='admin' and active")).rows[0]?.user_id;
    if(!actor)throw Error('Create your local admin account first');
    const weekIds=new Map();
    for(const w of state.weeks){
      const existing=(await db.query('select id from guild_weeks where start_at=$1 and end_at=$2',[w.start,w.end])).rows[0];
      if(existing)weekIds.set(w.id,existing.id);
      else {await db.query('insert into guild_weeks(id,label,start_at,end_at) values($1,$2,$3,$4)',[w.id,w.label,w.start,w.end]);weekIds.set(w.id,w.id);}
    }
    for(const m of state.members)await db.query('insert into guild_members(id,name,guild,active) values($1,$2,$3,$4)',[m.id,m.name,m.guild,m.active]);
    for(const o of state.observations)await db.query('insert into guild_observations(member_id,week_id,metric,value,status,guild,observed_at,source,raw_values) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',[o.memberId,weekIds.get(o.weekId),o.metric,o.value,o.status,o.guild,o.observedAt,o.source,o.raw??{}]);
    for(const h of state.history??[])await db.query('insert into guild_member_history(member_id,name,guild,active,at,actor) values($1,$2,$3,$4,$5,$6)',[h.memberId,h.name,h.guild,h.active,h.at,actor]);
    await db.query('commit');
    return {members:state.members.length,observations:state.observations.length};
  }catch(e){await db.query('rollback');throw e;}
}
