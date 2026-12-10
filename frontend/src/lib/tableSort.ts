import type {rankPerformance} from './ranking.ts';
export type EvaluationSort = 'name'|'powerValue'|'growth'|'growthRate'|'raidScore'|'warScore'|'powerRank'|'raidRank'|'warRank'|'contentRank'|'rankDifference'|'commonCount'|'absent';
export type Direction = 'asc'|'desc';
type Row=ReturnType<typeof rankPerformance>[number];
export function defaultDirection(key:string):Direction {return key==='name'||key.endsWith('Rank')||key.endsWith('-rank')?'asc':'desc';}
export function sortEvaluation(rows:Row[],key:EvaluationSort,direction:Direction){
 const value=(r:Row)=>key==='name'?r.m.name:key==='growthRate'?(r.growth!==null&&r.first?.value&&BigInt(r.first.value)!==0n?{n:r.growth,d:BigInt(r.first.value)}:null):r[key];
 return [...rows].sort((a,b)=>{
  const x=value(a),y=value(b);
  if(x==null||y==null)return x==null?(y==null?a.m.name.localeCompare(b.m.name,'ko'):1):-1;
  let cmp=0;
  if(typeof x==='string'&&typeof y==='string')cmp=x.localeCompare(y,'ko');
  else if(typeof x==='object'&&typeof y==='object'){const left=x.n*y.d,right=y.n*x.d;cmp=left===right?0:left>right?1:-1;}
  else cmp=x===y?0:x>y?1:-1;
  return cmp ? cmp*(direction==='asc'?1:-1):a.m.name.localeCompare(b.m.name,'ko');
 });
}
