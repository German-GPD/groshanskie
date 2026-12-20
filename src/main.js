import * as THREE from 'three';

const $ = (s) => document.querySelector(s);
const STORAGE = 'groshanskie_survival_save_v2';
const weapons = [
  {id:'ak',name:'Автомат',rarity:'Обычный',price:0,damage:26,rate:190,spread:.035,mark:'AK'},
  {id:'smg',name:'Пистолет-пулемёт',rarity:'Редкий',price:1400,damage:15,rate:90,spread:.09,mark:'SMG'},
  {id:'shotgun',name:'Дробовик «Заря»',rarity:'Эпик',price:3800,damage:19,rate:520,spread:.22,pellets:5,mark:'12G'},
  {id:'rifle',name:'Снайперский карабин',rarity:'Легендарный',price:8500,damage:88,rate:650,spread:.006,mark:'SR'}
];
const fighters = [
  {id:'klimov',name:'Климов',rarity:'Обычный',price:0,desc:'Стартовый боец. Надёжный и без лишних разговоров.',mark:'K',hp:100,speed:5.7},
  {id:'tretyak',name:'Третьяк младший',rarity:'Редкий',price:2200,desc:'Лёгкий боец с повышенной скоростью передвижения.',mark:'T',hp:90,speed:7},
  {id:'shitikov',name:'Шитиков',rarity:'Эпик',price:4800,desc:'Крепкий боец с дополнительным запасом здоровья.',mark:'Ш',hp:135,speed:5.2},
  {id:'smolyakov',name:'Смоляков',rarity:'Легендарный',price:11500,desc:'Ударная волна отбрасывает ближайших противников.',mark:'С',hp:110,speed:5.8}
];
const defaults = {nickname:'Боец Грошанских',coins:200,stars:0,wins:0,kills:0,ownedWeapons:['ak'],weapon:'ak',ownedFighters:['klimov'],fighter:'klimov'};
let state;
try { state={...defaults,...JSON.parse(localStorage.getItem(STORAGE)||'{}')}; } catch { state={...defaults}; }
const save=()=>{try{localStorage.setItem(STORAGE,JSON.stringify(state));}catch{};renderHeader();};
const weapon=()=>weapons.find(x=>x.id===state.weapon)||weapons[0];
const fighter=()=>fighters.find(x=>x.id===state.fighter)||fighters[0];
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2300);}
function showView(name){document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id==='view-'+name));document.querySelectorAll('.nav-btn').forEach(x=>x.classList.toggle('active',x.dataset.view===name));if(name==='game'&&!game)startGame();}
function renderHeader(){$('#coins').textContent=state.coins.toLocaleString('ru-RU');$('#stars').textContent=state.stars;$('#player-name').textContent=state.nickname;$('#home-fighter').textContent=fighter().name+' · '+fighter().rarity;$('#home-weapon').textContent=weapon().name+' · '+weapon().rarity;$('#home-progress').textContent=state.stars%5+' / 5 звёзд до награды';$('#home-progress-bar').style.width=(state.stars%5*20)+'%';$('#record-wins').textContent=state.wins;$('#record-kills').textContent=state.kills;$('#record-stars').textContent=state.stars;$('#record-coins').textContent=state.coins.toLocaleString('ru-RU');$('#record-name').textContent=state.nickname;$('#nickname').value=state.nickname;}
function renderCatalog(){
  $('#weapon-list').innerHTML=weapons.map(w=>{const owned=state.ownedWeapons.includes(w.id),active=state.weapon===w.id;return '<article class="catalog-card"><div class="item-mark">'+w.mark+'</div><h3>'+w.name+'</h3><p>'+w.rarity+' · Урон '+w.damage+' · '+(w.pellets||1)+' снаряд(а)</p><div class="item-foot"><span class="price">'+(owned?'В СОБСТВЕННОСТИ':w.price.toLocaleString('ru-RU')+' ◈')+'</span><button class="small-btn '+(active?'equipped':'')+'" data-weapon="'+w.id+'">'+(active?'Выбрано':owned?'Экипировать':'Купить')+'</button></div></article>';}).join('');
  $('#fighter-list').innerHTML=fighters.map(f=>{const owned=state.ownedFighters.includes(f.id),active=state.fighter===f.id;return '<article class="catalog-card"><div class="item-mark">'+f.mark+'</div><h3>'+f.name+'</h3><p>'+f.rarity+' · '+f.hp+' HP · '+f.speed+' SPD<br>'+f.desc+'</p><div class="item-foot"><span class="price">'+(owned?'В СОБСТВЕННОСТИ':f.price.toLocaleString('ru-RU')+' ◈')+'</span><button class="small-btn '+(active?'equipped':'')+'" data-fighter="'+f.id+'">'+(active?'Выбран':owned?'Выбрать':'Купить')+'</button></div></article>';}).join('');
}
document.addEventListener('click',e=>{
 const nav=e.target.closest('[data-view]');if(nav)showView(nav.dataset.view);
 const jump=e.target.closest('[data-jump]');if(jump)showView(jump.dataset.jump);
 const w=e.target.closest('[data-weapon]');if(w){const item=weapons.find(x=>x.id===w.dataset.weapon);if(state.ownedWeapons.includes(item.id)){state.weapon=item.id;}else if(state.coins>=item.price){state.coins-=item.price;state.ownedWeapons.push(item.id);state.weapon=item.id;toast('Оружие приобретено.');}else toast('Не хватает монет.');save();renderCatalog();}
 const f=e.target.closest('[data-fighter]');if(f){const item=fighters.find(x=>x.id===f.dataset.fighter);if(state.ownedFighters.includes(item.id)){state.fighter=item.id;}else if(state.coins>=item.price){state.coins-=item.price;state.ownedFighters.push(item.id);state.fighter=item.id;toast('Боец присоединился.');}else toast('Не хватает монет.');save();renderCatalog();}
});
$('#start-game').addEventListener('click',()=>showView('game'));
$('#open-armory').addEventListener('click',()=>showView('armory'));
$('#save-name').addEventListener('click',()=>{state.nickname=$('#nickname').value.trim().slice(0,20)||'Боец Грошанских';save();toast('Позывной обновлён.');});
$('#reset-save').addEventListener('click',()=>{if(confirm('Удалить весь локальный прогресс?')){localStorage.removeItem(STORAGE);state={...defaults};save();renderCatalog();toast('Сохранение сброшено.');}});
$('#leave-game').addEventListener('click',()=>{if(game){if(!finished)endGame('Вы покинули территорию.','Раунд завершён',false);game.cleanup();game=null;}showView('home');});
renderHeader();renderCatalog();

