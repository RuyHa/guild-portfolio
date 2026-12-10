import { amount } from './domain.ts';
import type { rangeStats } from './periods.ts';
type Row = ReturnType<typeof rangeStats>[number];
export function scoreMean(row: Row, metric: 'raid' | 'war') {
 const values=row.selected.filter(x=>x[metric]&&x.r[metric]?.status==='participated'&&x.r[metric]?.value!=null).map(x=>BigInt(x.r[metric]!.value!));
 return values.length?values.reduce((a,b)=>a+b,0n)/BigInt(values.length):null;
}
export function rankPerformance(rows: Row[], guild: string = "통합") {
 const base=rows.filter(r=>!r.isNew && (guild === "통합" || r.m.guild === guild)).map(r=>({...r,powerValue:r.last?.value?BigInt(r.last.value):null,raidScore:scoreMean(r,'raid'),warScore:scoreMean(r,'war')}));
 const active = base.filter(r => r.m.active);
 type ScoreKey = 'powerValue' | 'raidScore' | 'warScore';
 function rank(row: typeof base[number], key: ScoreKey) {
   const value = row[key];
   if (!row.m.active || value === null) return null;
   return 1 + active.filter(other => other[key] !== null && other[key] > value).length;
 }
 return base.map(r => {
   const powerRank = rank(r, 'powerValue');
   const raidRank = rank(r, 'raidScore');
   const warRank = rank(r, 'warScore');
   const contentRank = !r.absent && powerRank !== null && raidRank !== null && warRank !== null
     ? (raidRank + warRank) / 2 : null;
   return {...r, powerRank, raidRank, warRank, contentRank,
     rankDifference: contentRank !== null && powerRank !== null ? powerRank - contentRank : null};
 });
}
export function contentScoreLabel(row: ReturnType<typeof rankPerformance>[number], metric: 'raid' | 'war') {
 const value = metric === 'raid' ? row.raidScore : row.warScore;
 const missed = row.absences[metric];
 if (value === null) return missed ? '미참여' : '—';
 const score = amount(value.toString());
 return missed ? score + ' · 미참여 ' + missed + '회' : score;
}
export function placementCandidates(rows: ReturnType<typeof rankPerformance>, capacity:number) {
 const pool=rows.filter(r=>r.m.guild!=="꿀떡"&&r.eligible&&r.contentRank!==null);
 const both=pool.filter(r=>r.raidRank!<=capacity&&r.warRank!<=capacity);
 const single=pool.filter(r=>(r.raidRank!<=capacity)!==(r.warRank!<=capacity)).sort((a,b)=>a.powerValue===b.powerValue?0:a.powerValue!>b.powerValue!?-1:1);
 const remaining=Math.max(0,capacity-both.length);
 const tied=both.length>capacity || (remaining>0&&single.length>remaining&&single[remaining-1].powerValue===single[remaining].powerValue);
 const selected=new Set([...both,...single.slice(0,remaining)].map(r=>r.m.id));
 // Never demote to fill unfilled slots or resolve a boundary tie automatically.
 const full=!tied&&selected.size===capacity;
 return {tied,selectedCount:selected.size,rows:pool.map(r=>({...r,target:selected.has(r.m.id)?'지존':full?'좀쓴':r.m.guild})).filter(r=>!tied&&r.m.guild!==r.target)};
}

// Rank each reference content independently, using the displayed guild population.
export function referenceRanks(rows: Row[], metric: 'boss' | 'training' | 'wanted') {
 const pool=rows.filter(r=>r.m.active && !r.isNew).flatMap(r=>{
  const record=r.references.find(x=>x.metric===metric)?.latest;
  return record?.status==='participated' && record.value!=null
   ? [{id:r.m.id,value:BigInt(record.value)}] : [];
 });
 return new Map(pool.map(r=>[r.id,1+pool.filter(other=>other.value>r.value).length]));
}

export function sortReferences<T extends Row>(rows: T[], metric: 'boss' | 'training' | 'wanted' | 'name', direction: 'desc' | 'asc') {
 const value=(r:T)=>{const o=r.references.find(x=>x.metric===metric)?.latest;return o?.status==='participated' && o.value!=null?BigInt(o.value):null;};
 return [...rows].sort((a,b)=>{
  if(metric==='name') return a.m.name.localeCompare(b.m.name,'ko')*(direction==='asc'?1:-1);
  const x=value(a),y=value(b);
  if(x===y) return a.m.name.localeCompare(b.m.name,'ko');
  if(x===null)return 1;
  if(y===null)return -1;
  return (x>y?1:-1)*(direction==='asc'?1:-1);
 });
}

export function rankLabel(v: number | null | undefined) { return v == null ? "—" : v + "위"; }
export function differenceLabel(v: number | null) { return v === null ? "—" : v > 0 ? "+" + v : String(v); }
