let THREE;

const $ = (s) => document.querySelector(s);
const STORAGE = 'groshanskie_survival_save_v2';
const weapons = [
  {id:'ak',name:'Автомат',rarity:'Обычный',price:0,damage:26,rate:190,spread:.035,mark:'AK'},
  {id:'smg',name:'Пистолет-пулемёт',rarity:'Редкий',price:1400,damage:15,rate:90,spread:.09,mark:'SMG'},
  {id:'shotgun',name:'Дробовик «Заря»',rarity:'Эпик',price:3800,damage:19,rate:520,spread:.22,pellets:5,mark:'12G'},
  {id:'rifle',name:'Снайперский карабин',rarity:'Легендарный',price:8500,damage:88,rate:650,spread:.006,mark:'SR'}
];
const missions = [
 {id:'school',title:'После звонка',place:'Гимназия №1 · «Гимка»',brief:'Последний урок закончился раньше времени. В здании остались люди. Найди выход и удержи коридор, пока Луковский ищет машину.',objective:'Выдержать 3 минуты и устранить не меньше 25 заражённых.',duration:180,kills:25,reward:450,boss:false},
 {id:'yards',title:'Чужие дворы',place:'Жилой квартал Грошанских',brief:'Связь рвётся. Во дворах появились быстрые заражённые. Пробейся через квартал и собери припасы.',objective:'Выдержать 4 минуты и устранить не меньше 40 заражённых.',duration:240,kills:40,reward:650,boss:false},
 {id:'last-stop',title:'Последняя остановка',place:'Остановка · въезд в район',brief:'Луковский сообщил о крупном заражённом. Это не обычная орда. Уничтожь главаря, пока район не пал.',objective:'Уничтожить босса до окончания таймера.',duration:210,kills:0,reward:1000,boss:true}
];
let selectedMissionId='school';
let activeMission=missions[0];
const fighters = [
  {id:'klimov',name:'Климов',rarity:'Обычный',price:0,desc:'Стартовый боец. Надёжный и без лишних разговоров.',mark:'K',hp:100,speed:5.7},
  {id:'tretyak',name:'Третьяк младший',rarity:'Редкий',price:2200,desc:'Лёгкий боец с повышенной скоростью передвижения.',mark:'T',hp:90,speed:7},
  {id:'shitikov',name:'Шитиков',rarity:'Эпик',price:4800,desc:'Крепкий боец с дополнительным запасом здоровья.',mark:'Ш',hp:135,speed:5.2},
  {id:'smolyakov',name:'Смоляков',rarity:'Легендарный',price:11500,desc:'Ударная волна отбрасывает ближайших противников.',mark:'С',hp:110,speed:5.8},
 {id:'unknown',name:'Неизвестный',rarity:'Секретный',price:0,desc:'Скрытый боец. Открывается только из полевого ящика.',mark:'?',hp:115,speed:6.1}
];
const difficultyLevels={easy:{label:'ЛЕГКО',spawn:1.28,hp:.82,speed:.88,damage:.72,cap:12},normal:{label:'НОРМАЛЬНО',spawn:1,hp:1,speed:1,damage:1,cap:18},hard:{label:'ТЯЖЕЛО',spawn:.78,hp:1.35,speed:1.18,damage:1.3,cap:25}};
const defaults = {difficulty:'normal',completedMissions:[],unlockedMissions:['school'],crates:0,nickname:'Боец Грошанских',coins:200,stars:0,wins:0,kills:0,ownedWeapons:['ak'],weapon:'ak',ownedFighters:['klimov'],fighter:'klimov',inventory:{armor:0,stim:0,ammo:0}};
let state;
try { state={...defaults,...JSON.parse(localStorage.getItem(STORAGE)||'{}')}; state.inventory={...defaults.inventory,...(state.inventory||{})}; } catch { state={...defaults,inventory:{...defaults.inventory}}; }
let selectedDifficulty='normal';
const save=()=>{state.difficulty=selectedDifficulty;try{localStorage.setItem(STORAGE,JSON.stringify(state));}catch{};renderHeader();};
const weapon=()=>weapons.find(x=>x.id===state.weapon)||weapons[0];
const fighter=()=>fighters.find(x=>x.id===state.fighter)||fighters[0];
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2300);}
let pendingGameStart=false;
function showStartupError(error){
 const root=$('#game-root');
 root.innerHTML='<div class="boot-error"><span class="boot-mark">!</span><strong>НЕ УДАЛОСЬ ЗАПУСТИТЬ 3D-СЦЕНУ</strong><p>Движок загрузился, но браузер не смог создать игровой экран. Попробуй перезапустить игру.</p><small></small><button type="button" id="retry-game">ПОВТОРИТЬ ЗАПУСК</button></div>';
 const detail=root.querySelector('small');if(detail)detail.textContent=String(error?.stack||error?.message||error||'Unknown error');
 root.querySelector('#retry-game')?.addEventListener('click',()=>{if(game){try{game.cleanup();}catch{}game=null;}try{startGame();}catch(nextError){showStartupError(nextError);}});
 console.error('[Groshanskie] 3D startup failed:',error);
}
function showView(name){
 document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id==='view-'+name));
 document.querySelectorAll('.nav-btn').forEach(x=>x.classList.toggle('active',x.dataset.view===name));
 if(name!=='game')return;
 if(!THREE){pendingGameStart=true;return;}
 if(game)return;
 try{startGame();}catch(error){showStartupError(error);}
}
function renderHeader(){$('#coins').textContent=state.coins.toLocaleString('ru-RU');$('#stars').textContent=state.stars;$('#player-name').textContent=state.nickname;$('#home-fighter').textContent=fighter().name+' · '+fighter().rarity;$('#home-weapon').textContent=weapon().name+' · '+weapon().rarity;$('#home-progress').textContent=state.stars%5+' / 5 звёзд до награды';$('#home-progress-bar').style.width=(state.stars%5*20)+'%';$('#record-wins').textContent=state.wins;$('#record-kills').textContent=state.kills;$('#record-stars').textContent=state.stars;$('#record-coins').textContent=state.coins.toLocaleString('ru-RU');$('#record-name').textContent=state.nickname;$('#nickname').value=state.nickname;}
function renderDifficulty(){
 document.querySelectorAll('[data-difficulty]').forEach(button=>button.classList.toggle('selected',button.dataset.difficulty===selectedDifficulty));
}
function renderMissions(){
 const host=$('#mission-list');if(!host)return;
 host.innerHTML=missions.map((mission,i)=>{const unlocked=state.unlockedMissions?.includes(mission.id)||i===0,done=state.completedMissions?.includes(mission.id);return '<button type="button" class="mission-card '+(selectedMissionId===mission.id?'selected':'')+'" data-mission="'+mission.id+'" '+(!unlocked?'disabled':'')+'><span class="mission-index">ГЛАВА 0'+(i+1)+'</span><strong>'+mission.title+'</strong><span class="mission-place">'+mission.place+'</span><span class="mission-desc">'+mission.brief+'</span><span class="mission-foot">'+(done?'✓ ПРОЙДЕНО':unlocked?'ОТКРЫТА · '+Math.floor(mission.duration/60)+' МИН':'ЗАКРЫТО')+'</span></button>';}).join('');
 const chosen=missions.find(x=>x.id===selectedMissionId)||missions[0];$('#mission-brief').textContent=chosen.brief;$('#mission-objective').textContent=chosen.objective;$('#start-game').textContent='НАЧАТЬ: '+chosen.title.toUpperCase()+' ↗';
}
function renderCatalog(){
  $('#weapon-list').innerHTML=weapons.map(w=>{const owned=state.ownedWeapons.includes(w.id),active=state.weapon===w.id;return '<article class="catalog-card"><div class="item-mark">'+w.mark+'</div><h3>'+w.name+'</h3><p>'+w.rarity+' · Урон '+w.damage+' · '+(w.pellets||1)+' снаряд(а)</p><div class="item-foot"><span class="price">'+(owned?'В СОБСТВЕННОСТИ':w.price.toLocaleString('ru-RU')+' ◈')+'</span><button class="small-btn '+(active?'equipped':'')+'" data-weapon="'+w.id+'">'+(active?'Выбрано':owned?'Экипировать':'Купить')+'</button></div></article>';}).join('');
  $('#fighter-list').innerHTML=fighters.map(f=>{const owned=state.ownedFighters.includes(f.id),active=state.fighter===f.id;return '<article class="catalog-card"><div class="item-mark">'+f.mark+'</div><h3>'+f.name+'</h3><p>'+f.rarity+' · '+f.hp+' HP · '+f.speed+' SPD<br>'+f.desc+'</p><div class="item-foot"><span class="price">'+(owned?'В СОБСТВЕННОСТИ':f.rarity==='Секретный'?'ТОЛЬКО ИЗ ЯЩИКА':f.price.toLocaleString('ru-RU')+' ◈')+'</span><button class="small-btn '+(active?'equipped':'')+'" data-fighter="'+f.id+'">'+(active?'Выбран':owned?'Выбрать':f.rarity==='Секретный'?'Секретный':'Купить')+'</button></div></article>';}).join('');
}
document.addEventListener('click',e=>{
 const nav=e.target.closest('[data-view]');if(nav)showView(nav.dataset.view);
 const jump=e.target.closest('[data-jump]');if(jump)showView(jump.dataset.jump);const missionPick=e.target.closest('[data-mission]');if(missionPick&&!missionPick.disabled){selectedMissionId=missionPick.dataset.mission;renderMissions();}const difficultyPick=e.target.closest('[data-difficulty]');if(difficultyPick){selectedDifficulty=difficultyPick.dataset.difficulty;save();renderDifficulty();}
 const w=e.target.closest('[data-weapon]');if(w){const item=weapons.find(x=>x.id===w.dataset.weapon);if(state.ownedWeapons.includes(item.id)){state.weapon=item.id;}else if(state.coins>=item.price){state.coins-=item.price;state.ownedWeapons.push(item.id);state.weapon=item.id;toast('Оружие приобретено.');}else toast('Не хватает монет.');save();renderCatalog();}
 const f=e.target.closest('[data-fighter]');if(f){const item=fighters.find(x=>x.id===f.dataset.fighter);if(item.rarity==='Секретный'&&!state.ownedFighters.includes(item.id)){toast('Этот боец находится в одном из полевых ящиков.');return;}if(state.ownedFighters.includes(item.id)){state.fighter=item.id;}else if(state.coins>=item.price){state.coins-=item.price;state.ownedFighters.push(item.id);state.fighter=item.id;toast('Боец присоединился.');}else toast('Не хватает монет.');save();renderCatalog();}
});
$('#start-game').addEventListener('click',()=>showView('game'));
$('#open-armory').addEventListener('click',()=>showView('armory'));
$('#save-name').addEventListener('click',()=>{state.nickname=$('#nickname').value.trim().slice(0,20)||'Боец Грошанских';save();toast('Позывной обновлён.');});
$('#reset-save').addEventListener('click',()=>{if(confirm('Удалить весь локальный прогресс?')){localStorage.removeItem(STORAGE);state={...defaults};save();renderCatalog();toast('Сохранение сброшено.');}});
$('#leave-game').addEventListener('click',()=>{if(game){if(!finished)endGame('Вы покинули территорию.','Раунд завершён',false);game.cleanup();game=null;}showView('home');});
selectedDifficulty=state.difficulty||'normal';renderHeader();renderCatalog();renderMissions();renderDifficulty();