let game=null;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function makeCharacter(color,scale=1){
 const root=new THREE.Group();
 const torso=new THREE.Mesh(new THREE.BoxGeometry(.72*scale,1.05*scale,.42*scale),new THREE.MeshStandardMaterial({color,roughness:.85}));
 torso.position.y=.95*scale;torso.castShadow=true;root.add(torso);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.27*scale,16,12),new THREE.MeshStandardMaterial({color:0xc99d79,roughness:.9}));head.position.y=1.68*scale;head.castShadow=true;root.add(head);
 const legsMat=new THREE.MeshStandardMaterial({color:0x202832,roughness:1});
 for(const x of [-.2,.2]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.22*scale,.65*scale,.25*scale),legsMat);leg.position.set(x,.34*scale,0);leg.castShadow=true;root.add(leg);}
 const gun=new THREE.Mesh(new THREE.BoxGeometry(.12*scale,.13*scale,.75*scale),new THREE.MeshStandardMaterial({color:0x343b42,metalness:.65,roughness:.4}));gun.position.set(.35*scale,1.05*scale,-.45*scale);gun.rotation.x=.12;gun.castShadow=true;root.add(gun);
 return root;
}
function startGame(){
 const host=$('#game-root');host.innerHTML='';
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x121b23);scene.fog=new THREE.Fog(0x121b23,18,42);
 const camera=new THREE.PerspectiveCamera(48,1,.1,100);camera.position.set(0,16,15);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;host.appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xb9d2dc,0x26301f,2));
 const sun=new THREE.DirectionalLight(0xffdfaa,2.1);sun.position.set(-7,13,5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-16;sun.shadow.camera.right=16;sun.shadow.camera.top=16;sun.shadow.camera.bottom=-16;scene.add(sun);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(34,34),new THREE.MeshStandardMaterial({color:0x303a36,roughness:1}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 const grid=new THREE.GridHelper(34,34,0x63705e,0x48534c);grid.position.y=.012;scene.add(grid);
 const arena=new THREE.Mesh(new THREE.RingGeometry(13.9,14.12,64),new THREE.MeshBasicMaterial({color:0xc4e66a,side:THREE.DoubleSide}));arena.rotation.x=-Math.PI/2;arena.position.y=.025;scene.add(arena);
 for(let i=0;i<18;i++){const a=i/18*Math.PI*2,r=14.5;const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.35+Math.random()*.55,0),new THREE.MeshStandardMaterial({color:i%2?0x414941:0x53594a,roughness:1}));rock.position.set(Math.cos(a)*r,.25,Math.sin(a)*r);rock.scale.y=.7;rock.castShadow=true;scene.add(rock);}
 const flagPole=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,4,8),new THREE.MeshStandardMaterial({color:0x8c938b,metalness:.5}));flagPole.position.set(-7,2, -7);scene.add(flagPole);
 const flag=new THREE.Mesh(new THREE.PlaneGeometry(2.1,1.1),new THREE.MeshStandardMaterial({color:0x101318,side:THREE.DoubleSide}));flag.position.set(-6.1,3.3,-7);scene.add(flag);
 const flagText=document.createElement('canvas');flagText.width=512;flagText.height=256;const ctx=flagText.getContext('2d');ctx.fillStyle='#101318';ctx.fillRect(0,0,512,256);ctx.fillStyle='#d8f36a';ctx.font='bold 54px Arial';ctx.textAlign='center';ctx.fillText('ГРОШАНСКИЕ',256,145);const tex=new THREE.CanvasTexture(flagText);flag.material=new THREE.MeshStandardMaterial({map:tex,side:THREE.DoubleSide});
 const selected=fighter();const player=makeCharacter(selected.id==='klimov'?0x245dba:selected.id==='smolyakov'?0xa94a27:0x267d91);scene.add(player);player.position.set(0,0,0);
 const zombies=[],bullets=[],effects=[];const keys={};let running=false,paused=false,finished=false,time=59,kills=0,hp=selected.hp,spawnClock=0,lastShot=0,lastDash=0,raf=0,last=performance.now(),pointer=new THREE.Vector2(),aimPoint=new THREE.Vector3(0,0,-1),mouseDown=false;
 const raycaster=new THREE.Raycaster(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
 function resize(){const w=host.clientWidth,h=host.clientHeight;camera.aspect=w/Math.max(h,1);camera.position.set(0,16,15);camera.lookAt(0,0,0);camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
 resize();const ro=new ResizeObserver(resize);ro.observe(host);
 function spawnZombie(){if(zombies.length>=22)return;const a=Math.random()*Math.PI*2,r=12+Math.random()*1.5;const z=new THREE.Group();const body=new THREE.Mesh(new THREE.BoxGeometry(.72,1.05,.48),new THREE.MeshStandardMaterial({color:0x70856b,roughness:1}));body.position.y=.85;body.castShadow=true;z.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.28,12,10),new THREE.MeshStandardMaterial({color:0x9aaa7b,roughness:1}));head.position.y=1.55;head.castShadow=true;z.add(head);for(const x of [-.2,.2]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.2,.55,.2),new THREE.MeshStandardMaterial({color:0x313a32}));leg.position.set(x,.28,0);z.add(leg);}z.position.set(Math.cos(a)*r,0,Math.sin(a)*r);z.userData={hp:40+Math.floor(time/12)*7,speed:1.15+Math.random()*.45+time*.008,hit:0};scene.add(z);zombies.push(z);}
 function shoot(){const now=performance.now();if(now-lastShot<weapon().rate)return;lastShot=now;const dir=new THREE.Vector3().subVectors(aimPoint,player.position);dir.y=0;dir.normalize();player.rotation.y=Math.atan2(dir.x,dir.z);const count=weapon().pellets||1;for(let i=0;i<count;i++){const d=dir.clone();d.applyAxisAngle(new THREE.Vector3(0,1,0),(Math.random()-.5)*weapon().spread);const mesh=new THREE.Mesh(new THREE.SphereGeometry(.075,8,6),new THREE.MeshBasicMaterial({color:0xd8f36a}));mesh.position.set(player.position.x,1.12,player.position.z);scene.add(mesh);bullets.push({mesh,dir:d,life:1.1,damage:weapon().damage});}}
 function burst(pos){const ring=new THREE.Mesh(new THREE.RingGeometry(.2,.35,32),new THREE.MeshBasicMaterial({color:0xd8f36a,transparent:true,opacity:.8,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.copy(pos);ring.position.y=.08;scene.add(ring);effects.push({mesh:ring,life:.45,max:.45});}
 function updateHud(){$('#timer').textContent='00:'+String(Math.max(0,Math.ceil(time))).padStart(2,'0');$('#health-fill').style.width=clamp(hp/selected.hp*100,0,100)+'%';$('#health-label').textContent=Math.max(0,Math.ceil(hp))+' HP';$('#kill-count').textContent='УБИЙСТВА: '+kills;$('#wave-label').textContent='ВОЛНА '+String(1+Math.floor((59-time)/15)).padStart(2,'0');}
 function overlay(title,desc,eyebrow,button){$('#overlay-title').textContent=title;$('#overlay-text').textContent=desc;$('#overlay-eyebrow').textContent=eyebrow;$('#overlay-action').textContent=button;$('#game-overlay').classList.remove('hidden');}
 function endGame(title,desc,win){if(finished)return;finished=true;running=false;mouseDown=false;if(win){state.wins++;state.stars+=5;const reward=10+kills*2;state.coins+=reward;toast('Победа! +5 звёзд и '+reward+' монет.');}else{toast('Бой окончен. Убийств: '+kills);}state.kills+=kills;save();renderHeader();overlay(title,desc,win?'MISSION COMPLETE':'MISSION FAILED','Ещё раз');}
 function update(dt){if(!running||paused||finished)return;time-=dt;if(time<=0){time=0;updateHud();endGame('Рассвет. Ты выжил.','Территория удержана. Награда: +5 звёзд и монеты за убийства.',true);return;}spawnClock-=dt;if(spawnClock<=0){spawnZombie();spawnClock=Math.max(.55,1.65-time*.012);}
 const move=new THREE.Vector3((keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),0,(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0));if(move.lengthSq()>0){move.normalize();const speed=selected.speed*(keys.ShiftLeft&&performance.now()-lastDash>1100?1.8:1);if(keys.ShiftLeft&&performance.now()-lastDash>1100)lastDash=performance.now();player.position.addScaledVector(move,speed*dt);player.rotation.y=Math.atan2(move.x,move.z);}player.position.x=clamp(player.position.x,-12.5,12.5);player.position.z=clamp(player.position.z,-12.5,12.5);
 if(mouseDown||keys.Space)shoot();
 for(let i=zombies.length-1;i>=0;i--){const z=zombies[i],v=new THREE.Vector3(player.position.x-z.position.x,0,player.position.z-z.position.z),dist=v.length();if(dist>1.15){v.normalize();z.position.addScaledVector(v,z.userData.speed*dt);z.rotation.y=Math.atan2(v.x,v.z);}else{z.userData.hit-=dt;if(z.userData.hit<=0){hp-=10;z.userData.hit=.75;if(hp<=0){hp=0;updateHud();endGame('Тебя окружили.','Орда оказалась сильнее. Попробуй другую тактику.');return;}}}}
 for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];b.life-=dt;b.mesh.position.addScaledVector(b.dir,17*dt);let hit=false;for(let j=zombies.length-1;j>=0;j--){const z=zombies[j];if(b.mesh.position.distanceTo(new THREE.Vector3(z.position.x,z.position.y+1,z.position.z))<.65){z.userData.hp-=b.damage;burst(z.position);if(z.userData.hp<=0){scene.remove(z);zombies.splice(j,1);kills++;}hit=true;break;}}if(hit||b.life<=0||Math.abs(b.mesh.position.x)>17||Math.abs(b.mesh.position.z)>17){scene.remove(b.mesh);bullets.splice(i,1);}}
 for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;e.mesh.scale.setScalar(1+(1-e.life/e.max)*3);e.mesh.material.opacity=Math.max(0,e.life/e.max);if(e.life<=0){scene.remove(e.mesh);effects.splice(i,1);}}
 camera.position.x+=(player.position.x-camera.position.x)*Math.min(1,dt*2);camera.position.z+=(player.position.z+15-camera.position.z)*Math.min(1,dt*2);camera.lookAt(player.position.x,0,player.position.z);updateHud();}
 function frame(now){raf=requestAnimationFrame(frame);const dt=Math.min((now-last)/1000,.04);last=now;update(dt);renderer.render(scene,camera);}
 function onPointer(e){const rect=renderer.domElement.getBoundingClientRect();pointer.x=(e.clientX-rect.left)/rect.width*2-1;pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(pointer,camera);const p=new THREE.Vector3();if(raycaster.ray.intersectPlane(ground,p))aimPoint.copy(p);}
 function keydown(e){keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&running){paused=!paused;overlay(paused?'Пауза':'Ночь продолжается',paused?'Передохни. Нажми продолжить, когда будешь готов.':'Не дай им подойти слишком близко.',paused?'PAUSED':'SURVIVE',paused?'Продолжить':'Пауза');}}
 function keyup(e){keys[e.code]=false;}
 const onDown=e=>{if(e.button===0){mouseDown=true;onPointer(e);}};const onUp=()=>mouseDown=false;
 renderer.domElement.addEventListener('pointermove',onPointer);renderer.domElement.addEventListener('pointerdown',onDown);window.addEventListener('pointerup',onUp);window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);
 const cleanup=()=>{cancelAnimationFrame(raf);ro.disconnect();renderer.dispose();window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('pointerup',onUp);};
 game={cleanup,scene,renderer,player};
 $('#overlay-action').onclick=()=>{if(finished){cleanup();game=null;startGame();return;}if(paused){paused=false;$('#game-overlay').classList.add('hidden');return;}$('#game-overlay').classList.add('hidden');running=true;last=performance.now();};
 $('#game-overlay').classList.remove('hidden');overlay('Ночь начинается.','Продержись 59 секунд. Двигайся, держи дистанцию и стреляй по приближающейся орде.','MISSION READY','В бой');
 updateHud();frame(performance.now());
}
