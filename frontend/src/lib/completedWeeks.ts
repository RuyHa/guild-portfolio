import type {Week,State} from './domain.ts';
const day=86400000;
export function completedWeeks(now=Date.now()):Week[]{
 const kst=new Date(now+9*3600000);
 const midnight=Date.UTC(kst.getUTCFullYear(),kst.getUTCMonth(),kst.getUTCDate())-9*3600000;
 const monday=midnight-((kst.getUTCDay()+6)%7)*day;
 return Array.from({length:4},(_,i)=>{
  const start=monday-(i+1)*7*day,end=monday-i*7*day;
  const date=new Date(start+9*3600000).toISOString().slice(0,10);
  return {id:`00000000-0000-4000-8000-${date.replaceAll('-','').padStart(12,'0')}`,label:date,start:new Date(start).toISOString(),end:new Date(end).toISOString()};
 });
}
export function completedRange(count:number,now=Date.now(),singleWeek=false){
 const weeks=completedWeeks(now);const date=(ms:number)=>new Date(ms+9*3600000).toISOString().slice(0,10);
 return {from:date(+new Date(weeks[count-1].start)),to:date(+new Date(weeks[singleWeek ? count-1 : 0].end)-1)};
}
export function withCompletedWeeks(s:State,now=Date.now()):State{
 const weeks=[...s.weeks];
 for(const w of completedWeeks(now))if(!weeks.some(x=>+new Date(x.start)===+new Date(w.start)&&+new Date(x.end)===+new Date(w.end)))weeks.push(w);
 return {...s,weeks:weeks.sort((a,b)=>a.start.localeCompare(b.start))};
}
export function canRegisterCompleted(w:Week,now:number){return completedWeeks(now).some(x=>+new Date(x.start)===+new Date(w.start)&&+new Date(x.end)===+new Date(w.end));}

export function weeklyRecordState(state: State, week: Week, guild: string): State {
  const weekIds = new Set(state.weeks.filter(w => Date.parse(w.start) === Date.parse(week.start)).map(w => w.id));
  const observations = state.observations.filter(o =>
    weekIds.has(o.weekId) && !o.invalid && (guild === "통합" || o.guild === guild)
  );
  const affiliations = new Map(observations.map(o => [o.memberId, o.guild]));
  const members = state.members.flatMap(m => {
    const affiliation = affiliations.get(m.id);
    return affiliation ? [{ ...m, guild: affiliation, active: true }] : [];
  });
  return { ...state, members, observations };
}
