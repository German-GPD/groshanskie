const STORAGE='groshanskie_map_drafts_v1';
const SCHEMA='groshanskie-map';
const VERSION=1;
const COLORS={ground:'#59634d',road:'#77736a',wall:'#555b60',tree:'#31523a',crate:'#9a754b',car:'#526b78',player:'#d8f36a',zombie:'#d56c61',erase:'#27312b'};
const $=id=>document.getElementById(id);
const safeName=value=>String(value||'').trim().replace(/[<>:"/\\|?*\x00-\x1f]/g,'').slice(0,48)||'Новая локация';
const blankMap=(name='Новая локация',size=32)=>({format:SCHEMA,version:VERSION,id:'community-'+Date.now().toString(36),name:safeName(name),author:'',createdAt:new Date().toISOString(),size,description:'Карта сообщества для игры «Грошанские».',objects:[],spawnZones:[]});
export function validateCommunityMap(data){
 if(!data||data.format!==SCHEMA||data.version!==VERSION||!Number.isInteger(data.size)||![24,32,40].includes(data.size)||!Array.isArray(data.objects)||!Array.isArray(data.spawnZones))throw new Error('Неверная структура карты или версия файла.');
 if(data.objects.length>1200||data.spawnZones.length>40)throw new Error('Слишком много объектов или зон.');
 const types=new Set(['ground','road','wall','tree','crate','car','player','zombie']);
 for(const o of data.objects){if(!o||!types.has(o.type)||!Number.isInteger(o.x)||!Number.isInteger(o.z)||o.x<0||o.z<0||o.x>=data.size||o.z>=data.size)throw new Error('Объект карты содержит недопустимые координаты или тип.');}
 for(const zone of data.spawnZones){if(!zone||!['player','zombie'].includes(zone.type)||![zone.x,zone.z,zone.w,zone.h].every(Number.isInteger)||zone.w<1||zone.h<1||zone.x<0||zone.z<0||zone.x+zone.w>data.size||zone.z+zone.h>data.size)throw new Error('Зона спавна выходит за границы карты или имеет неверный тип.');}
 if(typeof data.name!=='string'||data.name.length>48||typeof data.description!=='string'||data.description.length>240)throw new Error('Название или описание карты слишком длинное.');
 if(data.objects.some(o=>o.rotation!==undefined&&(!Number.isFinite(o.rotation)||Math.abs(o.rotation)>Math.PI*2)))throw new Error('Недопустимый угол поворота объекта.');
 if(!data.objects.some(o=>o.type==='ground'||o.type==='road'))throw new Error('На карте должно быть хотя бы одно покрытие: земля или дорога.');
 if(!data.spawnZones.some(z=>z.type==='player')||!data.spawnZones.some(z=>z.type==='zombie'))throw new Error('На карте нужны зоны появления игрока и орды.');
 return {...data,id:String(data.id||'').slice(0,64),name:safeName(data.name),author:String(data.author||'').slice(0,32),description:data.description,objects:data.objects.map(o=>({...o})),spawnZones:data.spawnZones.map(z=>({...z}))};
}
function downloadMap(map){
 const blob=new Blob([JSON.stringify(map,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=(safeName(map.name).toLowerCase().replace(/\s+/g,'-')||'map')+'.gmap.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function loadDrafts(){try{const data=JSON.parse(localStorage.getItem(STORAGE)||'[]');return Array.isArray(data)?data.map(validateCommunityMap):[];}catch{return [];}}
export function initMapTools({isCreator=()=>false}={}){
 const canvas=$('map-editor-canvas');if(!canvas)return;const ctx=canvas.getContext('2d');if(!ctx)return;
 let map=blankMap(),tool='ground',drag=null,undo=[];
 const status=message=>{$('map-editor-status').textContent=message;};
 const cellSize=()=>canvas.width/map.size;
 const snapshot=()=>{undo.push(JSON.stringify(map));if(undo.length>60)undo.shift();};
 const counts=()=>{$('map-object-count').textContent=map.objects.length;$('map-zone-count').textContent=map.spawnZones.length;$('map-canvas-size').textContent=map.size+' × '+map.size;};
 const render=()=>{
  const n=map.size,c=cellSize();ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle=COLORS.ground;ctx.fillRect(0,0,canvas.width,canvas.height);
  for(const o of map.objects){const x=o.x*c,z=o.z*c;ctx.fillStyle=COLORS[o.type]||'#59634d';if(o.type==='tree'){ctx.beginPath();ctx.arc(x+c/2,z+c/2,c*.4,0,Math.PI*2);ctx.fill();ctx.fillStyle='#5f4936';ctx.fillRect(x+c*.42,z+c*.48,c*.16,c*.4);}else if(o.type==='player'||o.type==='zombie'){ctx.beginPath();ctx.arc(x+c/2,z+c/2,c*.36,0,Math.PI*2);ctx.fill();ctx.fillStyle='#101419';ctx.font='bold '+Math.max(9,c*.55)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(o.type==='player'?'P':'Z',x+c/2,z+c/2);}else{ctx.fillRect(x+c*.08,z+c*.08,c*.84,c*.84);}}
  for(const zone of map.spawnZones){ctx.fillStyle=zone.type==='player'?'#d8f36a35':'#d56c6135';ctx.strokeStyle=zone.type==='player'?'#d8f36a':'#d56c61';ctx.lineWidth=2;ctx.fillRect(zone.x*c,zone.z*c,zone.w*c,zone.h*c);ctx.strokeRect(zone.x*c,zone.z*c,zone.w*c,zone.h*c);}
  if(drag&&['player-zone','zombie-zone'].includes(tool)){const x=Math.min(drag.x,drag.cx),z=Math.min(drag.z,drag.cz),w=Math.abs(drag.cx-drag.x)+1,h=Math.abs(drag.cz-drag.z)+1;ctx.fillStyle=tool==='player-zone'?'#d8f36a35':'#d56c6135';ctx.fillRect(x*c,z*c,w*c,h*c);ctx.strokeStyle=tool==='player-zone'?'#d8f36a':'#d56c61';ctx.strokeRect(x*c,z*c,w*c,h*c);}
  ctx.strokeStyle='#dce5d522';ctx.lineWidth=1;for(let i=0;i<=n;i++){const p=i*c;ctx.beginPath();ctx.moveTo(p,0);ctx.lineTo(p,canvas.height);ctx.stroke();ctx.beginPath();ctx.moveTo(0,p);ctx.lineTo(canvas.width,p);ctx.stroke();}
  counts();
 };
 const coords=e=>{const r=canvas.getBoundingClientRect(),c=canvas.width/map.size;return{x:Math.max(0,Math.min(map.size-1,Math.floor((e.clientX-r.left)/r.width*canvas.width/c))),z:Math.max(0,Math.min(map.size-1,Math.floor((e.clientY-r.top)/r.height*canvas.height/c))) };};
 let lastPaintCell='';const paint=(x,z)=>{const key=x+':'+z;if(key===lastPaintCell)return;lastPaintCell=key;map.objects=map.objects.filter(o=>o.x!==x||o.z!==z);if(tool!=='erase'&&!['player-zone','zombie-zone'].includes(tool))map.objects.push({type:tool,x,z,rotation:0});render();};
 canvas.addEventListener('pointerdown',e=>{e.preventDefault();const p=coords(e);snapshot();if(tool==='player-zone'||tool==='zombie-zone')drag={...p,cx:p.x,cz:p.z};else if(tool==='zone-erase'){const index=map.spawnZones.findIndex(z=>p.x>=z.x&&p.x<z.x+z.w&&p.z>=z.z&&p.z<z.z+z.h);if(index>=0)map.spawnZones.splice(index,1);drag={paint:false,zoneErase:true};render();}else{paint(p.x,p.z);drag={paint:true};lastPaintCell=p.x+':'+p.z;}canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!drag)return;const p=coords(e);if(drag.paint){if(e.buttons)paint(p.x,p.z);}else{drag.cx=p.x;drag.cz=p.z;render();}});
 const finishStroke=()=>{if(!drag)return;if(!drag.paint&&!drag.zoneErase){const x=Math.min(drag.x,drag.cx),z=Math.min(drag.z,drag.cz),w=Math.abs(drag.cx-drag.x)+1,h=Math.abs(drag.cz-drag.z)+1;if(map.spawnZones.length<40)map.spawnZones.push({type:tool==='player-zone'?'player':'zombie',x,z,w,h});else status('Максимум 40 зон на карте.');}drag=null;lastPaintCell='';render();};
 canvas.addEventListener('pointerup',finishStroke);canvas.addEventListener('pointercancel',finishStroke);
 document.querySelectorAll('[data-map-tool]').forEach(button=>button.addEventListener('click',()=>{tool=button.dataset.mapTool;document.querySelectorAll('[data-map-tool]').forEach(b=>b.classList.toggle('active',b===button));}));
 $('map-name').addEventListener('input',e=>map.name=safeName(e.target.value));
 $('map-size').addEventListener('change',e=>{const size=Number(e.target.value);if(size===map.size)return;snapshot();map.size=size;map.objects=map.objects.filter(o=>o.x<size&&o.z<size);map.spawnZones=map.spawnZones.filter(z=>z.x+z.w<=size&&z.z+z.h<=size);render();});
 $('map-undo').addEventListener('click',()=>{const previous=undo.pop();if(previous){map=validateCommunityMap(JSON.parse(previous));$('map-name').value=map.name;$('map-size').value=String(map.size);render();status('Последнее действие отменено.');}});
 $('map-clear').addEventListener('click',()=>{if(!confirm('Очистить всю карту?'))return;snapshot();map.objects=[];map.spawnZones=[];render();status('Поле очищено.');});
 $('map-save-file').addEventListener('click',()=>{map.name=safeName($('map-name').value);if(!map.objects.some(o=>o.type==='ground'||o.type==='road')||!map.spawnZones.some(z=>z.type==='player')||!map.spawnZones.some(z=>z.type==='zombie')){status('Добавь покрытие (земля или дорога), зону игрока и зону орды.');return;}downloadMap(map);status('Файл карты скачан. Теперь приложи его к сообщению админу в Telegram.');const link=$('map-send-telegram');if(link){const text=encodeURIComponent('Привет! Отправляю пользовательскую карту для «Грошанских»: '+map.name+'. Файл .gmap.json прикрепляю документом.');link.href='https://t.me/share/url?text='+text;}});
 const draftSelect=$('map-draft-select');
 const refreshDrafts=()=>{if(!draftSelect)return;const drafts=loadDrafts();draftSelect.innerHTML=drafts.length?drafts.map(m=>'<option value="'+escapeHtml(m.id)+'">'+escapeHtml(m.name)+' · '+m.size+'×'+m.size+'</option>').join(''):'<option value="">Нет сохранённых карт</option>';};
 $('map-save-local').addEventListener('click',()=>{map.name=safeName($('map-name').value);try{const drafts=loadDrafts().filter(m=>m.id!==map.id);drafts.unshift(validateCommunityMap(map));localStorage.setItem(STORAGE,JSON.stringify(drafts.slice(0,30)));refreshDrafts();status('Черновик сохранён в этом браузере.');}catch{status('Не удалось сохранить черновик.');}});
 $('map-load-draft').addEventListener('click',()=>{const found=loadDrafts().find(m=>m.id===draftSelect?.value);if(!found){status('Выбери сохранённый черновик.');return;}snapshot();map=validateCommunityMap(found);$('map-name').value=map.name;$('map-size').value=String(map.size);undo=[];render();status('Открыт черновик: '+map.name);});
 $('map-delete-draft').addEventListener('click',()=>{const id=draftSelect?.value;if(!id)return;const drafts=loadDrafts().filter(m=>m.id!==id);localStorage.setItem(STORAGE,JSON.stringify(drafts));refreshDrafts();status('Черновик удалён.');});
 const customInput=$('custom-map-import');
 customInput?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>512*1024)throw new Error('Файл больше 512 КБ.');const parsed=validateCommunityMap(JSON.parse(await file.text()));const imported=loadDrafts().filter(m=>m.id!==parsed.id);imported.unshift(parsed);localStorage.setItem(STORAGE,JSON.stringify(imported.slice(0,30)));$('custom-map-import-status').textContent='Проверено: '+parsed.name+' · '+parsed.objects.length+' объектов';renderCustomList();}catch(error){$('custom-map-import-status').textContent='Ошибка: '+error.message;}finally{customInput.value='';}});
 function renderCustomList(){const root=$('custom-map-list');if(!root)return;const drafts=loadDrafts();$('custom-map-count').textContent=String(drafts.length);root.innerHTML=drafts.length?drafts.map(m=>'<div class="custom-map-row"><div><strong>'+escapeHtml(m.name)+'</strong><small>'+m.size+' × '+m.size+' · '+m.objects.length+' объектов · '+m.spawnZones.length+' зон</small></div><button class="small-btn" type="button" data-export-map="'+escapeHtml(m.id)+'">Скачать файл</button></div>').join(''):'<p class="muted">Пока нет загруженных карт.</p>';}
 function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 $('custom-map-list')?.addEventListener('click',e=>{const button=e.target.closest('[data-export-map]');if(!button)return;const found=loadDrafts().find(m=>m.id===button.dataset.exportMap);if(found)downloadMap(found);});
 refreshDrafts();render();renderCustomList();
}
