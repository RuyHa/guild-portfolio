import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {localUrl} from './local-url.mjs';

const baseline = '2026-11-02';
const guilds = new Set(['지존','좀쓴','꿀떡']);
const metrics = new Set(['power','raid','war','training','boss','wanted']);

export function sourceGuild(source, week, confirmedPeriods={}) {
  const start=new Date(week+'T00:00:00Z'), end=new Date(start.getTime()+6*86400000);
  const folder=source.split('/')[0], confirmed=confirmedPeriods[folder];
  if (confirmed) {
    if (!guilds.has(confirmed.guild) || confirmed.start!==week || confirmed.end!==end.toISOString().slice(0,10)
      || confirmed.confirmedBy!=='user' || !confirmed.confirmation?.trim()
      || !folder.startsWith(confirmed.guild) || source.split('/').length!==2 || source.includes('..'))
      throw Error('Invalid confirmed source period: '+source);
    return confirmed.guild;
  }
  const match=/^([^/0-9]+)(\d+)_(\d+)_(?:(\d+)_)?(\d+)\/([^/]+)$/.exec(source);
  if (!match || !guilds.has(match[1]) || [match[2],match[3],match[4]??match[2],match[5]].map(Number).join()!==
    [start.getUTCMonth()+1,start.getUTCDate(),end.getUTCMonth()+1,end.getUTCDate()].join())
    throw Error('Source folder mismatch: '+source);
  return match[1];
}

