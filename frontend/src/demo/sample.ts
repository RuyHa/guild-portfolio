import { completedWeeks } from '../lib/completedWeeks.ts';
import type { Guild, Metric, State } from '../lib/domain.ts';

// Entirely synthetic: no production records, names, identifiers or captured scores.
// Relative weeks keep a fresh clone useful after the original development date.
export function sampleState(now = Date.now()): State {
  const weeks = completedWeeks(now);
  const guilds: Guild[] = ['지존', '좀쓴', '꿀떡'];
  const members = Array.from({length: 18}, (_, i) => ({
    id: `10000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    name: `샘플모험가${String(i + 1).padStart(2, '0')}`,
    guild: guilds[Math.floor(i / 6)], active: i !== 17,
  }));
  const metrics: Metric[] = ['power', 'raid', 'war', 'boss', 'training', 'wanted'];
  const bases = [12000000000000000n, 240000000000n, 120000000000n, 8000000000n, 12000000n, 3000n];
  const observations: State['observations'] = [];
  const history: NonNullable<State['history']> = [];
  for (const [i, m] of members.entries()) {
    const initial = i === 16 ? weeks[0].start : new Date(Date.parse(weeks[3].start) - 7 * 86400000).toISOString();
    history.push({kind:'initial', memberId:m.id, name:m.name, guild:i === 0 ? '좀쓴' : m.guild, active:true, at:initial});
    if (i === 0) history.push({kind:'change', memberId:m.id, name:m.name, guild:m.guild, active:true, at:weeks[0].start});
    if (i === 17) history.push({kind:'change', memberId:m.id, name:m.name, guild:m.guild, active:false, at:weeks[0].start});
    for (const [w, week] of weeks.entries()) {
      if ((i === 16 && w > 0) || (i === 17 && w === 0)) continue;
      for (const [k, metric] of metrics.entries()) {
        const status = i === 3 && w === 0 && metric === 'raid' ? 'absent'
          : i === 5 && w === 1 && metric === 'war' ? 'unknown' : 'participated';
        const value = (bases[k] * BigInt((24 - i) * (10 - w) + ((i * 7 + k * 3) % 13)) / 10n).toString();
        observations.push({id:`sample-${i}-${w}-${metric}`,memberId:m.id,weekId:week.id,metric,
          value:status === 'participated' ? value : null,status,guild:i === 0 && w > 0 ? '좀쓴' : m.guild,
          observedAt:week.start,invalid:false,source:'합성 샘플 데이터',raw:i === 16 ? {membership:'신규'} : {}});
      }
    }
  }
  return {members,weeks,observations,history,role:'admin',placements:[],audit:[],
    blacklist:[{id:'sample-blacklist',name:'샘플기록01',reason:'화면 설명용 가상 기록',date:weeks[0].start,active:true}],
    calendar:{version:0,events:[],rules:[{kind:'토벌전',day:1,time:'00:00',endDay:0,endTime:'23:59',verified:false,source:'가상 반복 일정'}]},
  };
}