const supplyItems=[
 {id:'armor',name:'Бронепластины',price:320,mark:'ARMOR',desc:'Следующие три попадания наносят на 28% меньше урона.',unit:'заряда'},
 {id:'stim',name:'Адреналиновый укол',price:260,mark:'STIM',desc:'Начни следующий бой с дополнительными 25 HP.',unit:'укола'},
 {id:'ammo',name:'Экспансивные патроны',price:420,mark:'AMMO',desc:'Урон оружия увеличен на 25% в следующем раунде.',unit:'комплекта'}
];
window.Groshanskie={getState:()=>state,supplyItems,buySupply(id){const item=supplyItems.find(x=>x.id===id);if(!item||state.coins<item.price)return false;state.coins-=item.price;state.inventory[id]=(state.inventory[id]||0)+1;save();return true;},notify:toast};
let game=null;

// Lightweight synthesized soundscape. Audio starts only after a user gesture.
const sounds=(()=>{
 let ctx=null,master=null,ambience=null,windGain=null,sirenOsc=null,enabled=false;
 function unlock(){if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=.42;master.connect(ctx.destination);}if(ctx.state==='suspended')ctx.resume();}
 function tone(freq,duration,type='sine',volume=.12,slide=0){if(!enabled||!ctx)return;const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),t+duration);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(master);o.start(t);o.stop(t+duration+.03);}
 function noise(duration,volume,filter=900){if(!enabled||!ctx)return;const n=Math.floor(ctx.sampleRate*duration),buffer=ctx.createBuffer(1,n,ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<n;i++)data[i]=(Math.random()*2-1)*(1-i/n);const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();src.buffer=buffer;f.type='lowpass';f.frequency.value=filter;g.gain.value=volume;src.connect(f);f.connect(g);g.connect(master);src.start();}
 function startAmbience(){if(!enabled||!ctx||ambience)return;ambience=ctx.createGain();ambience.gain.value=.14;ambience.connect(master);const o=ctx.createOscillator(),g=ctx.createGain(),lfo=ctx.createOscillator(),lg=ctx.createGain();o.type='sawtooth';o.frequency.value=54;g.gain.value=.12;lfo.frequency.value=.13;lg.gain.value=10;lfo.connect(lg);lg.connect(o.frequency);o.connect(g);g.connect(ambience);o.start();lfo.start();windGain=g; sirenOsc={o,lfo};}
 function stopAmbience(){if(ambience){ambience.gain.setTargetAtTime(0,ctx.currentTime,.25);setTimeout(()=>{try{ambience?.disconnect();sirenOsc?.o.stop();sirenOsc?.lfo.stop();}catch{}ambience=null;sirenOsc=null;},1000);}}
 return {unlock,set(value){enabled=value;if(!enabled)stopAmbience();else startAmbience();},get enabled(){return enabled;},startAmbience,stopAmbience,
 gun(id){if(!enabled)return;unlock();if(id==='shotgun'){noise(.22,.42,1600);tone(90,.18,'sawtooth',.2,-50);}else{noise(.1,.27,2400);tone(115,.08,'square',.12,-65);}},
 hit(){tone(180,.07,'triangle',.1,-110);},playerHit(){tone(95,.22,'sawtooth',.18,-55);},
 growl(){if(!enabled||Math.random()>.48)return;unlock();tone(70+Math.random()*32,.42,'sawtooth',.075,-35);},
 step(){if(!enabled)return;noise(.055,.055,380);},pager(){tone(880,.08,'square',.09);setTimeout(()=>tone(660,.1,'square',.08),115);}
 };
})();

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function makeCharacter(color,scale=1,variant='klimov'){
 const root=new THREE.Group();
 const mat=(c,rough=.82,metal=0)=>new THREE.MeshStandardMaterial({color:c,roughness:rough,metalness:metal});
 const cloth=mat(color), dark=mat(0x18212a), leather=mat(0x49382d), skin=mat(0xb98568), metal=mat(0x303b43,.38,.72);
 const part=(geo,m,x,y,z,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x*scale,y*scale,z*scale);o.rotation.set(rx,ry,rz);o.castShadow=true;root.add(o);return o;};
 part(new THREE.BoxGeometry(.78, .83,.43),cloth,0,.98,0);
 part(new THREE.BoxGeometry(.62,.23,.46),dark,0,1.48,0);
 part(new THREE.SphereGeometry(.25,16,12),skin,0,1.72,-.015);
 part(new THREE.BoxGeometry(.56,.13,.54),dark,0,1.91,0);
 part(new THREE.BoxGeometry(.6,.12,.48),leather,0,1.82,.02);
 for(const x of [-.43,.43]){
   part(new THREE.CapsuleGeometry(.13,.43,4,8),cloth,x,1.05,0,0,0,x*.55);
   part(new THREE.SphereGeometry(.14,10,8),skin,x*1.12,.78,-.04);
   part(new THREE.BoxGeometry(.25,.57,.28),dark,x*.78,.34,0);
   part(new THREE.BoxGeometry(.29,.16,.4),leather,x*.78,.09,-.055);
 }
 part(new THREE.BoxGeometry(.82,.13,.49),leather,0,.64,0);
 part(new THREE.BoxGeometry(.18,.22,.12),metal,0,.66,-.28);
 // Tactical chest rig, shoulder pads, radio and backpack.
 for(const x of [-.27,.27])part(new THREE.BoxGeometry(.22,.2,.48),dark,x,1.35,0);
 for(const x of [-.18,0,.18])part(new THREE.BoxGeometry(.13,.2,.08),leather,x,1.03,-.23);
 part(new THREE.BoxGeometry(.48,.64,.2),dark,0,1.1,.29);
 part(new THREE.BoxGeometry(.32,.23,.12),metal,.3,1.22,-.27);
 // Rifle with stock, receiver, barrel and magazine.
 part(new THREE.BoxGeometry(.13,.13,.46),leather,.36,1.13,-.25);
 part(new THREE.BoxGeometry(.12,.12,.82),metal,.36,1.18,-.72);
 part(new THREE.BoxGeometry(.1,.22,.19),dark,.36,1.0,-.52);
 part(new THREE.BoxGeometry(.08,.07,.22),metal,.36,1.25,-1.13);
 // Extra silhouette and face detail: helmet rim, goggles, respirator, radio aerial and field pouches.
 part(new THREE.BoxGeometry(.68,.09,.55),metal,0,1.91,0);
 const visor=mat(0x263e48,.18,.55);part(new THREE.BoxGeometry(.43,.105,.055),visor,0,1.73,-.235);
 const eyeGlow=new THREE.MeshStandardMaterial({color:0xb8d8c0,emissive:0x426b4c,emissiveIntensity:.55});
 for(const x of [-.105,.105])part(new THREE.SphereGeometry(.035,10,8),eyeGlow,x,1.74,-.275);
 part(new THREE.CylinderGeometry(.095,.11,.08,12),dark,0,1.53,-.25,Math.PI/2);
 part(new THREE.BoxGeometry(.22,.09,.08),metal,0,1.49,-.29);
 part(new THREE.BoxGeometry(.12,.32,.12),metal,-.36,1.36,-.03);
 part(new THREE.CylinderGeometry(.018,.018,.5,8),metal,-.36,1.75,.02);
 for(const x of [-.29,.29]){part(new THREE.BoxGeometry(.2,.22,.12),leather,x,.88,-.25);part(new THREE.BoxGeometry(.23,.18,.08),dark,x,.35,-.18);}
 part(new THREE.BoxGeometry(.5,.52,.18),dark,0,1.12,.39);
 part(new THREE.BoxGeometry(.58,.12,.2),leather,0,1.4,.36);
 part(new THREE.BoxGeometry(.15,.16,.12),metal,.16,1.28,-.29);
 // Distinct silhouettes: every recruit has their own recognizable kit, not just a palette swap.
 if(variant==='tretyak'){
  const scarf=mat(0x9b3e2e);part(new THREE.BoxGeometry(.48,.13,.5),scarf,0,1.52,-.03);
  part(new THREE.CylinderGeometry(.29,.27,.12,12),mat(0x344c39),0,1.99,0);
  part(new THREE.BoxGeometry(.24,.3,.22),mat(0x8c9a83),-.48,1.02,.08);
  part(new THREE.BoxGeometry(.22,.38,.2),mat(0x344c39),.48,.9,.08);
 }else if(variant==='shitikov'){
  const armor=mat(0x59615a,.58,.25);
  part(new THREE.BoxGeometry(.88,.34,.54),armor,0,1.35,-.015);
  for(const x of [-.48,.48])part(new THREE.BoxGeometry(.3,.3,.38),mat(0x3c4743),x,1.43,0);
  part(new THREE.BoxGeometry(.58,.58,.25),mat(0x343b37),0,1.1,.42);
  part(new THREE.CylinderGeometry(.31,.28,.18,10),mat(0x454d48),0,2.0,0);
 }else if(variant==='smolyakov'){
  const red=mat(0x9d342b),gold=mat(0xb49a58,.4,.55);
  part(new THREE.BoxGeometry(.9,.16,.56),red,0,1.53,0);
  part(new THREE.BoxGeometry(.26,.22,.5),gold,-.5,1.32,0);
  part(new THREE.BoxGeometry(.26,.22,.5),gold,.5,1.32,0);
  part(new THREE.CylinderGeometry(.3,.28,.14,12),red,0,2.0,0);
  part(new THREE.BoxGeometry(.18,.28,.18),gold,0,2.13,0);
 }
 else if(variant==='unknown'){const cloak=mat(0x171c20),red=mat(0x8c332f);part(new THREE.BoxGeometry(.92,.9,.52),cloak,0,1.0,0);part(new THREE.BoxGeometry(.7,.22,.52),red,0,1.46,0);part(new THREE.BoxGeometry(.62,.14,.56),mat(0x242b2e),0,1.94,0);part(new THREE.BoxGeometry(.46,.22,.18),mat(0x111719),0,1.66,-.25);part(new THREE.BoxGeometry(.28,.5,.18),cloak,0,.4,.06);}
 root.userData.fighterVariant=variant;
 root.scale.setScalar(scale);return root;
}
function startGame(){
 activeMission=missions.find(x=>x.id===selectedMissionId)||missions[0];
 const host=$('#game-root');host.innerHTML='';
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x121b23);scene.fog=new THREE.Fog(0x121b23,18,42);
 const camera=new THREE.OrthographicCamera(-12,12,12,-12,.1,100);camera.position.set(0,32,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);
 const mobileDevice=window.matchMedia('(pointer:coarse)').matches||window.matchMedia('(max-width:800px)').matches;const difficulty=difficultyLevels[selectedDifficulty]||difficultyLevels.normal;
 const renderer=new THREE.WebGLRenderer({antialias:!mobileDevice,alpha:false,powerPreference:mobileDevice?'low-power':'high-performance'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,mobileDevice?1.2:1.6));renderer.shadowMap.enabled=!mobileDevice;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;host.appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xb9d2dc,0x26301f,2));
 const sun=new THREE.DirectionalLight(0xffdfaa,2.1);sun.position.set(-7,13,5);sun.castShadow=!mobileDevice;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-16;sun.shadow.camera.right=16;sun.shadow.camera.top=16;sun.shadow.camera.bottom=-16;scene.add(sun);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(34,34),new THREE.MeshStandardMaterial({color:0x303a36,roughness:1}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 
 const grid=new THREE.GridHelper(34,34,0x63705e,0x48534c);grid.position.y=.012;scene.add(grid);
 // Abandoned quarantine-zone dressing: wrecks, concrete barriers, fencing and warning lamps.

// Groshanskie district landmarks: Gymnasium No. 1, the sports hall ("Gimka") and apartment blocks.
 function signTexture(lines){
  const cv=document.createElement('canvas');cv.width=768;cv.height=220;const x=cv.getContext('2d');
  x.fillStyle='#182127';x.fillRect(0,0,768,220);x.strokeStyle='#d8f36a';x.lineWidth=7;x.strokeRect(8,8,752,204);
  x.fillStyle='#d8f36a';x.font='bold 54px Arial';x.textAlign='center';lines.forEach((s,i)=>x.fillText(s,384,90+i*66));
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;return t;
 }
 function districtBuilding(x,z,w,d,h,label,sub,wall=0x77796e){
  const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
  const masonry=propMat(wall),roof=propMat(0x30363a),trim=propMat(0x343b3c),windowMat=new THREE.MeshStandardMaterial({color:0x9aafaa,emissive:0x243b3b,emissiveIntensity:.3,roughness:.3}),doorMat=propMat(0x292f30);
  box(g,w,h,d,masonry,0,h/2,0);
  box(g,w+.25,.22,d+.25,roof,0,h+.1,0);
  box(g,w*.72,.18,.3,trim,0,h+.23,-d/2-.08);
  const rows=Math.max(1,Math.floor((h-.8)/1.15)),cols=Math.max(2,Math.floor(w/1.35));
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   const wx=(col-(cols-1)/2)*(w/(cols+.25)),wy=1.05+row*1.12;
   box(g,.58,.68,.07,trim,wx,wy,-d/2-.055);
   box(g,.44,.53,.035,windowMat,wx,wy,-d/2-.1);
   box(g,.62,.055,.12,trim,wx,wy-.39,-d/2-.09);
  }
  box(g,1.05,1.85,.13,doorMat,0,.93,-d/2-.08);
  const plaque=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w*.82,7),.9),new THREE.MeshBasicMaterial({map:signTexture([label,sub]),side:THREE.DoubleSide}));
  plaque.position.set(0,h-.6,-d/2-.13);g.add(plaque);
  // Fire escape, drain pipes and rooftop ventilation make the buildings read as a lived-in district.
  box(g,.12,h*.8,.12,trim,-w/2+.24,h*.45,-d/2-.12);
  for(let k=0;k<3;k++)box(g,.2,.16,.18,roof,-w*.35+k*w*.35,h+.32,0);
  return g;
 }
 const propMat=(color,metalness=0,roughness=.9)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
 const asphalt=propMat(0x202728), rust=propMat(0x554039), steel=propMat(0x59636a,.65,.48), glass=propMat(0x172b32,.35,.22), hazard=propMat(0xb8a34e);
 if(activeMission.id==='school'){
  districtBuilding(-4.5,-16.1,15.8,4.0,3.4,'ГИМНАЗИЯ №1','ГИМКА · СПОРТИВНЫЙ ЗАЛ',0x777c70);
  districtBuilding(-16.4,1.5,4.0,8.5,5.1,'ДОМ № 7','ЖИЛОЙ КВАРТАЛ',0x77706a);
 }else if(activeMission.id==='yards'){
  districtBuilding(-15.5,-3.5,4.2,9.0,5.2,'ДОМ № 7','ПОДЪЕЗДЫ 1–4',0x77706a);
  districtBuilding(15.4,-3.2,4.4,9.0,4.8,'ДОМ № 9','ДВОР ГРОШАНСКИХ',0x6a7774);
  districtBuilding(-2.5,-16.0,9.5,3.8,3.0,'МАГАЗИН','ЗАКРЫТО',0x777c70);
 }else{
  districtBuilding(-15.7,-2.5,4.0,8.0,4.8,'КПП','ВЪЕЗД В РАЙОН',0x77706a);
  districtBuilding(15.5,-2.5,4.0,8.0,4.8,'АВТОБАЗА','ПОСЛЕДНЯЯ ОСТАНОВКА',0x6a7774);
 }
 // Cracked street, pedestrian crossing, bus stop and district entry sign.
 for(let i=0;i<5;i++){box(scene,1.2,.025,.18,propMat(0xb7b6a2),-1.6+i*.8,.035,9.1);box(scene,1.2,.025,.18,propMat(0xb7b6a2),-1.6+i*.8,.035,9.55);}
 const stop=new THREE.Group();stop.position.set(10,0,9);scene.add(stop);
 box(stop,2.6,.12,.8,steel,0,2.25,0);for(const x of [-1.15,1.15])box(stop,.1,2.25,.1,steel,x,1.1,0);
 box(stop,2.2,1.1,.07,glass,0,1.45,-.32);box(stop,1.2,.42,.09,trim,0,2.65,-.08);
 const stopTex=signTexture(['ОСТАНОВКА','ГРОШАНСКИЕ']);const stopSign=new THREE.Mesh(new THREE.PlaneGeometry(1.7,.48),new THREE.MeshBasicMaterial({map:stopTex}));stopSign.position.set(0,2.65,-.15);stop.add(stopSign);
 const districtSign=new THREE.Group();districtSign.position.set(-11,0,10.5);scene.add(districtSign);
 box(districtSign,2.7,.12,.14,steel,0,2.7,0);for(const x of [-1.15,1.15])box(districtSign,.1,2.7,.1,steel,x,1.3,0);
 const sign=new THREE.Mesh(new THREE.PlaneGeometry(2.5,.72),new THREE.MeshBasicMaterial({map:signTexture(['РАЙОН','ГРОШАНСКИЕ']),side:THREE.DoubleSide}));sign.position.set(0,2.72,-.09);districtSign.add(sign);


 function box(parent,w,h,d,material,x,y,z,rz=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.rotation.z=rz;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
 function wreck(x,z,rot=0){
   const car=new THREE.Group();car.position.set(x,0,z);car.rotation.y=rot;scene.add(car);
   box(car,2.7,.62,1.35,asphalt,0,.55,0);
   box(car,1.48,.65,1.18,rust,-.12,1.08,0,.04);
   box(car,1.12,.46,1.22,glass,-.12,1.12,0,.04);
   for(const wx of [-.88,.88])for(const wz of [-.73,.73]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.18,12),propMat(0x101416));wheel.rotation.z=Math.PI/2;wheel.position.set(wx,.34,wz);wheel.castShadow=true;car.add(wheel);}
   box(car,.18,.18,1.42,steel,-1.34,.54,0);
   const lamp=new THREE.PointLight(0xff6a43,.55,4);lamp.position.set(.9,1.2,0);car.add(lamp);
 }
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
   const lamp=new THREE.PointLight(0xc9d9b3,1.3,10);lamp.position.set(.28,4.45,0);pole.add(lamp);
 }
 for(let i=0;i<24;i++){
   const a=Math.random()*Math.PI*2,r=3+Math.random()*9,x=Math.cos(a)*r,z=Math.sin(a)*r;
   const stain=new THREE.Mesh(new THREE.CircleGeometry(.18+Math.random()*.32,12),new THREE.MeshBasicMaterial({color:0x421f20,transparent:true,opacity:.58,depthWrite:false}));
   stain.rotation.x=-Math.PI/2;stain.position.set(x,.025,z);stain.scale.set(1+Math.random()*1.8,.65+Math.random(),1);scene.add(stain);
   if(i%3===0){const debris=new THREE.Mesh(new THREE.DodecahedronGeometry(.18+Math.random()*.2,0),propMat(0x414746));debris.position.set(x+.45,.13,z-.35);debris.rotation.set(Math.random(),Math.random(),Math.random());debris.castShadow=true;scene.add(debris);}
 }

 const arena=new THREE.Mesh(new THREE.RingGeometry(13.9,14.12,64),new THREE.MeshBasicMaterial({color:0xc4e66a,side:THREE.DoubleSide}));arena.rotation.x=-Math.PI/2;arena.position.y=.025;scene.add(arena);
 for(let i=0;i<18;i++){const a=i/18*Math.PI*2,r=14.5;const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.35+Math.random()*.55,0),new THREE.MeshStandardMaterial({color:i%2?0x414941:0x53594a,roughness:1}));rock.position.set(Math.cos(a)*r,.25,Math.sin(a)*r);rock.scale.y=.7;rock.castShadow=true;scene.add(rock);}
 const flagPole=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,4,8),new THREE.MeshStandardMaterial({color:0x8c938b,metalness:.5}));flagPole.position.set(-7,2, -7);scene.add(flagPole);
 const flag=new THREE.Mesh(new THREE.PlaneGeometry(2.1,1.1),new THREE.MeshStandardMaterial({color:0x101318,side:THREE.DoubleSide}));flag.position.set(-6.1,3.3,-7);scene.add(flag);
 const flagText=document.createElement('canvas');flagText.width=512;flagText.height=256;const ctx=flagText.getContext('2d');ctx.fillStyle='#101318';ctx.fillRect(0,0,512,256);ctx.fillStyle='#d8f36a';ctx.font='bold 54px Arial';ctx.textAlign='center';ctx.fillText('ГРОШАНСКИЕ',256,145);const tex=new THREE.CanvasTexture(flagText);flag.material=new THREE.MeshStandardMaterial({map:tex,side:THREE.DoubleSide});
 // Character models face their local -Z axis. Keep the rifle, face and movement vector aligned.
 const soundButton=$('#sound-toggle');if(soundButton){soundButton.onclick=()=>{sounds.unlock();sounds.set(!sounds.enabled);soundButton.textContent=sounds.enabled?'♫ ЗВУК: ВКЛ':'♫ ЗВУК: ВЫКЛ';soundButton.setAttribute('aria-pressed',String(sounds.enabled));if(sounds.enabled)sounds.pager();};}window.addEventListener('groshanskie:pager',()=>sounds.pager());
 const selected=fighter();const playerColor=selected.id==='klimov'?0x245dba:selected.id==='smolyakov'?0xa94a27:selected.id==='shitikov'?0x59615a:0x267d91;const player=makeCharacter(playerColor,1,selected.id);scene.add(player);player.position.set(0,0,0);player.rotation.y=Math.PI;

 const zombies=[],bullets=[],effects=[],pickups=[];const keys={};let running=false,paused=false,finished=false,time=activeMission.duration,kills=0,bossSpawned=false,bossKilled=false,hp=selected.hp,spawnClock=0,lastShot=0,lastDash=0,raf=0,last=performance.now(),pointer=new THREE.Vector2(),aimPoint=new THREE.Vector3(0,0,-1),mouseDown=false,touchFire=false,pickupClock=8,damageFlash=0,combo=0,comboTimer=0;
 let armorCharges=state.inventory.armor||0,ammoBoost=state.inventory.ammo>0,abilityCooldown=0,crateClock=42;
 if(state.inventory.stim>0){hp=Math.min(selected.hp+25,hp+25);state.inventory.stim--;save();}
 if(ammoBoost){state.inventory.ammo--;save();}
 const touchUI=document.createElement('div');touchUI.className='touch-controls';touchUI.innerHTML='<button class="touch-pause" type="button" aria-label="Пауза">Ⅱ</button><div class="stick-zone"><div class="stick-base"><div class="stick-knob"></div></div></div><button class="touch-fire" type="button" aria-label="Стрелять">FIRE</button><button class="touch-dash" type="button" aria-label="Рывок">↯</button>';host.parentElement.appendChild(touchUI);
 let abilityButton=null;
 if(selected.rarity==='Легендарный'||selected.rarity==='Секретный'){abilityButton=document.createElement('button');abilityButton.type='button';abilityButton.className='touch-ability';abilityButton.textContent='E';abilityButton.setAttribute('aria-label','Особая способность');touchUI.appendChild(abilityButton);abilityButton.addEventListener('pointerdown',e=>{e.preventDefault();activateAbility();});}
 const pauseButton=touchUI.querySelector('.touch-pause'),stick=touchUI.querySelector('.stick-zone'),base=touchUI.querySelector('.stick-base'),knob=touchUI.querySelector('.stick-knob'),fireButton=touchUI.querySelector('.touch-fire'),dashButton=touchUI.querySelector('.touch-dash');
 pauseButton.addEventListener('click',()=>{if(!running||finished)return;paused=!paused;overlay(paused?'Пауза':'Ночь продолжается',paused?'Передохни. Нажми продолжить, когда будешь готов.':'Не дай им подойти слишком близко.',paused?'PAUSED':'SURVIVE',paused?'Продолжить':'Пауза');});
 let stickId=null,stickVector={x:0,y:0};
 function moveStick(e){const rect=base.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2,dx=e.clientX-cx,dy=e.clientY-cy,max=rect.width*.34,len=Math.hypot(dx,dy)||1,k=Math.min(1,max/len);stickVector={x:dx/len*k,y:dy/len*k};knob.style.transform='translate('+stickVector.x*max+'px,'+stickVector.y*max+'px)';}
 stick.addEventListener('pointerdown',e=>{e.preventDefault();stickId=e.pointerId;stick.setPointerCapture(stickId);moveStick(e);});
 stick.addEventListener('pointermove',e=>{if(e.pointerId===stickId)moveStick(e);});
 const releaseStick=e=>{if(e.pointerId!==stickId)return;stickId=null;stickVector={x:0,y:0};knob.style.transform='translate(0,0)';};
 stick.addEventListener('pointerup',releaseStick);stick.addEventListener('pointercancel',releaseStick);
 fireButton.addEventListener('pointerdown',e=>{e.preventDefault();touchFire=true;fireButton.classList.add('pressed');try{fireButton.setPointerCapture(e.pointerId);}catch{}});
 const releaseFire=()=>{touchFire=false;fireButton.classList.remove('pressed');};window.addEventListener('pointerup',releaseFire);window.addEventListener('pointercancel',releaseFire);
 dashButton.addEventListener('pointerdown',e=>{e.preventDefault();keys.ShiftLeft=true;setTimeout(()=>keys.ShiftLeft=false,220);});
 const raycaster=new THREE.Raycaster(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
 function resize(){const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight),aspect=w/h,viewHeight=25;camera.left=-viewHeight*aspect/2;camera.right=viewHeight*aspect/2;camera.top=viewHeight/2;camera.bottom=-viewHeight/2;camera.position.set(player.position.x,32,player.position.z);camera.up.set(0,0,-1);camera.lookAt(player.position.x,0,player.position.z);camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
 resize();const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;ro?.observe(host);window.addEventListener('resize',resize,{passive:true});window.visualViewport?.addEventListener('resize',resize,{passive:true});
 function spawnZombie(){
 if(zombies.length>=(mobileDevice?difficulty.cap:Math.round(difficulty.cap*1.85)))return;
 sounds.growl();
 const a=Math.random()*Math.PI*2,r=13+Math.random()*1.4,z=new THREE.Group();
 const roll=Math.random();const isBoss=activeMission.boss&&!bossSpawned&&time<activeMission.duration-18;const kind=isBoss?'boss':roll<.15?'brute':roll<.39?'runner':'walker';if(isBoss)bossSpawned=true;
 const skin=kind==='boss'?0x4b292d:kind==='brute'?0x53634b:kind==='runner'?0x8a9870:0x71866a;
 const flesh=new THREE.MeshStandardMaterial({color:skin,roughness:1});
 const rotten=new THREE.MeshStandardMaterial({color:0x3c5140,roughness:1});
 const torn=new THREE.MeshStandardMaterial({color:0x4a3530,roughness:1});
 const add=(geo,m,x,y,zz,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,zz);o.rotation.set(rx,ry,rz);o.castShadow=true;z.add(o);return o;};
 const scale=kind==='boss'?2.15:kind==='brute'?1.3:kind==='runner'?.82:1;
 add(new THREE.BoxGeometry(.72*scale,1.0*scale,.46*scale),rotten,0,.92*scale,0,.12,0,.08);
 add(new THREE.SphereGeometry(.27*scale,12,10),flesh,0,1.63*scale,-.03);
 // Distinct decomposed face, glowing eyes and jaw.
 add(new THREE.BoxGeometry(.34*scale,.11*scale,.16*scale),torn,0,1.48*scale,-.22*scale);
 for(const x of [-.105,.105]){const eye=add(new THREE.SphereGeometry(.045*scale,8,6),new THREE.MeshBasicMaterial({color:0xd9e8a0}),x,1.66*scale,-.26*scale);eye.userData.glow=true;}
 add(new THREE.BoxGeometry(.25*scale,.07*scale,.08*scale),darken(torn),0,1.37*scale,-.2*scale);
 for(const x of [-.43,.43]){
   add(new THREE.CapsuleGeometry(.12*scale,.52*scale,3,7),flesh,x,.99*scale,0,0,0,x*.8);
   add(new THREE.SphereGeometry(.12*scale,8,6),torn,x*1.15,.69*scale,-.03);
   add(new THREE.BoxGeometry(.2*scale,.58*scale,.2*scale),rotten,x*.22,.31*scale,0);
 }
 // Ragged shirt panels and exposed ribs.
 add(new THREE.BoxGeometry(.42*scale,.52*scale,.035),torn,.12*scale,1.0*scale,-.245*scale,.12,0,.12);
 for(let k=0;k<3;k++)add(new THREE.BoxGeometry(.32*scale,.035*scale,.025),flesh,-.12*scale,(.91+k*.12)*scale,-.27*scale);
 if(kind==='brute')add(new THREE.BoxGeometry(.9, .25,.55),torn,0,1.38,0);
 if(kind==='boss'){add(new THREE.BoxGeometry(1.05,.34,.68),new THREE.MeshStandardMaterial({color:0x25282b,metalness:.45,roughness:.5}),0,1.4,0);for(const sx of [-.58,.58])add(new THREE.ConeGeometry(.18,.62,6),torn,sx,1.92,-.02,0,0,sx>0?-.3:.3);add(new THREE.BoxGeometry(.55,.12,.12),new THREE.MeshBasicMaterial({color:0xff4a3d}),0,1.68,-.31);}
 z.scale.setScalar(1);z.position.set(Math.cos(a)*r,0,Math.sin(a)*r);
 z.userData={kind,hp:((kind==='boss'?900:kind==='brute'?125:kind==='runner'?30:52)*difficulty.hp)+Math.floor((activeMission.duration-time)/24)*8,speed:((kind==='boss'?.82:kind==='brute'?.68:kind==='runner'?2.25:1.22)*difficulty.speed)+Math.random()*.3+(activeMission.duration-time)*.004,hit:0,phase:Math.random()*6,parts:z.children};
 scene.add(z);zombies.push(z);
}
function darken(material){return material;}
 function shoot(){const now=performance.now();if(now-lastShot<weapon().rate)return;lastShot=now;sounds.gun(weapon().id);const dir=new THREE.Vector3().subVectors(aimPoint,player.position);dir.y=0;dir.normalize();player.rotation.y=Math.atan2(-dir.x,-dir.z);const count=weapon().pellets||1;for(let i=0;i<count;i++){const d=dir.clone();d.applyAxisAngle(new THREE.Vector3(0,1,0),(Math.random()-.5)*weapon().spread);const mesh=new THREE.Mesh(new THREE.SphereGeometry(.075,8,6),new THREE.MeshBasicMaterial({color:0xd8f36a}));mesh.position.set(player.position.x,1.12,player.position.z);scene.add(mesh);bullets.push({mesh,dir:d,life:1.1,damage:weapon().damage*(ammoBoost?1.25:1)});}}
 function burst(pos){const ring=new THREE.Mesh(new THREE.RingGeometry(.2,.35,32),new THREE.MeshBasicMaterial({color:0xd8f36a,transparent:true,opacity:.8,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.copy(pos);ring.position.y=.08;scene.add(ring);effects.push({mesh:ring,life:.45,max:.45});}
 function activateAbility(){
  if(!running||paused||finished||abilityCooldown>0||!(selected.rarity==='Легендарный'||selected.rarity==='Секретный'))return;
  abilityCooldown=18;const radius=7;
  for(let i=zombies.length-1;i>=0;i--){const z=zombies[i],distance=player.position.distanceTo(z.position);if(distance<=radius){z.userData.hp-=z.userData.kind==='boss'?260:180;const push=z.position.clone().sub(player.position).normalize();z.position.addScaledVector(push,2.4);burst(z.position);if(z.userData.hp<=0){if(z.userData.kind==='boss')bossKilled=true;scene.remove(z);zombies.splice(i,1);kills++;}}}
  sounds.hit();toast('ОСОБАЯ СПОСОБНОСТЬ: УДАРНАЯ ВОЛНА');
 }
 function updateHud(){$('#timer').textContent=String(Math.floor(Math.max(0,time)/60)).padStart(2,'0')+':'+String(Math.ceil(Math.max(0,time)%60)).padStart(2,'0');$('#health-fill').style.width=clamp(hp/selected.hp*100,0,100)+'%';$('#health-label').textContent=Math.max(0,Math.ceil(hp))+' HP';$('#kill-count').textContent='УБИЙСТВА: '+kills+(combo>1?' · COMBO ×'+combo:'');$('#wave-label').textContent=activeMission.title.toUpperCase();}
 function overlay(title,desc,eyebrow,button){$('#overlay-title').textContent=title;$('#overlay-text').textContent=desc;$('#overlay-eyebrow').textContent=eyebrow;$('#overlay-action').textContent=button;$('#game-overlay').classList.remove('hidden');}
 function endGame(title,desc,win){if(finished)return;finished=true;running=false;mouseDown=false;sounds.stopAmbience();window.dispatchEvent(new CustomEvent('groshanskie:round-end'));if(win){state.wins++;state.stars+=5;const reward=activeMission.reward+kills*2;state.coins+=reward;if(!state.completedMissions.includes(activeMission.id))state.completedMissions.push(activeMission.id);const next=missions[missions.findIndex(x=>x.id===activeMission.id)+1];if(next&&!state.unlockedMissions.includes(next.id))state.unlockedMissions.push(next.id);toast('Задание выполнено! +5 звёзд и '+reward+' монет.');}else{toast('Бой окончен. Убийств: '+kills);}state.kills+=kills;save();renderHeader();renderMissions();overlay(title,desc,win?'MISSION COMPLETE':'MISSION FAILED','Ещё раз');}
 function spawnCrate(){
  const g=new THREE.Group(),wood=propMat(0x76513a),iron=propMat(0x343b3c,.55,.45),mark=propMat(0xd8f36a);
  box(g,.95,.62,.78,wood,0,.36,0);box(g,1,.12,.82,iron,0,.68,0);box(g,.12,.7,.84,iron,-.38,.36,0);box(g,.12,.7,.84,iron,.38,.36,0);
  box(g,.22,.22,.05,mark,0,.39,-.43);g.position.set((Math.random()-.5)*16,0,(Math.random()-.5)*16);scene.add(g);pickups.push({mesh:g,life:24,phase:Math.random()*6,type:'crate'});
 }
 function spawnMedkit(){const g=new THREE.Group();const box=new THREE.Mesh(new THREE.BoxGeometry(.62,.28,.62),new THREE.MeshStandardMaterial({color:0x315c3c,emissive:0x163b20,emissiveIntensity:.7}));box.position.y=.2;g.add(box);const crossMat=new THREE.MeshBasicMaterial({color:0xd8f36a});const a=new THREE.Mesh(new THREE.BoxGeometry(.12,.035,.42),crossMat),b=new THREE.Mesh(new THREE.BoxGeometry(.42,.035,.12),crossMat);a.position.y=.36;b.position.y=.36;g.add(a,b);g.position.set((Math.random()-.5)*18,0,(Math.random()-.5)*18);scene.add(g);pickups.push({mesh:g,life:12,phase:Math.random()*6});}
 function update(dt){if(!running||paused||finished)return;abilityCooldown=Math.max(0,abilityCooldown-dt);if(abilityButton)abilityButton.textContent=abilityCooldown>0?Math.ceil(abilityCooldown)+'с':'E';time-=dt;damageFlash=Math.max(0,damageFlash-dt);comboTimer=Math.max(0,comboTimer-dt);if(comboTimer===0)combo=0;if(time<=0){time=0;updateHud();const objectiveDone=activeMission.boss?bossKilled:kills>=activeMission.kills;if(objectiveDone)endGame('Рассвет. Вы справились.','Задание выполнено: '+activeMission.title+'. Район пока держится.',true);else endGame('Задание провалено.','Не выполнена цель: '+activeMission.objective,false);return;}crateClock-=dt;if(crateClock<=0){spawnCrate();crateClock=48+Math.random()*18;}spawnClock-=dt;if(spawnClock<=0){spawnZombie();spawnClock=Math.max(.36,(1.55-time*.013)*difficulty.spawn);}pickupClock-=dt;if(pickupClock<=0){spawnMedkit();pickupClock=13+Math.random()*5;}
 const move=new THREE.Vector3((keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+stickVector.x,0,(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0)+stickVector.y);if(move.lengthSq()>0){move.normalize();const speed=selected.speed*(keys.ShiftLeft&&performance.now()-lastDash>1100?1.8:1);if(keys.ShiftLeft&&performance.now()-lastDash>1100)lastDash=performance.now();player.position.addScaledVector(move,speed*dt);player.rotation.y=Math.atan2(-move.x,-move.z);}player.position.x=clamp(player.position.x,-12.5,12.5);player.position.z=clamp(player.position.z,-12.5,12.5);
 if(mouseDown||keys.Space||touchFire){if(touchFire&&zombies.length){let nearest=zombies[0],best=Infinity;for(const z of zombies){const d=player.position.distanceToSquared(z.position);if(d<best){best=d;nearest=z;}}aimPoint.set(nearest.position.x,0,nearest.position.z);}shoot();}
 for(let i=zombies.length-1;i>=0;i--){const z=zombies[i],v=new THREE.Vector3(player.position.x-z.position.x,0,player.position.z-z.position.z),dist=v.length();z.userData.phase+=dt*7;z.rotation.z=Math.sin(z.userData.phase)*.045;if(dist>1.15){v.normalize();z.position.addScaledVector(v,z.userData.speed*dt);z.rotation.y=Math.atan2(-v.x,-v.z);z.position.y=Math.abs(Math.sin(z.userData.phase))*.035;}else{z.userData.hit-=dt;if(z.userData.hit<=0){const damage=(z.userData.kind==='boss'?28:z.userData.kind==='brute'?19:z.userData.kind==='runner'?7:10)*difficulty.damage;hp-=armorCharges>0?damage*.72:damage;if(armorCharges>0)armorCharges--;damageFlash=.22;sounds.playerHit();z.userData.hit=z.userData.kind==='brute'?1.05:.82;const push=new THREE.Vector3(player.position.x-z.position.x,0,player.position.z-z.position.z).normalize();player.position.addScaledVector(push,.32);if(hp<=0){hp=0;updateHud();endGame('Тебя окружили.','Орда оказалась сильнее. Попробуй другую тактику.');return;}}}}
 for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];b.life-=dt;b.mesh.position.addScaledVector(b.dir,17*dt);let hit=false;for(let j=zombies.length-1;j>=0;j--){const z=zombies[j];if(b.mesh.position.distanceTo(new THREE.Vector3(z.position.x,z.position.y+1,z.position.z))<.65){z.userData.hp-=b.damage;burst(z.position);sounds.hit();if(z.userData.hp<=0){if(z.userData.kind==='boss')bossKilled=true;scene.remove(z);zombies.splice(j,1);kills++;combo++;comboTimer=2.4;}hit=true;break;}}if(hit||b.life<=0||Math.abs(b.mesh.position.x)>17||Math.abs(b.mesh.position.z)>17){scene.remove(b.mesh);bullets.splice(i,1);}}
 for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];p.life-=dt;p.phase+=dt*3;p.mesh.position.y=.12+Math.sin(p.phase)*.12;p.mesh.rotation.y+=dt*.8;if(player.position.distanceTo(p.mesh.position)<1.35){if(p.type==='crate'){
 state.crates=(state.crates||0)+1;const roll=Math.random();
 if(roll<.34){state.coins+=260;toast('Ящик: +260 монет');}
 else if(roll<.67){const choices=weapons.filter(w=>!state.ownedWeapons.includes(w.id));if(choices.length){const prize=choices[Math.floor(Math.random()*choices.length)];state.ownedWeapons.push(prize.id);state.weapon=prize.id;toast('Ящик: новое оружие — '+prize.name);}else{state.coins+=420;toast('Ящик: +420 монет');}}
 else{const secret=fighters.find(f=>f.rarity==='Секретный'&&!state.ownedFighters.includes(f.id));const choices=fighters.filter(f=>!state.ownedFighters.includes(f.id)&&f.rarity!=='Секретный');if(secret&&Math.random()<.12){state.ownedFighters.push(secret.id);toast('СЕКРЕТНЫЙ ЯЩИК: найден боец '+secret.name);}else if(choices.length){const prize=choices[Math.floor(Math.random()*choices.length)];state.ownedFighters.push(prize.id);toast('Ящик: новый боец — '+prize.name);}else{state.coins+=420;toast('Ящик: +420 монет');}}
 save();renderCatalog();
 }else{hp=Math.min(selected.hp+25,hp+28);toast('Аптечка: +28 HP');}scene.remove(p.mesh);pickups.splice(i,1);continue;}if(p.life<=0){scene.remove(p.mesh);pickups.splice(i,1);}}for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;e.mesh.scale.setScalar(1+(1-e.life/e.max)*3);e.mesh.material.opacity=Math.max(0,e.life/e.max);if(e.life<=0){scene.remove(e.mesh);effects.splice(i,1);}}
 camera.position.x+=(player.position.x-camera.position.x)*Math.min(1,dt*7);camera.position.z+=(player.position.z-camera.position.z)*Math.min(1,dt*7);camera.lookAt(player.position.x,0,player.position.z);renderer.domElement.style.filter=damageFlash>0?'brightness(1.2) sepia(.35)':'none';updateHud();}
 let stepClock=0;function frame(now){raf=requestAnimationFrame(frame);try{const dt=Math.min((now-last)/1000,.04);last=now;update(dt);if(running&&!paused){stepClock-=dt;if(stepClock<=0&&Math.hypot((keys.KeyW||keys.KeyS||keys.KeyA||keys.KeyD?1:0)+stickVector.x,(keys.KeyW||keys.KeyS||keys.KeyA||keys.KeyD?1:0)+stickVector.y)>.2){sounds.step();stepClock=.34;}}renderer.render(scene,camera);}catch(error){cancelAnimationFrame(raf);running=false;paused=true;showStartupError(error);}}
 function onPointer(e){const rect=renderer.domElement.getBoundingClientRect();pointer.x=(e.clientX-rect.left)/rect.width*2-1;pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(pointer,camera);const p=new THREE.Vector3();if(raycaster.ray.intersectPlane(ground,p))aimPoint.copy(p);}
 function keydown(e){keys[e.code]=true;if(e.code==='KeyE')activateAbility();if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&running){paused=!paused;overlay(paused?'Пауза':'Ночь продолжается',paused?'Передохни. Нажми продолжить, когда будешь готов.':'Не дай им подойти слишком близко.',paused?'PAUSED':'SURVIVE',paused?'Продолжить':'Пауза');}}
 function keyup(e){keys[e.code]=false;}
 const onDown=e=>{if(e.button===0){mouseDown=true;onPointer(e);}};const onUp=()=>mouseDown=false;
 renderer.domElement.addEventListener('pointermove',onPointer);renderer.domElement.addEventListener('pointerdown',onDown);window.addEventListener('pointerup',onUp);window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);
 const cleanup=()=>{sounds.stopAmbience();cancelAnimationFrame(raf);ro?.disconnect();window.removeEventListener('resize',resize);window.visualViewport?.removeEventListener('resize',resize);renderer.domElement.removeEventListener('pointermove',onPointer);renderer.domElement.removeEventListener('pointerdown',onDown);window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('pointerup',onUp);window.removeEventListener('pointerup',releaseFire);window.removeEventListener('pointercancel',releaseFire);touchUI.remove();scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){for(const m of (Array.isArray(o.material)?o.material:[o.material])){if(m.map)m.map.dispose();m.dispose();}}});renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();};
 game={cleanup,scene,renderer,player};
 $('#overlay-action').onclick=()=>{sounds.unlock();if(finished){cleanup();game=null;startGame();return;}if(paused){paused=false;$('#game-overlay').classList.add('hidden');return;}$('#game-overlay').classList.add('hidden');running=true;last=performance.now();sounds.startAmbience();window.dispatchEvent(new CustomEvent('groshanskie:round-start'));};
 running=true;
 $('#game-overlay').classList.add('hidden');
 window.dispatchEvent(new CustomEvent('groshanskie:round-start'));
 updateHud();frame(performance.now());
}

