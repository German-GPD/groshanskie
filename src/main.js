import * as THREE from 'three';
import { buildCampaignLevels, getCampaignScaling, getCampaignWave } from './campaign.js';
import { chooseCampaignZombieKind, getZombieArchetype } from './zombies.js';
import { initMapTools, validateCommunityMap } from './map-editor.js';
import { V4_FIGHTERS, getCrateDust, getDailyMissionSet, buildSummerCampaign, upgradeWeaponProgress, UPGRADE_COSTS, AWAKENING_COST, rarityKey } from './v4-systems.js';
const SETTINGS_KEY='groshanskie_settings_v1';
const SETTINGS_DEFAULTS={musicEnabled:true,musicVolume:22,sfxEnabled:true,sfxVolume:65,graphicsQuality:'auto',graphicsResolution:'auto',language:'ru'};
const clampSetting=value=>Math.max(0,Math.min(100,Math.round(Number(value)||0)));
function loadSettings(){let saved={};try{const parsed=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}');if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))saved=parsed;}catch{}return {...SETTINGS_DEFAULTS,musicEnabled:typeof saved.musicEnabled==='boolean'?saved.musicEnabled:SETTINGS_DEFAULTS.musicEnabled,musicVolume:clampSetting(saved.musicVolume??SETTINGS_DEFAULTS.musicVolume),sfxEnabled:typeof saved.sfxEnabled==='boolean'?saved.sfxEnabled:SETTINGS_DEFAULTS.sfxEnabled,sfxVolume:clampSetting(saved.sfxVolume??SETTINGS_DEFAULTS.sfxVolume),graphicsQuality:['auto','low','medium','high','ultra'].includes(saved.graphicsQuality)?saved.graphicsQuality:SETTINGS_DEFAULTS.graphicsQuality,graphicsResolution:['auto','720p','1080p','1440p'].includes(saved.graphicsResolution)?saved.graphicsResolution:SETTINGS_DEFAULTS.graphicsResolution,language:['ru','en','be'].includes(saved.language)?saved.language:SETTINGS_DEFAULTS.language};}
let audioSettings=loadSettings();
let audioContext=null,musicMaster=null,musicStarted=false,musicInterval=null,musicOscillators=[],bossMusicTimer=null,bossMusicActive=false,bossMusicNodes=[];
function startMusic(){
 if(!audioSettings.musicEnabled||audioSettings.musicVolume<=0)return;
 const AudioEngine=window.AudioContext||window.webkitAudioContext;if(!AudioEngine)return;
 try{
  if(!audioContext)audioContext=new AudioEngine();
  if(audioContext.state==='suspended')audioContext.resume();
  if(musicStarted){if(musicMaster)musicMaster.gain.setTargetAtTime(audioSettings.musicVolume/100*.55,audioContext.currentTime,.12);return;}
  musicMaster=audioContext.createGain();musicMaster.gain.value=audioSettings.musicVolume/100*.55;musicMaster.connect(audioContext.destination);
  const filter=audioContext.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;filter.Q.value=.7;filter.connect(musicMaster);
  for(const [frequency,type,level] of [[55,'triangle',.12],[82.41,'sine',.055],[110,'sine',.025]]){
   const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();oscillator.type=type;oscillator.frequency.value=frequency;gain.gain.value=level;oscillator.connect(gain);gain.connect(filter);oscillator.start();musicOscillators.push(oscillator,gain);
  }
  const notes=[110,130.81,146.83,98,123.47,146.83,164.81,110];let step=0;
  const playNote=()=>{if(!audioContext||!musicMaster)return;const now=audioContext.currentTime,osc=audioContext.createOscillator(),env=audioContext.createGain();osc.type='sine';osc.frequency.value=notes[step++%notes.length];env.gain.setValueAtTime(.0001,now);env.gain.exponentialRampToValueAtTime(.035,now+.18);env.gain.exponentialRampToValueAtTime(.0001,now+1.35);osc.connect(env);env.connect(filter);osc.start(now);osc.stop(now+1.4);};
  playNote();musicInterval=setInterval(playNote,1450);musicStarted=true;
 }catch(error){console.warn('Music engine unavailable:',error);}
}
function startBossMusic(){
 if(bossMusicActive||!audioSettings.musicEnabled||audioSettings.musicVolume<=0)return;startMusic();if(!audioContext||!musicMaster)return;bossMusicActive=true;
 try{const now=audioContext.currentTime,drone=audioContext.createOscillator(),droneGain=audioContext.createGain();drone.type='triangle';drone.frequency.value=43.65;droneGain.gain.value=.055*audioSettings.musicVolume/100;drone.connect(droneGain);droneGain.connect(musicMaster);drone.start(now);bossMusicNodes.push({oscillator:drone,gain:droneGain});const notes=[55,65.41,49,73.42,55,41.2];let step=0;const playNote=()=>{if(!bossMusicActive||!audioContext||!musicMaster)return;const t=audioContext.currentTime,osc=audioContext.createOscillator(),env=audioContext.createGain();osc.type='sawtooth';osc.frequency.setValueAtTime(notes[step++%notes.length],t);osc.frequency.exponentialRampToValueAtTime(27,t+1.1);env.gain.setValueAtTime(.0001,t);env.gain.exponentialRampToValueAtTime(.045*audioSettings.musicVolume/100,t+.12);env.gain.exponentialRampToValueAtTime(.0001,t+1.25);osc.connect(env);env.connect(musicMaster);osc.onended=()=>{osc.disconnect();env.disconnect();};osc.start(t);osc.stop(t+1.3);};playNote();bossMusicTimer=setInterval(playNote,1800);}catch(error){bossMusicActive=false;}
}
function stopBossMusic(){
 bossMusicActive=false;if(bossMusicTimer){clearInterval(bossMusicTimer);bossMusicTimer=null;}for(const node of bossMusicNodes){try{node.oscillator.stop();node.oscillator.disconnect();node.gain.disconnect();}catch{}}bossMusicNodes=[];
}
function stopMusic(){
 if(musicInterval){clearInterval(musicInterval);musicInterval=null;}
 if(!musicStarted)return;
 try{musicOscillators.forEach(node=>{if(node.stop)node.stop();node.disconnect();});musicOscillators=[];musicMaster?.disconnect();}catch{}
 musicMaster=null;musicStarted=false;
}
function updateAudioSettings(){
 if(audioSettings.musicEnabled&&audioSettings.musicVolume>0){if(musicStarted&&musicMaster)musicMaster.gain.setTargetAtTime(audioSettings.musicVolume/100*.55,audioContext.currentTime,.12);else startMusic();}
 else{stopBossMusic();stopMusic();}
}
function playSfx(kind,weaponId='ak'){
 if(!audioSettings.sfxEnabled||audioSettings.sfxVolume<=0)return;
 const AudioEngine=window.AudioContext||window.webkitAudioContext;if(!AudioEngine)return;
 try{if(!audioContext)audioContext=new AudioEngine();if(audioContext.state==='suspended')audioContext.resume();const profiles={ak:[145,58,.09,'sawtooth',.045],m4:[175,72,.075,'square',.04],shotgun:[95,38,.19,'sawtooth',.075],rifle:[82,32,.22,'triangle',.065],molotov:[135,62,.13,'sawtooth',.045],minigun:[205,88,.05,'square',.035],reload:[560,260,.14,'triangle',.035],pickup:[470,920,.17,'sine',.04],hit:[105,48,.12,'square',.055],boss:[92,34,.48,'sawtooth',.075],cricket:[2100,1450,.24,'sine',.018],zombie:[95,42,.28,'sawtooth',.035],alien:[440,120,.32,'triangle',.04],win:[420,880,.34,'sine',.045]};const p=kind==='shot'?profiles[weaponId]||profiles.ak:profiles[kind]||profiles.hit;const now=audioContext.currentTime,osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.type=p[3];osc.frequency.setValueAtTime(p[0],now);osc.frequency.exponentialRampToValueAtTime(Math.max(20,p[1]),now+p[2]);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(p[4]*audioSettings.sfxVolume/100,now+.008);gain.gain.exponentialRampToValueAtTime(.0001,now+p[2]);osc.connect(gain);gain.connect(audioContext.destination);osc.start(now);osc.stop(now+p[2]+.01);}catch(error){/* Audio is optional; gameplay must continue if unavailable. */}
}

const $ = (s) => document.querySelector(s);
const languageCopy={
 ru:{navHome:'Обзор',navArmory:'Арсенал',navFighters:'Бойцы',navCrates:'Ящики',navMissions:'Задания',navCampaign:'Карта уровней',navDifficulty:'Сложность',navRecords:'Статистика',navCheats:'Чит-коды',navSettings:'Настройки',settingsTitle:'Настройки',settingsDesc:'Настрой игру под своё устройство и предпочтения.',audioTitle:'Звук и музыка',musicEnabled:'Фоновая музыка',musicVolume:'Громкость музыки',sfxEnabled:'Звуковые эффекты',sfxVolume:'Громкость эффектов',testSound:'Проверить звук',graphicsTitle:'Графика',qualityLabel:'Качество графики',resolutionLabel:'Разрешение рендера',graphicsNote:'Авто подбирает качество по устройству. Ультра: тени 4096 px, рендер до 2× и текстуры 2K; нужна мощная видеокарта.',languageTitle:'Язык',languageLabel:'Язык интерфейса',languageNote:'Язык сохраняется в этом браузере и применяется сразу к основным элементам интерфейса.',saved:'Изменения сохраняются автоматически.'},
 en:{navHome:'Overview',navArmory:'Armory',navFighters:'Fighters',navCrates:'Crates',navMissions:'Missions',navCampaign:'Level map',navDifficulty:'Difficulty',navRecords:'Statistics',navCheats:'Cheats',navSettings:'Settings',settingsTitle:'Settings',settingsDesc:'Tune the game to your device and preferences.',audioTitle:'Audio',musicEnabled:'Background music',musicVolume:'Music volume',sfxEnabled:'Sound effects',sfxVolume:'Effects volume',testSound:'Test sound',graphicsTitle:'Graphics',qualityLabel:'Graphics quality',resolutionLabel:'Render resolution',graphicsNote:'Graphics apply on the next match. Auto adapts to your device. Ultra enables 4096 px shadows, up to 2× render scale and 2K ground textures.',languageTitle:'Language',languageLabel:'Interface language',languageNote:'Your language is saved in this browser and applied to key interface elements.',saved:'Changes are saved automatically.'},
 be:{navHome:'Агляд',navArmory:'Арсенал',navFighters:'Байцы',navCrates:'Скрыні',navMissions:'Заданні',navCampaign:'Карта ўзроўняў',navDifficulty:'Складанасць',navRecords:'Статыстыка',navCheats:'Чыты',navSettings:'Налады',settingsTitle:'Налады',settingsDesc:'Наладзь гульню пад сваю прыладу і перавагі.',audioTitle:'Гук і музыка',musicEnabled:'Фонавая музыка',musicVolume:'Гучнасць музыкі',sfxEnabled:'Гукавыя эфекты',sfxVolume:'Гучнасць эфектаў',testSound:'Праверыць гук',graphicsTitle:'Графіка',qualityLabel:'Якасць графікі',resolutionLabel:'Разрозненне рэндэру',graphicsNote:'Налады ўжываюцца ў наступным баі. Ультра: цені 4096 px, рэндэр да 2× і тэкстуры 2K; патрэбна магутная відэакарта.',languageTitle:'Мова',languageLabel:'Мова інтэрфейсу',languageNote:'Мова захоўваецца ў гэтым браўзеры і адразу ўжываецца да асноўных элементаў інтэрфейсу.',saved:'Змены захоўваюцца аўтаматычна.'}
};
function applyLanguage(){
 const lang=languageCopy[audioSettings.language]?audioSettings.language:'ru',copy=languageCopy[lang];document.documentElement.lang=lang;
 const navKeys=['navHome','navArmory','navFighters','navCrates','navMissions','navCampaign','navDifficulty','navRecords','navCheats','navSettings'];
 const navViews=['home','armory','fighters','crates','missions','campaign','difficulty','records','cheats','settings'];
 navViews.forEach((view,i)=>{const button=document.querySelector('.nav-btn[data-view="'+view+'"]');if(button)button.textContent=copy[navKeys[i]];});
 document.querySelectorAll('[data-i18n]').forEach(node=>{const key=node.dataset.i18n;if(copy[key])node.textContent=copy[key];});
 const quality=document.querySelector('#graphics-quality');if(quality){const labels=lang==='en'?['Auto','Low','Medium','High','Ultra']:lang==='be'?['Аўта','Нізкая','Сярэдняя','Высокая','Ультра']:['Авто','Низкое','Среднее','Высокое','Ультра'];[...quality.options].forEach((option,i)=>option.textContent=labels[i]);}
 const resolution=document.querySelector('#graphics-resolution');if(resolution&&resolution.options[0])resolution.options[0].textContent=lang==='en'?'Auto':lang==='be'?'Аўта':'Авто';
 const saved=document.querySelector('#settings-saved');if(saved)saved.textContent=copy.saved;
}
function persistSettings(){
 try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(audioSettings));}catch{}
 updateAudioSettings();applyLanguage();
 const saved=document.querySelector('#settings-saved');if(saved)saved.textContent=languageCopy[audioSettings.language]?.saved||languageCopy.ru.saved;
}
function initSettings(){
 const controls={'music-enabled':'musicEnabled','music-volume':'musicVolume','sfx-enabled':'sfxEnabled','sfx-volume':'sfxVolume','graphics-quality':'graphicsQuality','graphics-resolution':'graphicsResolution','game-language':'language'};
 for(const [id,key] of Object.entries(controls)){const el=document.getElementById(id);if(!el)continue;const value=audioSettings[key];if(el.type==='checkbox')el.checked=Boolean(value);else el.value=String(value);}
 const musicValue=document.getElementById('music-volume-value'),sfxValue=document.getElementById('sfx-volume-value');
 const updateLabels=()=>{if(musicValue)musicValue.textContent=audioSettings.musicVolume+'%';if(sfxValue)sfxValue.textContent=audioSettings.sfxVolume+'%';};
 updateLabels();
 for(const [id,key] of Object.entries(controls)){const el=document.getElementById(id);if(!el)continue;el.addEventListener(el.type==='range'?'input':'change',()=>{audioSettings[key]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;updateLabels();persistSettings();if(key==='graphicsQuality'||key==='graphicsResolution')toast('Графика применится при следующем запуске боя.');});}
 document.getElementById('test-sound')?.addEventListener('click',()=>{if(!audioSettings.sfxEnabled){toast('Сначала включи звуковые эффекты.');return;}playSfx('win');});
 applyLanguage();
}
document.addEventListener('pointerdown',()=>{if(audioSettings.musicEnabled)startMusic();},{once:true});

const STORAGE = 'groshanskie_survival_save_v2';
const ACCOUNT_LIST_KEY='groshanskie_accounts_v1';
let activeAccount=null;
let accountDatabase={};
const mapDefinitions=[{id:'quarantine',name:'Зона карантина',subtitle:'Текущая территория'},{id:'school',name:'Гимназия №1',subtitle:'Школьный двор'},{id:'city',name:'Городской квартал',subtitle:'Улицы и дворы'},{id:'factory',name:'Заброшенный завод',subtitle:'Промзона'},{id:'forest',name:'Лесная окраина',subtitle:'Дорога и дачи'}];
const miniBosses=[{id:'loginova',name:'Логинатор',ability:'Рывок охотника',hp:980,damage:16,speed:1.55},{id:'mazaleva',name:'Мазелина',ability:'Ядовитое облако',hp:1120,damage:18,speed:1.05},{id:'kornaukhova',name:'Корноух',ability:'Призыв бегунов',hp:1250,damage:17,speed:1.12},{id:'dimdimych',name:'ДымДымыч',ability:'Сокрушительный удар',hp:1450,damage:22,speed:.88},{id:'khimik',name:'Химозавр',ability:'Кислотный выброс',hp:1180,damage:20,speed:1.18},{id:'chervyakova',name:'Червяшкина',ability:'Регенерация',hp:1550,damage:18,speed:.96}];
const seasonBosses={'2026-10-31':{id:'krivosheeva',name:'Кривошумова',ability:'Кровавый натиск',season:'autumn',hp:2600,damage:27,speed:1.05,difficulty:'4/10'},'2026-12-25':{id:'kosinets',name:'Космолёд',ability:'Ледяной порыв',season:'winter',hp:3600,damage:31,speed:1.12,difficulty:'6/10'},'2027-04-01':{id:'zhuravskaya',name:'Журавельская',ability:'Ядовитое облако',season:'spring',hp:4900,damage:36,speed:1.2,difficulty:'8/10'},'2027-05-31':{id:'kohova',name:'Конговая',ability:'Последний натиск',season:'final',hp:18500,damage:48,speed:1.42,difficulty:'11/10'}};
const miniBossLevels={15:0,30:1,46:2,75:3,90:4,105:5},campaignStart=Date.UTC(2026,8,1),campaignEnd=Date.UTC(2027,4,31);
const campaignLevels=buildCampaignLevels({start:campaignStart,end:campaignEnd,bosses:seasonBosses,miniBosses,miniBossLevels});
const summerLevels=buildSummerCampaign();

const weapons = [
  {id:'ak',name:'АК-74М',rarity:'Обычный',price:0,damage:27,rate:145,spread:.035,mag:30,reserve:120,reload:1.55,speed:22,mark:'АК'},
  {id:'m4',name:'M4A1',rarity:'Редкий',price:1800,damage:23,rate:105,spread:.025,mag:30,reserve:120,reload:1.4,speed:24,mark:'M4'},
  {id:'shotgun',name:'Дробовик',rarity:'Эпик',price:3800,damage:17,rate:650,spread:.19,pellets:8,mag:8,reserve:48,reload:1.9,speed:19,mark:'12G'},
  {id:'rifle',name:'Снайперская винтовка',rarity:'Легендарный',price:8500,damage:115,rate:900,spread:.002,mag:5,reserve:30,reload:2.1,speed:34,mark:'SR'},
  {id:'molotov',name:'Коктейль Молотова',rarity:'Эпик',price:5200,damage:65,rate:850,spread:.025,mag:3,reserve:12,reload:1.25,speed:11,explosive:true,mark:'🔥'},
  {id:'minigun',name:'Миниган',rarity:'Легендарный',price:18000,damage:10,rate:72,spread:.075,mag:120,reserve:480,reload:3.2,speed:27,mark:'M134'}
];
const fighters = [
  {id:'klimov',name:'Климов',rarity:'Обычный',price:0,desc:'Сбалансированный боец. Быстрая перезарядка и точная стрельба.',mark:'K',hp:105,speed:5.8,color:0x5c3030,damage:1.08,armor:8,ability:'Нет',style:'soldier'},
  {id:'tretyak',name:'Третьяк младший',rarity:'Редкий',price:2200,desc:'Разведчик: быстрее перемещается и резко ускоряется по E.',mark:'T',hp:88,speed:7.25,color:0x455b53,damage:.94,armor:0,ability:'Нет',style:'scout'},
  {id:'matyuk',name:'Матюк',rarity:'Эпик',price:4800,desc:'Тяжёлый боец с повышенным уроном.',mark:'М',hp:120,speed:5,color:0x55504a,damage:1.12,armor:18,ability:'Нет',style:'heavy',speedRating:3},
  {id:'smolyakov',name:'Смоляков',rarity:'Легендарный',price:11500,desc:'Штурмовик: усиленный урон и ударная волна против орды.',mark:'С',hp:118,speed:5.85,color:0x8c342b,damage:1.28,armor:10,ability:'Ударная волна',style:'veteran'},
  {id:'felix',name:'Феликс',rarity:'Легендарный',price:14500,desc:'Легендарный полевой медик. Усиленная полевая подготовка и медицинский импульс.',mark:'Ф',hp:132,speed:6.22,color:0x526b5c,damage:1.08,armor:16,ability:'Медицинский импульс',style:'felix'},
  {id:'boris',name:'Борис',rarity:'Эпик',price:7900,desc:'Тяжёлый инженер в усиленной броне. Медленнее, зато выдерживает много ударов.',mark:'Б',hp:188,speed:4.35,color:0x625747,damage:1.16,armor:32,ability:'Нет',style:'boris'},
  {id:'timofey',name:'Тимофей Лу́ковский',rarity:'Секретный',price:0,desc:'Гигантский толстяк. Очень крепкий, но оружие в руки не берёт и стрелять не умеет.',mark:'ТЛ',hp:245,speed:3.25,color:0x76513f,damage:.82,armor:34,ability:'Тяжёлый удар',style:'timofey',secret:true},
  {id:'german',name:'Герман',rarity:'Секретный',price:0,desc:'Легендарный орёл Грошанских. Самый мощный боец: орлиная броня, невероятная скорость и сокрушительный воздушный удар.',mark:'ОРЁЛ',hp:320,speed:7.4,color:0x51412e,damage:1.65,armor:55,ability:'Орлиный натиск',style:'german',secret:true}
];
fighters.push(...V4_FIGHTERS.map((f,index)=>({id:f.id,name:f.name,rarity:f.rarity,price:f.rarity==='Редкий'?5200:f.rarity==='Эпический'?9800:18500,desc:'Новый боец версии 4.0.0. Индивидуальное оружие: '+f.weapon.name+'.',mark:['С','Ю','М','Ч','Т','К'][index],hp:f.hp,speed:f.speed,color:[0x52636c,0x76513f,0x315c76,0x4c5a50,0x5e5147,0x485d69][index],damage:1,armor:f.rarity==='Редкий'?12:f.rarity==='Эпический'?18:22,ability:f.ability?.name||'Нет',style:['scout','heavy','veteran','felix','boris','runner'][index],upgrade6:f.upgrade6,weaponConfig:{...f.weapon,id:'v4-'+f.id,rarity:f.rarity,mark:f.weapon.name.slice(0,2).toUpperCase()}})));
const legacyLoadouts={klimov:['ak','burn'],tretyak:['m4','freeze'],matyuk:['shotgun','pierce'],smolyakov:['rifle','chain'],felix:['m4','freeze'],boris:['minigun','burn']};for(const f of fighters){const loadout=legacyLoadouts[f.id];if(loadout){const base=weapons.find(w=>w.id===loadout[0]);f.upgrade6=f.upgrade6||loadout[1];f.weaponConfig={...base,id:'personal-'+f.id,name:base.name+' · '+f.name,rarity:f.rarity,mark:base.mark};}}
for(const item of [...fighters,...weapons])if(item.price>0)item.price=Math.ceil(item.price*1.2/100)*100;
const defaults = {gameMode:'survival',pathProgress:0,campaignCompleted:0,campaignLevel:1,map:'quarantine',nickname:'Боец Грошанских',coins:200,stars:0,wins:0,kills:0,cratesOpened:0,claimedMissions:[],difficulty:'normal',ownedWeapons:['ak'],weapon:'ak',ownedFighters:['klimov'],fighter:'klimov',freeCrates:0,dust:0,weaponMigrationV4:false,fighterUpgrades:{},dailyMissionDay:null,dailyMissionProgress:{},summerUnlocked:false,summerCompleted:0,summerLevel:1,fullControlUnlocked:false};
const difficultyModes={easy:{label:'Лёгкая',spawn:.78,hp:.82,speed:.84,damage:.78,reward:.8,playerHp:1.15,desc:'Меньше заражённых, медленнее орда и больше здоровья.'},normal:{label:'Нормальная',spawn:1,hp:1,speed:1,damage:1,reward:1,playerHp:1,desc:'Сбалансированная сложность для обычного прохождения.'},hard:{label:'Тяжёлая',spawn:1.28,hp:1.22,speed:1.16,damage:1.2,reward:1.5,playerHp:.9,desc:'Орда быстрее и опаснее, зато награда выше.'}};
const difficultySettings=()=>difficultyModes[state.difficulty]||difficultyModes.normal;
let dailyMissionSet=getDailyMissionSet();
let missions=dailyMissionSet.missions.map(m=>({...m,id:dailyMissionSet.day+'-'+m.id,progress:()=>Math.min(m.target,Number(state.dailyMissionProgress?.[m.id]||0))}));
let state;
try { state=normalizeAccountState(JSON.parse(localStorage.getItem(STORAGE)||'{}')); } catch { state=normalizeAccountState(defaults); }
if(state.dailyMissionDay!==dailyMissionSet.day){state.dailyMissionDay=dailyMissionSet.day;state.dailyMissionProgress={};state.claimedMissions=[];}
const save=()=>{try{const snapshot=JSON.stringify(state);localStorage.setItem(activeAccount?'groshanskie_account_save_'+activeAccount:STORAGE,snapshot);}catch(error){console.warn('Не удалось сохранить прогресс:',error);}renderHeader();};
const creatorStick={id:'creator-stick',name:'Палка CREATOR',rarity:'Секретное',price:0,damage:999999,rate:420,spread:0,mag:999999,reserve:999999,reload:0,speed:0,mark:'✦',creatorOnly:true};const germanLoadout=fighters.find(f=>f.id==='german');if(germanLoadout){germanLoadout.weaponConfig={...creatorStick,id:'personal-german',name:'Палка CREATOR · Герман'};germanLoadout.upgrade6='chain';}const timofeyLoadout=fighters.find(f=>f.id==='timofey');if(timofeyLoadout){timofeyLoadout.weaponConfig={id:'personal-timofey',name:'Рукопашная атака',rarity:timofeyLoadout.rarity,damage:95,rate:850,spread:0,mag:0,reserve:0,reload:0,speed:0,mark:'✊'};timofeyLoadout.upgrade6='freeze';}
const weapon=()=>{const selectedFighter=fighters.find(x=>x.id===state.fighter);if(selectedFighter?.weaponConfig){const base=selectedFighter.weaponConfig,level=state.fighterUpgrades?.[selectedFighter.id]?.level||1,stages=Math.max(0,Math.min(5,level-1));return {...base,damage:base.damage*(1+stages*.1),rate:Math.max(40,base.rate*(1-stages*.035)),reload:Math.max(.5,base.reload*(1-stages*.04)),spread:base.spread*(1-stages*.06)};}return state.weapon==='creator-stick'&&state.fighter==='german'?creatorStick:weapons.find(x=>x.id===state.weapon)||weapons[0];};
const fighter=()=>fighters.find(x=>x.id===state.fighter)||fighters[0];
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2300);}
function isCreatorAccount(){return activeAccount==='creator';}
function canAccessAdminPanel(){return isCreatorAccount()||activeAccount==='admin';}
function updateCreatorNavigation(){document.querySelectorAll('.admin-panel-nav').forEach(button=>{const unlocked=canAccessAdminPanel();button.hidden=false;button.classList.toggle('creator-nav-locked',!unlocked);button.setAttribute('aria-disabled',unlocked?'false':'true');button.tabIndex=unlocked?0:-1;const mark=button.querySelector('i');if(mark)mark.textContent=unlocked?'◆':'×';});document.querySelectorAll('.creator-only-nav').forEach(button=>{const unlocked=isCreatorAccount();button.hidden=false;button.classList.toggle('creator-nav-locked',!unlocked);button.setAttribute('aria-disabled',unlocked?'false':'true');button.tabIndex=unlocked?0:-1;const mark=button.querySelector('i');if(mark)mark.textContent=unlocked?'◆':'×';});}
const ADMIN_LOCAL_KEY='groshanskie_accounts_v1';
let adminSelectedId='';
function readLocalAccounts(){try{return JSON.parse(localStorage.getItem(ADMIN_LOCAL_KEY)||'{}')||{};}catch{return {};}}
function allAdminAccounts(){return {...accountDatabase,...readLocalAccounts()};}
function adminAccountObject(id){const user=allAdminAccounts()[id];return user?{username:user.username||id,password:user.password||'',role:user.role||'player',profile:user.profile||{}}:null;}
function adminRenderAccountList(keep=true){
 const select=$('#admin-account-select');if(!select)return;
 const previous=keep?select.value:'';const accounts=allAdminAccounts();
 select.replaceChildren();for(const id of Object.keys(accounts).sort((a,b)=>a.localeCompare(b))){const option=document.createElement('option');option.value=id;option.textContent=(accounts[id].username||id)+' · '+(accounts[id].role||'player');select.appendChild(option);}
 if(previous&&accounts[previous])select.value=previous;else if(accounts[adminSelectedId])select.value=adminSelectedId;else select.selectedIndex=0;
 adminLoadSelected();
}
function adminLoadSelected(){
 const select=$('#admin-account-select'),editor=$('#admin-json-editor'),meta=$('#admin-account-meta'),status=$('#admin-json-status');if(!select||!editor)return;
 adminSelectedId=select.value;const data=adminAccountObject(adminSelectedId);
 if(!data){editor.value='';meta.textContent='Нет выбранного аккаунта.';status.textContent='';return;}
 editor.value=JSON.stringify(data,null,2);
 const local=Object.prototype.hasOwnProperty.call(readLocalAccounts(),adminSelectedId);
 meta.textContent='Логин: '+data.username+' · Роль: '+data.role+' · Источник: '+(local?'локальные изменения':'база проекта')+' · Полей профиля: '+Object.keys(data.profile||{}).length;
 status.textContent='Загружено · '+new Date().toLocaleTimeString();
}
function adminSaveSelected(){
 if(!canAccessAdminPanel()){toast('Доступ только для ADMIN или CREATOR.');return;}
 const editor=$('#admin-json-editor');let parsed;
 try{parsed=JSON.parse(editor.value);}catch(error){$('#admin-json-status').textContent='Ошибка JSON: '+error.message;toast('JSON содержит ошибку.');return;}
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||typeof parsed.username!=='string'||!parsed.username.trim()||typeof parsed.password!=='string'||!parsed.profile||typeof parsed.profile!=='object'||Array.isArray(parsed.profile)){toast('Нужны username, password и объект profile.');return;}
 const id=parsed.username.trim().toLowerCase();if(id!==adminSelectedId){toast('Нельзя менять логин существующей записи. Создай отдельный аккаунт.');return;}
 const record={username:parsed.username.trim(),password:parsed.password,role:String(parsed.role||'player'),profile:parsed.profile};
 const local=readLocalAccounts();local[id]=record;
 try{localStorage.setItem(ADMIN_LOCAL_KEY,JSON.stringify(local));localStorage.setItem('groshanskie_account_save_'+id,JSON.stringify(record.profile));}
 catch(error){toast('Не удалось сохранить: память браузера недоступна.');return;}
 accountDatabase[id]={...record,profile:normalizeAccountState(record.profile)};
 if(activeAccount===id){state=normalizeAccountState(record.profile);save();renderCatalog();renderMissions();renderDifficulty();renderMaps();renderCampaign();}
 adminRenderAccountList();$('#admin-json-status').textContent='Сохранено локально · '+new Date().toLocaleTimeString();toast('Данные аккаунта сохранены.');
}
function initCreatorAdmin(){
 const select=$('#admin-account-select');if(!select)return;
 select.addEventListener('change',adminLoadSelected);
 $('#admin-refresh')?.addEventListener('click',()=>adminRenderAccountList());
 $('#admin-save-account')?.addEventListener('click',adminSaveSelected);
 $('#admin-format-json')?.addEventListener('click',()=>{try{$('#admin-json-editor').value=JSON.stringify(JSON.parse($('#admin-json-editor').value),null,2);$('#admin-json-status').textContent='JSON отформатирован';}catch(error){toast('Невозможно форматировать: '+error.message);}});
 $('#admin-reset-editor')?.addEventListener('click',adminLoadSelected);
 $('#admin-create-account')?.addEventListener('click',()=>{
  if(!isCreatorAccount()){toast('Доступ только для CREATOR.');return;}
  const username=$('#admin-new-username').value.trim(),password=$('#admin-new-password').value;
  if(!/^[a-zA-Z0-9_-]{3,32}$/.test(username)||password.length<1){toast('Логин: 3–32 символа (латиница, цифры, _ или -); укажи пароль.');return;}
  const id=username.toLowerCase();if(allAdminAccounts()[id]){toast('Такой логин уже существует.');return;}
  const record={username,password,role:'player',profile:{...defaults,nickname:username}};
  const local=readLocalAccounts();local[id]=record;
  try{localStorage.setItem(ADMIN_LOCAL_KEY,JSON.stringify(local));}catch{toast('Не удалось создать аккаунт.');return;}
  $('#admin-new-username').value='';$('#admin-new-password').value='';adminSelectedId=id;adminRenderAccountList(false);toast('Аккаунт создан локально.');
 });
 $('#admin-delete-account')?.addEventListener('click',()=>{
  if(!isCreatorAccount())return;
  const id=$('#admin-account-select').value;if(!id)return;
  if(Object.prototype.hasOwnProperty.call(accountDatabase,id)){toast('Встроенные аккаунты нельзя удалить из локального редактора.');return;}
  if(!confirm('Удалить локальный аккаунт '+id+'?'))return;
  const local=readLocalAccounts();delete local[id];
  try{localStorage.setItem(ADMIN_LOCAL_KEY,JSON.stringify(local));localStorage.removeItem('groshanskie_account_save_'+id);}catch{}
  adminSelectedId='';adminRenderAccountList(false);toast('Локальный аккаунт удалён.');
 });
}

