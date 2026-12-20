const $=(s)=>document.querySelector(s);
const coarse=window.matchMedia('(pointer: coarse)').matches;
const narrow=window.matchMedia('(max-width: 800px)').matches;
const mobile=coarse||narrow||navigator.userAgentData?.mobile===true;
const deviceLabel=mobile?'ТЕЛЕФОН · СТИК':'ПК · WASD';
const chip=$('#device-chip');if(chip)chip.textContent=deviceLabel;
const hint=$('#game-hint');if(hint)hint.innerHTML=mobile?'<span>СТИК</span> движение <span>FIRE</span> огонь <span>↯</span> рывок <span>Ⅱ</span> пауза':'<span>WASD</span> движение <span>МЫШЬ</span> прицел <span>ЛКМ</span> огонь <span>SHIFT</span> рывок <span>ESC</span> пауза';
const fullButton=$('#fullscreen-toggle'),gameFull=$('#game-fullscreen');
async function toggleFullscreen(target=document.documentElement){
 try{if(document.fullscreenElement){await document.exitFullscreen();}else{await target.requestFullscreen();}}
 catch{const toast=$('#toast');if(toast){toast.textContent='Полноэкранный режим недоступен в этом браузере.';toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),2200);}}
}
fullButton?.addEventListener('click',()=>toggleFullscreen(document.documentElement));
gameFull?.addEventListener('click',()=>toggleFullscreen($('#view-game')));
const startButton=$('#start-game');
startButton?.addEventListener('click',()=>{const gameView=$('#view-game');if(gameView&&!document.fullscreenElement&&gameView.requestFullscreen){toggleFullscreen(gameView);}});
function syncFullscreen(){if(fullButton){const active=!!document.fullscreenElement;fullButton.innerHTML=active?'⛶ <span>Обычный режим</span>':'⛶ <span>На весь экран</span>';fullButton.setAttribute('aria-label',active?'Выйти из полноэкранного режима':'Включить полноэкранный режим');}}
document.addEventListener('fullscreenchange',syncFullscreen);
const shop=$('#store-list'),balance=$('#store-coins');
function renderShop(){
 const api=window.Groshanskie;if(!api||!shop)return;
 const state=api.getState();if(balance)balance.textContent=state.coins.toLocaleString('ru-RU');
 shop.innerHTML=api.supplyItems.map(item=>'<article class="supply-card"><span class="supply-mark">'+item.mark+'</span><h3>'+item.name+'</h3><p>'+item.desc+'</p><div class="supply-foot"><span class="supply-count">В ЗАПАСЕ: '+(state.inventory[item.id]||0)+'</span><button class="supply-buy" data-supply="'+item.id+'" '+(state.coins<item.price?'disabled':'')+'>'+item.price.toLocaleString('ru-RU')+' ◈ · КУПИТЬ</button></div></article>').join('');
}
shop?.addEventListener('click',e=>{const btn=e.target.closest('[data-supply]');if(!btn)return;const ok=window.Groshanskie.buySupply(btn.dataset.supply);window.Groshanskie.notify(ok?'Припасы добавлены в запас.':'Недостаточно монет.');renderShop();});
document.addEventListener('click',e=>{if(e.target.closest('[data-view="store"]'))renderShop();});
const pager=$('#pager'),sender=$('#pager-sender'),message=$('#pager-message');
const pagerMessages=['Чёрт.','Связь пропадает.','Не нравится мне это.','Ты там живой?','Не геройствуй.','Они уже рядом.'];
let pagerTimer=0,pagerHide=0,activeRound=false;
function showPager(){
 if(!activeRound||!pager)return;
 sender.textContent='ЛУКОВСКИЙ';message.textContent=pagerMessages[Math.floor(Math.random()*pagerMessages.length)];
 pager.classList.add('show');window.dispatchEvent(new CustomEvent('groshanskie:pager'));clearTimeout(pagerHide);pagerHide=setTimeout(()=>pager.classList.remove('show'),4200);
 pagerTimer=setTimeout(showPager,26000+Math.random()*24000);
}
window.addEventListener('groshanskie:round-start',()=>{activeRound=true;clearTimeout(pagerTimer);pagerTimer=setTimeout(showPager,18000+Math.random()*12000);});
window.addEventListener('groshanskie:round-end',()=>{activeRound=false;clearTimeout(pagerTimer);clearTimeout(pagerHide);pager?.classList.remove('show');});
window.addEventListener('beforeunload',()=>{clearTimeout(pagerTimer);clearTimeout(pagerHide);});
renderShop();