export async function readWeek(week, sourceRoot) {
  if (!/^\d{4}-\d\d-\d\d$/.test(week)) throw Error('Invalid week');
  const folder = new URL('../../reports/weekly-' + week + '/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('source-files.json',folder)));
  const sources = new Map();
  let confirmedPeriods={};
  try {confirmedPeriods=JSON.parse(await readFile(new URL('confirmed-source-periods.json',folder),'utf8'));}
  catch(e) {if (e.code!=='ENOENT') throw e;}
  const sourceFolders=new Map();
  for (const {source,imageHash} of manifest) {
    const guild=sourceGuild(source,week,confirmedPeriods);
    const hash = createHash('sha256').update(await readFile(resolve(sourceRoot,source))).digest('hex');
    if (hash !== imageHash) throw Error('Source changed: '+source);
    const folderName=source.split('/')[0];
    if (sourceFolders.has(guild) && sourceFolders.get(guild)!==folderName) throw Error('Mixed source folders: '+source);
    sourceFolders.set(guild,folderName);
    sources.set(source,{hash,guild});
  }
  for (const guild of guilds) {
    const folderName=sourceFolders.get(guild);
    if (!folderName) throw Error('Missing source folder: '+guild);
    const files=await readdir(resolve(sourceRoot,folderName),{withFileTypes:true});
    for (const file of files) {
      const path=(folderName+'/'+file.name).normalize('NFC');
      if (file.isFile() && /\.png$/i.test(file.name) && !sources.has(path))
        throw Error('목록에 빠진 원본 이미지: '+path);
    }
  }
  const lines = await readFile(new URL('reviewed-input.jsonl',folder),'utf8');
  const rows=lines.trim().split('\n').map(line=>{
    const r=JSON.parse(line), src=sources.get(r.source);
    if (r.week!==week || !src || src.hash!==r.imageHash || src.guild!==r.guild || !metrics.has(r.metric)
        || !r.name?.trim() || (r.value!==null && (typeof r.value!=='string' || !/^\d{1,38}$/.test(r.value))))
      throw Error('Invalid observation: '+line);
    return r;
  });
  const coverage=JSON.parse(await readFile(new URL('verified-coverage.json',folder),'utf8'));
  verifyCoverage(rows,coverage);
  return rows;
}

export function verifyCoverage(rows,coverage) {
  const key=(guild,name,metric)=>JSON.stringify([guild,name,metric]);
  const remaining=new Map();
  for (const guild of guilds) {
    const {members,unrecorded,additionalPowerReadings}=coverage[guild];
    for (const name of members) for (const metric of metrics) {
      if (!unrecorded.includes(metric))
        remaining.set(key(guild,name,metric),1+(metric==='power' ? additionalPowerReadings[name]??0 : 0));
    }
  }
  const sources=new Set();
  for (const r of rows) {
    const k=key(r.guild,r.name,r.metric);
    const observation=JSON.stringify([k,r.imageHash]);
    if (!remaining.get(k) || sources.has(observation)) throw Error('예상 밖 또는 중복 관측: '+k);
    sources.add(observation);
    remaining.set(k,remaining.get(k)-1);
  }
  const missing=[...remaining].filter(([,count])=>count>0);
  if (missing.length) throw Error('원본 대조표에 있는 관측 누락: '+JSON.stringify(missing));
}

async function getWeek(db, week) {
  const start=week+'T00:00:00+09:00';
  const end=new Date(Date.parse(start)+7*86400000).toISOString();
  const result=await db.query('select is_recent_closed_week($1,$2) ok',[start,end]);
  if (!result.rows[0].ok) throw Error('Outside completed four-week window: '+week);
  const existing=await db.query('select id,start_at=$1 and end_at=$2 exact from guild_weeks where start_at<$2 and end_at>$1',[start,end]);
  if (existing.rows.length===0) return (await db.query('insert into guild_weeks(label,start_at,end_at) values($1,$2,$3) returning id',[week,start,end])).rows[0].id;
  if (existing.rows.length!==1 || !existing.rows[0].exact) throw Error('Ambiguous period: '+week);
  return existing.rows[0].id;
}

async function savePerson(db, week, wid, rows, actor) {
  const {name,guild}=rows[0];
  if (new Set(rows.map(r=>r.guild)).size!==1) return {held:rows.length,reason:'같은 주 복수 소속'};
  const members=(await db.query(`select m.* from guild_members m where m.name=$1 or exists
    (select 1 from guild_member_history h where h.member_id=m.id and h.name=$1)`,[name])).rows;
  if (members.length>1 || (members.length && members[0].name!==name)) return {held:rows.length,reason:'개명 이력 확인'};
  const existing=members[0];
  const same=existing ? (await db.query('select * from guild_observations where member_id=$1 and week_id=$2',[existing.id,wid])).rows : [];
  const pending=rows.filter(r=>!same.some(o=>o.image_hash===r.imageHash && o.metric===r.metric && o.guild===guild));
  if (!pending.length) return {duplicate:rows.length};

  const prior=existing && (await db.query(`select o.guild from guild_observations o join guild_weeks w on w.id=o.week_id
    where o.member_id=$1 and not o.invalid and w.start_at<$2 order by w.start_at desc,o.observed_at desc limit 1`,[existing.id,week+'T00:00:00+09:00'])).rows[0];
  const previousGuild=prior?.guild ?? existing?.guild;
  const known=same.find(o=>o.guild===guild && o.raw_values?.membership)?.raw_values.membership;
  const membership=known ?? (week===baseline ? '기존' : !existing ? '신규' : previousGuild!==guild ? '이동' : '기존');
  const member=existing ?? (await db.query('insert into guild_members(name,guild) values($1,$2) returning *',[name,guild])).rows[0];
  const at=rows.find(r=>r.capturedAt)?.capturedAt;
  if (existing && existing.guild!==guild) {
    const newer=await db.query(`select 1 from guild_observations o join guild_weeks w on w.id=o.week_id
      where o.member_id=$1 and w.start_at>$2 union all select 1 from guild_member_history
      where member_id=$1 and at>coalesce($3::timestamptz,$2::timestamptz) limit 1`,[member.id,week+'T00:00:00+09:00',at]);
    if (!newer.rows.length) await db.query('update guild_members set guild=$2 where id=$1',[member.id,guild]);
  }
  if ((!existing || membership==='이동') && !same.some(o=>o.guild===guild))
    await db.query('insert into guild_member_history(member_id,name,guild,active,actor,at) values($1,$2,$3,$4,$5,$6::timestamptz)',[member.id,name,guild,member.active,actor,week+'T00:00:00+09:00']);
  for (const r of pending) {
    const otherScore=same.some(o=>!o.invalid && o.guild!==guild && o.metric===r.metric && o.status==='participated');
    let status='participated';
    if (r.value===null) status=(membership==='신규' || otherScore || r.text==='') ? 'unknown' : 'absent';
    const raw={...r,membership,previousGuild:membership==='이동'?previousGuild:null};
    await db.query(`insert into guild_observations(member_id,week_id,metric,value,status,guild,observed_at,time_basis,source,image_hash,raw_values)
      values($1,$2,$3,$4,$5,$6,coalesce($7::timestamptz,now()),$8,$9,$10,$11)`,
      [member.id,wid,r.metric,r.value,status,guild,r.capturedAt,r.capturedAt?'captured':'registered',r.source,r.imageHash,JSON.stringify(raw)]);
  }
  return {inserted:pending.length,duplicate:rows.length-pending.length};
}

export async function importWeek(db,week,rows,commit=false) {
  const summary={inserted:0,duplicate:0,held:0,review:[]};
  await db.query('begin');
  try {
    await db.query('lock table guild_members,guild_weeks,guild_observations,guild_member_history,guild_audit in exclusive mode');
    const actor=(await db.query("select user_id from operators where active and role='admin' order by username limit 1")).rows[0]?.user_id;
    if (!actor) throw Error('Existing local admin required');
    const wid=await getWeek(db,week), groups=new Map();
    for (const r of rows) {
      if (r.hold) {
        summary.held++;
        summary.review.push({name:r.name,metric:r.metric,reason:r.hold});
        continue;
      }
      if (!groups.has(r.name)) groups.set(r.name,[]);
      groups.get(r.name).push(r);
    }
    for (const [name,group] of groups) {
      const result=await savePerson(db,week,wid,group,actor);
      for (const key of ['inserted','duplicate','held']) summary[key]+=result[key]??0;
      if (result.reason) summary.review.push({name,reason:result.reason});
    }
    if (commit && summary.held) throw Error('등록 보류로 주차 전체 취소: '+JSON.stringify(summary.review));
    if (commit) {
      const matched = await db.query(`select count(*)::int total from jsonb_to_recordset($2::jsonb)
        as r(name text,guild text,metric text,value numeric,"imageHash" text)
        where (select count(*) from guild_observations o join guild_members m on m.id=o.member_id
          where o.week_id=$1 and m.name=r.name and o.guild=r.guild and o.metric=r.metric
            and not o.invalid and o.image_hash=r."imageHash" and o.value is not distinct from r.value)=1`,
        [wid,JSON.stringify(rows)]);
      if (matched.rows[0].total!==rows.length) throw Error('원본 추출값과 DB 불일치: 주차 전체 취소');
    }
    if (summary.inserted) await db.query("insert into guild_audit(actor,kind,detail) values($1,'weekly_image_import',$2)",[actor,JSON.stringify({week,...summary})]);
    await db.query(commit?'commit':'rollback');
    return summary;
  } catch(e) {await db.query('rollback'); throw e;}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const {default:pg}=await import('pg');
  const args=process.argv.slice(2), weeks=args.filter(x=>!x.startsWith('--')).sort();
  const url=new URL(localUrl(process.env.LOCAL_DATABASE_URL));
  if (url.search || url.pathname!=='/postgres') throw Error('Invalid local DB target');
  const db=new pg.Client({host:'127.0.0.1',port:54322,database:'postgres',user:decodeURIComponent(url.username),password:decodeURIComponent(url.password),connectionTimeoutMillis:4000});
  try {
    if (!weeks.length) throw Error('Pass week start dates in YYYY-MM-DD format');
    const batches=[];
    for (const w of weeks) batches.push(await readWeek(w,process.env.WEEKLY_SOURCE_ROOT??'./sample-input'));
    await db.connect();
    for (const [i,w] of weeks.entries()) {
      const commit=args.includes('--commit');
      console.log(w,await importWeek(db,w,batches[i],commit));
      if (commit) console.table((await db.query(`select o.guild,count(*) records,count(distinct member_id) members,
       count(distinct member_id) filter(where raw_values->>'membership'='신규') newcomers,
       count(distinct member_id) filter(where raw_values->>'membership'='이동') transfers
       from guild_observations o join guild_weeks w on w.id=o.week_id where w.start_at=$1 group by o.guild`,[w+'T00:00:00+09:00'])).rows);
    }
  } catch(e) {console.error(e.code??'validation',e.message);process.exitCode=1;}
  finally {await db.end();}
}