function showView(name){if(name==='creator-admin'&&!canAccessAdminPanel()){toast('ЗАКРЫТЫЙ РАЗДЕЛ · ДОСТУП ТОЛЬКО ДЛЯ ADMIN И CREATOR');return;}if(name==='map-editor'&&!isCreatorAccount()){toast('РЕДАКТОР КАРТ · ДОСТУП ТОЛЬКО ДЛЯ CREATOR');return;}document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id==='view-'+name));document.querySelectorAll('.nav-btn').forEach(x=>x.classList.toggle('active',x.dataset.view===name));if(name==='creator-admin')adminRenderAccountList();if(name==='custom-maps')renderMaps();if(name==='game'&&!game)startGame();}
function renderHeader(){$('#coins').textContent=state.coins.toLocaleString('ru-RU');const dustLabel=$('#dust');if(dustLabel)dustLabel.textContent=state.dust.toLocaleString('ru-RU');$('#stars').textContent=state.stars;$('#player-name').textContent=state.nickname;$('#home-fighter').textContent=fighter().name+' · '+fighter().rarity;$('#home-weapon').textContent=weapon().name+' · '+weapon().rarity;$('#home-progress').textContent=state.pathProgress+' / 5 звёзд до награды';$('#home-progress-bar').style.width=(state.pathProgress*20)+'%';$('#record-wins').textContent=state.wins;$('#record-kills').textContent=state.kills;$('#record-stars').textContent=state.stars;$('#record-coins').textContent=state.coins.toLocaleString('ru-RU');const freeCrates=$('#free-crates');if(freeCrates)freeCrates.textContent='БЕСПЛАТНЫХ ЯЩИКОВ: '+state.freeCrates;document.querySelectorAll('[data-open-crate]').forEach(crateButton=>{const cost=crateButton.dataset.openCrate==='reinforced'?700:350;crateButton.textContent=state.freeCrates>0?'Открыть бесплатно · '+state.freeCrates+' шт.':'Открыть за '+cost+' ◈';});$('#record-name').textContent=state.nickname;$('#nickname').value=state.nickname;const accountLabel=$('#active-account-name');if(accountLabel)accountLabel.textContent=activeAccount||'Гость';const chip=$('#home-difficulty');if(chip)chip.textContent=difficultySettings().label;const gameMode=$('#game-difficulty');if(gameMode)gameMode.textContent=difficultySettings().label.toUpperCase();}
function renderCatalog(){
  $('#weapon-list').innerHTML=weapons.map(w=>{const owned=state.ownedWeapons.includes(w.id),active=state.weapon===w.id;return '<article class="catalog-card"><div class="item-mark">'+w.mark+'</div><h3>'+w.name+'</h3><p>'+w.rarity+' · Урон '+w.damage+' · '+(w.pellets||1)+' снаряд(а)</p><div class="item-foot"><span class="price">'+(owned?'В СОБСТВЕННОСТИ':w.price.toLocaleString('ru-RU')+' ◈')+'</span><button class="small-btn '+(active?'equipped':'')+'" data-weapon="'+w.id+'">'+(active?'Выбрано':owned?'Экипировать':'Купить')+'</button></div></article>';}).join('');
  $('#fighter-list').innerHTML=fighters.filter(f=>!f.secret||state.ownedFighters.includes(f.id)).map(f=>{const owned=state.ownedFighters.includes(f.id),active=state.fighter===f.id,level=state.fighterUpgrades?.[f.id]?.level||1,key=rarityKey(f.rarity),cost=level===5?AWAKENING_COST[key]:{coins:UPGRADE_COSTS[key][level-1]||0,dust:0},upgradeLabel=level===6?'ОРУЖИЕ 6/5 · МАКС':level===5?'ПРОБУДИТЬ · '+cost.dust+' ✧ + '+cost.coins+' ◈':'УЛУЧШИТЬ '+(level+1)+'/5 · '+cost.coins+' ◈';return '<article class="catalog-card"><div class="item-mark">'+f.mark+'</div><h3>'+f.name+'</h3><p>'+f.rarity+' · '+f.hp+' HP · Скорость '+(f.speedRating?f.speedRating+'/5':f.speed)+' · Урон ×'+f.damage+' · Защита '+f.armor+'%<br>Способность: '+f.ability+'<br>'+f.desc+(f.weaponConfig?'<br>Личное оружие: '+f.weaponConfig.name+(f.id==='timofey'?' · ближний бой':' · '+f.weaponConfig.damage+' урона · '+f.weaponConfig.mag+' в магазине')+' · '+level+'/5<br>Пробуждение 6/5: '+({burn:'Пламя · поджог на 5 сек.',freeze:'Заморозка · замедление на 4 сек.',chain:'Электроцепь · урон соседним целям',pierce:'Пробитие · до 3 целей'})[f.upgrade6]:'')+'</p><div class="item-foot"><span class="price">'+(owned?'В СОБСТВЕННОСТИ':f.price.toLocaleString('ru-RU')+' ◈')+'</span><button class="small-btn '+(active?'equipped':'')+'" data-fighter="'+f.id+'">'+(active?'Выбран':owned?'Выбрать':'Купить')+'</button></div>'+(f.weaponConfig&&owned?'<div class="item-foot"><span class="price">'+(level===6?'ПРОБУЖДЕНО':'ПРОГРЕССИЯ '+level+'/5')+'</span><button class="small-btn" data-upgrade-fighter="'+f.id+'" '+(level===6?'disabled':'')+'>'+upgradeLabel+'</button></div>':'')+'</article>';}).join('');
}
function refreshDailyMissions(){
 const next=getDailyMissionSet();if(next.day===dailyMissionSet.day)return;
 dailyMissionSet=next;missions=next.missions.map(m=>({...m,id:next.day+'-'+m.id,progress:()=>Math.min(m.target,Number(state.dailyMissionProgress?.[m.id]||0))}));
 state.dailyMissionDay=next.day;state.dailyMissionProgress={};state.claimedMissions=[];save();renderMissions();toast('ЕЖЕДНЕВНЫЕ ЗАДАНИЯ ОБНОВЛЕНЫ · 12:00 МСК');
}
function renderMissions(){const root=$('#mission-list');if(!root)return;root.innerHTML=missions.map(m=>{const progress=Math.min(m.target,m.progress()),done=progress>=m.target,claimed=state.claimedMissions.includes(m.id);return '<article class="mission-card"><div class="mission-top"><span class="mission-kicker">ЗАДАНИЕ</span><span class="mission-reward">+'+m.reward+' ◈</span></div><h3>'+m.title+'</h3><p>'+(m.description||m.desc||'Выполни условие задания.')+'</p><div class="mission-progress"><i style="width:'+(progress/m.target*100)+'%"></i></div><div class="mission-bottom"><span>'+progress+' / '+m.target+'</span><button class="small-btn" data-claim-mission="'+m.id+'" '+(!done||claimed?'disabled':'')+'>'+(claimed?'Получено':done?'Забрать':'В процессе')+'</button></div></article>';}).join('');}
function showCrateAnimation(message){
 let layer=document.getElementById('crate-opening');
 if(!layer){layer=document.createElement('div');layer.id='crate-opening';layer.className='crate-opening';layer.hidden=true;layer.innerHTML='<div class="crate-opening-panel"><button type="button" class="crate-close" aria-label="Закрыть">×</button><span class="eyebrow">SUPPLY DROP · GROSHANSKIE</span><h2 class="crate-opening-title">ОТКРЫТИЕ ЯЩИКА</h2><div class="crate-reel" aria-hidden="true"></div><strong class="crate-result"></strong><p class="crate-opening-hint">Награда уже определена. Анимация только показывает результат.</p></div>';document.body.appendChild(layer);layer.querySelector('.crate-close').addEventListener('click',()=>{layer.hidden=true;});layer.addEventListener('click',event=>{if(event.target===layer)layer.hidden=true;});}
 const reel=layer.querySelector('.crate-reel'),symbols=['◈','✧','✦','◆','★','◇','⬡'];reel.replaceChildren();for(let i=0;i<9;i++){const card=document.createElement('span');card.className='crate-reel-item';card.textContent=symbols[(i+Math.floor(Math.random()*symbols.length))%symbols.length];reel.appendChild(card);}
 layer.querySelector('.crate-opening-title').textContent='ОТКРЫТИЕ ЯЩИКА';layer.querySelector('.crate-result').textContent='';layer.classList.remove('revealed');layer.hidden=false;void layer.offsetWidth;layer.classList.add('opening');playSfx('pickup');
 clearTimeout(layer.revealTimer);layer.revealTimer=setTimeout(()=>{layer.classList.remove('opening');layer.classList.add('revealed');layer.querySelector('.crate-opening-title').textContent='НАГРАДА ПОЛУЧЕНА';layer.querySelector('.crate-result').textContent=message;playSfx('win');},1450);
}
function openSupplyCrate(type='field'){const reinforced=type==='reinforced',cost=reinforced?700:350,free=state.freeCrates>0;if(!free&&state.coins<cost){toast('Нужно '+cost+' монет для ящика.');return;}if(free)state.freeCrates--;else state.coins-=cost;state.cratesOpened++;const roll=Math.random(),dustChance=reinforced?.2:.1,coinChance=reinforced?.55:.75,fighterChance=reinforced?.15:.10;let message='';if(roll<dustChance){const amount=getCrateDust(reinforced?'tactical':'field',Math.random());state.dust+=amount;message='Пыль: +'+amount+' ✧';}else if(roll<dustChance+coinChance){const amount=(reinforced?450:250)+Math.floor(Math.random()*(reinforced?701:551));state.coins+=amount;message='В ящике '+amount+' монет!';}else if(roll<dustChance+coinChance+fighterChance){const available=fighters.filter(x=>!x.secret&&!state.ownedFighters.includes(x.id));if(available.length){const item=available[Math.floor(Math.random()*available.length)];state.ownedFighters.push(item.id);message='Новый боец: '+item.name+'!';}else{const amount=reinforced?500:300;state.coins+=amount;message='Все бойцы уже собраны. Компенсация: '+amount+' монет.';}}else{const available=weapons.filter(x=>!state.ownedWeapons.includes(x.id));if(available.length){const item=available[Math.floor(Math.random()*available.length)];state.ownedWeapons.push(item.id);message='Новое оружие: '+item.name+'!';}else{const amount=reinforced?420:260;state.coins+=amount;message='Всё оружие уже собрано. Компенсация: '+amount+' монет.';}}save();renderCatalog();renderMissions();showCrateAnimation((free?'БЕСПЛАТНЫЙ ЯЩИК · ':'')+message);}
document.addEventListener('click',e=>{
 const nav=e.target.closest('[data-view]');if(nav){showView(nav.dataset.view);}
 const jump=e.target.closest('[data-jump]');if(jump)showView(jump.dataset.jump);
 const w=e.target.closest('[data-weapon]');if(w){const item=weapons.find(x=>x.id===w.dataset.weapon);if(state.ownedWeapons.includes(item.id)){state.weapon=item.id;}else if(state.coins>=item.price){state.coins-=item.price;state.ownedWeapons.push(item.id);state.weapon=item.id;toast('Оружие приобретено.');}else toast('Не хватает монет.');save();renderCatalog();}
 const f=e.target.closest('[data-fighter]');if(f){const item=fighters.find(x=>x.id===f.dataset.fighter);if(state.ownedFighters.includes(item.id)){state.fighter=item.id;}else if(state.coins>=item.price){state.coins-=item.price;state.ownedFighters.push(item.id);state.fighter=item.id;toast('Боец присоединился.');}else toast('Не хватает монет.');save();renderCatalog();}
 const upgrade=e.target.closest('[data-upgrade-fighter]');if(upgrade){const item=fighters.find(x=>x.id===upgrade.dataset.upgradeFighter);if(item?.weaponConfig&&state.ownedFighters.includes(item.id)){const current=state.fighterUpgrades[item.id]?.level||1,result=upgradeWeaponProgress(current,item.rarity,state.coins,state.dust);if(!result.ok){toast(result.reason==='max'?'Оружие уже пробуждено.':'Недостаточно монет или пыли.');}else{state.fighterUpgrades[item.id]={level:result.level};state.coins=result.coins;state.dust=result.dust;save();toast(result.level===6?'ПРОБУЖДЕНИЕ 6/5 · УНИКАЛЬНЫЙ МОДИФИКАТОР ОТКРЫТ':'ОРУЖИЕ УЛУЧШЕНО · '+result.level+'/5');renderCatalog();}}}
 const crate=e.target.closest('[data-open-crate]');if(crate)openSupplyCrate(crate.dataset.openCrate||'field');
 const combatWeapon=e.target.closest('[data-combat-weapon]');if(combatWeapon&&game&&game.selectWeapon)game.selectWeapon(combatWeapon.dataset.combatWeapon);
 const map=e.target.closest('[data-map]');if(map&&mapDefinitions.some(m=>m.id===map.dataset.map)){state.map=map.dataset.map;if(game){game.cleanup();game=null;}save();renderMaps();toast('Локация: '+mapDefinitions.find(m=>m.id===state.map).name+' — готова к бою');}
 const campaign=e.target.closest('[data-campaign-level]');if(campaign){const level=campaignLevels[Number(campaign.dataset.campaignLevel)-1];if(level&&level.level<=state.campaignCompleted+1){if(game){game.cleanup();game=null;}state.campaignLevel=level.level;state.gameMode='campaign';save();showView('game');$('#overlay-action').click();}}
 const summer=e.target.closest('[data-summer-level]');if(summer){const level=summerLevels[Number(summer.dataset.summerLevel)-1];if(level&&state.summerUnlocked&&level.level<=state.summerCompleted+1){if(game){game.cleanup();game=null;}state.summerLevel=level.level;state.gameMode='summer';save();showView('game');$('#overlay-action').click();}}
 const mode=e.target.closest('[data-difficulty]');if(mode&&difficultyModes[mode.dataset.difficulty]){state.difficulty=mode.dataset.difficulty;save();renderDifficulty();toast('Сложность: '+difficultySettings().label);}
 const claim=e.target.closest('[data-claim-mission]');if(claim){const m=missions.find(x=>x.id===claim.dataset.claimMission);if(m&&!state.claimedMissions.includes(m.id)&&m.progress()>=m.target){state.claimedMissions.push(m.id);state.coins+=m.reward;save();renderMissions();toast('Задание выполнено: +'+m.reward+' монет.');}}
});
function renderMaps(){const cards=items=>items.map((m,i)=>'<button type="button" class="map-card '+(state.map===m.id?'selected':'')+'" data-map="'+m.id+'"><span class="map-number">'+String(i+1).padStart(2,'0')+'</span><strong>'+m.name+'</strong><small>'+m.subtitle+'</small><i>'+(state.map===m.id?'ВЫБРАНА':'ВЫБРАТЬ')+'</i></button>').join('');const root=$('#map-list');if(root)root.innerHTML=cards(mapDefinitions);const community=mapDefinitions.filter(m=>m.communityMap);const publicRoot=$('#published-custom-map-list');if(publicRoot)publicRoot.innerHTML=community.length?cards(community):'<p class="muted">Пока нет опубликованных пользовательских карт. Загляни позже!</p>';const count=$('#published-custom-map-count');if(count)count.textContent=community.length+' КАРТ'+(community.length===1?'А':community.length>=2&&community.length<=4?'Ы':'');}
async function loadCommunityMaps(){try{const response=await fetch('./maps/custom/manifest.json',{cache:'no-store'});if(!response.ok)throw new Error('HTTP '+response.status);const catalog=await response.json();if(catalog.format!=='groshanskie-custom-map-catalog'||catalog.version!==1||!Array.isArray(catalog.maps)||catalog.maps.length>40)throw new Error('Invalid catalog format');for(const entry of catalog.maps){if(!entry||typeof entry.id!=='string'||!/^[a-z0-9-]{2,48}$/.test(entry.id)||typeof entry.file!=='string'||entry.file!==entry.id+'.gmap.json')continue;try{const fileResponse=await fetch('./maps/custom/'+entry.file,{cache:'no-store'});if(!fileResponse.ok)continue;const map=validateCommunityMap(await fileResponse.json(),{requirePlayable:true});const id='custom:'+entry.id;if(mapDefinitions.some(item=>item.id===id))continue;mapDefinitions.push({id,name:map.name,subtitle:'Карта сообщества · '+map.size+'×'+map.size,communityMap:map});}catch(error){console.warn('Custom map skipped:',entry.id,error);}}}catch(error){console.warn('Community map catalog unavailable:',error);}if(!mapDefinitions.some(item=>item.id===state.map)){state.map='quarantine';save();}renderMaps();}
function renderCampaign(){
 const root=$('#campaign-map');if(!root)return;
 const months=[...new Set(campaignLevels.map(x=>x.month))];
 root.innerHTML='<div class="campaign-progress"><div><b>УЧЕБНЫЙ ГОД 2026—2027</b><span>'+state.campaignCompleted+' / '+campaignLevels.length+' УРОВНЕЙ ПРОЙДЕНО</span></div><i><em style="width:'+(state.campaignCompleted/campaignLevels.length*100)+'%"></em></i></div>'+months.map(month=>{const monthStage=campaignLevels.find(x=>x.month===month);const monthScore=getCampaignScaling(monthStage,1).score;return '<section class="campaign-month"><h3>'+month.toUpperCase()+' · СЛОЖНОСТЬ '+monthScore+'/10</h3><div class="campaign-level-grid">'+campaignLevels.filter(x=>x.month===month).map(level=>{const done=level.level<=state.campaignCompleted,unlocked=level.level<=state.campaignCompleted+1,tag=level.boss?'boss':level.miniBoss?'mini':'';return '<button type="button" class="campaign-level '+(done?'done ':'')+(unlocked?'':'locked ')+tag+'" data-campaign-level="'+level.level+'" '+(!unlocked?'disabled':'')+'><small>УРОВЕНЬ '+level.level+'</small><b>'+level.label+'</b><span>'+(level.boss?'БОСС · '+level.boss.name+' · '+level.boss.difficulty:level.miniBoss?'МИНИ-БОСС · '+level.miniBoss.name+' · +ЯЩИК':'+'+level.reward+' ◈')+'</span></button>';}).join('')+'</div></section>';}).join('');
 const summary=$('#campaign-next');if(summary){const next=campaignLevels[state.campaignCompleted];summary.textContent=next?(next.boss?'Следующий бой: '+next.boss.name+' · '+next.boss.difficulty:next.miniBoss?'Мини-босс: '+next.miniBoss.name:'Следующий уровень: '+next.label):'Учебный год пройден. Наступило лето!';}
 root.insertAdjacentHTML('beforeend','<section class="campaign-month summer-campaign"><h3>ЛЕТНЯЯ ОПЕРАЦИЯ · 1 ИЮНЯ — 31 АВГУСТА</h3><p>'+(state.summerUnlocked?'Инопланетная кампания открыта · награды ×3':'Закрыто · победи Кохову в обычной кампании')+'</p><div class="campaign-progress"><div><b>ЛЕТНЯЯ КАМПАНИЯ</b><span>'+state.summerCompleted+' / 90 УРОВНЕЙ ПРОЙДЕНО</span></div><i><em style="width:'+(state.summerCompleted/90*100)+'%"></em></i></div><div class="campaign-level-grid">'+summerLevels.map(level=>{const done=level.level<=state.summerCompleted,unlocked=state.summerUnlocked&&level.level<=state.summerCompleted+1;return '<button type="button" class="campaign-level '+(done?'done ':'')+(unlocked?'':'locked ')+(level.boss?'boss':'')+'" data-summer-level="'+level.level+'" '+(!unlocked?'disabled':'')+'><small>ЛЕТНИЙ УРОВЕНЬ '+level.level+'</small><b>'+level.date.slice(8,10)+'.'+level.date.slice(5,7)+'.2027</b><span>'+(level.boss?'ФИНАЛ · КОХОВА → НЛО':'ИНОПЛАНЕТЯНЕ · ×3 НАГРАДА')+'</span></button>';}).join('')+'</div></section>');
}function showSummerTransition(){const root=$('#game-root')?.parentElement;if(!root)return;const layer=document.createElement('div');layer.className='summer-transition';layer.innerHTML='<div class="summer-sun"></div><div class="summer-horizon"></div><strong>ЛЕТО НАСТУПИЛО</strong><span>31 МАЯ 2027 · УЧЕБНЫЙ ГОД ЗАВЕРШЕН</span>';root.appendChild(layer);setTimeout(()=>layer.remove(),5200);}
function renderDifficulty(){const root=$('#difficulty-list');if(!root)return;root.innerHTML=Object.entries(difficultyModes).map(([id,d])=>'<article class="difficulty-card '+(state.difficulty===id?'selected':'')+'"><span class="difficulty-tag">'+(state.difficulty===id?'ВЫБРАНО':'РЕЖИМ')+'</span><h3>'+d.label+'</h3><p>'+d.desc+'</p><div class="difficulty-stats"><span>Орда <b>×'+d.spawn.toFixed(2)+'</b></span><span>Здоровье зомби <b>×'+d.hp.toFixed(2)+'</b></span><span>Награда <b>×'+d.reward.toFixed(2)+'</b></span></div><button class="small-btn" data-difficulty="'+id+'">'+(state.difficulty===id?'Текущий режим':'Выбрать')+'</button></article>').join('');}
$('#start-game').addEventListener('click',()=>{if(game){game.cleanup();game=null;}state.gameMode='survival';save();showView('game');$('#overlay-action').click();});
$('#start-boss').addEventListener('click',()=>{if(game){game.cleanup();game=null;}state.gameMode='boss';save();showView('game');$('#overlay-action').click();});
const fullscreenButton=$('#toggle-fullscreen');
function syncFullscreenButton(){if(fullscreenButton)fullscreenButton.textContent=document.fullscreenElement?'Выйти из полного экрана':'На весь экран ⛶';}
fullscreenButton?.addEventListener('click',async()=>{const target=$('#view-game');try{if(document.fullscreenElement){await document.exitFullscreen();}else if(target.requestFullscreen){await target.requestFullscreen();}else toast('Полноэкранный режим не поддерживается этим браузером.');}catch{toast('Браузер запретил полноэкранный режим.');}});
document.addEventListener('fullscreenchange',syncFullscreenButton);
$('#open-armory').addEventListener('click',()=>showView('armory'));
$('#save-name').addEventListener('click',()=>{state.nickname=$('#nickname').value.trim().slice(0,20)||'Боец Грошанских';save();toast('Позывной обновлён.');});
$('#cheat-input').addEventListener('keydown',e=>{if(e.key!=='Enter')return;const code=e.currentTarget.value.trim().toUpperCase();e.currentTarget.value='';
 if(code==='GERMAN'){state.coins+=999999;save();toast('ЧИТ АКТИВИРОВАН: +999 999 МОНЕТ');}
 else if(code==='LUKOVSKI'){if(!state.ownedFighters.includes('timofey')){state.ownedFighters.push('timofey');state.fighter='timofey';save();renderCatalog();toast('СЕКРЕТНЫЙ БОЕЦ РАЗБЛОКИРОВАН: ТИМОФЕЙ ЛУКОВСКИЙ');}else toast('ТИМОФЕЙ УЖЕ В ТВОЕЙ КОМАНДЕ');}
 else if(code==='56Ю'){if(!state.ownedFighters.includes('german')){state.ownedFighters.push('german');}state.fighter='german';save();renderCatalog();toast('СЕКРЕТНЫЙ БОЕЦ РАЗБЛОКИРОВАН: ГЕРМАН — ОРЁЛ ГРОШАНСКИХ!');}
 else if(code==='MIKRUHA'){state.freeCrates+=2;save();toast('МИКРУХА: +2 БЕСПЛАТНЫХ ЯЩИКА');}
 else if(code==='100% FULL CONTROL'){if(activeAccount!=='admin'||state.adminAccount!==true){toast('FULL CONTROL ДОСТУПЕН ТОЛЬКО АККАУНТУ ADMIN.');return;}state.fullControlUnlocked=true;save();if(game&&game.openControlPanel)game.openControlPanel();toast('FULL CONTROL АКТИВИРОВАН · ДОСТУП К ПАНЕЛИ УПРАВЛЕНИЯ');}
 else if(code){toast('НЕИЗВЕСТНЫЙ ЧИТ-КОД');}});