// Load Three.js at runtime with CDN fallback. A failed CDN must never leave a silent blank page.
async function bootGame(){
 const root=$('#game-root');
 root.innerHTML='<div class="boot-screen"><span class="boot-mark">G</span><strong>ЗАГРУЗКА ГРОШАНСКИХ</strong><span>Поднимаем 3D-сцену…</span></div>';
 const sources=[
  'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
  'https://unpkg.com/three@0.170.0/build/three.module.js',
  'https://esm.sh/three@0.170.0?bundle'
 ];
 let lastError=null;
 for(const source of sources){
  try{
   const loaded=await Promise.race([
    import(source),
    new Promise((_,reject)=>setTimeout(()=>reject(new Error('Тайм-аут загрузки '+source)),12000))
   ]);
   if(!loaded?.WebGLRenderer||!loaded?.Scene)throw new Error('Загружен неполный модуль Three.js: '+source);
   THREE=loaded;
   const requested=pendingGameStart;
   pendingGameStart=false;
   showView(requested?'game':'home');
   return;
  }catch(error){lastError=error;console.warn('[Groshanskie] Three.js source failed:',source,error);}
 }
 showView('game');
 root.innerHTML='<div class="boot-error"><span class="boot-mark">!</span><strong>НЕ УДАЛОСЬ ЗАГРУЗИТЬ 3D-ДВИЖОК</strong><p>Не удалось получить Three.js с доступных источников. Проверь подключение к интернету или попробуй позже.</p><small></small><button type="button" id="retry-game">ПОВТОРИТЬ ЗАГРУЗКУ</button></div>';
 root.querySelector('small').textContent=String(lastError?.stack||lastError?.message||lastError||'Unknown loading error');
 root.querySelector('#retry-game').addEventListener('click',()=>location.reload());
 console.error('[Groshanskie] Three.js loading failed:',lastError);
}
bootGame();
