const DAY_MS=86400000;
export const V4_FIGHTERS=Object.freeze([
 {id:'savchenko',name:'Савченко',rarity:'Редкий',hp:125,speed:4.8,weapon:{name:'ПП «Шершень»',damage:13,rate:105,mag:32,reserve:160,reload:1.45,spread:.045,speed:25},ability:null,upgrade6:'burn'},
 {id:'yura',name:'Юра',rarity:'Эпический',hp:165,speed:4.2,weapon:{name:'Дробовик «Гром»',damage:9,pellets:7,rate:720,mag:7,reserve:42,reload:2.05,spread:.22,speed:18},ability:null,upgrade6:'freeze'},
 {id:'metlitsky',name:'Метлицкий',rarity:'Легендарный',hp:150,speed:4.5,weapon:{name:'Импульсная винтовка',damage:31,rate:430,mag:24,reserve:96,reload:1.8,spread:.018,speed:28},ability:{id:'overload',name:'Перегрузка',duration:5,cooldown:22},upgrade6:'chain'},
 {id:'chernikov',name:'Черников',rarity:'Эпический',hp:145,speed:4.6,weapon:{name:'Карабин «Сокол»',damage:24,rate:560,mag:20,reserve:80,reload:1.65,spread:.01,speed:31},ability:null,upgrade6:'pierce'},
 {id:'trebush',name:'Требуш',rarity:'Редкий',hp:190,speed:3.8,weapon:{name:'Тяжёлый пулемёт',damage:17,rate:125,mag:90,reserve:360,reload:3.1,spread:.08,speed:22},ability:null,upgrade6:'burn'},
 {id:'kutik',name:'Кутик',rarity:'Редкий',hp:110,speed:5.2,weapon:{name:'Лёгкий автомат',damage:11,rate:95,mag:28,reserve:140,reload:1.35,spread:.06,speed:25},ability:null,upgrade6:'freeze'}
]);
export const UPGRADE_COSTS=Object.freeze({
 rare:Object.freeze([120,220,360,560,800]),
 epic:Object.freeze([180,320,520,780,1100]),
 legendary:Object.freeze([260,460,720,1050,1500])
});
export const AWAKENING_COST=Object.freeze({rare:{dust:150,coins:1000},epic:{dust:220,coins:1500},legendary:{dust:300,coins:2200}});
export function rarityKey(rarity){return rarity==='Легендарный'?'legendary':rarity==='Эпический'||rarity==='Эпик'?'epic':'rare';}
export function upgradeWeaponProgress(progress,rarity,coins,dust=0){
 const level=Math.max(1,Math.min(6,Number(progress)||1)),key=rarityKey(rarity);
 if(level>=6)return {ok:false,reason:'max',level,coins,dust};
 if(level===5){const cost=AWAKENING_COST[key];if(coins<cost.coins||dust<cost.dust)return {ok:false,reason:'funds',level,coins,dust,cost};return {ok:true,level:6,coins:coins-cost.coins,dust:dust-cost.dust,cost};}
 const price=UPGRADE_COSTS[key][level-1];if(coins<price)return {ok:false,reason:'funds',level,coins,dust,cost:{coins:price,dust:0}};
 return {ok:true,level:level+1,coins:coins-price,dust,cost:{coins:price,dust:0}};
}
export function getCrateDust(type,roll){
 const min=type==='tactical'?11:1,max=type==='tactical'?30:10;
 return Math.floor(Math.max(0,Math.min(.999999,Number(roll)||0))*(max-min+1))+min;
}
export function buildSummerCampaign(){
 const start=Date.UTC(2027,5,1),end=Date.UTC(2027,7,31),skip=new Set(['2027-06-20','2027-07-18']),levels=[];
 for(let t=start;t<=end;t+=DAY_MS){const date=new Date(t).toISOString().slice(0,10);if(skip.has(date))continue;levels.push({level:levels.length+1,date,reward:Math.round((60+levels.length*12)*3),enemyFaction:'alien'});}
 if(levels.length!==90)throw new Error('Summer campaign must contain exactly 90 levels');
 const returningBosses=[
  {id:'loginova',name:'Логинатор',hp:2600,damage:22,speed:1.3,ability:'Инопланетный рывок'},
  {id:'mazaleva',name:'Мазелина',hp:3200,damage:24,speed:1.0,ability:'Ядовитая туманность'},
  {id:'kornaukhova',name:'Корноух',hp:3900,damage:26,speed:1.08,ability:'Двойная огненная зона'},
  {id:'dimdimych',name:'ДымДымыч',hp:4600,damage:28,speed:.92,ability:'Гравитационный удар'},
  {id:'khimik',name:'Химозавр',hp:5400,damage:29,speed:1.12,ability:'Кислотный выброс'},
  {id:'chervyakova',name:'Червяшкина',hp:6200,damage:28,speed:.96,ability:'Регенерация и кислота'},
  {id:'krivosheeva',name:'Кривошумова',hp:7600,damage:31,speed:1.05,ability:'Кровавый натиск'},
  {id:'kosinets',name:'Космолёд',hp:9000,damage:34,speed:1.12,ability:'Ледяная ловушка'},
  {id:'zhuravskaya',name:'Журавельская',hp:10800,damage:36,speed:1.2,ability:'Ядовитое облако'}
 ];
 returningBosses.forEach((boss,index)=>{const levelIndex=(index+1)*9-1;levels[levelIndex]={...levels[levelIndex],boss:{...boss,alien:true,difficulty:'ИНОПЛАНЕТНЫЙ'}};});
 levels[89]={...levels[89],season:'summer',boss:{id:'kohova-alien',name:'Кохова',hp:30000,damage:38,speed:.9,ability:'Инопланетный натиск',alien:true,difficulty:'ФИНАЛ 12/10'},finale:[{id:'kohova-alien',name:'Кохова',hp:30000},{id:'ufo',name:'Летающая тарелка',hp:20000,damage:32,speed:1.15,ability:'Орбитальный залп'}]};
 return levels;
}
export function getMoscowDayKey(timestamp=Date.now()){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date(timestamp));
 const value=Object.fromEntries(parts.map(part=>[part.type,part.value]));
 const date=new Date(Date.UTC(Number(value.year),Number(value.month)-1,Number(value.day))-(Number(value.hour)<12?DAY_MS:0));
 return date.toISOString().slice(0,10);
}
export function getDailyMissionSet(timestamp=Date.now()){
 const day=getMoscowDayKey(timestamp),seed=Number(day.replaceAll('-',''));
 const pool=[
  {id:'alien-hunt',title:'Охота',description:'Уничтожь 25 противников',target:25,reward:220},
  {id:'survivor',title:'До рассвета',description:'Выиграй 1 бой',target:1,reward:300},
  {id:'ability',title:'Тактический ход',description:'Используй способность 3 раза',target:3,reward:260},
  {id:'boss',title:'Охотник на главарей',description:'Победи босса',target:1,reward:450},
  {id:'campaign',title:'Продвижение',description:'Пройди 2 уровня кампании',target:2,reward:350}
 ];
 const offset=seed%pool.length;
 return {day,resetAt:'12:00 Europe/Moscow',missions:[0,1,2].map(i=>({...pool[(offset+i)%pool.length]}))};
}