$('#reset-save').addEventListener('click',()=>{if(confirm('Удалить весь локальный прогресс?')){localStorage.removeItem(STORAGE);state={...defaults};save();renderCatalog();renderCampaign();toast('Сохранение сброшено.');}});
$('#leave-game').addEventListener('click',()=>{if(game){game.leave();game=null;}showView('home');});
renderHeader();renderCatalog();renderMissions();renderDifficulty();renderMaps();loadCommunityMaps();renderCampaign();
initSettings();
setInterval(refreshDailyMissions,30000);

function normalizeAccountState(source){
 const next={...defaults,...(source&&typeof source==='object'&&!Array.isArray(source)?source:{})};
 const cursed=next.cursedAccount===true;
 const count=value=>cursed?Math.max(-999999999,Math.min(999999999,Math.floor(Number(value)||0))):Math.max(0,Math.min(999999999,Math.floor(Number(value)||0)));
 next.ownedWeapons=Array.isArray(next.ownedWeapons)?[...new Set(next.ownedWeapons.filter(id=>weapons.some(item=>item.id===id)))]:['ak'];
 if(!cursed&&!next.ownedWeapons.includes('ak'))next.ownedWeapons.unshift('ak');
 next.ownedFighters=Array.isArray(next.ownedFighters)?[...new Set(next.ownedFighters.map(id=>id==='shitikov'?'matyuk':id).filter(id=>fighters.some(item=>item.id===id)))]:['klimov'];
 if(!cursed&&!next.ownedFighters.includes('klimov'))next.ownedFighters.unshift('klimov');
 if(next.fighter==='shitikov')next.fighter='matyuk';
 next.claimedMissions=Array.isArray(next.claimedMissions)?[...new Set(next.claimedMissions.filter(id=>missions.some(item=>item.id===id)))]:[];
 if(!difficultyModes[next.difficulty])next.difficulty='normal';
 if(!mapDefinitions.some(m=>m.id===next.map)&&!(typeof next.map==='string'&&/^custom:[a-z0-9-]{2,48}$/.test(next.map)))next.map='quarantine';
 if(!['survival','boss','campaign','summer'].includes(next.gameMode))next.gameMode='survival';next.summerUnlocked=next.summerUnlocked===true;next.summerCompleted=Math.min(90,count(next.summerCompleted));next.summerLevel=Math.max(1,Math.min(90,count(next.summerLevel)||1));
 next.coins=count(next.coins);next.weaponMigrationV4=next.weaponMigrationV4===true;if(!cursed&&!next.weaponMigrationV4){next.coins=Math.min(999999999,next.coins+Math.max(0,next.ownedWeapons.filter(id=>id!=='ak').length)*250);next.weaponMigrationV4=true;}next.dust=count(next.dust);next.dailyMissionProgress=next.dailyMissionProgress&&typeof next.dailyMissionProgress==='object'&&!Array.isArray(next.dailyMissionProgress)?next.dailyMissionProgress:{};next.fighterUpgrades=next.fighterUpgrades&&typeof next.fighterUpgrades==='object'&&!Array.isArray(next.fighterUpgrades)?next.fighterUpgrades:{};for(const id of Object.keys(next.fighterUpgrades)){const level=Number(next.fighterUpgrades[id]?.level)||1;next.fighterUpgrades[id]={level:Math.max(1,Math.min(6,Math.floor(level))) };}next.stars=count(next.stars);next.wins=count(next.wins);next.kills=count(next.kills);next.cratesOpened=count(next.cratesOpened);next.freeCrates=count(next.freeCrates);
 next.campaignCompleted=cursed?count(next.campaignCompleted):Math.min(campaignLevels.length,count(next.campaignCompleted));next.campaignLevel=cursed?Math.max(1,Math.min(campaignLevels.length,Math.abs(count(next.campaignLevel))||1)):Math.max(1,Math.min(campaignLevels.length,count(next.campaignLevel)||1));
 next.pathProgress=cursed?count(next.pathProgress):Math.min(4,count(next.pathProgress));next.nickname=String(next.nickname||defaults.nickname).slice(0,20);
 next.fullControlUnlocked=next.adminAccount===true&&next.fullControlUnlocked===true;
 if(next.weapon==='creator-stick'&&next.fighter==='german'){}else if(!next.ownedWeapons.includes(next.weapon))next.weapon=next.ownedWeapons[0]||'ak';
 if(!next.ownedFighters.includes(next.fighter))next.fighter=next.ownedFighters[0]||'klimov';
 return next;
}
function ensureAccountSwitch(){let badge=document.getElementById('account-switch');if(!badge){badge=document.createElement('button');badge.id='account-switch';badge.className='account-switch';badge.type='button';document.querySelector('.top-stats').appendChild(badge);}badge.textContent=activeAccount?'СМЕНИТЬ АККАУНТ':'ВЫБРАТЬ АККАУНТ';badge.onclick=()=>{save();activeAccount=null;showAccountGate();};}
function renderAdminLevelLogs(){
 const panel=document.getElementById('admin-level-logs');if(!panel)return;
 const visible=activeAccount==='admin';panel.hidden=!visible;if(!visible)return;
 const logs=Array.isArray(state.levelLogs)?state.levelLogs:[];
 const count=document.getElementById('admin-level-log-count'),list=document.getElementById('admin-level-log-list');
 if(count)count.textContent=logs.length+' ЗАПИСЕЙ';
 if(!list)return;list.replaceChildren();
 if(!logs.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Пока нет завершённых уровней.';list.appendChild(empty);return;}
 for(const entry of logs.slice(0,50)){
  const row=document.createElement('article');row.className='level-log-row';
  const when=document.createElement('time');when.textContent=entry.at?new Date(entry.at).toLocaleString():'Дата неизвестна';
  const title=document.createElement('strong');title.textContent=(entry.level?'Уровень '+entry.level:'Раунд')+' · '+(entry.result==='win'?'ПОБЕДА':'ПОРАЖЕНИЕ');
  const details=document.createElement('span');details.textContent=[entry.mode||'режим неизвестен',entry.map||'карта неизвестна','убийств: '+(entry.kills??0),'время: '+(entry.duration??0)+' сек.'].join('  /  ');
  row.append(when,title,details);list.appendChild(row);
 }
}
function activateSession(username,profile,accountId=null){activeAccount=accountId;updateCreatorNavigation();state=normalizeAccountState(profile);save();renderCatalog();renderMissions();renderDifficulty();renderMaps();renderCampaign();renderAdminLevelLogs();const gate=document.getElementById('account-gate');if(gate)gate.style.display='none';const name=$('#active-account-name');if(name)name.textContent=username;ensureAccountSwitch();toast(accountId?'Добро пожаловать, '+username+'!':'Ты играешь без аккаунта.');}
function showGuestWarning(){
 let notice=document.getElementById('guest-warning');if(!notice){notice=document.createElement('div');notice.id='guest-warning';notice.className='guest-warning';notice.innerHTML=`
 <section class="guest-warning-card"><div class="guest-warning-tag">ГОСТЕВОЙ РЕЖИМ</div><h2>Ты играешь без аккаунта</h2>
 <p>У игры пока нет сервера для хранения и синхронизации сохранений. Твой прогресс остаётся только в браузере на этом устройстве и не отправляется в аккаунт или облако.</p>
 <p class="guest-warning-important">При очистке данных браузера, смене устройства или сбросе браузера сохранение может пропасть без возможности восстановления.</p>
 <button type="button" class="btn btn-primary" id="guest-warning-ok">ПОНЯТНО, ИГРАТЬ</button></section>`;document.body.appendChild(notice);}
 notice.classList.add('visible');notice.querySelector('#guest-warning-ok').onclick=()=>notice.classList.remove('visible');
}
function startGuestSession(){let guest=null;try{guest=localStorage.getItem(STORAGE);}catch{}let profile=defaults;try{if(guest)profile=JSON.parse(guest);}catch{}activateSession('Гость',profile,null);showGuestWarning();}
function showAccountGate(){
 let gate=document.getElementById('account-gate');if(!gate){gate=document.createElement('div');gate.id='account-gate';gate.className='account-gate';gate.innerHTML=`
 <section class="account-card"><div class="account-brand">ГРОШАНСКИЕ <small>СИСТЕМА ДОСТУПА</small></div>
 <div class="account-tabs"><button type="button" class="active" data-auth-mode="login">Войти</button><button type="button" data-auth-mode="register">Создать аккаунт</button></div>
 <form id="account-form"><label>Логин<input id="account-login" autocomplete="username" required placeholder="Твой логин"></label><label>Пароль<input id="account-password" type="password" autocomplete="current-password" required placeholder="Пароль"></label><p id="account-hint">Войди в свой аккаунт, чтобы загрузить прогресс.</p><button class="btn btn-primary" id="account-submit" type="submit">Войти в игру ↗</button></form>
 <div id="account-request" class="account-request" hidden><p>Чтобы получить аккаунт, напиши <b>@german_gpd</b> в Telegram. После создания тебе выдадут логин и пароль.</p><a class="btn btn-primary" href="https://t.me/german_gpd" target="_blank" rel="noopener noreferrer">НАПИСАТЬ В TELEGRAM ↗</a></div>
 <button type="button" class="btn btn-quiet guest-play" id="play-as-guest">ИГРАТЬ БЕЗ АККАУНТА</button>
 <div class="account-foot">Без аккаунта прогресс хранится только локально и может потеряться при очистке данных браузера или смене устройства.</div></section>`;document.body.appendChild(gate);}
 gate.style.display='grid';const form=gate.querySelector('#account-form'),hint=gate.querySelector('#account-hint'),request=gate.querySelector('#account-request');gate.querySelector('#play-as-guest').onclick=startGuestSession;
 gate.querySelectorAll('[data-auth-mode]').forEach(btn=>btn.onclick=()=>{const isLogin=btn.dataset.authMode==='login';gate.querySelectorAll('[data-auth-mode]').forEach(x=>x.classList.toggle('active',x===btn));form.hidden=!isLogin;request.hidden=isLogin;hint.textContent=isLogin?'Войди в свой аккаунт, чтобы загрузить прогресс.':'Аккаунты выдаются администратором в Telegram.';});
 form.onsubmit=e=>{e.preventDefault();const username=gate.querySelector('#account-login').value.trim(),password=gate.querySelector('#account-password').value;if(!username||!password){hint.textContent='Заполни логин и пароль.';return;}const id=username.toLowerCase();let localUsers={};try{localUsers=JSON.parse(localStorage.getItem(ACCOUNT_LIST_KEY)||'{}')||{};}catch{}const user={...accountDatabase,...localUsers}[id];if(!user||user.password!==password){hint.textContent='Защищённый сервер аккаунтов пока не подключён. Используй гостевой режим.';return;}let profile=user.profile||defaults,saved=null;try{saved=localStorage.getItem('groshanskie_account_save_'+id);}catch{}if(saved){try{const localProfile=JSON.parse(saved);profile=Number(localProfile?.profileRevision||0)>=Number(user.profile?.profileRevision||0)?localProfile:(user.profile||defaults);}catch{profile=user.profile||defaults;}}activateSession(username,profile,id);};
}
async function initializeAccounts(){
 try{
  const response=await fetch(new URL('../data/accounts.json',import.meta.url),{cache:'no-store'});
  if(response.ok){
   const payload=await response.json();
   accountDatabase=Object.fromEntries((Array.isArray(payload.accounts)?payload.accounts:[])
    .filter(user=>user&&typeof user.username==='string'&&typeof user.password==='string')
    .map(user=>[user.username.trim().toLowerCase(),{username:user.username,password:user.password,role:user.role||'player',profile:normalizeAccountState(user.profile)}]));
  }
 }catch(error){console.warn('Не удалось загрузить базу аккаунтов:',error);}
 showAccountGate();
}
initCreatorAdmin();
initMapTools({isCreator:()=>isCreatorAccount()});
initializeAccounts();

let game=null;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function makeCharacter(color,scale=1,variant='klimov'){
 const root=new THREE.Group();
 const mat=(c,rough=.82,metal=0)=>new THREE.MeshStandardMaterial({color:c,roughness:rough,metalness:metal});
 const cloth=mat(color),dark=mat(0x171719),leather=mat(0x382522),skin=mat(0x98705e),metal=mat(0x333438,.38,.72);
 const part=(parent,geo,m,x,y,z,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};
 // Torso and head face toward local -Z.
 const torso=part(root,new THREE.BoxGeometry(.78,.83,.43),cloth,0,.98,0);
 part(root,new THREE.BoxGeometry(.62,.23,.46),dark,0,1.48,0);
 part(root,new THREE.SphereGeometry(.25,20,16),skin,0,1.72,-.035);
 part(root,new THREE.BoxGeometry(.56,.13,.54),dark,0,1.91,0);
 part(root,new THREE.BoxGeometry(.6,.12,.48),leather,0,1.82,.02);
 // Face details make the forward direction readable from the camera.
 part(root,new THREE.BoxGeometry(.34,.075,.035),dark,0,1.72,-.267);
 for(const x of [-.105,.105])part(root,new THREE.SphereGeometry(.035,10,8),mat(0xd7a18a),x,1.76,-.28);
 // Articulated shoulders and legs.
 const arms=[],legs=[],wings=[];
 for(const x of [-.43,.43]){
   const arm=new THREE.Group();arm.position.set(x,1.35,0);root.add(arm);
   part(arm,new THREE.CapsuleGeometry(.13,.43,5,10),cloth,0,-.27,0,0,0,x*.2);
   part(arm,new THREE.SphereGeometry(.14,12,10),skin,0,-.57,-.04);
   arms.push(arm);
   const leg=new THREE.Group();leg.position.set(x*.78,.62,0);root.add(leg);
   part(leg,new THREE.BoxGeometry(.25,.57,.28),dark,0,-.28,0);
   part(leg,new THREE.BoxGeometry(.29,.16,.4),leather,0,-.54,-.055);
   legs.push(leg);
 }
 part(root,new THREE.BoxGeometry(.82,.13,.49),leather,0,.64,0);
 part(root,new THREE.BoxGeometry(.18,.22,.12),metal,0,.66,-.28);
 for(const x of [-.27,.27])part(root,new THREE.BoxGeometry(.22,.2,.48),dark,x,1.35,0);
 for(const x of [-.18,0,.18])part(root,new THREE.BoxGeometry(.13,.2,.08),leather,x,1.03,-.23);
 part(root,new THREE.BoxGeometry(.48,.64,.2),dark,0,1.1,.29);
 part(root,new THREE.BoxGeometry(.32,.23,.12),metal,.3,1.22,-.27);
 // Field gear: layered vest, straps, pouches, knee guards and radio.
 const vest=mat(0x343632),webbing=mat(0x8a7554),rubber=mat(0x242526),badge=mat(0x9d302e);
 part(root,new THREE.BoxGeometry(.7,.57,.16),vest,0,1.12,-.245);
 for(const x of [-.24,.24]){part(root,new THREE.BoxGeometry(.075,.62,.09),webbing,x,1.13,-.34,.0,0,x*.12);part(root,new THREE.BoxGeometry(.2,.2,.13),leather,x,1.0,-.37);part(root,new THREE.BoxGeometry(.19,.13,.12),metal,x,1.02,-.45);}
 part(root,new THREE.BoxGeometry(.19,.16,.035),badge,-.25,1.42,-.34);
 part(root,new THREE.BoxGeometry(.12,.2,.12),metal,-.39,1.2,.12);
 for(const x of [-.43,.43]){part(root,new THREE.BoxGeometry(.29,.19,.32),rubber,x,.28,-.015);part(root,new THREE.BoxGeometry(.3,.08,.34),metal,x,.17,-.03);}
 part(root,new THREE.BoxGeometry(.16,.12,.08),metal,.13,1.88,-.27);
 //
 // Rifle aligned with the face/front direction.
 const weaponParts=[],minigunParts=[];
 weaponParts.push(part(root,new THREE.BoxGeometry(.13,.13,.46),leather,.36,1.13,-.25));
 weaponParts.push(part(root,new THREE.BoxGeometry(.12,.12,.82),metal,.36,1.18,-.72));
 weaponParts.push(part(root,new THREE.BoxGeometry(.1,.22,.19),dark,.36,1.0,-.52));
 weaponParts.push(part(root,new THREE.BoxGeometry(.08,.07,.22),metal,.36,1.25,-1.13));
 const gm=mat(0x25292b,.32,.82),gd=mat(0x111416,.5,.5),br=mat(0x806344,.5,.65),mg=(...args)=>{const p=part(...args);minigunParts.push(p);return p;};mg(root,new THREE.BoxGeometry(.27,.24,.46),gm,.36,1.16,-.63);mg(root,new THREE.CylinderGeometry(.18,.18,.2,16),gd,.36,.98,-.66,Math.PI/2);for(let n=0;n<6;n++){const a=n*Math.PI/3,x=.36+Math.cos(a)*.095,y=1.17+Math.sin(a)*.095;mg(root,new THREE.CylinderGeometry(.035,.035,.68,8),gm,x,y,-1.12,Math.PI/2);mg(root,new THREE.CylinderGeometry(.045,.045,.045,8),br,x,y,-1.47,Math.PI/2);}mg(root,new THREE.BoxGeometry(.1,.23,.16),gd,.36,.91,-.9);mg(root,new THREE.BoxGeometry(.2,.12,.22),br,.36,1.32,-.68);minigunParts.forEach(p=>p.visible=state.weapon==='minigun');weaponParts.forEach(p=>p.visible=state.weapon!=='minigun');
 if(variant==='soldier'){part(root,new THREE.BoxGeometry(.64,.22,.58),mat(0x302a27),0,1.91,.01);part(root,new THREE.BoxGeometry(.72,.12,.48),mat(0x8a6c45),0,1.34,-.03);}
 else if(variant==='scout'){part(root,new THREE.BoxGeometry(.67,.22,.56),mat(0x283c37),0,1.88,.02);part(root,new THREE.BoxGeometry(.34,.42,.24),mat(0x293d39),0,1.02,.34);part(root,new THREE.BoxGeometry(.24,.18,.24),mat(0x9b8a69),-.35,1.4,0);part(root,new THREE.BoxGeometry(.24,.18,.24),mat(0x9b8a69),.35,1.4,0);}
 else if(variant==='heavy'){part(root,new THREE.BoxGeometry(.9,.35,.57),mat(0x343b3c),0,1.42,.02);part(root,new THREE.BoxGeometry(.74,.27,.58),mat(0x77736a),0,1.92,.02);part(root,new THREE.BoxGeometry(.34,.18,.34),mat(0x242729),0,1.77,-.22);}
 else if(variant==='veteran'){part(root,new THREE.SphereGeometry(.29,14,10),mat(0x642b25),0,1.94,.01);part(root,new THREE.BoxGeometry(.74,.13,.52),mat(0x9a4033),0,1.45,-.02);part(root,new THREE.BoxGeometry(.2,.14,.12),mat(0xd0a36b),-.42,1.42,-.02);part(root,new THREE.BoxGeometry(.2,.14,.12),mat(0xd0a36b),.42,1.42,-.02);}
 else if(variant==='runner'){
   const light=mat(0x293d49),stripe=mat(0x8db6b0),visor=mat(0x74d9d2,.28,.48);
   part(root,new THREE.BoxGeometry(.64,.2,.54),light,0,1.9,.02);
   part(root,new THREE.BoxGeometry(.42,.12,.08),visor,0,1.76,-.3);
   part(root,new THREE.BoxGeometry(.28,.48,.2),light,0,1.02,.34);
   part(root,new THREE.BoxGeometry(.68,.08,.08),stripe,0,1.42,-.34);
   for(const x of [-.31,.31])part(root,new THREE.BoxGeometry(.18,.22,.2),stripe,x,.42,-.18);
 }
 else if(variant==='felix'){
   const teal=mat(0x263e39),olive=mat(0x9a9270),cream=mat(0xb4a58c);
   part(root,new THREE.BoxGeometry(.72,.25,.58),teal,0,1.9,.02);part(root,new THREE.BoxGeometry(.48,.12,.08),cream,0,1.42,-.34);
   for(const x of [-.31,.31])part(root,new THREE.BoxGeometry(.2,.22,.18),mat(0x8c332d),x,1.08,-.32);
   part(root,new THREE.BoxGeometry(.42,.56,.27),teal,0,1.12,.34);part(root,new THREE.BoxGeometry(.28,.08,.08),olive,0,1.78,-.29);
   for(const x of [-.14,.14])part(root,new THREE.BoxGeometry(.12,.07,.045),mat(0x171d1d,.3,.5),x,1.79,-.29);
   part(root,new THREE.BoxGeometry(.16,.18,.16),metal,.4,1.28,.08);
 }
 else if(variant==='boris'){
   const armor=mat(0x3c4140),sand=mat(0x9b8054),orange=mat(0xc05b32);
   part(root,new THREE.BoxGeometry(.9,.38,.62),armor,0,1.43,.02);part(root,new THREE.BoxGeometry(.76,.25,.59),sand,0,1.92,.02);
   part(root,new THREE.BoxGeometry(.72,.12,.08),orange,0,1.46,-.35);
   for(const x of [-.43,.43]){part(root,new THREE.BoxGeometry(.34,.3,.42),armor,x,1.36,.02);part(root,new THREE.BoxGeometry(.23,.18,.18),sand,x,1.05,-.3);part(root,new THREE.BoxGeometry(.22,.2,.3),metal,x,.3,-.03);}
   part(root,new THREE.BoxGeometry(.28,.2,.28),mat(0x292d2e),0,1.78,-.27);part(root,new THREE.BoxGeometry(.52,.1,.48),mat(0x242729),0,1.99,.02);
   for(let i=0;i<4;i++)part(root,new THREE.BoxGeometry(.11,.18,.08),sand,-.28+i*.19,1.04,-.34);
   part(root,new THREE.BoxGeometry(.5,.58,.24),mat(0x343936),0,1.08,.34);
 }
 else if(variant==='german'){
   const eagleHead=mat(0x443326),feather=mat(0x292522),featherLight=mat(0x766044),gold=mat(0xd0a34f,.38,.58),beak=mat(0xc58a32,.42,.18),eye=mat(0xe7bd62,.3,.3);
   part(root,new THREE.SphereGeometry(.29,20,16),eagleHead,0,1.75,-.065);
   part(root,new THREE.ConeGeometry(.115,.3,5),beak,0,1.7,-.36,-Math.PI/2,0);
   for(const x of [-.13,.13]){part(root,new THREE.SphereGeometry(.045,12,10),eye,x,1.8,-.29);part(root,new THREE.SphereGeometry(.021,10,8),dark,x,1.8,-.326);}
   part(root,new THREE.ConeGeometry(.12,.34,5),featherLight,0,2.02,.02,.22,0,Math.PI);
   part(root,new THREE.BoxGeometry(.78,.38,.59),mat(0x292b2d),0,1.38,.015);
   part(root,new THREE.BoxGeometry(.68,.24,.1),gold,0,1.39,-.32);
   part(root,new THREE.BoxGeometry(.16,.42,.12),gold,0,1.15,-.34);
   for(const x of [-.34,.34]){part(root,new THREE.BoxGeometry(.2,.3,.2),gold,x,1.42,-.22);part(root,new THREE.BoxGeometry(.13,.25,.13),mat(0x282522),x,1.38,-.34);}
   for(const side of [-1,1]){
     const wing=new THREE.Group();wing.position.set(side*.28,1.35,.24);root.add(wing);wings.push(wing);
     part(wing,new THREE.SphereGeometry(1,16,12),featherLight,side*.34,0,.12).scale.set(.48,.12,.34);
     for(let i=0;i<6;i++){
       const f=part(wing,new THREE.SphereGeometry(1,14,10),i%2?feather:featherLight,side*(.35+i*.16),-.025+i*.012,.16+i*.095,0,side*(.08+i*.055),side*(.12+i*.07));
       f.scale.set(.19,.095,.48-i*.025);
     }
     for(let i=0;i<3;i++){
       const f=part(wing,new THREE.SphereGeometry(1,12,10),gold,side*(.25+i*.14),.055,.02+i*.08,0,side*.08,side*.12);
       f.scale.set(.12,.055,.25);
     }
   }
   part(root,new THREE.BoxGeometry(.46,.48,.25),mat(0x292b2d),0,1.08,.34);
   part(root,new THREE.BoxGeometry(.12,.42,.08),gold,0,1.14,.48);
 }
 else if(variant==='timofey'){
   torso.visible=false;
   for(const p of weaponParts)p.visible=false;for(const p of minigunParts)p.visible=false;
   const shirt=mat(0x704638),belly=mat(0x96705b),belt=mat(0x252326),buckle=mat(0xb28a4f,.42,.55);
   part(root,new THREE.SphereGeometry(.66,24,18),shirt,0,1.08,.015);
   part(root,new THREE.SphereGeometry(.51,18,16),belly,0,.96,-.365);
   part(root,new THREE.BoxGeometry(1.05,.17,.65),belt,0,.55,0);
   part(root,new THREE.BoxGeometry(.2,.2,.08),buckle,0,.56,-.34);
   part(root,new THREE.SphereGeometry(.27,18,14),skin,0,1.83,-.02);
   part(root,new THREE.SphereGeometry(.32,18,12,0,Math.PI*2,0,Math.PI*.48),mat(0x33231f),0,2.01,-.015);
   for(const x of [-.12,.12])part(root,new THREE.SphereGeometry(.035,10,8),mat(0x201818),x,1.86,-.265);
   part(root,new THREE.SphereGeometry(.075,10,8),skin,0,1.78,-.29);
   for(let i=0;i<arms.length;i++){arms[i].position.x=i===0?-.63:.63;arms[i].scale.set(1.45,1.3,1.35);part(root,new THREE.SphereGeometry(.2,14,12),skin,i===0?-.78:.78,.88,-.02);}
   for(let i=0;i<legs.length;i++){legs[i].position.x=i===0?-.36:.36;legs[i].scale.set(1.45,.78,1.35);}
 }
 root.scale.setScalar(variant==='timofey'?1.12:scale);
 root.userData={arms,legs,weaponParts,minigunParts,wings,walkPhase:0};
 return root;
}
function startGame(){
 const oldResults=$('#result-actions');if(oldResults){oldResults.replaceChildren();oldResults.hidden=true;}$('#overlay-action').hidden=false;
 const host=$('#game-root');host.innerHTML='';
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x10090a);scene.fog=new THREE.FogExp2(0x16090a,.027);
 const campaignStage=state.gameMode==='campaign'?campaignLevels[state.campaignLevel-1]:state.gameMode==='summer'?summerLevels[state.summerLevel-1]:null;
 const selectedMap=campaignStage?mapDefinitions.find(m=>m.id==='school'):mapDefinitions.find(m=>m.id===state.map)||mapDefinitions[0];
 const environmentCanvas=document.createElement('canvas');environmentCanvas.width=512;environmentCanvas.height=256;const envCtx=environmentCanvas.getContext('2d');const envGradient=envCtx.createLinearGradient(0,0,0,256);envGradient.addColorStop(0,'#26313b');envGradient.addColorStop(.42,'#687078');envGradient.addColorStop(.58,'#302b2d');envGradient.addColorStop(1,'#101316');envCtx.fillStyle=envGradient;envCtx.fillRect(0,0,512,256);for(let i=0;i<34;i++){const x=i*16+Math.random()*8,h=18+Math.random()*68;envCtx.fillStyle=i%4===0?'#b16b50':'#25272b';envCtx.fillRect(x,150-h,9,h);if(i%3===0){envCtx.fillStyle='#d5a477';envCtx.fillRect(x+3,158-h,2,3);}}envCtx.fillStyle='rgba(219,153,112,.18)';envCtx.fillRect(0,130,512,5);const environmentTexture=new THREE.CanvasTexture(environmentCanvas);environmentTexture.mapping=THREE.EquirectangularReflectionMapping;environmentTexture.colorSpace=THREE.SRGBColorSpace;scene.environment=environmentTexture;scene.environmentIntensity=.78;
 const camera=new THREE.PerspectiveCamera(45,1,.1,100);camera.position.set(0,18,16.5);
 const hardwareCores=navigator.hardwareConcurrency||4,deviceRam=navigator.deviceMemory||4;const lowPowerDevice=hardwareCores<=4||deviceRam<=4,midPowerDevice=!lowPowerDevice&&(hardwareCores<=8||deviceRam<=8);let gpuRenderer='';try{const probeCanvas=document.createElement('canvas'),probeGL=probeCanvas.getContext('webgl2')||probeCanvas.getContext('webgl');if(probeGL){const debugInfo=probeGL.getExtension('WEBGL_debug_renderer_info');if(debugInfo)gpuRenderer=probeGL.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)||'';probeGL.getExtension('WEBGL_lose_context')?.loseContext();}}catch{}const dedicatedGpu=/nvidia|geforce|radeon|amd rx|intel arc/i.test(gpuRenderer);const detectedQuality=lowPowerDevice?'low':dedicatedGpu?'high':midPowerDevice?'medium':'high';const qualityPresets={low:{maxPixelRatio:.85,shadowResolution:512,shadows:false,shadowRefreshFrames:8,antialias:false,anisotropy:2},medium:{maxPixelRatio:1.05,shadowResolution:1024,shadows:true,shadowRefreshFrames:5,antialias:false,anisotropy:4},high:{maxPixelRatio:1.5,shadowResolution:2048,shadows:true,shadowRefreshFrames:3,antialias:true,anisotropy:8},ultra:{maxPixelRatio:2,shadowResolution:4096,shadows:true,shadowRefreshFrames:1,antialias:true,anisotropy:16,shadowType:THREE.VSMShadowMap}};const quality=qualityPresets[audioSettings.graphicsQuality==='auto'?detectedQuality:audioSettings.graphicsQuality]||qualityPresets[detectedQuality];const resolutionScale=audioSettings.graphicsResolution==='720p'?.72:audioSettings.graphicsResolution==='1440p'?1.2:1;const renderer=new THREE.WebGLRenderer({antialias:quality.antialias,alpha:false,powerPreference:'high-performance'});const shadowResolution=Math.min(quality.shadowResolution,renderer.capabilities.maxTextureSize),shadowRefreshFrames=quality.shadowRefreshFrames;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,quality.maxPixelRatio)*resolutionScale);renderer.shadowMap.enabled=quality.shadows;renderer.shadowMap.type=quality.shadowType||THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;renderer.domElement.style.display='block';renderer.domElement.style.width='100%';renderer.domElement.style.height='100%';renderer.domElement.style.touchAction='none';host.appendChild(renderer.domElement);
 const ambient=new THREE.HemisphereLight(0xb3a0a0,0x100707,1.18);scene.add(ambient);
 const sun=new THREE.DirectionalLight(0xffc1a0,2.65);sun.position.set(-7,15,5);sun.castShadow=true;sun.shadow.mapSize.set(shadowResolution,shadowResolution);sun.shadow.camera.left=-17;sun.shadow.camera.right=17;sun.shadow.camera.top=17;sun.shadow.camera.bottom=-17;sun.shadow.bias=-.00012;sun.shadow.normalBias=.035;sun.shadow.radius=lowPowerDevice?3:4;scene.add(sun);
 const rimLight=new THREE.DirectionalLight(0x9c3037,.72);rimLight.position.set(8,7,-10);scene.add(rimLight);
 const fillLight=new THREE.DirectionalLight(0x7d8a91,.42);fillLight.position.set(5,9,8);scene.add(fillLight);
 const emergencyLights=[new THREE.PointLight(0xe33337,1.45,12),new THREE.PointLight(0xe58a54,.9,9)];emergencyLights[0].position.set(-12,3,-8);emergencyLights[1].position.set(12,2,10);scene.add(...emergencyLights);
 const groundCanvas=document.createElement('canvas');const groundResolution=quality===qualityPresets.ultra?2048:1024;groundCanvas.width=groundCanvas.height=groundResolution;const groundCtx=groundCanvas.getContext('2d');groundCtx.fillStyle='#242021';groundCtx.fillRect(0,0,groundResolution,groundResolution);const textureScale=groundResolution/1024;for(let i=0;i<30000*textureScale*textureScale;i++){const shade=Math.random()>.52?255:0;groundCtx.fillStyle='rgba('+shade+','+shade+','+shade+','+(Math.random()*.055)+')';const size=(Math.random()*3.4+.35)*textureScale;groundCtx.fillRect(Math.random()*groundResolution,Math.random()*groundResolution,size,size);}for(let i=0;i<52*textureScale;i++){groundCtx.strokeStyle='rgba(8,5,5,'+(Math.random()*.22+.08)+')';groundCtx.lineWidth=(Math.random()*2.5+1)*textureScale;groundCtx.beginPath();const x=Math.random()*groundResolution,y=Math.random()*groundResolution;groundCtx.moveTo(x,y);groundCtx.lineTo(x+(Math.random()-.5)*150*textureScale,y+(Math.random()-.5)*150*textureScale);groundCtx.stroke();}const groundTexture=new THREE.CanvasTexture(groundCanvas);groundTexture.wrapS=groundTexture.wrapT=THREE.RepeatWrapping;groundTexture.repeat.set(3,3);groundTexture.colorSpace=THREE.SRGBColorSpace;groundTexture.anisotropy=Math.min(quality.anisotropy,renderer.capabilities.getMaxAnisotropy());
 const floorMaterial=new THREE.MeshStandardMaterial({color:0x777071,map:groundTexture,bumpMap:groundTexture,bumpScale:.035,roughness:.9,metalness:.025});const activeCommunityMap=selectedMap.communityMap||null;const customWorldSize=activeCommunityMap?activeCommunityMap.size*.8:34;const floorSize=activeCommunityMap?customWorldSize:(campaignStage||state.map==='school'?40:34);const floor=new THREE.Mesh(new THREE.PlaneGeometry(floorSize,floorSize),floorMaterial);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 const wetSurfaceMaterial=new THREE.MeshPhysicalMaterial({color:0x71808a,roughness:.16,metalness:.28,clearcoat:.85,clearcoatRoughness:.12,transparent:true,opacity:.34,depthWrite:false});
 for(let i=0;i<11;i++){const angle=i/11*Math.PI*2+.28,radius=5.5+(i%4)*2.1;const puddle=new THREE.Mesh(new THREE.CircleGeometry(.55+(i%3)*.28,24),wetSurfaceMaterial);puddle.rotation.x=-Math.PI/2;puddle.rotation.z=(i*.73)%Math.PI;puddle.position.set(Math.cos(angle)*radius,.032,Math.sin(angle)*radius);puddle.scale.set(1.35,.58,1);puddle.receiveShadow=false;scene.add(puddle);}
 const grid=new THREE.GridHelper(floorSize,Math.round(floorSize*2),0x713238,0x4b292c);grid.position.y=.018;grid.material.transparent=true;grid.material.opacity=.085;scene.add(grid);
  const campaignProgression=campaignStage?getCampaignScaling(campaignStage):null;
  const seasonParticleColor=campaignStage?.season==='winter'?0xe5f2ff:campaignStage?.season==='autumn'?0xd68b42:campaignStage?.season==='spring'?0x9dcf9a:0xd6aaa0;
  const ashCount=190,ashPositions=new Float32Array(ashCount*3),ashSpeeds=new Float32Array(ashCount);for(let i=0;i<ashCount;i++){ashPositions[i*3]=(Math.random()-.5)*34;ashPositions[i*3+1]=Math.random()*5+.2;ashPositions[i*3+2]=(Math.random()-.5)*34;ashSpeeds[i]=.12+Math.random()*.28;}const ashGeometry=new THREE.BufferGeometry();ashGeometry.setAttribute('position',new THREE.BufferAttribute(ashPositions,3));const ash=new THREE.Points(ashGeometry,new THREE.PointsMaterial({color:seasonParticleColor,size:campaignStage?.season==='winter'?.065:.055,transparent:true,opacity:.48,depthWrite:false,sizeAttenuation:true}));scene.add(ash);
 let campaignBoss=campaignStage?.boss||campaignStage?.miniBoss||null;
 const isBossMode=state.gameMode==='boss'||Boolean(campaignBoss);
 $('#game-mode').textContent=state.gameMode==='summer'?(campaignBoss?'ЛЕТО · ФИНАЛЬНЫЙ БОСС':'ЛЕТНЯЯ КАМПАНИЯ · ИНОПЛАНЕТЯНЕ'):campaignStage?(campaignBoss?'КАМПАНИЯ · БОСС':'КАМПАНИЯ · УРОВЕНЬ '+campaignStage.level):isBossMode?'БОСС-РЕЖИМ':'ВЫЖИВАНИЕ';
 $('#game-map').textContent=selectedMap.name.toUpperCase();
 const atmosphere={
   quarantine:{background:0x10090a,fog:0x16090a,density:.027,light:0xffc1a0,hemi:0x9b7470},
   school:{background:0x181715,fog:0x29231d,density:.014,light:0xffe0b8,hemi:0xc3b49b},
   city:{background:0x0b1116,fog:0x101a22,density:.029,light:0x9bb7d0,hemi:0x74899d},
   factory:{background:0x100b09,fog:0x1b100d,density:.032,light:0xff9a70,hemi:0x90746a},
   forest:{background:0x0b100b,fog:0x111b11,density:.034,light:0xb8c9a0,hemi:0x77876e}
 }[selectedMap.id]||{background:0x101913,fog:0x1b251e,density:.022,light:0xb7c39a,hemi:0x849078};
 if(campaignStage){if(campaignStage.season==='autumn'){atmosphere.background=0x17100b;atmosphere.fog=0x302018;atmosphere.light=0xe8a05f;atmosphere.hemi=0xb08a62;}else if(campaignStage.season==='winter'){atmosphere.background=0x101923;atmosphere.fog=0x1b2b3a;atmosphere.light=0xb9d8ee;atmosphere.hemi=0x829bad;}else{atmosphere.background=0x101913;atmosphere.fog=0x1b2b20;atmosphere.light=0xb7d39a;atmosphere.hemi=0x8ca47c;}if(campaignStage.boss?.id==='kohova'){atmosphere.background=0x050507;atmosphere.fog=0x10090e;atmosphere.light=0x7d343e;atmosphere.hemi=0x39252e;}}scene.background.setHex(atmosphere.background);scene.fog.color.setHex(atmosphere.fog);scene.fog.density=atmosphere.density;sun.color.setHex(atmosphere.light);ambient.color.setHex(atmosphere.hemi);if(campaignStage?.season==='autumn')floor.material.color.setHex(0x9b7752);else if(campaignStage?.season==='winter')floor.material.color.setHex(0x9ba9b4);else if(campaignStage?.season==='spring')floor.material.color.setHex(0x78966d);if(campaignStage?.season==='spring'){const puddleMat=new THREE.MeshStandardMaterial({color:0x526d79,roughness:.18,metalness:.18,transparent:true,opacity:.72});for(let i=0;i<8;i++){const puddle=new THREE.Mesh(new THREE.CircleGeometry(.45+Math.random()*.55,20),puddleMat);puddle.rotation.x=-Math.PI/2;puddle.position.set((Math.random()-.5)*23,.035,(Math.random()-.5)*23);puddle.scale.y=.48;scene.add(puddle);}}if(campaignStage?.season==='autumn'){const leafMat=new THREE.MeshStandardMaterial({color:0xc58a36,roughness:.9,side:THREE.DoubleSide});for(let i=0;i<16;i++){const leaf=new THREE.Mesh(new THREE.PlaneGeometry(.12,.07),leafMat);leaf.rotation.x=-Math.PI/2;leaf.rotation.z=Math.random()*Math.PI;leaf.position.set((Math.random()-.5)*26,.04,(Math.random()-.5)*26);scene.add(leaf);}}if(campaignStage?.boss?.id==='kohova')floor.material.color.setHex(0x34272e);
 // Abandoned quarantine-zone dressing: wrecks, concrete barriers, fencing and warning lamps.
 const propMat=(color,metalness=0,roughness=.9)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
 const asphalt=propMat(0x20191a,.12,.76), rust=propMat(0x49302b,.08,.88), steel=propMat(0x494044,.72,.42), glass=propMat(0x21171b,.45,.2), hazard=propMat(0x8c2828);
 const solids=[];
 const addRectSolid=(x,z,w,d,rotation=0)=>solids.push({type:'rect',x,z,w,d,rotation});
 const addCircleSolid=(x,z,r)=>solids.push({type:'circle',x,z,r});
 function isBlocked(x,z,r=.42){
   const worldLimit=activeCommunityMap?activeCommunityMap.size*.4-.4:selectedMap.id==='school'?19.2:14.45;if(Math.abs(x)>worldLimit-r||Math.abs(z)>worldLimit-r)return true;
   for(const s of solids){
     if(s.type==='circle'){if(Math.hypot(x-s.x,z-s.z)<s.r+r)return true;}
     else{const dx=x-s.x,dz=z-s.z,c=Math.cos(s.rotation),sn=Math.sin(s.rotation),lx=dx*c-dz*sn,lz=dx*sn+dz*c;if(Math.abs(lx)<s.w/2+r&&Math.abs(lz)<s.d/2+r)return true;}
   }
   return false;
 }
 function movePlayerOnMap(obj,dx,dz,r=.43){
   const nx=obj.position.x+dx,nz=obj.position.z+dz;
   if(!isBlocked(nx,obj.position.z,r))obj.position.x=nx;
   if(!isBlocked(obj.position.x,nz,r))obj.position.z=nz;
 }
 function moveZombieOnMap(obj,dir,step){
   const angles=[0,.38,-.38,.78,-.78,1.18,-1.18,1.62,-1.62,2.1,-2.1,2.65,-2.65,Math.PI];
   let best=null,bestDistance=Infinity;
   for(const a of angles){const c=Math.cos(a),sn=Math.sin(a),dx=(dir.x*c-dir.z*sn)*step,dz=(dir.x*sn+dir.z*c)*step,nx=obj.position.x+dx,nz=obj.position.z+dz;if(isBlocked(nx,nz,.36))continue;const score=(nx-player.position.x)**2+(nz-player.position.z)**2;if(score<bestDistance){bestDistance=score;best={x:nx,z:nz};}}
   if(best){obj.position.x=best.x;obj.position.z=best.z;return true;}for(let radius=.55;radius<=1.8;radius+=.25){for(let n=0;n<16;n++){const a=n*Math.PI/8,nx=obj.position.x+Math.cos(a)*radius,nz=obj.position.z+Math.sin(a)*radius;if(!isBlocked(nx,nz,.36)){obj.position.x=nx;obj.position.z=nz;return true;}}}return false;
 }
 function findZombieSpawn(){
   if(activeCommunityMap){const zones=activeCommunityMap.spawnZones.filter(z=>z.type==='zombie');for(let attempt=0;attempt<80&&zones.length;attempt++){const zone=zones[attempt%zones.length],cell=.8,x=(zone.x+Math.random()*zone.w-activeCommunityMap.size/2)*cell,z=(zone.z+Math.random()*zone.h-activeCommunityMap.size/2)*cell;if(!isBlocked(x,z,.5)&&Math.hypot(x-player.position.x,z-player.position.z)>5)return{x,z};}}
   for(let i=0;i<100;i++){const a=Math.random()*Math.PI*2,r=10.2+Math.random()*3.2,x=Math.cos(a)*r,z=Math.sin(a)*r;if(!isBlocked(x,z,.5)&&Math.hypot(x-player.position.x,z-player.position.z)>7)return{x,z};}
   let best=null,bestDistance=-1;
   const spawnLimit=activeCommunityMap?activeCommunityMap.size*.4-1:selectedMap.id==='school'?18:13.5;for(let x=-spawnLimit;x<=spawnLimit;x+=.75)for(let z=-spawnLimit;z<=spawnLimit;z+=.75){const distance=Math.hypot(x-player.position.x,z-player.position.z);if(distance>6.5&&!isBlocked(x,z,.5)&&distance>bestDistance){bestDistance=distance;best={x,z};}}
   if(best)return best;for(let radius=4;radius<=10;radius+=.5)for(let n=0;n<24;n++){const a=n*Math.PI/12,x=player.position.x+Math.cos(a)*radius,z=player.position.z+Math.sin(a)*radius;if(!isBlocked(x,z,.5))return{x,z};}return null;
 }
 function findPlayerSpawn(){
   if(activeCommunityMap){const zones=activeCommunityMap.spawnZones.filter(z=>z.type==='player');for(let attempt=0;attempt<100&&zones.length;attempt++){const zone=zones[attempt%zones.length],cell=.8,x=(zone.x+Math.random()*zone.w-activeCommunityMap.size/2)*cell,z=(zone.z+Math.random()*zone.h-activeCommunityMap.size/2)*cell;if(!isBlocked(x,z,.48))return{x,z};}}
   const preferred=selectedMap.id==='school'?[[0,2],[0,0],[0,4]]:selectedMap.id==='factory'?[[0,2],[0,0],[0,4]]:[[0,0],[0,2],[0,-2]];
   const candidates=[...preferred];
   for(let radius=1;radius<=12;radius++)for(let x=-radius;x<=radius;x++)for(let z=-radius;z<=radius;z++)if(Math.max(Math.abs(x),Math.abs(z))===radius)candidates.push([x*1.1,z*1.1]);
   for(const [x,z] of candidates)if(!isBlocked(x,z,.48))return{x,z};
   return{x:0,z:0};
 }
 function box(parent,w,h,d,material,x,y,z,rz=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.rotation.z=rz;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
 function wreck(x,z,rot=0){
   addRectSolid(x,z,2.7,1.35,rot);
   const car=new THREE.Group();car.position.set(x,0,z);car.rotation.y=rot;scene.add(car);
   box(car,2.7,.62,1.35,asphalt,0,.55,0);
   box(car,1.48,.65,1.18,rust,-.12,1.08,0,.04);
   box(car,1.12,.46,1.22,glass,-.12,1.12,0,.04);
   for(const wx of [-.88,.88])for(const wz of [-.73,.73]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.18,12),propMat(0x101416));wheel.rotation.z=Math.PI/2;wheel.position.set(wx,.34,wz);wheel.castShadow=true;car.add(wheel);}
   box(car,.18,.18,1.42,steel,-1.34,.54,0);
   const lamp=new THREE.PointLight(0xd93432,.8,5);lamp.position.set(.9,1.2,0);car.add(lamp);
 }
 function car(x,z,rot=0){wreck(x,z,rot);}

 if(selectedMap.id==='quarantine'){
 wreck(-10,-5,.35);wreck(10,6,-.6);wreck(6,-11,2.2);
 for(let i=0;i<13;i++){
   const a=i/13*Math.PI*2,x=Math.cos(a)*13.4,z=Math.sin(a)*13.4;
   const barrier=new THREE.Group();barrier.position.set(x,0,z);barrier.rotation.y=-a;scene.add(barrier);
   box(barrier,2.2,.72,.42, i%3===0?hazard:steel,0,.36,0);
   for(let k=-1;k<=1;k++)box(barrier,.22,.78,.46,rust,k*.68,.4,-.01);
 }
 for(const [x,z] of [[-13,1],[13,-2],[-3,13],[3,-13]]){
   const pole=new THREE.Group();pole.position.set(x,0,z);scene.add(pole);
   const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.07,.1,4.8,8),steel);shaft.position.y=2.4;shaft.castShadow=true;pole.add(shaft);
   box(pole,.7,.14,.24,hazard,.28,4.7,0);
   const lamp=new THREE.PointLight(0xe34a3f,1.55,11);lamp.position.set(.28,4.45,0);pole.add(lamp);
 }
 for(let i=0;i<24;i++){
   const a=Math.random()*Math.PI*2,r=3+Math.random()*9,x=Math.cos(a)*r,z=Math.sin(a)*r;
   const stain=new THREE.Mesh(new THREE.CircleGeometry(.18+Math.random()*.32,12),new THREE.MeshBasicMaterial({color:0x651b20,transparent:true,opacity:.72,depthWrite:false}));
   stain.rotation.x=-Math.PI/2;stain.position.set(x,.025,z);stain.scale.set(1+Math.random()*1.8,.65+Math.random(),1);scene.add(stain);
   if(i%3===0){const debris=new THREE.Mesh(new THREE.DodecahedronGeometry(.18+Math.random()*.2,0),propMat(0x414746));debris.position.set(x+.45,.13,z-.35);debris.rotation.set(Math.random(),Math.random(),Math.random());debris.castShadow=true;scene.add(debris);}
 }

 const arena=new THREE.Mesh(new THREE.RingGeometry(13.9,14.12,64),new THREE.MeshBasicMaterial({color:0x9d282b,side:THREE.DoubleSide}));arena.rotation.x=-Math.PI/2;arena.position.y=.025;scene.add(arena);
 for(let i=0;i<18;i++){const a=i/18*Math.PI*2,r=14.5;const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.35+Math.random()*.55,0),new THREE.MeshStandardMaterial({color:i%2?0x414941:0x53594a,roughness:1}));rock.position.set(Math.cos(a)*r,.25,Math.sin(a)*r);rock.scale.y=.7;rock.castShadow=true;scene.add(rock);}
 const flagPole=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,4,8),new THREE.MeshStandardMaterial({color:0x8c938b,metalness:.5}));flagPole.position.set(-7,2, -7);scene.add(flagPole);
 const flag=new THREE.Mesh(new THREE.PlaneGeometry(2.1,1.1),new THREE.MeshStandardMaterial({color:0x101318,side:THREE.DoubleSide}));flag.position.set(-6.1,3.3,-7);scene.add(flag);
 const flagText=document.createElement('canvas');flagText.width=512;flagText.height=256;const ctx=flagText.getContext('2d');ctx.fillStyle='#101318';ctx.fillRect(0,0,512,256);ctx.fillStyle='#e4473d';ctx.font='bold 54px Arial';ctx.textAlign='center';ctx.fillText('ГРОШАНСКИЕ',256,145);const tex=new THREE.CanvasTexture(flagText);flag.material=new THREE.MeshStandardMaterial({map:tex,side:THREE.DoubleSide});

 } else {
   const concrete=propMat(0x45413c,.05,.95),brick=propMat(0x49332f,.02,.95),roof=propMat(0x24282b,.18,.85),windowMat=new THREE.MeshStandardMaterial({color:0x17232a,emissive:0x17232a,emissiveIntensity:.22,roughness:.3}),wood=propMat(0x493b2d),foliage=propMat(0x263b2b),foliage2=propMat(0x405039),road=propMat(0x191b1d,.04,.98);
   const building=(x,z,w,d,h,wall=brick)=>{addRectSolid(x,z,w,d);box(scene,w,h,d,wall,x,h/2,z);box(scene,w+.35,.35,d+.35,roof,x,h+.15,z);};
   const tree=(x,z,size=1)=>{addCircleSolid(x,z,.42*size);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16*size,.24*size,1.8*size,7),wood);trunk.position.set(x,.9*size,z);trunk.castShadow=true;scene.add(trunk);for(let i=0;i<3;i++){const crown=new THREE.Mesh(new THREE.ConeGeometry((1.05-i*.13)*size,1.8*size,7),i%2?foliage:foliage2);crown.position.set(x,(2+i*.55)*size,z);crown.castShadow=true;scene.add(crown);}};
   if(selectedMap.id==='school'){
     floor.material.color.setHex(0x30302d);
     box(scene,34,.08,34,road,0,-.08,0);
     building(0,-11,19,6,5.2,concrete);building(-8,-6,5,7,4.2,brick);building(8,-6,5,7,4.2,brick);
     box(scene,7,3.8,.22,roof,0,2.05,-7.85);box(scene,3.8,1.2,.18,windowMat,0,3.25,-7.7);
     for(let x=-7;x<=7;x+=3.5){box(scene,1.45,1.25,.1,windowMat,x,2.5,-7.82);box(scene,1.55,.12,.16,concrete,x,1.85,-7.72);}
     for(let x of [-2.4,2.4]){const col=new THREE.Mesh(new THREE.CylinderGeometry(.16,.2,3.2,10),concrete);col.position.set(x,1.6,-7.45);scene.add(col);}
     box(scene,2.1,2.6,.18,wood,0,1.3,-7.58);
     const sign=document.createElement('canvas');sign.width=1024;sign.height=256;const sx=sign.getContext('2d');sx.fillStyle='#252a2d';sx.fillRect(0,0,1024,256);sx.fillStyle='#e7e2d5';sx.font='bold 76px Arial';sx.textAlign='center';sx.fillText('ГИМНАЗИЯ № 1',512,112);sx.fillStyle='#d34a40';sx.font='bold 42px Arial';sx.fillText('ГРОШАНСКИЕ',512,190);const signTex=new THREE.CanvasTexture(sign);const signMesh=new THREE.Mesh(new THREE.PlaneGeometry(7.5,1.8),new THREE.MeshBasicMaterial({map:signTex}));signMesh.position.set(0,4.35,-7.7);scene.add(signMesh);
     const court=new THREE.Mesh(new THREE.PlaneGeometry(9,6),new THREE.MeshBasicMaterial({color:0x343b3c}));court.rotation.x=-Math.PI/2;court.position.set(-8,.025,4);scene.add(court);
     for(let x=-12;x<=-4;x+=4)box(scene,.08,.025,6,new THREE.MeshBasicMaterial({color:0xb8b8a5}),x,.05,4);
     // Faded basketball markings and a pair of hoops in the school yard.
     const courtLine=new THREE.MeshBasicMaterial({color:0xc2bba9});
     for(const x of [-8]){box(scene,8,.025,.08,courtLine,x,.065,1);box(scene,8,.025,.08,courtLine,x,.065,7);box(scene,.08,.025,6,courtLine,x-4,.065,4);box(scene,.08,.025,6,courtLine,x+4,.065,4);}
     for(const z of [1,7]){const hoop=new THREE.Group();hoop.position.set(-8,0,z);scene.add(hoop);addCircleSolid(-8,z,.28);const post=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,2.6,8),steel);post.position.y=1.3;hoop.add(post);box(hoop,1.05,.08,.08,hazard,0,2.55,-.25);}
     for(let z=-15;z<=15;z+=3){box(scene,.18,1.25,.18,steel,-16,.62,z);box(scene,.18,1.25,.18,steel,16,.62,z);}
     for(let x=-16;x<=16;x+=2){box(scene,.12,.95,.12,steel,x,.5,16);box(scene,.12,.95,.12,steel,x,.5,-16);}
     for(let x of [-12,12]){box(scene,2.2,.45,.65,wood,x,.35,1);box(scene,2.2,.12,.7,concrete,x,.62,1);}
     car(10,8,-.4);car(-11,-1,.3);box(scene,1.2,.9,1.1,concrete,5,.45,4);addRectSolid(5,4,1.2,1.1);box(scene,.8,1.1,.8,brick,6,.55,4);addRectSolid(6,4,.8,.8);
     // Benches, bins and lamps make the courtyard read as a real school space.
     for(const [x,z] of [[-12,0],[12,-3]]){addRectSolid(x,z,1.8,.55);box(scene,1.8,.18,.55,wood,x,.55,z);for(const dx of [-.68,.68])box(scene,.12,.55,.12,steel,x+dx,.28,z);}
     for(const [x,z] of [[-13,4],[13,4]]){addCircleSolid(x,z,.32);const bin=new THREE.Mesh(new THREE.CylinderGeometry(.28,.32,.8,10),steel);bin.position.set(x,.4,z);scene.add(bin);}
     for(const [x,z] of [[-14,-10],[14,-10],[-14,10],[14,10],[11,-2],[-12,6]])tree(x,z,.85);
     box(scene,3,.18,.3,hazard,0,.1,13);
      // A connected school campus: front yard, side roads, rear yard and a small stadium.
      box(scene,3.4,.045,11,road,0,.025,-1.5);box(scene,3.4,.045,9,road,0,.025,8.5);
      for(const x of [-14,14]){box(scene,2.5,.04,27,road,x,.025,1);for(let z=-11;z<=13;z+=6)box(scene,.12,.035,1.2,windowMat,x,.055,z);}
      // Front-yard entrance and a clear passage toward the rear yard.
      for(const x of [-2.4,2.4]){box(scene,.18,1.45,.18,steel,x,.72,13.8);box(scene,2.5,.12,.16,hazard,x*.5,.95,13.8);addCircleSolid(x,13.8,.22);}
      box(scene,1.5,.08,.2,wood,0,.75,13.8);
      for(const [x,z] of [[-5,10],[-5,13],[4,2],[4,13]]){addRectSolid(x,z,1.9,.55);box(scene,1.9,.16,.55,wood,x,.52,z);for(const dx of [-.7,.7])box(scene,.12,.5,.12,steel,x+dx,.25,z);}
      // Expanded rear stadium: a full-size school field with clear lanes and spectator benches.
      const stadium=new THREE.Mesh(new THREE.PlaneGeometry(18,13),new THREE.MeshStandardMaterial({color:0x315b40,roughness:.96}));stadium.rotation.x=-Math.PI/2;stadium.position.set(7,.035,9.25);scene.add(stadium);
      const fieldLine=new THREE.MeshBasicMaterial({color:0xd0d5bd});for(const x of [-2,16])box(scene,.055,.025,13,fieldLine,x,.065,9.25);for(const z of [2.75,15.75])box(scene,18,.025,.055,fieldLine,7,.065,z);box(scene,.045,.025,13,fieldLine,7,.066,9.25);
      const centreCircle=new THREE.Mesh(new THREE.TorusGeometry(1.4,.025,5,40),fieldLine);centreCircle.rotation.x=Math.PI/2;centreCircle.position.set(7,.07,9.25);scene.add(centreCircle);
      for(const x of [-2,16]){for(const z of [6.8,11.7]){box(scene,.12,1.7,.12,steel,x,.85,z);addRectSolid(x,z,.2,.2);}box(scene,.12,.12,4.9,steel,x,1.68,9.25);}
      for(const [x,z] of [[-1,3.8],[-1,14.7],[15,3.8],[15,14.7]])tree(x,z,.58);
      for(let row=0;row<3;row++){const benchZ=16.15+row*.48;box(scene,13,.22,.48,wood,7,.22+row*.28,benchZ);for(const x of [.8,3.4,6,8.6,11.2,13.8])box(scene,.1,.7,.1,steel,x,.35+row*.28,benchZ);}
      // Side-road connectors are kept clear so players can circle between both yards.
      for(const x of [-12,12]){box(scene,.16,.12,23,concrete,x,.08,1);for(const z of [-8,-2,4,10])box(scene,.55,.08,.55,hazard,x,.16,z);}
      box(scene,2.4,.12,.7,wood,8,.22,14);box(scene,2.2,.12,.7,wood,-8,.22,14);
   } else if(selectedMap.id==='city'){
     floor.material.color.setHex(0x292a2b);
     box(scene,7,.035,34,road,0,.02,0);
     // Broken centre-line and worn lane edges.
     for(let z=-14;z<=14;z+=4)box(scene,.12,.018,1.7,windowMat,0,.055,z);
     for(const x of [-3.65,3.65])for(let z=-14;z<=14;z+=3)box(scene,.1,.02,1.2,hazard,x,.055,z);
     building(-11,-10,8,10,7,brick);building(11,-11,8,9,8,concrete);building(-11,7,8,9,6,concrete);building(11,8,8,10,7,brick);
     for(const [x,z] of [[-6,-10],[6,-11],[-6,7],[6,8]])for(let i=0;i<3;i++)box(scene,.9,.72,.07,windowMat,x-2.5+i*2.5,2.1,z-5);
     // Keep side streets connected to the main road; low curbs are visual only.
     for(const x of [-5.7,5.7])for(let z=-13;z<=13;z+=5)box(scene,.22,.16,3.8,concrete,x,.08,z);
     box(scene,2.8,1.5,1.2,roof,-5, .75,5);addRectSolid(-5,5,2.8,1.2);box(scene,2.8,1.5,1.2,roof,5,.75,-5);addRectSolid(5,-5,2.8,1.2);
     car(-2,-9,.1);car(2,8,Math.PI);car(-3,1,-.15);
     box(scene,1.1,1.8,1.1,wood,4,.9,2);addRectSolid(4,2,1.1,1.1);box(scene,.9,1.2,.9,hazard,-4,.6,-3);addRectSolid(-4,-3,.9,.9);
     // Sidewalk litter, a collapsed bus-stop shelter and street furniture.
     for(const [x,z] of [[-5,-12],[5,12],[-5,9],[5,-9]]){addCircleSolid(x,z,.28);const bin=new THREE.Mesh(new THREE.CylinderGeometry(.23,.28,.7,9),steel);bin.position.set(x,.35,z);scene.add(bin);}
     for(let z=-12;z<=12;z+=8){box(scene,.12,2.2,.12,steel,4.8,1.1,z);box(scene,1.3,.12,.12,hazard,4.8,2.15,z);}
     for(const [x,z] of [[-14,0],[14,1],[-9,14],[9,-14]]){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.06,.08,4,8),steel);pole.position.set(x,2,z);scene.add(pole);const lamp=new THREE.PointLight(0xffa36c,.8,7);lamp.position.set(x,3.8,z);scene.add(lamp);}
   } else if(selectedMap.id==='factory'){
     floor.material.color.setHex(0x282625);
     building(-10,-9,10,12,6,steel);building(10,-10,10,10,7,concrete);building(-10,9,9,8,5,brick);
     for(let x=-13;x<=-7;x+=3){box(scene,1.7,2.4,.15,windowMat,x,2.5,-2.85);box(scene,1.9,.12,.2,steel,x,1.2,-2.75);}
     for(const [x,z] of [[-3,-12],[2,-12],[7,10],[11,10],[-3,11]]){addRectSolid(x,z,2.8,2.1);box(scene,2.8,2.2,2.1,hazard,x,1.1,z);box(scene,2.9,.16,2.2,rust,x,2.25,z);}
     for(const [x,z] of [[-3,8],[3,8],[8,-2],[12,-2]]){addCircleSolid(x,z,1.15);const tank=new THREE.Mesh(new THREE.CylinderGeometry(1.15,1.15,3.8,16),steel);tank.position.set(x,1.9,z);tank.castShadow=true;scene.add(tank);const cap=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,.2,16),rust);cap.position.set(x,3.85,z);scene.add(cap);}
     for(let i=0;i<6;i++){addRectSolid(-4+i*1.6,-5,.25,.25);box(scene,.25,2.8,.25,steel,-4+i*1.6,1.4,-5);box(scene,1.1,.18,.25,hazard,-4+i*1.6,2.7,-5);}
     car(1,5,.6);car(-4,1,-.5);
     // Oil drums and a damaged loading bay, all with matching collision.
     for(const [x,z] of [[-6,1],[6,7],[-7,-3]]){addCircleSolid(x,z,.42);const drum=new THREE.Mesh(new THREE.CylinderGeometry(.34,.38,.9,12),x===6?hazard:rust);drum.position.set(x,.45,z);drum.castShadow=true;scene.add(drum);box(scene,.72,.07,.72,steel,x,.88,z);}
     for(let x=-13;x<=13;x+=4){box(scene,2.2,.12,.22,hazard,x,.08,13);}
   } else if(selectedMap.id==='forest'){
     floor.material.color.setHex(0x292b24);
     const dirt=propMat(0x39362b,.02,.98),leaf=propMat(0x343b27,.0,1);
     box(scene,6,.04,34,dirt,0,.02,0);
     // Scatter trees without covering the road, cabins, or each other.
     for(let i=0,placed=0;i<240&&placed<38;i++){const x=(Math.random()-.5)*27,z=(Math.random()-.5)*27;if(Math.abs(x)<4.8||Math.hypot(x+10,z+8)<4.4||Math.hypot(x-10,z-8)<4.4||isBlocked(x,z,1.15))continue;tree(x,z,.78+Math.random()*.42);placed++;}
     building(-10,-8,5,5,3.4,wood);building(10,8,5,5,3.4,wood);
     for(const [x,z] of [[-10,-8],[10,8]]){box(scene,5.3,.22,5.3,roof,x,3.5,z);box(scene,.9,1.5,.1,windowMat,x,1.8,z-2.56);box(scene,1.1,2,.14,wood,x,1,z+2.55);}
     box(scene,3,.12,.12,steel,5,2,-5);box(scene,.12,2,.12,steel,3.6,1,-5);box(scene,.12,2,.12,steel,6.4,1,-5);box(scene,3,.08,.08,glass,5,1.7,-5);
     car(-1,-12,0);car(1,12,Math.PI);
     // Fence fragments, roadside warning signs and a small log pile.
     for(let z=-14;z<=14;z+=2.5){if(Math.abs(z)<5)continue;box(scene,.12,1.1,.12,wood,-14,.55,z);box(scene,.12,1.1,.12,wood,14,.55,z);}
     for(const [x,z] of [[-5,-8],[5,9]]){const signPost=new THREE.Mesh(new THREE.CylinderGeometry(.045,.06,2.2,7),steel);signPost.position.set(x,1.1,z);scene.add(signPost);box(scene,.9,.48,.08,hazard,x,1.8,z);}
     for(let i=0;i<8;i++){const x=-13+i*3.7;box(scene,1.8,.28,.45,wood,x,.22,5+(i%2)*2);}
   } else if(activeCommunityMap){
     floor.material.color.setHex(0x343a31);
     const cell=.8,origin=activeCommunityMap.size/2;
     const dirt=propMat(0x59634d,.02,.98);
     for(const item of activeCommunityMap.objects){
       const x=(item.x+.5-origin)*cell,z=(item.z+.5-origin)*cell,rotation=Number(item.rotation)||0;
       if(item.type==='player'||item.type==='zombie')continue;
       if(item.type==='ground'){const patch=new THREE.Mesh(new THREE.PlaneGeometry(cell,cell),dirt);patch.rotation.x=-Math.PI/2;patch.position.set(x,.025,z);patch.receiveShadow=true;scene.add(patch);continue;}
       if(item.type==='road'){const tile=new THREE.Mesh(new THREE.PlaneGeometry(cell,cell),asphalt);tile.rotation.x=-Math.PI/2;tile.position.set(x,.035,z);tile.receiveShadow=true;scene.add(tile);continue;}
       if(item.type==='wall'){addRectSolid(x,z,cell*.88,cell*.88,rotation);box(scene,cell*.88,2.5,cell*.88,concrete,x,1.25,z,rotation);continue;}
       if(item.type==='tree'){addCircleSolid(x,z,.3);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.12,.17,1.35,8),wood);trunk.position.set(x,.68,z);trunk.castShadow=true;scene.add(trunk);const crown=new THREE.Mesh(new THREE.ConeGeometry(.55,1.45,8),foliage);crown.position.set(x,1.85,z);crown.castShadow=true;scene.add(crown);continue;}
       if(item.type==='crate'){addRectSolid(x,z,.62,.62,rotation);box(scene,.62,.62,.62,wood,x,.31,z,rotation);box(scene,.66,.08,.66,rust,x,.64,z,rotation);continue;}
       if(item.type==='car'){addRectSolid(x,z,1.65,.85,rotation);const vehicle=new THREE.Group();vehicle.position.set(x,0,z);vehicle.rotation.y=rotation;scene.add(vehicle);box(vehicle,1.65,.48,.85,steel,0,.48,0);box(vehicle,.88,.46,.72,glass,-.08,.91,0);for(const wx of [-.52,.52])for(const wz of [-.48,.48]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.13,10),rust);wheel.rotation.z=Math.PI/2;wheel.position.set(wx,.22,wz);vehicle.add(wheel);}continue;}
     }
     const boundary=new THREE.Mesh(new THREE.RingGeometry(customWorldSize/2-.12,customWorldSize/2+.08,64),new THREE.MeshBasicMaterial({color:0x9d282b,side:THREE.DoubleSide}));boundary.rotation.x=-Math.PI/2;boundary.position.y=.025;scene.add(boundary);
   }
   for(let i=0;i<18;i++){const a=i/18*Math.PI*2,edge=selectedMap.id==='school'?19.7:15.2,x=Math.cos(a)*edge,z=Math.sin(a)*edge;const marker=new THREE.Mesh(new THREE.BoxGeometry(1.1,.55,.5),i%3===0?hazard:steel);marker.position.set(x,.28,z);marker.rotation.y=-a;marker.castShadow=true;scene.add(marker);}
 }
 const selected=fighter(),mode=difficultySettings(),maxHp=selected.id==='german'?999999999:Math.round(selected.hp*mode.playerHp);const player=makeCharacter(selected.color||0x5c3030,selected.id==='matyuk'?1.08:1,selected.style);scene.add(player);let creatorStickMesh=null;if(selected.id==='german'){creatorStickMesh=new THREE.Group();const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.075,.095,1.35,10),new THREE.MeshStandardMaterial({color:0x9b7044,roughness:.82}));shaft.position.set(.72,1.05,-.08);shaft.rotation.z=-.28;shaft.castShadow=true;creatorStickMesh.add(shaft);const grip=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,.22,10),new THREE.MeshStandardMaterial({color:0x282522,roughness:.9}));grip.position.set(.72,.55,-.08);grip.rotation.z=-.28;creatorStickMesh.add(grip);creatorStickMesh.visible=weapon().id==='personal-german'||state.weapon==='creator-stick';player.add(creatorStickMesh);}const playerSpawn=findPlayerSpawn();player.position.set(playerSpawn.x,0,playerSpawn.z);let lastSafePlayer=player.position.clone();
 const zombies=[],bullets=[],effects=[],pickups=[],fires=[],acidProjectiles=[],acidPuddles=[],bloodClouds=[];const keys={};const ammo=Object.fromEntries([...weapons,...fighters.map(f=>f.weaponConfig).filter(Boolean)].map(w=>[w.id,{mag:w.mag,reserve:w.reserve}]));let reloadTimer=0,abilityCooldown=0,abilityActive=0;const roundDuration=campaignStage&&!campaignBoss?100:campaignBoss?(campaignBoss.id==='kohova'||campaignBoss.id==='kohova-alien'?240:120):isBossMode?90:59;let running=false,paused=false,finished=false,time=roundDuration,kills=0,hp=maxHp,spawnClock=0,lastShot=0,lastDash=-1100,dashUntil=0,raf=0,last=performance.now(),pointer=new THREE.Vector2(),aimPoint=new THREE.Vector3(0,0,-1),mouseDown=false,touchFire=false,pickupClock=8,damageFlash=0,combo=0,comboTimer=0,bossSpawned=false,playerSlowTimer=0,bloodSlowTimer=0,acidArmorDebuff=0;
 const touchUI=document.createElement('div');touchUI.className='touch-controls';touchUI.innerHTML='<button class="touch-pause" type="button" aria-label="Пауза">Ⅱ</button><div class="stick-zone"><div class="stick-base"><div class="stick-knob"></div></div></div><button class="touch-fire" type="button" aria-label="Стрелять">FIRE</button><button class="touch-dash" type="button" aria-label="Рывок">↯</button><button class="touch-ability" type="button" aria-label="Особая способность">E</button>';host.parentElement.appendChild(touchUI);
 const pauseButton=touchUI.querySelector('.touch-pause'),stick=touchUI.querySelector('.stick-zone'),base=touchUI.querySelector('.stick-base'),knob=touchUI.querySelector('.stick-knob'),fireButton=touchUI.querySelector('.touch-fire'),dashButton=touchUI.querySelector('.touch-dash'),abilityButton=touchUI.querySelector('.touch-ability');
 abilityButton.hidden=!(selected.id==='smolyakov'||selected.id==='timofey'||selected.id==='german'||selected.id==='felix'||selected.id==='metlitsky');
 abilityButton.addEventListener('pointerdown',e=>{e.preventDefault();useAbility();});
 const currentAmmo=()=>ammo[weapon().id]||{mag:0,reserve:0};
 function renderWeaponDock(){const dock=$('#weapon-dock');if(!dock)return;if(selected.id==='timofey'){dock.innerHTML='<div class="weapon-slot weapon-disabled"><small>—</small><b>РУКИ</b><span>ТИМОФЕЙ НЕ СТРЕЛЯЕТ</span></div>';return;}if(selected.weaponConfig){const w=selected.weaponConfig;dock.innerHTML='<div class="weapon-slot active"><small>ПЕРСОНАЛЬНОЕ</small><b>'+w.mark+'</b><span>'+w.name+'</span></div>';return;}dock.innerHTML=weapons.map((w,i)=>'<button type="button" class="weapon-slot '+(w.id===state.weapon?'active':'')+'" data-combat-weapon="'+w.id+'"><small>'+(i+1)+'</small><b>'+w.mark+'</b><span>'+w.name+'</span></button>').join('')+(selected.id==='german'?'<button type="button" class="weapon-slot '+(state.weapon==='creator-stick'?'active':'')+'" data-combat-weapon="creator-stick"><small>✦</small><b>✦</b><span>ПАЛКА CREATOR</span></button>':'');}
 function selectWeapon(id){if(selected.weaponConfig){toast('У этого бойца собственное оружие.');return;}if(selected.id==='timofey'){toast('Тимофей не умеет пользоваться оружием.');return;}if(id==='creator-stick'&&selected.id!=='german'){toast('Палка CREATOR доступна только Герману.');return;}if(id!=='creator-stick'&&(!weapons.some(w=>w.id===id)||!state.ownedWeapons.includes(id))){toast('Это оружие ещё не открыто.');return;}state.weapon=id;if(creatorStickMesh)creatorStickMesh.visible=id==='creator-stick';player.userData.weaponParts?.forEach(p=>p.visible=id!=='minigun'&&id!=='creator-stick');player.userData.minigunParts?.forEach(p=>p.visible=id==='minigun');reloadTimer=0;renderWeaponDock();updateHud();}
 renderWeaponDock();$('#combat-fighter').textContent=selected.name.toUpperCase();$('#combat-ability').textContent=hasSpecialAbility()?'E · '+selected.ability.toUpperCase():'ОСОБОЙ СПОСОБНОСТИ НЕТ';
 pauseButton.addEventListener('click',()=>setPaused(!paused));
 let stickId=null,stickVector={x:0,y:0};
 function moveStick(e){const rect=base.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2,dx=e.clientX-cx,dy=e.clientY-cy,max=rect.width*.34,len=Math.hypot(dx,dy)||1,k=Math.min(1,max/len);stickVector={x:dx/len*k,y:dy/len*k};knob.style.transform='translate('+stickVector.x*max+'px,'+stickVector.y*max+'px)';}
 stick.addEventListener('pointerdown',e=>{e.preventDefault();stickId=e.pointerId;stick.setPointerCapture(stickId);moveStick(e);});
 stick.addEventListener('pointermove',e=>{if(e.pointerId===stickId)moveStick(e);});
 const releaseStick=e=>{if(e.pointerId!==stickId)return;stickId=null;stickVector={x:0,y:0};knob.style.transform='translate(0,0)';};
 stick.addEventListener('pointerup',releaseStick);stick.addEventListener('pointercancel',releaseStick);
 fireButton.addEventListener('pointerdown',e=>{e.preventDefault();touchFire=true;fireButton.classList.add('pressed');});
 const releaseFire=()=>{touchFire=false;fireButton.classList.remove('pressed');};fireButton.addEventListener('pointerup',releaseFire);fireButton.addEventListener('pointercancel',releaseFire);fireButton.addEventListener('pointerleave',releaseFire);
 dashButton.addEventListener('pointerdown',e=>{e.preventDefault();keys.ShiftLeft=true;setTimeout(()=>keys.ShiftLeft=false,220);});
 const raycaster=new THREE.Raycaster(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
 function resize(){const w=host.clientWidth,h=host.clientHeight;camera.aspect=w/Math.max(h,1);camera.position.set(0,18,16.5);camera.lookAt(0,0,0);camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
 resize();const ro=new ResizeObserver(resize);ro.observe(host);
 function spawnZombie(force=false,forcedKind=null){
 const currentWave=campaignStage&&!campaignBoss?getCampaignWave(roundDuration-time,roundDuration):1;
  const waveScaling=campaignStage?getCampaignScaling(campaignStage,currentWave):null;
  if((campaignBoss||isBossMode&&bossSpawned)&&forcedKind!=='boss')return;const baseSpawnLimit=campaignStage?8:isBossMode?0:22,spawnLimit=Math.min(lowPowerDevice?24:40,Math.round(baseSpawnLimit*mode.spawn*(waveScaling?.spawn||1)));if(!force&&zombies.length>=spawnLimit)return;
 const spawn=findZombieSpawn();if(!spawn)return;
 const z=new THREE.Group();
 const roll=Math.random(),pressure=campaignProgression?.score||0;const kind=forcedKind||(isBossMode&&!bossSpawned?'boss':chooseCampaignZombieKind(pressure,roll,campaignStage?.date));if(!['walker','runner','brute','boss','butcher','spitter','burrower','knight','santa','screamer'].includes(kind))return;if(kind==='boss')bossSpawned=true;else if(selectedMap.id==='school'&&Math.random()<.08)playSfx('cricket');else if(Math.random()<.12)playSfx(campaignStage?.enemyFaction==='alien'?'alien':'zombie');
 const alienCampaign=campaignStage?.enemyFaction==='alien';const skin=alienCampaign?0x4c9f9b:kind==='brute'?0x53634b:kind==='runner'?0x8a9870:kind==='butcher'?0x57302b:kind==='spitter'?0x7d9950:kind==='knight'?0x626d70:kind==='burrower'?0x6a665b:kind==='santa'?0x8b3030:kind==='screamer'?0x8d8c75:campaignBoss?.id==='kohova'||campaignBoss?.id==='kohova-alien'?0x211c25:campaignBoss?.id==='ufo'?0x4c9f9b:campaignBoss?.id==='kosinets'?0x9db8c8:campaignBoss?.id==='khimik'?0x8aa34d:0x71866a;
 const flesh=new THREE.MeshStandardMaterial({color:skin,roughness:alienCampaign?.38:.88,metalness:alienCampaign?.28:0,emissive:alienCampaign?0x0b3436:0x000000,emissiveIntensity:alienCampaign?.75:0});
 const rotten=new THREE.MeshStandardMaterial({color:0x343b30,roughness:.94});
 const torn=new THREE.MeshStandardMaterial({color:0x4b2929,roughness:.9});
 const add=(geo,m,x,y,zz,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,zz);o.rotation.set(rx,ry,rz);o.castShadow=true;z.add(o);return o;};
 const archetype=getZombieArchetype(kind);const scale=kind==='boss'?(campaignBoss?.id==='kohova'||campaignBoss?.id==='kohova-alien'?2.25:campaignBoss?.id==='ufo'?2.05:campaignBoss?.id==='krivosheeva'?1.9:1.75):archetype.scale||(kind==='brute'?1.3:kind==='runner'?.82:1);
 add(new THREE.BoxGeometry(.72*scale,1.0*scale,.46*scale),rotten,0,.92*scale,0,.12,0,.08);
 add(new THREE.SphereGeometry(.27*scale,12,10),flesh,0,1.63*scale,-.03);
 // Distinct decomposed face, glowing eyes and jaw.
 add(new THREE.BoxGeometry(.34*scale,.11*scale,.16*scale),torn,0,1.48*scale,-.22*scale);
 for(const x of [-.105,.105]){const eye=add(new THREE.SphereGeometry(.045*scale,8,6),new THREE.MeshBasicMaterial({color:alienCampaign?0x8ffff0:0xff554b}),x,1.66*scale,-.26*scale);eye.userData.glow=true;}if(alienCampaign){const alienMetal=new THREE.MeshStandardMaterial({color:0x1b5b63,metalness:.65,roughness:.28,emissive:0x0d5255,emissiveIntensity:.9});for(const x of [-.2,.2])add(new THREE.ConeGeometry(.055*scale,.42*scale,7),alienMetal,x,2.02*scale,-.02*scale,.12,0,x*.8);add(new THREE.SphereGeometry(.13*scale,10,8),alienMetal,0,1.02*scale,-.31*scale);}
 add(new THREE.BoxGeometry(.25*scale,.07*scale,.08*scale),darken(torn),0,1.37*scale,-.2*scale);
 const legs=[],arms=[];let shieldMesh=null;
 for(const x of [-.43,.43]){
   const arm=new THREE.Group();arm.position.set(x*scale,1.34*scale,0);z.add(arm);
   const upper=new THREE.Mesh(new THREE.CapsuleGeometry(.12*scale,.52*scale,4,8),flesh);upper.position.y=-.25*scale;upper.rotation.z=x*.35;upper.castShadow=true;arm.add(upper);
   const hand=new THREE.Mesh(new THREE.SphereGeometry(.12*scale,10,8),torn);hand.position.set(x*.12*scale,-.55*scale,-.04*scale);hand.castShadow=true;arm.add(hand);arms.push(arm);
   const leg=new THREE.Group();leg.position.set(x*.22*scale,.48*scale,0);z.add(leg);
   const thigh=new THREE.Mesh(new THREE.BoxGeometry(.2*scale,.38*scale,.2*scale),rotten);thigh.position.y=-.12*scale;thigh.castShadow=true;leg.add(thigh);
   const shin=new THREE.Mesh(new THREE.BoxGeometry(.18*scale,.28*scale,.19*scale),flesh);shin.position.set(0,-.39*scale,-.015*scale);shin.castShadow=true;leg.add(shin);
   const foot=new THREE.Mesh(new THREE.BoxGeometry(.22*scale,.12*scale,.32*scale),torn);foot.position.set(0,-.55*scale,-.08*scale);foot.castShadow=true;leg.add(foot);legs.push(leg);
 }
 // Ragged shirt panels and exposed ribs.
 add(new THREE.BoxGeometry(.42*scale,.52*scale,.035),torn,.12*scale,1.0*scale,-.245*scale,.12,0,.12);
 for(let k=0;k<3;k++)add(new THREE.BoxGeometry(.32*scale,.035*scale,.025),flesh,-.12*scale,(.91+k*.12)*scale,-.27*scale);
 // Ragged sleeves, torn trouser panels, exposed wounds and uneven teeth.
 for(const x of [-1,1]){
   add(new THREE.BoxGeometry(.2*scale,.25*scale,.035*scale),torn,x*.31*scale,1.05*scale,-.22*scale,x*.16,0,x*.12);
   add(new THREE.SphereGeometry(.075*scale,9,7),new THREE.MeshStandardMaterial({color:0x5a2525,roughness:.65}),x*.17*scale,1.13*scale,-.285*scale);
   add(new THREE.BoxGeometry(.11*scale,.055*scale,.035*scale),rotten,x*.105*scale,1.49*scale,-.285*scale);
 }
 for(const x of [-.1,0,.1])add(new THREE.BoxGeometry(.035*scale,.055*scale,.025*scale),new THREE.MeshStandardMaterial({color:0xd6c6a5,roughness:.7}),x,1.43*scale,-.31*scale);
 add(new THREE.BoxGeometry(.2*scale,.08*scale,.06*scale),rotten,.2*scale,.72*scale,-.2*scale,.25,0,-.18);
 if(kind==='brute')add(new THREE.BoxGeometry(.9,.25,.55),torn,0,1.38,0);
  if(kind==='butcher'){const apron=new THREE.MeshStandardMaterial({color:0x512321,roughness:.92});add(new THREE.BoxGeometry(.92,.72,.08),apron,0,1.05*scale,-.3*scale);add(new THREE.BoxGeometry(.12,.48,.12),new THREE.MeshStandardMaterial({color:0x4b4c4e,metalness:.7,roughness:.32}),.55*scale,1.05*scale,-.2*scale,.15,0,-.2);add(new THREE.BoxGeometry(.38,.08,.2),new THREE.MeshStandardMaterial({color:0xaeb4b6,metalness:.8,roughness:.22}),.55*scale,1.34*scale,-.32*scale,0,0,.2);add(new THREE.TorusGeometry(.13*scale,.035*scale,7,12),new THREE.MeshStandardMaterial({color:0x777777,metalness:.7}),-.55*scale,.82*scale,-.12*scale,Math.PI/2);for(const x of [-.32,.32])add(new THREE.ConeGeometry(.09,.34,5),rotten,x*scale,1.9*scale,-.12*scale,0,0,x*.2);for(let n=0;n<5;n++){const x=(n-2)*.2;add(new THREE.ConeGeometry(.085,.42+(n%2)*.12,6),rotten,x,1.28*scale,.31*scale,Math.PI,0,(n-2)*.08);}const chainMat=new THREE.MeshStandardMaterial({color:0x777b7d,metalness:.78,roughness:.3});for(let n=0;n<4;n++)add(new THREE.TorusGeometry(.055*scale,.018*scale,5,9),chainMat,.56*scale,.75*scale+n*.12,-.1*scale,Math.PI/2,0,n*.22);add(new THREE.TorusGeometry(.18*scale,.055*scale,7,14),chainMat,.62*scale,.65*scale,-.15*scale,Math.PI/2);}
  if(kind==='spitter'){const acidMat=new THREE.MeshStandardMaterial({color:0x9cce4b,emissive:0x426b16,emissiveIntensity:.7,roughness:.32});add(new THREE.SphereGeometry(.31*scale,14,10),acidMat,0,1.3*scale,-.3*scale);add(new THREE.SphereGeometry(.16*scale,12,10),acidMat,.22*scale,1.08*scale,-.38*scale);add(new THREE.BoxGeometry(.34*scale,.12*scale,.18*scale),rotten,0,1.55*scale,-.28*scale);}
  if(kind==='knight'){const armor=new THREE.MeshStandardMaterial({color:0x454e55,metalness:.72,roughness:.38}),trim=new THREE.MeshStandardMaterial({color:0x9b8054,metalness:.62,roughness:.4});add(new THREE.BoxGeometry(.94*scale,.76*scale,.18*scale),armor,0,1.22*scale,-.27*scale);add(new THREE.BoxGeometry(.72*scale,.28*scale,.48*scale),armor,0,1.9*scale,.02);add(new THREE.ConeGeometry(.12*scale,.32*scale,6),trim,0,2.18*scale,-.02);shieldMesh=add(new THREE.BoxGeometry(.62*scale,.82*scale,.13*scale),trim,-.67*scale,1.18*scale,-.12*scale,0,0,-.12);add(new THREE.BoxGeometry(.48*scale,.65*scale,.05*scale),armor,-.67*scale,1.18*scale,-.2*scale,0,0,-.12);}
  if(kind==='santa'){const red=new THREE.MeshStandardMaterial({color:0x8b2026,roughness:.82}),white=new THREE.MeshStandardMaterial({color:0xe5dfd2,roughness:.92}),gold=new THREE.MeshStandardMaterial({color:0xb68b3d,metalness:.55,roughness:.4});add(new THREE.BoxGeometry(.88*scale,.72*scale,.12),red,0,1.08*scale,-.29*scale);add(new THREE.SphereGeometry(.31*scale,12,10),white,0,1.36*scale,-.31*scale);add(new THREE.ConeGeometry(.28*scale,.55*scale,10),red,0,2.08*scale,-.03);add(new THREE.SphereGeometry(.1*scale,8,6),white,0,2.38*scale,-.03);add(new THREE.SphereGeometry(.25*scale,12,8),white,0,1.05*scale,-.42*scale);add(new THREE.BoxGeometry(.72*scale,.12*scale,.08),gold,0,.77*scale,-.34*scale);add(new THREE.BoxGeometry(.42*scale,.5*scale,.4*scale),red,.72*scale,1.1*scale,.12);}
  if(kind==='screamer'){const dark=new THREE.MeshStandardMaterial({color:0x383d39,roughness:.94}),glow=new THREE.MeshStandardMaterial({color:0xd9c98b,emissive:0x6d5626,emissiveIntensity:.45});add(new THREE.ConeGeometry(.2*scale,.55*scale,7),dark,0,1.94*scale,.02);add(new THREE.SphereGeometry(.12*scale,10,8),glow,0,1.68*scale,-.28*scale);add(new THREE.TorusGeometry(.3*scale,.045*scale,6,16),glow,0,1.42*scale,-.32*scale);}
  if(kind==='burrower'){const dirtMat=new THREE.MeshStandardMaterial({color:0x4c4335,roughness:1});for(let n=0;n<5;n++)add(new THREE.DodecahedronGeometry(.12+Math.random()*.1,0),dirtMat,(Math.random()-.5)*.8,.12,Math.random()-.5);}
 if(kind==='boss'){const bossColor=campaignBoss?.season==='winter'?0x526d83:campaignBoss?.season==='spring'?0x596d42:campaignBoss?.id==='kohova'?0x2b2029:0x5c3430;const coat=new THREE.MeshStandardMaterial({color:bossColor,roughness:.82});
  const teacherPalette=campaignBoss?.id==='krivosheeva'?{jacket:0x63313a,shirt:0xd8c9b5,hair:0x34231f,tie:0x9d4b40}:campaignBoss?.id==='kosinets'?{jacket:0x405367,shirt:0xd5dce0,hair:0x7b7770,tie:0x9aabb9}:campaignBoss?.id==='zhuravskaya'?{jacket:0x536447,shirt:0xe0ddc9,hair:0x30251e,tie:0x8a9a66}:{jacket:0x28252e,shirt:0xcfc6c2,hair:0x1a171c,tie:0x8e303d};
  const jacket=new THREE.MeshStandardMaterial({color:teacherPalette.jacket,roughness:.78}),shirt=new THREE.MeshStandardMaterial({color:teacherPalette.shirt,roughness:.9}),hair=new THREE.MeshStandardMaterial({color:teacherPalette.hair,roughness:.95}),tie=new THREE.MeshStandardMaterial({color:teacherPalette.tie,roughness:.72});
  add(new THREE.BoxGeometry(1.05*scale,1.12*scale,.62*scale),jacket,0,1.2*scale,-.03);add(new THREE.BoxGeometry(.34*scale,.62*scale,.045*scale),shirt,0,1.35*scale,-.355*scale);add(new THREE.BoxGeometry(.105*scale,.48*scale,.055*scale),tie,0,1.28*scale,-.39*scale);for(const side of [-1,1]){add(new THREE.BoxGeometry(.27*scale,.78*scale,.3*scale),jacket,side*.63*scale,1.1*scale,0,0,0,side*.08);add(new THREE.SphereGeometry(.12*scale,10,8),flesh,side*.72*scale,.72*scale,-.03);}
  add(new THREE.SphereGeometry(.3*scale,14,10),hair,0,1.93*scale,.025);add(new THREE.BoxGeometry(.62*scale,.12*scale,.18*scale),hair,0,2.06*scale,-.02);add(new THREE.BoxGeometry(.18*scale,.2*scale,.045*scale),tie,.34*scale,1.57*scale,-.36*scale);
  add(new THREE.BoxGeometry(.28*scale,.34*scale,.055*scale),new THREE.MeshStandardMaterial({color:0xc8b98c,metalness:.18,roughness:.65}),.42*scale,.98*scale,-.36*scale);
  if(campaignBoss?.id==='kosinets')add(new THREE.CylinderGeometry(.38*scale,.4*scale,.12*scale,12),hair,0,2.13*scale,-.015);
  if(campaignBoss?.id==='zhuravskaya'){add(new THREE.SphereGeometry(.1*scale,10,8),tie,-.38*scale,1.45*scale,-.34*scale);add(new THREE.BoxGeometry(.08*scale,.42*scale,.08*scale),hair,.38*scale,1.76*scale,.24*scale);}
  if(campaignBoss?.id==='kohova'){for(const side of [-1,1])add(new THREE.BoxGeometry(.19*scale,.055*scale,.035*scale),tie,side*.15*scale,1.72*scale,-.29*scale);}
  for(const x of [-.52,.52]){add(new THREE.ConeGeometry(.2,.62,7),torn,x,2.0*scale,-.04,0,0,x*.2);add(new THREE.BoxGeometry(.18,.72,.2),rotten,x*1.2,1.05*scale,.04,0,0,x*.12);}if(campaignBoss?.id==='krivosheeva'){add(new THREE.BoxGeometry(1.25,.18,.5),torn,0,1.8*scale,.03);add(new THREE.ConeGeometry(.12,.42,6),coat,0,2.32*scale,-.04);}else if(campaignBoss?.id==='kosinets'){add(new THREE.BoxGeometry(1.2,.22,.62),coat,0,1.95*scale,.02);for(const x of [-.36,0,.36])add(new THREE.ConeGeometry(.09,.32,5),flesh,x,2.32*scale,-.04);}else if(campaignBoss?.id==='zhuravskaya'){add(new THREE.TorusGeometry(.36*scale,.075*scale,8,18),coat,0,2.05*scale,0,Math.PI/2);for(let n=0;n<3;n++)add(new THREE.SphereGeometry(.12*scale,8,6),torn,(n-1)*.25*scale,2.25*scale,-.02);}else if(campaignBoss?.id==='kohova'){add(new THREE.BoxGeometry(1.28,.32,.68),new THREE.MeshStandardMaterial({color:0x171217,roughness:.65}),0,1.72*scale,.02);add(new THREE.TorusGeometry(.62*scale,.045*scale,6,24),new THREE.MeshBasicMaterial({color:0x9b343f}),0,2.3*scale,.04,Math.PI/2);}else if(campaignBoss?.id==='loginova'){const hood=new THREE.MeshStandardMaterial({color:0x262b35,roughness:.9});add(new THREE.SphereGeometry(.48*scale,12,8),hood,0,2.0*scale,.02);add(new THREE.BoxGeometry(1.12*scale,.18*scale,.5*scale),torn,0,1.55*scale,.02);add(new THREE.ConeGeometry(.12*scale,.38*scale,6),coat,.42*scale,2.15*scale,-.04);}
  else if(campaignBoss?.id==='mazaleva'){const vial=new THREE.MeshStandardMaterial({color:0x9bd14b,emissive:0x426b16,emissiveIntensity:.8});add(new THREE.BoxGeometry(.3*scale,.65*scale,.25*scale),vial,.48*scale,1.45*scale,.15);add(new THREE.TorusGeometry(.24*scale,.06*scale,6,12),vial,.48*scale,1.85*scale,.15);}
  else if(campaignBoss?.id==='kornaukhova'){for(const x of [-.42,.42]){add(new THREE.ConeGeometry(.12*scale,.62*scale,5),torn,x*scale,2.2*scale,-.02,0,0,x*.18);add(new THREE.BoxGeometry(.32*scale,.18*scale,.4*scale),coat,x*scale,1.55*scale,.02);}}
  else if(campaignBoss?.id==='dimdimych'){const armor=new THREE.MeshStandardMaterial({color:0x555b5e,metalness:.5,roughness:.55});add(new THREE.SphereGeometry(.62*scale,12,8),armor,0,1.3*scale,.02);add(new THREE.BoxGeometry(1.35*scale,.28*scale,.72*scale),armor,0,1.55*scale,.02);}
  else if(campaignBoss?.id==='khimik'){const coatMat=new THREE.MeshStandardMaterial({color:0xbfc6b5,roughness:.9});add(new THREE.BoxGeometry(1.12*scale,.9*scale,.12*scale),coatMat,0,1.2*scale,-.28*scale);for(const x of [-.48,.48])add(new THREE.CylinderGeometry(.11*scale,.14*scale,.52*scale,8),new THREE.MeshStandardMaterial({color:0x9cc44c,emissive:0x3e5b16}),x*scale,.85*scale,.12);}
  else if(campaignBoss?.id==='chervyakova'){const segmented=new THREE.MeshStandardMaterial({color:0x58683f,roughness:.95});for(let n=0;n<4;n++)add(new THREE.SphereGeometry(.2*scale,9,7),segmented,(n%2?-.22:.22)*scale,(.75+n*.3)*scale,.3*scale);add(new THREE.BoxGeometry(.92*scale,.18*scale,.6*scale),torn,0,1.7*scale,.02);}
  else{add(new THREE.BoxGeometry(.95,.18,.55),coat,0,1.86*scale,.02);}}
 if(campaignBoss?.id==='ufo'){z.children.forEach(child=>child.visible=false);const saucerBody=new THREE.MeshStandardMaterial({color:0x9caeb3,metalness:.82,roughness:.22,emissive:0x183f48,emissiveIntensity:.5});const saucerGlass=new THREE.MeshPhysicalMaterial({color:0x55d6d1,metalness:.2,roughness:.12,transparent:true,opacity:.82,emissive:0x147a7d,emissiveIntensity:1.2});add(new THREE.CylinderGeometry(1.75*scale,2.15*scale,.34*scale,32),saucerBody,0,1.05*scale,0);add(new THREE.SphereGeometry(1.12*scale,24,16,0,Math.PI*2,0,Math.PI/2),saucerGlass,0,1.2*scale,0);add(new THREE.TorusGeometry(1.92*scale,.09*scale,8,36),new THREE.MeshBasicMaterial({color:0x7afff0}),0,1.0*scale,0,Math.PI/2);for(let n=0;n<6;n++){const angle=n/6*Math.PI*2;add(new THREE.SphereGeometry(.12*scale,10,8),new THREE.MeshBasicMaterial({color:0x7afff0}),Math.cos(angle)*1.8*scale,.95*scale,Math.sin(angle)*1.8*scale);}}
 z.scale.setScalar(1);z.position.set(spawn.x,0,spawn.z);
 const bossHp=campaignBoss?.id==='kohova-alien'?30000:campaignBoss?.id==='ufo'?20000:campaignBoss?.id==='kohova'?20000:Math.round((campaignBoss?.hp||1850)*1.8*(waveScaling?.hp||1)),bossDamage=(campaignBoss?.damage||24)*(waveScaling?.damage||1),bossSpeed=(campaignBoss?.speed||.82)*(waveScaling?.speed||1);const profile=archetype;const baseEnemyHp=kind==='brute'?125:kind==='runner'?30:52;const enemyHp=kind==='boss'?(campaignBoss?.id==='kohova-alien'?30000:campaignBoss?.id==='ufo'?20000:campaignBoss?.id==='kohova'?20000:bossHp*mode.hp):(profile.hp||baseEnemyHp+Math.floor((roundDuration-time)/12)*8)*mode.hp*(waveScaling?.hp||1);const baseSpeed=profile.speed||(kind==='boss'?bossSpeed:kind==='brute'?.68:kind==='runner'?2.25:1.22);const enemySpeed=(baseSpeed+Math.random()*.3+((isBossMode?120:roundDuration)-time)*.009)*mode.speed*(kind==='boss'?1:(waveScaling?.speed||1));const enemyDamage=kind==='boss'?bossDamage:(profile.damage||(kind==='brute'?19:kind==='runner'?7:10));z.userData={kind,santaPhase:0,screamClock:3+Math.random()*3,secondaryClock:12+Math.random()*3,intelligence:waveScaling?.intelligence||1,legs,arms,shieldMesh,shieldHp:kind==='knight'?50:0,maxShieldHp:kind==='knight'?50:0,armor:profile.armor||0,attackDamage:enemyDamage,baseAttackDamage:enemyDamage,baseSpeed:enemySpeed,rageTimer:0,rageCooldown:25,rageBuffTimer:0,consumeTimer:0,consumeHeal:0,hookClock:8,rangedDamage:profile.rangedDamage||0,rangedClock:1+Math.random()*1.5,burrowed:kind==='burrower',emerged:kind!=='burrower',burrowTimer:2+Math.random()*2,hp:enemyHp,maxHp:enemyHp,speed:enemySpeed,hit:0,phase:Math.random()*6,parts:z.children,bossId:campaignBoss?.id||'horde',bossName:campaignBoss?.name||'Главарь орды',bossDamage,abilityClock:4};if(kind==='boss')startBossMusic();if(kind==='boss'&&campaignBoss){const bossLabel=$('#boss-hud')?.querySelector('.boss-hud-head span');if(bossLabel)bossLabel.textContent=campaignBoss.name.toUpperCase()+' · '+campaignBoss.ability.toUpperCase()+(campaignBoss.difficulty?' · '+campaignBoss.difficulty:'');playSfx('boss');}
 if(kind==='burrower'){z.position.y=-.58;z.visible=false;}scene.add(z);zombies.push(z);
}
function darken(material){return material;}
 function startReload(){const w=weapon(),a=currentAmmo();if(reloadTimer>0||a.mag>=w.mag||a.reserve<=0)return;reloadTimer=w.reload;playSfx('reload');toast('Перезарядка: '+w.name);}
 function hasSpecialAbility(){return selected.id==='smolyakov'||selected.id==='timofey'||selected.id==='german'||selected.id==='felix'||selected.id==='metlitsky';}
 function useAbility(){
  if(!hasSpecialAbility()||abilityCooldown>0||!running||paused||finished)return;
  abilityCooldown=selected.id==='metlitsky'?22:15;state.dailyMissionProgress.ability=(Number(state.dailyMissionProgress.ability)||0)+1;
  if(selected.id==='felix'){const restored=Math.min(65,maxHp-hp);hp+=restored;const center=player.position.clone();burst(center);for(let i=zombies.length-1;i>=0;i--){const z=zombies[i],delta=new THREE.Vector3().subVectors(z.position,center),dist=delta.length();if(dist<3.8){z.userData.hp-=35;delta.normalize();z.position.addScaledVector(delta,1.4);if(z.userData.hp<=0&&removeZombieAt(i))return;}}toast('МЕДИЦИНСКИЙ ИМПУЛЬС · +'+restored+' HP');}else if(selected.id==='smolyakov'){
   const center=player.position.clone();burst(center);
   for(let i=zombies.length-1;i>=0;i--){
    const z=zombies[i],delta=new THREE.Vector3().subVectors(z.position,center),dist=delta.length();
    if(dist<9.5){z.userData.hp-=70;delta.normalize();z.position.addScaledVector(delta,Math.max(1,5-dist)*.65);if(z.userData.hp<=0&&removeZombieAt(i))return;}
   }
   toast('УДАРНАЯ ВОЛНА · ОРДА ОТБРОШЕНА');
  }else if(selected.id==='timofey'){
   const center=player.position.clone();burst(center);let hitCount=0;
   for(let i=zombies.length-1;i>=0;i--){
    const z=zombies[i],delta=new THREE.Vector3().subVectors(z.position,center),dist=delta.length();
    if(dist<4.2){hitCount++;z.userData.hp-=95;delta.normalize();z.position.addScaledVector(delta,2.1);if(z.userData.hp<=0&&removeZombieAt(i))return;}
   }
   toast('ТЯЖЁЛЫЙ УДАР · ПОПАЛО: '+hitCount);
  }else if(selected.id==='german'){
   const center=player.position.clone(),ring=new THREE.Mesh(new THREE.RingGeometry(.35,.58,40),new THREE.MeshBasicMaterial({color:0xd9ae5d,transparent:true,opacity:.9,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.set(center.x,.09,center.z);scene.add(ring);effects.push({mesh:ring,life:.65,max:.65});abilityActive=1.6;let hitCount=0;
   for(let i=zombies.length-1;i>=0;i--){const z=zombies[i],delta=new THREE.Vector3().subVectors(z.position,center),dist=delta.length();if(dist<7.5){hitCount++;z.userData.hp-=155;delta.normalize();z.position.addScaledVector(delta,3.2);if(z.userData.hp<=0&&removeZombieAt(i))return;}}
   hp=Math.min(maxHp,hp+Math.min(60,hitCount*10));toast('ОРЛИНЫЙ НАТИСК · '+hitCount+' ЦЕЛЕЙ · ВОССТАНОВЛЕНО '+Math.min(60,hitCount*10)+' HP');
  }else if(selected.id==='metlitsky'){abilityActive=5;burst(player.position);toast('ПЕРЕГРУЗКА · ЭЛЕКТРОИМПУЛЬС АКТИВЕН 5 СЕКУНД');}
  updateHud();
 }
 function shoot(){const now=performance.now();if(selected.id==='german'&&(weapon().id==='creator-stick'||weapon().id==='personal-german')){if(now-lastShot<420)return;lastShot=now;const center=player.position.clone();burst(center);let hitCount=0;for(let i=zombies.length-1;i>=0;i--){const target=zombies[i];if(Math.hypot(target.position.x-center.x,target.position.z-center.z)<=12){hitCount++;target.userData.hp=0;removeZombieAt(i);}}playSfx('boss');toast('ПАЛКА CREATOR · УНИЧТОЖЕНО В РАДИУСЕ 12 М');updateHud();return;}if(selected.id==='timofey'){const meleeWeapon=weapon();if(now-lastShot<meleeWeapon.rate)return;lastShot=now;let hitCount=0;burst(player.position);for(let i=zombies.length-1;i>=0;i--){const z=zombies[i],delta=new THREE.Vector3().subVectors(z.position,player.position),dist=delta.length();if(dist<2.35){hitCount++;z.userData.hp-=meleeWeapon.damage;if(state.fighterUpgrades.timofey?.level===6){z.userData.freezeTimer=4;z.userData.speed=z.userData.baseSpeed*.32;}delta.normalize();z.position.addScaledVector(delta,1.7);if(z.userData.hp<=0&&removeZombieAt(i))break;}}toast(hitCount?'ТЯЖЁЛЫЙ УДАР · ПОПАЛО: '+hitCount:'УДАР · НИКОГО РЯДОМ');return;}const w=weapon(),a=currentAmmo();if(reloadTimer>0||now-lastShot<w.rate*(selected.id==='klimov'&&abilityActive>0?.65:selected.id==='metlitsky'&&abilityActive>0?.62:1))return;if(a.mag<=0){if(a.reserve>0){startReload();return;}if(now-lastShot<700)return;lastShot=now;const meleeDir=new THREE.Vector3().subVectors(aimPoint,player.position);meleeDir.y=0;if(meleeDir.lengthSq()<.001)meleeDir.set(0,0,-1);meleeDir.normalize();player.rotation.y=Math.atan2(-meleeDir.x,-meleeDir.z);let meleeHits=0;for(let i=zombies.length-1;i>=0;i--){const target=zombies[i],delta=new THREE.Vector3().subVectors(target.position,player.position),distance=delta.length();if(distance>2.65)continue;delta.y=0;const facing=delta.lengthSq()>.001?delta.normalize().dot(meleeDir):1;if(facing<.2)continue;meleeHits++;target.userData.hp-=42*selected.damage;target.position.addScaledVector(delta,.55);if(target.userData.hp<=0)removeZombieAt(i);}playSfx('hit');toast(meleeHits?'РУКОПАШНАЯ АТАКА · '+meleeHits+' ПОПАДАНИЙ':'ПАТРОНЫ КОНЧИЛИСЬ · РУКОПАШНАЯ');updateHud();return;}lastShot=now;a.mag--;const dir=new THREE.Vector3().subVectors(aimPoint,player.position);dir.y=0;dir.normalize();player.rotation.y=Math.atan2(-dir.x,-dir.z);const count=w.pellets||1;for(let i=0;i<count;i++){const d=dir.clone();d.applyAxisAngle(new THREE.Vector3(0,1,0),(Math.random()-.5)*w.spread);const mesh=new THREE.Mesh(new THREE.SphereGeometry(w.explosive?.16:.075,8,6),new THREE.MeshBasicMaterial({color:w.explosive?0xff8a32:0xff554b}));mesh.position.set(player.position.x,1.12,player.position.z);scene.add(mesh);bullets.push({mesh,dir:d,life:w.explosive?1.15:1.1,damage:w.damage*selected.damage*(selected.id==='metlitsky'&&abilityActive>0?1.5:1),speed:w.speed,kind:w.explosive?'molotov':'bullet',upgradeEffect:state.fighterUpgrades[selected.id]?.level===6?selected.upgrade6:null,pierceRemaining:2,hitTargets:[]});}playSfx('shot',w.id);updateHud();}
 function createBloodCloud(x,z){const mesh=new THREE.Mesh(new THREE.CircleGeometry(3,28),new THREE.MeshBasicMaterial({color:0x7d1c24,transparent:true,opacity:.26,side:THREE.DoubleSide,depthWrite:false}));mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.06,z);scene.add(mesh);bloodClouds.push({mesh,x,z,life:4,tick:.5});}
  function createAcidPuddle(x,z){const mesh=new THREE.Mesh(new THREE.CircleGeometry(1.7,24),new THREE.MeshBasicMaterial({color:0x9acb36,transparent:true,opacity:.48,side:THREE.DoubleSide,depthWrite:false}));mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.055,z);scene.add(mesh);acidPuddles.push({mesh,x,z,life:6,tick:2});}
  function createFire(pos,duration=4){const mesh=new THREE.Mesh(new THREE.CircleGeometry(2.5,24),new THREE.MeshBasicMaterial({color:0xff642c,transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false}));mesh.rotation.x=-Math.PI/2;mesh.position.set(pos.x,.07,pos.z);scene.add(mesh);fires.push({mesh,x:pos.x,z:pos.z,life:duration,tick:0});burst(mesh.position);}
 function burst(pos){const ring=new THREE.Mesh(new THREE.RingGeometry(.2,.35,32),new THREE.MeshBasicMaterial({color:0xd8f36a,transparent:true,opacity:.8,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.copy(pos);ring.position.y=.08;scene.add(ring);effects.push({mesh:ring,life:.45,max:.45});}
 function updateHud(){const boss=zombies.find(z=>z.userData.kind==='boss');const bossHud=$('#boss-hud');bossHud.hidden=!(isBossMode||Boolean(campaignBoss))||!boss;if(boss){$('#boss-health-fill').style.width=clamp(boss.userData.hp/boss.userData.maxHp*100,0,100)+'%';$('#boss-health-label').textContent=Math.max(0,Math.ceil(boss.userData.hp))+' / '+boss.userData.maxHp+' HP';}const totalSeconds=Math.max(0,Math.ceil(time));$('#timer').textContent=String(Math.floor(totalSeconds/60)).padStart(2,'0')+':'+String(totalSeconds%60).padStart(2,'0');$('#timer').classList.toggle('critical',time<15);$('#health-fill').style.width=clamp(hp/maxHp*100,0,100)+'%';$('#health-fill').parentElement.classList.toggle('critical',hp/maxHp<.3);$('#health-label').textContent=Math.max(0,Math.ceil(hp))+' / '+maxHp+' HP';$('#armor-label').textContent=selected.armor+'%';const a=currentAmmo();$('#ammo-label').textContent=selected.id==='timofey'?'ОРУЖИЕ: НЕТ':weapon().id==='creator-stick'?'ПАЛКА CREATOR · ∞':a.mag+' / '+a.reserve+(reloadTimer>0?' · ЗАРЯДКА':'');$('#kill-count').textContent='УБИЙСТВА: '+kills+(combo>1?' · COMBO ×'+combo:'');$('#wave-label').textContent=campaignStage&&!campaignBoss?'ВОЛНА '+getCampaignWave(roundDuration-time,roundDuration)+' / 5':'ВОЛНА '+String(1+Math.floor((roundDuration-time)/15)).padStart(2,'0');$('#combat-ability').textContent=hasSpecialAbility()?'E · '+(abilityCooldown>0?Math.ceil(abilityCooldown)+' С':'ГОТОВА · '+selected.ability.toUpperCase()):'ОСОБОЙ СПОСОБНОСТИ НЕТ';}
 function disposeObject(root){root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){for(const m of(Array.isArray(o.material)?o.material:[o.material])){if(m.map)m.map.dispose();m.dispose();}}});}
 function overlay(title,desc,eyebrow,button){$('#overlay-title').textContent=title;$('#overlay-text').textContent=desc;$('#overlay-eyebrow').textContent=eyebrow;$('#overlay-action').textContent=button;$('#game-overlay').classList.remove('hidden');}
 function setPaused(next){if(!running||finished)return;paused=Boolean(next);if(paused){stopBossMusic();mouseDown=false;touchFire=false;stickVector={x:0,y:0};overlay('Пауза','Передохни. Нажми продолжить, когда будешь готов.','PAUSED','Продолжить');}else{$('#game-overlay').classList.add('hidden');last=performance.now();if(isBossMode)startBossMusic();}}
 function renderAdminLevelLogs(){
 const panel=document.getElementById('admin-level-logs');if(!panel)return;
 const visible=activeAccount==='admin';panel.hidden=!visible;if(!visible)return;
 const logs=Array.isArray(state.levelLogs)?state.levelLogs:[];
 const count=document.getElementById('admin-level-log-count'),list=document.getElementById('admin-level-log-list');
 if(count)count.textContent=logs.length+' ЗАПИСЕЙ';
 if(!list)return;list.replaceChildren();
 if(!logs.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Пока нет завершённых уровней.';list.appendChild(empty);return;}
 for(const entry of logs.slice(0,50)){
  const row=document.createElement('article');row.className='level-log-row';
  const when=document.createElement('time');when.textContent=entry.at?new Date(entry.at).toLocaleString():'Дата неизвестна';
  const title=document.createElement('strong');title.textContent=(entry.level?'Уровень '+entry.level:'Раунд')+' · '+(entry.result==='win'?'ПОБЕДА':'ПОРАЖЕНИЕ');
  const details=document.createElement('span');details.textContent=[entry.mode||'режим неизвестен',entry.map||'карта неизвестна','убийств: '+(entry.kills??0),'время: '+(entry.duration??0)+' сек.'].join('  /  ');
  row.append(when,title,details);list.appendChild(row);
 }
}
function endGame(title,desc,win){
  if(finished)return;
  stopBossMusic();finished=true;running=false;mouseDown=false;touchFire=false;releaseInputs();playSfx(win?'win':'hit');
  if(activeAccount==='admin'){const logs=Array.isArray(state.levelLogs)?state.levelLogs:[];logs.unshift({at:new Date().toISOString(),level:campaignStage?.level||null,mode:campaignBoss?'boss':(state.gameMode||'survival'),map:selectedMap.id,result:win?'win':'loss',kills,duration:Math.max(0,Math.round(roundDuration-time))});state.levelLogs=logs.slice(0,100);}
  if(win){
    state.dailyMissionProgress.survivor=(Number(state.dailyMissionProgress.survivor)||0)+1;
    if(isBossMode)state.dailyMissionProgress.boss=(Number(state.dailyMissionProgress.boss)||0)+1;
    if(campaignStage&&!campaignBoss)state.dailyMissionProgress.campaign=(Number(state.dailyMissionProgress.campaign)||0)+1;
    state.wins++;state.stars+=5;
    const reward=Math.round((10+kills*2)*mode.reward);state.coins+=reward;state.pathProgress++;
    let pathReward=0;if(state.pathProgress>=5){state.pathProgress=0;pathReward=750;state.coins+=pathReward;}
    let campaignReward=0;
    if(campaignStage){
      campaignReward=campaignStage.reward;state.coins+=campaignReward;
      if(state.gameMode==='summer')state.summerCompleted=Math.max(state.summerCompleted,campaignStage.level);else state.campaignCompleted=Math.max(state.campaignCompleted,campaignStage.level);
      if(campaignStage.miniBoss)state.freeCrates++;
      if(campaignStage.boss){campaignReward+=1500;state.coins+=1500;}
      if(campaignStage.boss?.id==='kohova'){state.summerUnlocked=true;state.summerLevel=1;showSummerTransition();}
    }
    toast('Победа! +5 звёзд, '+reward+' монет'+(campaignReward?' · Кампания +'+campaignReward:'')+(pathReward?' · Путь славы +'+pathReward:'')+'.');
  }else toast('Бой окончен. Убийств: '+kills);
  state.dailyMissionProgress['alien-hunt']=(Number(state.dailyMissionProgress['alien-hunt'])||0)+kills;
  state.kills+=kills;save();renderHeader();renderMissions();renderCampaign();renderAdminLevelLogs();
  overlay(title,desc,win?'MISSION COMPLETE':'MISSION FAILED','Ещё раз');
  const card=$('#game-overlay .overlay-card');
  $('#overlay-action').hidden=true;
  const actions=$('#result-actions');actions.replaceChildren();actions.hidden=false;
  const addAction=(label,kind,disabled=false)=>{const button=document.createElement('button');button.type='button';button.className='btn '+(kind==='primary'?'btn-primary':'btn-quiet');button.textContent=label;button.disabled=disabled;actions.appendChild(button);return button;};
  const retry=addAction('Ещё раз','primary');
  retry.addEventListener('click',()=>{if(game){game.cleanup();game=null;}startGame();$('#overlay-action').click();});
  const menu=addAction('В меню','quiet');
  menu.addEventListener('click',()=>{if(game){game.cleanup();game=null;}showView(campaignStage?'campaign':'home');});
  if(win&&campaignStage){
    const activeLevels=state.gameMode==='summer'?summerLevels:campaignLevels;const hasNext=campaignStage.level<activeLevels.length;
    const next=addAction(hasNext?'К следующему уровню →':'Учебный год завершён','primary',!hasNext);
    next.addEventListener('click',()=>{if(!hasNext)return;if(game){game.cleanup();game=null;}if(state.gameMode==='summer'){state.summerLevel=campaignStage.level+1;state.gameMode='summer';}else{state.campaignLevel=campaignStage.level+1;state.gameMode='campaign';}save();showView('game');$('#overlay-action').click();});
  }
  card.appendChild(actions);
}
 function removeZombieAt(index){const target=zombies[index];if(!target)return false;if(target.userData.kind==='santa'&&target.userData.santaPhase<2){target.userData.santaPhase++;const nextHp=target.userData.santaPhase===1?150:80;target.userData.hp=nextHp;target.userData.maxHp=nextHp;target.scale.multiplyScalar(.82);target.userData.speed*=1.12;target.userData.baseSpeed*=1.12;target.userData.rangedClock=0;toast(target.userData.santaPhase===1?'САНТА · ВТОРАЯ ФОРМА!':'САНТА · ПОСЛЕДНЯЯ ФОРМА!');burst(target.position);return false;}const isBoss=target.userData.kind==='boss';if(!isBoss){const butcher=zombies.find((z,i)=>i!==index&&z.userData.kind==='butcher'&&z.userData.consumeTimer<=0&&z.position.distanceTo(target.position)<4);if(butcher){butcher.userData.consumeTimer=3;butcher.userData.consumeHeal=40;toast('МЯСНИК · ПОЖИРАЕТ ПАВШЕГО ЗОМБИ');}}scene.remove(target);disposeObject(target);zombies.splice(index,1);kills++;combo++;comboTimer=2.4;if(isBoss){if(state.gameMode==='summer'&&campaignStage?.level===90&&campaignBoss?.id==='kohova-alien'){campaignBoss={id:'ufo',name:'Летающая тарелка',hp:20000,damage:32,speed:1.15,ability:'Орбитальный залп'};bossSpawned=false;spawnZombie(true,'boss');toast('КОХОВА ПОВЕРЖЕНА · ВТОРАЯ ФАЗА: ЛЕТАЮЩАЯ ТАРЕЛКА · 20 000 HP');return true;}endGame('Главарь повержен!','Ты уничтожил главаря и зачистил территорию.',true);return true;}return false;}
 function spawnMedkit(){const g=new THREE.Group(),type=Math.random()<.42?'ammo':'medkit',color=type==='ammo'?0x58656d:0x315c3c;const box=new THREE.Mesh(new THREE.BoxGeometry(.62,.28,.62),new THREE.MeshStandardMaterial({color,emissive:type==='ammo'?0x18242b:0x163b20,emissiveIntensity:.7,metalness:type==='ammo'?.45:0}));box.position.y=.2;g.add(box);if(type==='medkit'){const crossMat=new THREE.MeshBasicMaterial({color:0xf0d6ca});const a=new THREE.Mesh(new THREE.BoxGeometry(.12,.035,.42),crossMat),b=new THREE.Mesh(new THREE.BoxGeometry(.42,.035,.12),crossMat);a.position.y=.36;b.position.y=.36;g.add(a,b);}else{for(let n=0;n<3;n++){const bullet=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.28,8),new THREE.MeshStandardMaterial({color:0xc2a66c,metalness:.7,roughness:.3}));bullet.rotation.z=Math.PI/2;bullet.position.set(-.2+n*.2,.36,0);g.add(bullet);}}g.position.set((Math.random()-.5)*18,0,(Math.random()-.5)*18);scene.add(g);pickups.push({mesh:g,type,life:12,phase:Math.random()*6});}
 function update(dt){if(!running||paused||finished)return;playerSlowTimer=Math.max(0,playerSlowTimer-dt);bloodSlowTimer=Math.max(0,bloodSlowTimer-dt);acidArmorDebuff=Math.max(0,acidArmorDebuff-dt);time-=dt;abilityCooldown=Math.max(0,abilityCooldown-dt);abilityActive=Math.max(0,abilityActive-dt);if(reloadTimer>0){reloadTimer-=dt;if(reloadTimer<=0){const w=weapon(),a=currentAmmo(),take=Math.min(w.mag-a.mag,a.reserve);a.mag+=take;a.reserve-=take;toast('Перезарядка завершена.');}}damageFlash=Math.max(0,damageFlash-dt);comboTimer=Math.max(0,comboTimer-dt);if(comboTimer===0)combo=0;if(time<=0){time=0;updateHud();if(isBossMode)endGame('Время вышло.','Главарь орды не был уничтожен.',false);else endGame('Рассвет. Ты выжил.','Территория удержана. Награда: +5 звёзд и монеты за убийства.',true);return;}spawnClock-=dt;if(spawnClock<=0){spawnZombie();const wave=getCampaignWave(roundDuration-time,roundDuration),isDailyCampaign=Boolean(campaignStage&&!campaignBoss),scale=isDailyCampaign?getCampaignScaling(campaignStage,wave).spawn:campaignProgression?.spawn||1;spawnClock=isDailyCampaign?Math.max(.38,1.35/(mode.spawn*scale)):campaignBoss?.id==='krivosheeva'?Math.max(1.25,(2.4-time*.004)/mode.spawn):Math.max(.42,(1.55-time*.013)/(mode.spawn*scale));}pickupClock-=dt;if(pickupClock<=0){spawnMedkit();pickupClock=13+Math.random()*5;}
 const move=new THREE.Vector3((keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+stickVector.x,0,(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0)+stickVector.y);if(move.lengthSq()>0){move.normalize();const nowMs=performance.now();if(keys.ShiftLeft&&nowMs-lastDash>1100){lastDash=nowMs;dashUntil=nowMs+220;}const speed=selected.speed*((nowMs<dashUntil?1.8:1)*(selected.id==='tretyak'&&abilityActive>0?2.1:1)*(playerSlowTimer>0?.48:1)*(bloodSlowTimer>0?.8:1));movePlayerOnMap(player,move.x*speed*dt,move.z*speed*dt,selected.id==='timofey'?.67:.43);player.rotation.y=Math.atan2(-move.x,-move.z);player.userData.walkPhase+=dt*(speed>selected.speed?17:11);const stride=Math.sin(player.userData.walkPhase);player.userData.legs.forEach((leg,k)=>leg.rotation.x=stride*(k===0?1:-1)*.58);player.userData.arms.forEach((arm,k)=>arm.rotation.x=stride*(k===0?-1:1)*.12);player.position.y=Math.abs(stride)*.035;}else{player.userData.legs.forEach(leg=>leg.rotation.x=0);player.userData.arms.forEach(arm=>arm.rotation.x=0);player.position.y=0;}const playerLimit=selectedMap.id==='school'?19:14;player.position.x=clamp(player.position.x,-playerLimit,playerLimit);player.position.z=clamp(player.position.z,-playerLimit,playerLimit);
 player.userData.wings?.forEach((wing,k)=>{const flap=abilityActive>0?Math.sin(performance.now()*.035)*.42:0;wing.rotation.z=(k===0?1:-1)*(.06+flap);});
 if(mouseDown||keys.Space||touchFire){if(touchFire&&zombies.length){let nearest=zombies[0],best=Infinity;for(const z of zombies){const d=player.position.distanceToSquared(z.position);if(d<best){best=d;nearest=z;}}aimPoint.set(nearest.position.x,0,nearest.position.z);}shoot();}
 for(let i=zombies.length-1;i>=0;i--){const z=zombies[i],v=new THREE.Vector3(player.position.x-z.position.x,0,player.position.z-z.position.z),dist=v.length();z.userData.phase+=dt*7;if(z.userData.bossId==='ufo')z.position.y=.24+Math.sin(z.userData.phase*.32)*.18;if(z.userData.freezeTimer>0){z.userData.freezeTimer=Math.max(0,z.userData.freezeTimer-dt);if(z.userData.freezeTimer===0)z.userData.speed=z.userData.baseSpeed;}z.rotation.z=Math.sin(z.userData.phase)*.045;if(z.userData.bossRushTimer>0){z.userData.bossRushTimer=Math.max(0,z.userData.bossRushTimer-dt);if(z.userData.bossRushTimer===0)z.userData.speed=z.userData.baseSpeed;}
 if(z.userData.rageBuffTimer>0){z.userData.rageBuffTimer-=dt;if(z.userData.rageBuffTimer<=0){z.userData.speed=z.userData.baseSpeed;if(z.userData.rageDamageBase)z.userData.attackDamage=z.userData.rageDamageBase;}}if(z.userData.kind==='butcher'&&z.userData.consumeTimer>0){z.userData.consumeTimer-=dt;if(z.userData.consumeTimer<=0){z.userData.hp=Math.min(z.userData.maxHp,z.userData.hp+z.userData.consumeHeal);toast('МЯСНИК · +'+z.userData.consumeHeal+' HP');}else continue;}
  for(let j=0;j<i;j++){const other=zombies[j],dx=z.position.x-other.position.x,dz=z.position.z-other.position.z,d2=dx*dx+dz*dz;if(d2>0.0001&&d2<.42){const inv=1/Math.sqrt(d2),push=(.42-Math.sqrt(d2))*.035,px=dx*inv*push,pz=dz*inv*push,nx=z.position.x+px,nz=z.position.z+pz;if(!isBlocked(nx,nz,.36)){z.position.x=nx;z.position.z=nz;}else{const ax=z.position.x-px,az=z.position.z-pz;if(!isBlocked(ax,az,.36)){z.position.x=ax;z.position.z=az;}}}}
 if(z.userData.kind==='burrower'&&!z.userData.emerged){z.userData.burrowTimer-=dt;if(dist<4.8||z.userData.burrowTimer<=0){z.userData.emerged=true;z.visible=true;z.position.y=0;toast('ПОДЗЕМНИК ВЫРВАЛСЯ ИЗ-ПОД ЗЕМЛИ');burst(z.position);}else{if(dist>0){v.normalize();moveZombieOnMap(z,v,z.userData.speed*1.55*dt);}z.position.y=-.58;continue;}}
  if(z.userData.kind==='butcher'){z.userData.rageCooldown-=dt;if(z.userData.hp<=z.userData.maxHp*.5&&z.userData.rageCooldown<=0&&z.userData.rageTimer<=0){z.userData.rageTimer=10;z.userData.rageCooldown=25;z.userData.speed=Math.max(z.userData.speed,3.5*mode.speed);z.userData.attackDamage=z.userData.baseAttackDamage*1.3;for(const ally of zombies){if(ally!==z&&ally.position.distanceTo(z.position)<8){ally.userData.speed*=1.15;ally.userData.rageBuffTimer=10;}}toast('МЯСНИК · КРОВАВЫЙ РЁВ');}if(z.userData.rageTimer>0){z.userData.rageTimer-=dt;if(z.userData.rageTimer<=0){z.userData.speed=z.userData.baseSpeed;z.userData.attackDamage=z.userData.baseAttackDamage;}}z.userData.hookClock-=dt;if(dist<6&&z.userData.hookClock<=0){hp-=15*(1-Math.max(0,selected.armor-(acidArmorDebuff>0?15:0))/100);playerSlowTimer=Math.max(playerSlowTimer,1);const pull=new THREE.Vector3(z.position.x-player.position.x,0,z.position.z-player.position.z).normalize();movePlayerOnMap(player,pull.x*.85,pull.z*.85,selected.id==='timofey'?.67:.43);z.userData.hookClock=8;playSfx('hit');toast('МЯСНИК · ЦЕПНОЙ КРЮК');}}
  if(z.userData.kind==='screamer'){z.userData.screamClock-=dt;if(z.userData.screamClock<=0){for(const ally of zombies){if(ally!==z&&ally.position.distanceTo(z.position)<15){ally.userData.speed=Math.max(ally.userData.speed,ally.userData.baseSpeed*1.3);ally.userData.rageDamageBase=ally.userData.attackDamage;ally.userData.attackDamage*=1.2;ally.userData.rageBuffTimer=8;}}z.userData.screamClock=10;toast('КРИКУН · ОРДА УСИЛЕНА');}}
  if(z.userData.kind==='spitter'){z.userData.rangedClock-=dt;if(dist<4&&z.userData.rangedClock<=0){hp-=7.5*(1-selected.armor/100);acidArmorDebuff=8;damageFlash=.22;z.userData.rangedClock=7;toast('ПЛЕВУН · КИСЛОТНЫЙ ВЕЕР · БРОНЯ −15%');}else if(dist>4&&dist<=12&&z.userData.rangedClock<=0){const direction=new THREE.Vector3(player.position.x-z.position.x,0,player.position.z-z.position.z).normalize();const acid=new THREE.Mesh(new THREE.SphereGeometry(.18,10,8),new THREE.MeshStandardMaterial({color:0xb6e64c,emissive:0x5b8b20,emissiveIntensity:1.1}));acid.position.set(z.position.x,1.25,z.position.z);scene.add(acid);acidProjectiles.push({mesh:acid,dir:direction,speed:8.5,life:1.8,damage:z.userData.rangedDamage||15});z.userData.rangedClock=3;}}
  if(z.userData.kind==='boss'){z.userData.abilityClock-=dt;if(z.userData.abilityClock<=0){const id=z.userData.bossId,near=dist<8;z.userData.abilityClock=id==='kohova'||id==='kohova-alien'||id==='ufo'?5.5:7.5;if(id==='loginova'){z.userData.bossRushTimer=1.6;z.userData.speed=z.userData.baseSpeed*2.6;toast('ЛОГИНАТОР · РЫВОК ОХОТНИКА');}else if(id==='mazaleva'||id==='zhuravskaya'){if(near){hp-=id==='zhuravskaya'?22:16;damageFlash=.35;toast(z.userData.bossName+' · ЯДОВИТОЕ ОБЛАКО');}}else if(id==='kornaukhova'){createFire({x:player.position.x+2,z:player.position.z},3);createFire({x:player.position.x-2,z:player.position.z},3);toast(z.userData.bossName+' · ДВОЙНАЯ ОГНЕННАЯ ЗОНА');}else if(id==='krivosheeva'){createAcidPuddle(player.position.x,player.position.z);toast(z.userData.bossName+' · ЗАРАЖЁННАЯ ЗОНА');}else if(id==='dimdimych'||id==='kohova'||id==='kohova-alien'){if(dist<(id==='dimdimych'?5.5:8)){hp-=id==='dimdimych'?28:48;damageFlash=.45;toast(z.userData.bossName+' · СОКРУШИТЕЛЬНЫЙ УДАР');}if(id==='kohova'||id==='kohova-alien'){createFire(player.position,5);createAcidPuddle(player.position.x,player.position.z);toast(z.userData.bossName+' · ОГНЕННЫЙ ШТОРМ');}}else if(id==='ufo'){if(near){hp-=26;damageFlash=.38;}createAcidPuddle(player.position.x,player.position.z);toast('НЛО · ОРБИТАЛЬНЫЙ ЗАЛП');}else if(id==='khimik'){if(near){hp-=20;damageFlash=.3;toast('ХИМОЗАВР · КИСЛОТНЫЙ ВЫБРОС');}}else if(id==='chervyakova'){const heal=Math.round(z.userData.maxHp*.1);z.userData.hp=Math.min(z.userData.maxHp,z.userData.hp+heal);toast('ЧЕРВЯШКИНА · РЕГЕНЕРАЦИЯ +'+heal+' HP');}else if(id==='kosinets'){playerSlowTimer=2.8;toast('КОСМОЛЁД · ЛЕДЯНОЙ ПОРЫВ');}}}if(z.userData.kind==='boss'){z.userData.secondaryClock-=dt;if(z.userData.secondaryClock<=0){const id=z.userData.bossId;if(id==='ufo'){playerSlowTimer=Math.max(playerSlowTimer,2.4);createFire(player.position,3);toast('НЛО · ГРАВИТАЦИОННЫЙ ИМПУЛЬС');}else if(id==='kosinets'){playerSlowTimer=Math.max(playerSlowTimer,3.8);toast('КОСМОЛЁД · ЛЕДЯНАЯ ЛОВУШКА');}else if(id==='zhuravskaya'||id==='mazaleva'||id==='khimik'){createAcidPuddle(player.position.x,player.position.z);acidArmorDebuff=Math.max(acidArmorDebuff,4);toast(z.userData.bossName+' · ЗАРАЖЁННАЯ ЗОНА');}else if(id==='chervyakova'){const heal=Math.round(z.userData.maxHp*.08);z.userData.hp=Math.min(z.userData.maxHp,z.userData.hp+heal);createAcidPuddle(player.position.x,player.position.z);toast('ЧЕРВЯШКИНА · РЕГЕНЕРАЦИЯ И КИСЛОТНАЯ ЗОНА');}else if(id==='loginova'||id==='kornaukhova'||id==='krivosheeva'){z.userData.bossRushTimer=2;z.userData.speed=z.userData.baseSpeed*1.7;if(dist<6){hp-=18;damageFlash=.28;}toast(z.userData.bossName+' · УСКОРЕННЫЙ НАТИСК');}else{if(dist<7){hp-=id==='kohova'||id==='kohova-alien'?34:22;damageFlash=.35;const shove=new THREE.Vector3(player.position.x-z.position.x,0,player.position.z-z.position.z).normalize();movePlayerOnMap(player,shove.x*.8,shove.z*.8,.43);}createFire(player.position,4);toast(z.userData.bossName+' · УДАРНАЯ ВОЛНА');}z.userData.secondaryClock=id==='kohova'||id==='kohova-alien'||id==='ufo'?10:id==='krivosheeva'?20:14;}}if(hp<=0){hp=0;updateHud();endGame('Ты пал от особой атаки.','Босс использовал особую способность. Попробуй другую тактику.',false);return;}if(dist>1.15){const stride=Math.sin(z.userData.phase*1.35);for(let k=0;k<z.userData.legs.length;k++)z.userData.legs[k].rotation.x=stride*(k===0?1:-1)*.52;for(let k=0;k<z.userData.arms.length;k++)z.userData.arms[k].rotation.x=-stride*(k===0?1:-1)*.28;}else{z.userData.legs.forEach(l=>l.rotation.x=0);z.userData.arms.forEach(a=>a.rotation.x=0);}if(dist>1.15){v.normalize();if((z.userData.kind==='spitter'&&dist<7)||(z.userData.kind==='screamer'&&dist<15))v.multiplyScalar(-1);if(!((z.userData.kind==='spitter'&&dist>=7&&dist<=12)||(z.userData.kind==='screamer'&&dist>=8&&dist<=15)))moveZombieOnMap(z,v,z.userData.speed*dt);z.rotation.y=Math.atan2(-v.x,-v.z);if(z.userData.kind!=='burrower')z.position.y=Math.abs(Math.sin(z.userData.phase))*.035;}else{z.userData.hit-=dt;if(z.userData.hit<=0){const damage=z.userData.attackDamage*mode.damage,playerArmor=Math.max(0,selected.armor-(acidArmorDebuff>0?15:0));if(selected.id!=='german')hp-=damage*(1-playerArmor/100)*(1-z.userData.armor)*(selected.id==='matyuk'&&abilityActive>0?.25:1);damageFlash=.22;z.userData.hit=(z.userData.kind==='butcher'?2.5:z.userData.kind==='brute'?1.05:.82)/Math.max(1,z.userData.intelligence||1);const push=new THREE.Vector3(player.position.x-z.position.x,0,player.position.z-z.position.z).normalize();movePlayerOnMap(player,push.x*(z.userData.kind==='butcher'?.48:.32),push.z*(z.userData.kind==='butcher'?.48:.32),selected.id==='timofey'?.67:.43);if(hp<=0){hp=0;updateHud();endGame('Тебя окружили.','Орда оказалась сильнее. Попробуй другую тактику.');return;}}}}
 for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];b.life-=dt;b.mesh.position.addScaledVector(b.dir,b.speed*dt);let hit=false;if(b.kind==='molotov'&&(b.life<=0||Math.abs(b.mesh.position.x)>16||Math.abs(b.mesh.position.z)>16)){createFire(b.mesh.position);hit=true;}else if(b.kind!=='molotov'){for(let j=zombies.length-1;j>=0;j--){const z=zombies[j];if(!z.visible||b.hitTargets?.includes(z))continue;if(b.mesh.position.distanceTo(new THREE.Vector3(z.position.x,z.position.y+1,z.position.z))<.65){if(z.userData.kind==='butcher'&&b.damage>30)createBloodCloud(z.position.x,z.position.z);if(z.userData.shieldHp>0){z.userData.shieldHp=Math.max(0,z.userData.shieldHp-b.damage);if(z.userData.shieldMesh)z.userData.shieldMesh.visible=z.userData.shieldHp>0;if(z.userData.shieldHp===0)toast('ЩИТ ЗОМБИ-РЫЦАРЯ РАЗРУШЕН');}else{z.userData.hp-=b.damage;if(z.userData.hp<=0)removeZombieAt(j);}if(b.upgradeEffect==='burn')createFire(z.position,5);else if(b.upgradeEffect==='freeze'){z.userData.freezeTimer=4;z.userData.speed=z.userData.baseSpeed*.32;toast('ЗАМОРОЗКА · ЦЕЛЬ ЗАМЕДЛЕНА');}else if(b.upgradeEffect==='chain'){for(let k=zombies.length-1;k>=0;k--){const other=zombies[k];if(other!==z&&other.position.distanceTo(z.position)<4){other.userData.hp-=b.damage*.42;if(other.userData.hp<=0)removeZombieAt(k);}}}burst(z.position);b.hitTargets.push(z);if(b.upgradeEffect==='pierce'&&b.pierceRemaining>0){b.pierceRemaining--;hit=false;}else{hit=true;break;}}}}if(hit||b.life<=0||Math.abs(b.mesh.position.x)>17||Math.abs(b.mesh.position.z)>17){scene.remove(b.mesh);disposeObject(b.mesh);bullets.splice(i,1);}}
  for(let i=fires.length-1;i>=0;i--){const f=fires[i];f.life-=dt;f.tick-=dt;f.mesh.rotation.y+=dt*.7;f.mesh.material.opacity=Math.min(.55,f.life/4*.55);if(f.tick<=0){f.tick=.42;for(let j=zombies.length-1;j>=0;j--){const z=zombies[j];if(Math.hypot(z.position.x-f.x,z.position.z-f.z)<2.5){z.userData.hp-=13;if(z.userData.hp<=0)removeZombieAt(j);}}}if(f.life<=0){scene.remove(f.mesh);disposeObject(f.mesh);fires.splice(i,1);}}
 for(let i=acidProjectiles.length-1;i>=0;i--){const a=acidProjectiles[i];a.life-=dt;a.mesh.position.addScaledVector(a.dir,a.speed*dt);const hit=Math.hypot(a.mesh.position.x-player.position.x,a.mesh.position.z-player.position.z)<.72;if(hit){const armor=Math.max(0,selected.armor-(acidArmorDebuff>0?15:0));if(selected.id!=='german')hp-=a.damage*(1-armor/100);damageFlash=.3;createAcidPuddle(a.mesh.position.x,a.mesh.position.z);}if(hit||a.life<=0){if(!hit)createAcidPuddle(a.mesh.position.x,a.mesh.position.z);scene.remove(a.mesh);disposeObject(a.mesh);acidProjectiles.splice(i,1);}}
  for(let i=acidPuddles.length-1;i>=0;i--){const p=acidPuddles[i];p.life-=dt;p.tick-=dt;p.mesh.material.opacity=Math.max(0,.48*p.life/5);if(p.tick<=0){p.tick=2;if(Math.hypot(player.position.x-p.x,player.position.z-p.z)<1.7){const armor=Math.max(0,selected.armor-(acidArmorDebuff>0?15:0));hp-=5*(1-armor/100);damageFlash=.16;}}if(p.life<=0){scene.remove(p.mesh);disposeObject(p.mesh);acidPuddles.splice(i,1);}}
  for(let i=bloodClouds.length-1;i>=0;i--){const p=bloodClouds[i];p.life-=dt;p.tick-=dt;p.mesh.material.opacity=Math.max(0,.26*p.life/4);if(p.tick<=0){p.tick=.5;if(Math.hypot(player.position.x-p.x,player.position.z-p.z)<3){hp-=2.5*(1-selected.armor/100);bloodSlowTimer=Math.max(bloodSlowTimer,.55);damageFlash=.12;}}if(p.life<=0){scene.remove(p.mesh);disposeObject(p.mesh);bloodClouds.splice(i,1);}}
  for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];p.life-=dt;p.phase+=dt*3;p.mesh.position.y=.12+Math.sin(p.phase)*.12;p.mesh.rotation.y+=dt*.8;if(player.position.distanceTo(p.mesh.position)<1.15){if(p.type==='ammo'){Object.entries(ammo).forEach(([id,a])=>{const w=weapons.find(x=>x.id===id);a.mag=Math.min(w.mag,a.mag+Math.ceil(w.mag*.25));a.reserve=Math.min(w.reserve*2,a.reserve+Math.ceil(w.reserve*.35));});playSfx('pickup');toast('ЯЩИК ПОМОЩИ · БОЕПРИПАСЫ ПОПОЛНЕНЫ');}else{hp=Math.min(maxHp,hp+28);playSfx('pickup');toast('ЯЩИК ПОМОЩИ · +28 HP');}scene.remove(p.mesh);disposeObject(p.mesh);pickups.splice(i,1);continue;}if(p.life<=0){scene.remove(p.mesh);disposeObject(p.mesh);pickups.splice(i,1);}}for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;e.mesh.scale.setScalar(1+(1-e.life/e.max)*3);e.mesh.material.opacity=Math.max(0,e.life/e.max);if(e.life<=0){scene.remove(e.mesh);disposeObject(e.mesh);effects.splice(i,1);}}
 if(isBlocked(player.position.x,player.position.z,.43)){player.position.x=lastSafePlayer.x;player.position.z=lastSafePlayer.z;player.position.y=0;}else lastSafePlayer.copy(player.position);camera.position.x+=(player.position.x-camera.position.x)*Math.min(1,dt*2);camera.position.z+=(player.position.z+15-camera.position.z)*Math.min(1,dt*2);camera.lookAt(player.position.x,0,player.position.z);renderer.domElement.style.filter=damageFlash>0?'brightness(1.2) sepia(.35)':'none';if(selected.id==='german')hp=maxHp;updateHud();}
 let shadowFrame=0,fpsEnabled=false,fpsFrames=0,fpsSampleStart=0;const fpsButton=document.getElementById('toggle-fps'),fpsCounter=document.getElementById('fps-counter');fpsCounter.hidden=true;fpsButton.textContent='FPS: ВЫКЛ';fpsButton.setAttribute('aria-pressed','false');const toggleFps=()=>{fpsEnabled=!fpsEnabled;fpsFrames=0;fpsSampleStart=0;fpsCounter.hidden=!fpsEnabled;fpsButton.textContent=fpsEnabled?'FPS: ВКЛ':'FPS: ВЫКЛ';fpsButton.setAttribute('aria-pressed',String(fpsEnabled));};fpsButton.addEventListener('click',toggleFps);function frame(now){raf=requestAnimationFrame(frame);const dt=Math.min((now-last)/1000,.04);last=now;update(dt);const positions=ashGeometry.attributes.position;for(let i=0;i<ashCount;i++){const k=i*3;if(campaignStage?.season==='winter'||campaignStage?.season==='autumn'){positions.array[k+1]-=ashSpeeds[i]*dt*(campaignStage.season==='winter'?2.4:1.15);if(positions.array[k+1]<.08){positions.array[k+1]=5.2;positions.array[k]=(Math.random()-.5)*34;positions.array[k+2]=(Math.random()-.5)*34;}}else{positions.array[k+1]+=ashSpeeds[i]*dt;if(positions.array[k+1]>5.4){positions.array[k+1]=.15;positions.array[k]=(Math.random()-.5)*34;positions.array[k+2]=(Math.random()-.5)*34;}}}positions.needsUpdate=true;ash.rotation.y+=dt*.003;emergencyLights[0].intensity=1.25+Math.sin(now*.0018)*.22;emergencyLights[1].intensity=.72+Math.sin(now*.0011+1.4)*.16;if(!document.hidden){if(shadowFrame++%shadowRefreshFrames===0)renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);if(fpsEnabled){fpsFrames++;if(!fpsSampleStart)fpsSampleStart=now;if(now-fpsSampleStart>=400){fpsCounter.textContent='FPS '+Math.round(fpsFrames*1000/(now-fpsSampleStart));fpsFrames=0;fpsSampleStart=now;}}}}
 function onPointer(e){const rect=renderer.domElement.getBoundingClientRect();pointer.x=(e.clientX-rect.left)/rect.width*2-1;pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(pointer,camera);const p=new THREE.Vector3();if(raycaster.ray.intersectPlane(ground,p))aimPoint.copy(p);}
 function keydown(e){if(e.repeat)return;keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='KeyR')startReload();if(e.code==='KeyE')useAbility();if(/^Digit[1-6]$/.test(e.code)){const w=weapons[Number(e.code.slice(-1))-1];if(w)selectWeapon(w.id);}if(e.code==='Escape'&&running)setPaused(!paused);}
 function keyup(e){keys[e.code]=false;}
 function releaseInputs(){Object.keys(keys).forEach(k=>keys[k]=false);mouseDown=false;touchFire=false;stickVector={x:0,y:0};knob.style.transform='translate(0,0)';fireButton.classList.remove('pressed');}
 function onWindowBlur(){releaseInputs();if(running&&!finished&&!paused)setPaused(true);}
 function onVisibilityChange(){if(document.hidden)onWindowBlur();}
 const onDown=e=>{if(e.button===0){mouseDown=true;onPointer(e);}};const onUp=()=>mouseDown=false;
 renderer.domElement.addEventListener('pointermove',onPointer);renderer.domElement.addEventListener('pointerdown',onDown);window.addEventListener('pointerup',onUp);window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);window.addEventListener('blur',onWindowBlur);document.addEventListener('visibilitychange',onVisibilityChange);
 const cleanup=()=>{stopBossMusic();cancelAnimationFrame(raf);fpsButton.removeEventListener('click',toggleFps);fpsCounter.hidden=true;fpsButton.textContent='FPS: ВЫКЛ';fpsButton.setAttribute('aria-pressed','false');ro.disconnect();renderer.domElement.removeEventListener('pointermove',onPointer);renderer.domElement.removeEventListener('pointerdown',onDown);window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('pointerup',onUp);window.removeEventListener('blur',onWindowBlur);document.removeEventListener('visibilitychange',onVisibilityChange);touchUI.remove();adminToggle.remove();adminPanel.remove();scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){for(const m of (Array.isArray(o.material)?o.material:[o.material])){if(m.map)m.map.dispose();m.dispose();}}});environmentTexture.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();};
 const adminToggle=document.createElement('button');adminToggle.type='button';adminToggle.className='admin-toggle';adminToggle.textContent='FULL CONTROL';adminToggle.hidden=!state.fullControlUnlocked;host.parentElement.appendChild(adminToggle);
 const adminPanel=document.createElement('section');adminPanel.className='admin-panel';adminPanel.hidden=true;adminPanel.innerHTML=`
 <header><div><small>CHEAT CONSOLE / GOD MODE</small><h2>FULL CONTROL</h2></div><button type="button" data-admin="close" aria-label="Закрыть">×</button></header>
 <div class="admin-grid">
  <section><h3>ЭКОНОМИКА</h3><div class="admin-row"><input id="admin-coins" type="number" value="${state.coins}" min="0"><button data-admin="coins-set">УСТАНОВИТЬ</button></div><div class="admin-row"><button data-admin="coins-minus">− 1 000</button><button data-admin="coins-plus">+ 1 000</button><button data-admin="coins-max">MAX</button></div></section>
  <section><h3>БОЕЦ</h3><div class="admin-row"><button data-admin="heal">ПОЛНОЕ HP</button><button data-admin="damage">1 HP</button></div><div class="admin-row"><button data-admin="ammo">БЕСКОНЕЧНЫЕ ПАТРОНЫ</button></div><div class="admin-row"><button data-admin="time-plus">+60 СЕК</button><button data-admin="time-minus">−60 СЕК</button></div></section>
  <section><h3>ОРДА / СПАВН</h3><div class="admin-row"><select id="admin-zombie"><option value="walker">Обычный</option><option value="runner">Бегун</option><option value="brute">Тяжёлый</option><option value="boss">Главарь</option><option value="butcher">Мясник</option><option value="spitter">Плевун</option><option value="burrower">Подземник</option><option value="knight">Рыцарь</option><option value="santa">Санта</option><option value="screamer">Крикун</option></select><button data-admin="spawn-one">СПАВН ×1</button></div><div class="admin-row"><button data-admin="spawn-five">СПАВН ×5</button><button data-admin="spawn-ten">СПАВН ×10</button><button data-admin="clear-zombies">УБРАТЬ ВСЕХ</button></div></section>
  <section><h3>АРСЕНАЛ</h3><div class="admin-row"><select id="admin-weapon">${weapons.map(w=>'<option value="'+w.id+'">'+w.name+'</option>').join('')}</select><button data-admin="weapon-add">ДОБАВИТЬ</button><button data-admin="weapon-remove">УБРАТЬ</button></div></section>
  <section><h3>КОЛЛЕКЦИЯ БОЙЦОВ</h3><div class="admin-row"><select id="admin-fighter">${fighters.map(f=>'<option value="'+f.id+'">'+f.name+'</option>').join('')}</select><button data-admin="fighter-add">ОТКРЫТЬ</button><button data-admin="fighter-remove">ЗАКРЫТЬ</button></div><p>Новый боец появится в выборе после следующего запуска раунда.</p></section>
  <section><h3>ПРЕДМЕТЫ</h3><div class="admin-row"><button data-admin="crates-plus">+10 ЯЩИКОВ</button><button data-admin="crates-minus">−1 ЯЩИК</button><button data-admin="reset-ammo">СБРОС ПАТРОНОВ</button></div></section>
  <section><h3>КАМПАНИЯ / ТЕСТ</h3><div class="admin-row"><button data-admin="campaign-complete">ОТКРЫТЬ ВСЕ УРОВНИ</button><button data-admin="campaign-reset">СБРОСИТЬ ПРОГРЕСС</button></div><p>Только для тестирования. Все уровни будут отмечены пройденными в панели кампании.</p></section>
 </div><footer><span id="admin-status">РЕЖИМ ПОЛНОГО КОНТРОЛЯ АКТИВЕН</span><button data-admin="close">ЗАКРЫТЬ МЕНЮ</button></footer>`;
 host.parentElement.appendChild(adminPanel);
 const adminStatus=msg=>{const el=adminPanel.querySelector('#admin-status');if(el)el.textContent=msg;};
 const openControlPanel=()=>{if(!state.fullControlUnlocked)return;adminWasPaused=paused;adminPanel.hidden=false;paused=true;releaseInputs();adminToggle.textContent='ЗАКРЫТЬ FULL CONTROL';};
 let adminWasPaused=false;const closeControlPanel=()=>{adminPanel.hidden=true;adminToggle.textContent='FULL CONTROL';paused=adminWasPaused;if(!paused)last=performance.now();};
 adminToggle.addEventListener('click',()=>adminPanel.hidden?openControlPanel():closeControlPanel());
 adminPanel.addEventListener('click',e=>{const b=e.target.closest('[data-admin]');if(!b)return;const action=b.dataset.admin,wid=adminPanel.querySelector('#admin-weapon').value,fid=adminPanel.querySelector('#admin-fighter').value,kind=adminPanel.querySelector('#admin-zombie').value;
 if(action==='close'){closeControlPanel();return;}
 if(action==='coins-set')state.coins=Math.max(0,Math.floor(Number(adminPanel.querySelector('#admin-coins').value)||0));
 if(action==='coins-plus')state.coins+=1000;if(action==='coins-minus')state.coins=Math.max(0,state.coins-1000);if(action==='coins-max')state.coins=999999999;
 if(action==='heal')hp=maxHp;if(action==='damage')hp=1;
 if(action==='ammo'){Object.values(ammo).forEach(a=>{a.mag=9999;a.reserve=99999;});reloadTimer=0;}
 if(action==='reset-ammo')Object.entries(ammo).forEach(([id,a])=>{const w=weapons.find(x=>x.id===id);a.mag=w.mag;a.reserve=w.reserve;});
 if(action==='time-plus')time+=60;if(action==='time-minus')time=Math.max(1,time-60);updateHud();
 if(action==='spawn-one')spawnZombie(true,kind);if(action==='spawn-five')for(let n=0;n<5;n++)spawnZombie(true,kind);if(action==='spawn-ten')for(let n=0;n<10;n++)spawnZombie(true,kind);
 if(action==='clear-zombies'){zombies.forEach(z=>{scene.remove(z);disposeObject(z);});zombies.length=0;bossSpawned=false;}
 if(action==='weapon-add'&&!state.ownedWeapons.includes(wid))state.ownedWeapons.push(wid);
 if(action==='weapon-remove'){state.ownedWeapons=state.ownedWeapons.filter(x=>x!==wid);if(state.weapon===wid){state.weapon='ak';if(!state.ownedWeapons.includes('ak'))state.ownedWeapons.push('ak');player.userData.weaponParts?.forEach(p=>p.visible=true);player.userData.minigunParts?.forEach(p=>p.visible=false);}}
 if(action==='fighter-add'&&!state.ownedFighters.includes(fid))state.ownedFighters.push(fid);
 if(action==='fighter-remove'){state.ownedFighters=state.ownedFighters.filter(x=>x!==fid);if(state.fighter===fid)state.fighter='klimov';if(!state.ownedFighters.includes('klimov'))state.ownedFighters.push('klimov');}
 if(action==='crates-plus')state.freeCrates+=10;if(action==='crates-minus')state.freeCrates=Math.max(0,state.freeCrates-1);if(action==='campaign-complete'){state.campaignCompleted=campaignLevels.length;state.campaignLevel=campaignLevels.length;}if(action==='campaign-reset'){state.campaignCompleted=0;state.campaignLevel=1;}
 save();renderCatalog();renderCampaign();updateHud();renderWeaponDock();adminPanel.querySelector('#admin-coins').value=state.coins;adminStatus('ВЫПОЛНЕНО: '+action.toUpperCase().replaceAll('-',' '));
 });
 const adminApi={setCoins(value){state.coins=Math.max(0,Math.floor(Number(value)||0));save();},spawnZombie:(kind='walker',count=1)=>{for(let n=0;n<Math.min(30,count);n++)spawnZombie(true,kind);},clearZombies(){zombies.forEach(z=>{scene.remove(z);disposeObject(z);});zombies.length=0;bossSpawned=false;},heal(){hp=maxHp;updateHud();},openControlPanel,closeControlPanel};
 game={cleanup,scene,renderer,player,selectWeapon,adminApi,openControlPanel,leave(){if(!finished)endGame('Вы покинули территорию.','Раунд завершён',false);cleanup();}};
 if(isBossMode&&!bossSpawned)spawnZombie(true,'boss');
 $('#overlay-action').onclick=()=>{if(finished){cleanup();game=null;startGame();return;}if(paused){paused=false;$('#game-overlay').classList.add('hidden');return;}$('#game-overlay').classList.add('hidden');running=true;last=performance.now();};
 $('#game-overlay').classList.remove('hidden');overlay(isBossMode?'Охота на главаря':'Ночь начинается.',isBossMode?'Уничтожь главаря орды за 90 секунд. Сложность определяет размер орды.':'Продержись 59 секунд. Двигайся, держи дистанцию и стреляй по приближающейся орде.','MISSION READY','В бой');
 updateHud();frame(performance.now());
}
