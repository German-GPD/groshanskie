const DAY=86400000;
const MONTH_DIFFICULTY=Object.freeze({8:0,9:1,10:2,11:4,0:5,1:6,2:8,3:10,4:11});
const SEASONS=Object.freeze({8:'autumn',9:'autumn',10:'autumn',11:'winter',0:'winter',1:'winter',2:'spring',3:'spring',4:'spring'});
const dateKey=date=>date.toISOString().slice(0,10);
const SCHOOL_HOLIDAYS=Object.freeze([['2026-11-01','2026-11-08'],['2026-12-26','2027-01-10'],['2027-03-21','2027-03-28']]);
const isSchoolHoliday=key=>SCHOOL_HOLIDAYS.some(([start,end])=>key>=start&&key<=end);

export function buildCampaignLevels({start,end,bosses={},miniBosses=[],miniBossLevels={}}){
  const bossDates=new Set(Object.keys(bosses));
  const levels=[];
  for(let timestamp=start;timestamp<=end;timestamp+=DAY){
    const date=new Date(timestamp);
    const key=dateKey(date);
    const weekday=date.getUTCDay();
    if((weekday===0||weekday===6||isSchoolHoliday(key))&&!bossDates.has(key))continue;
    const level=levels.length+1;
    const monthIndex=date.getUTCMonth();
    const miniIndex=miniBossLevels[level];
    levels.push({
      level,date:key,
      label:date.toLocaleDateString('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'}),
      month:date.toLocaleDateString('ru-RU',{timeZone:'UTC',month:'long'}),
      monthIndex,weekday,season:SEASONS[monthIndex]||'spring',
      boss:bosses[key]||null,
      miniBoss:miniIndex===undefined?null:miniBosses[miniIndex]||null,
      reward:60+level*12
    });
  }
  return levels;
}
export function getCampaignMonthDifficulty(stage){return MONTH_DIFFICULTY[stage?.monthIndex]??0;}
export function getCampaignWave(elapsed,duration=100){
  if(!Number.isFinite(elapsed)||!Number.isFinite(duration)||duration<=0)return 1;
  return Math.max(1,Math.min(5,Math.floor(Math.max(0,elapsed)/duration*5)+1));
}
export function getCampaignScaling(stage,wave=1){
  const score=getCampaignMonthDifficulty(stage),waveStep=Math.max(0,Math.min(4,Math.floor(wave)-1));
  return {score,hp:1+score*.085+waveStep*.10,damage:1+score*.06+waveStep*.065,speed:1+score*.025+waveStep*.035,spawn:1+score*.055+waveStep*.11,intelligence:1+score*.075+waveStep*.06};
}
