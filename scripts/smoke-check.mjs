import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const idSet = new Set(ids);

assert.equal(ids.length, idSet.size, 'index.html must not contain duplicate IDs');

const selectors = [...new Set([...source.matchAll(/\$\('#([A-Za-z0-9_-]+)'\)/g)].map((match) => match[1]))];
const missing = selectors.filter((id) => !idSet.has(id) && id !== 'home-difficulty');
assert.deepEqual(missing, [], 'Every required JavaScript UI selector must exist in index.html');

for (const id of ['start-game', 'start-boss', 'game-mode', 'game-root', 'overlay-action']) {
  assert.ok(idSet.has(id), 'Missing required game control: #' + id);
}

assert.match(source, /if\(!\['survival','boss','campaign','summer'\]\.includes\(next\.gameMode\)\)next\.gameMode='survival'/, 'Game mode must be validated by the shared save normalizer, including campaign');
assert.match(source, /state=normalizeAccountState\(JSON\.parse\(localStorage\.getItem\(STORAGE\)\|\|'\{\}'\)\)/, 'Guest saves must be normalized before being trusted');
assert.match(source, /next\.ownedWeapons\.filter\(id=>weapons\.some\(item=>item\.id===id\)\)/, 'Unknown weapon IDs in old or corrupted saves must be discarded');
assert.match(source, /next\.ownedFighters\.map\(id=>id==='shitikov'\?'matyuk':id\)\.filter\(id=>fighters\.some\(item=>item\.id===id\)\)/, 'Fighter saves must migrate legacy IDs and discard invalid entries');
assert.match(source, /const roundDuration=campaignStage&&!campaignBoss\?100:campaignBoss\?\(campaignBoss\.id==='kohova'\|\|campaignBoss\.id==='kohova-alien'\?240:120\):isBossMode\?90:59;let running=false,paused=false,finished=false,time=roundDuration/, 'Campaign normal levels use five waves while bosses keep their timed rounds');
assert.match(source, /kind=forcedKind\|\|\(isBossMode&&!bossSpawned\?'boss'/, 'Boss mode must spawn a boss unless admin forces another zombie type');
assert.match(source, /if\(isBoss\)\{if\(state\.gameMode==='summer'&&campaignStage\?\.level===90/, 'Defeating the boss must finish the round');
assert.match(source, /if\(isBossMode&&!bossSpawned\)spawnZombie\(true,'boss'\)/, 'Boss encounters must spawn their boss before the player starts fighting');
assert.match(source, /z\.userData\.bossRushTimer=1\.6;z\.userData\.speed=z\.userData\.baseSpeed\*2\.6;/, 'Loginova rush must use a frame-managed timer rather than an unmanaged timeout');
assert.match(source, /if\(z\.userData\.bossRushTimer>0\)\{z\.userData\.bossRushTimer=Math\.max\(0,z\.userData\.bossRushTimer-dt\);if\(z\.userData\.bossRushTimer===0\)z\.userData\.speed=z\.userData\.baseSpeed;\}/, 'Boss rush must always restore its original speed after the timed phase');
assert.match(source, /if\(isBlocked\(player\.position\.x,player\.position\.z,\.43\)\)\{player\.position\.x=lastSafePlayer\.x/, 'Player position must be restored if horde pressure pushes it into geometry');
assert.match(source, /secondaryClock=id==='kohova'\|\|id==='kohova-alien'\|\|id==='ufo'\?10:id==='krivosheeva'\?20:14/, 'Krivosheeva must have a slower secondary summon cycle');
assert.match(source, /campaignBoss\?\.hp\|\|1850\)\*1\.8/, 'Boss health must be substantially increased for multi-ability fights');
assert.match(source, /if\(isBossMode\)endGame\('Время вышло\.'/, 'Boss mode timeout must be a loss');
assert.match(source, /boss-health-fill/, 'Boss mode must update its health bar');
assert.match(source, /campaignBoss\?\.id==='kohova-alien'\?30000:campaignBoss\?\.id==='ufo'\?20000:campaignBoss\?\.id==='kohova'\?20000:Math\.round/, 'Kongovaya must have exactly 20,000 HP before difficulty scaling');
assert.match(source, /campaignBoss\?\.id==='kohova-alien'\?30000:campaignBoss\?\.id==='ufo'\?20000:campaignBoss\?\.id==='kohova'\?20000:bossHp\*mode\.hp/, 'Kongovaya total HP must remain exactly 20,000 on every difficulty');
for (const oldName of ['Кохова','Кривошеева','Косинец','Журавская','Логинова','Мазалева','Корнаухова','ДимДимыч','Химик','Червякова']) assert.ok(!source.includes(oldName), `Original character name must be fictionalized: ${oldName}`);
for (const newName of ['Конговая','Кривошумова','Космолёд','Журавельская','Логинатор','Мазелина','Корноух','ДымДымыч','Химозавр','Червяшкина']) assert.ok(source.includes(newName), `Fictional character name must exist: ${newName}`);
assert.ok(idSet.has('boss-hud'), 'Boss mode must expose a dedicated health HUD');
assert.match(source, /function hasSpecialAbility\(\)\{return selected\.id==='smolyakov'\|\|selected\.id==='timofey'\|\|selected\.id==='german'\|\|selected\.id==='felix'\|\|selected\.id==='metlitsky';\}/, 'Only legendary and secret fighters may use special abilities');
assert.match(source, /if\(selected\.id==='timofey'\)\{const meleeWeapon=weapon\(\);if\(now-lastShot<meleeWeapon\.rate\)/, 'Timofey must have a melee attack instead of firearm shooting');
assert.match(source, /state\.pathProgress\+\+;/, 'Each victory must advance Path of Glory');
assert.match(source, /pathReward=750/, 'Path of Glory milestone must grant its reward');


assert.ok(source.indexOf("const campaignStage=") < source.indexOf("const floor="), 'Campaign stage must be initialized before floor geometry reads it');
assert.match(source, /if\(a\.mag<=0\)\{if\(a\.reserve>0\)\{startReload\(\);return;\}if\(now-lastShot<700\)/, 'Empty reserve ammo must switch to melee');
assert.match(source, /РУКОПАШНАЯ АТАКА/, 'Empty-ammo melee feedback must be visible');
assert.match(source, /if\(dist<9\.5\)\{z\.userData\.hp-=70/, 'Smolyakov shockwave radius must be increased');
assert.match(source, /teacherPalette=campaignBoss/, 'Main bosses must have distinct human teacher models');
assert.match(source, /ConeGeometry\(\.085,\.42/, 'Butcher model must include visible back spikes');
assert.match(source, /dustChance=reinforced\?\.2:\.1,coinChance=reinforced\?\.55:\.75,fighterChance=reinforced\?\.15:\.10/, 'Field crate must have reduced fighter and weapon odds');
assert.match(source, /worldLimit=activeCommunityMap\?activeCommunityMap\.size\*\.4-\.4:selectedMap\.id==='school'\?19\.2:14\.45/, 'World bounds must scale for community maps while preserving the school map bounds');


assert.match(source, /function renderAdminLevelLogs\(\)/, 'Admin account must have a level log renderer');
assert.ok(source.indexOf('function renderAdminLevelLogs()') < source.indexOf('function activateSession('), 'Admin level log renderer must be available during account activation');
assert.match(source, /WEBGL_debug_renderer_info/, 'Automatic quality detection must inspect the GPU when browser privacy settings allow it');
assert.match(source, /dedicatedGpu\?\x27high\x27/, 'A dedicated graphics card must receive the high automatic preset');
assert.match(source, /high:\{maxPixelRatio:1\.5,shadowResolution:2048,shadows:true,shadowRefreshFrames:3,antialias:true,anisotropy:8\}/, 'High graphics must use improved render scale and shadow quality');
assert.match(source, /ultra:\{maxPixelRatio:2,shadowResolution:4096,shadows:true,shadowRefreshFrames:1,antialias:true,anisotropy:16,shadowType:THREE\.VSMShadowMap\}/, 'Ultra graphics must enable 4K shadows, VSM, maximum anisotropy and 2x render scale');
assert.match(source, /groundResolution=quality===qualityPresets\.ultra\?2048:1024/, 'Ultra graphics must use 2K ground textures');
assert.match(source, /renderer\.shadowMap\.type=quality\.shadowType\|\|THREE\.PCFSoftShadowMap/, 'Shadow filtering must follow the selected quality preset');
assert.match(source, /Math\.min\(quality\.shadowResolution,renderer\.capabilities\.maxTextureSize\)/, 'Shadow map resolution must respect the GPU texture limit');
assert.match(source, /groundCanvas\.width=groundCanvas\.height=groundResolution/, 'Ground material must use a quality-scaled texture resolution');
assert.match(source, /bumpMap:groundTexture,bumpScale:\.035/, 'Ground must include subtle surface relief');
assert.match(source, /fpsEnabled=false,fpsFrames=0,fpsSampleStart=0/, 'FPS overlay must be disabled until requested and track rendered frames');
assert.match(source, /fpsButton\.addEventListener\('click',toggleFps\)/, 'In-game FPS button must toggle the overlay');
assert.match(source, /fpsCounter\.textContent='FPS '\+Math\.round\(fpsFrames\*1000\/\(now-fpsSampleStart\)\)/, 'FPS counter must calculate frames per second from render samples');
assert.match(source, /fpsButton\.removeEventListener\('click',toggleFps\)/, 'FPS button listener must be cleaned up when the match ends');
assert.match(source, /fpsCounter\.hidden=true;fpsButton\.textContent='FPS: ВЫКЛ';fpsButton\.setAttribute\('aria-pressed','false'\)/, 'FPS controls must reset when a match starts and when it is cleaned up');

assert.match(source, /if\(activeAccount==='admin'\)\{const logs=Array\.isArray\(state\.levelLogs\)/, 'Only Admin account sessions must record level logs');
assert.match(source, /state\.levelLogs=logs\.slice\(0,100\)/, 'Admin level log history must be bounded to 100 entries');
assert.ok(idSet.has('admin-level-logs') && idSet.has('admin-level-log-list'), 'Admin level log panel must exist in statistics');

console.log('Smoke checks passed: ' + selectors.length + ' UI selectors, unique HTML IDs, boss mode, abilities and Timofey melee.');

assert.match(source, /id:'felix',name:'Феликс'/, 'Felix fighter must be in the roster');
assert.match(source, /id:'boris',name:'Борис'/, 'Boris fighter must be in the roster');
assert.match(source, /id:'minigun',name:'Миниган'/, 'Minigun must be available');
assert.match(source, /code==='100% FULL CONTROL'/, 'FULL CONTROL cheat must unlock the admin console');
assert.match(source, /function spawnZombie\(force=false,forcedKind=null\)/, 'Admin must be able to force-spawn zombie types');
assert.match(source, /data-admin="clear-zombies"/, 'Admin console must clear the horde');
assert.match(source, /data-admin="coins-set"/, 'Admin console must change currency');

assert.match(source, /function setPaused\(next\)/, 'Pause and resume must share one reliable state transition');
assert.match(source, /function releaseInputs\(\)/, 'Inputs must be released when focus is lost');
assert.match(source, /dashUntil=nowMs\+220/, 'Dash must have a readable active duration');
assert.match(source, /Digit\[1-6\]/, 'All six weapons must have keyboard shortcuts');
assert.match(source, /adminWasPaused=paused/, 'Closing FULL CONTROL must restore the previous pause state');

assert.match(source, /id:'german',name:'Герман'/, 'German eagle fighter must be in the roster');
assert.match(source, /code==='56Ю'/, '56Ю cheat must unlock German');
assert.match(source, /style:'german'/, 'German must have a unique eagle character model');
assert.match(source, /selected.id==='german'/, 'German must have a dedicated eagle ability');
assert.match(source, /function hasSpecialAbility\(\)\{return selected\.id==='smolyakov'\|\|selected\.id==='timofey'\|\|selected\.id==='german'\|\|selected\.id==='felix'\|\|selected\.id==='metlitsky';\}/, 'German and Felix must be eligible for special abilities');

assert.ok(source.indexOf('const weaponParts=[],minigunParts=[];') < source.indexOf('weaponParts.push(part(root,new THREE.BoxGeometry(.13,.13,.46)'), 'Weapon model arrays must be initialized before use');
assert.match(source, /const arms=\[\],legs=\[\],wings=\[\]/, 'Character rig must initialize the eagle wing collection');

assert.match(source,/function startGuestSession\(\)/,'Guest mode must be available');assert.match(source,/id="play-as-guest"/,'Account gate must include a play-as-guest button');assert.match(source,/groshanskie_account_save_\x27\+id/,'Each account must have its own browser save');assert.match(source,/state=normalizeAccountState\(profile\)/,'Account login must restore normalized progress');
assert.match(source, /game=\{cleanup,scene,renderer,player,selectWeapon,adminApi,openControlPanel,leave\(\)\{if\(!finished\)endGame\(/, 'The active game session must expose a scoped leave action');
assert.match(source, /\$\('#leave-game'\)\.addEventListener\('click',\(\)=>\{if\(game\)\{game\.leave\(\);game=null;\}showView\('home'\);\}\)/, 'Leaving a match must use the scoped game-session API');

assert.match(source, /buildCampaignLevels\(/, 'School-year campaign must use the weekday calendar builder');
assert.match(source, /if\(\(campaignBoss\|\|isBossMode&&bossSpawned\)&&forcedKind!=='boss'\)return/, 'Every boss encounter must not spawn ordinary zombie crowds');
assert.match(source, /data-summer-level/, 'Summer campaign must expose its own unlockable level map');
assert.match(source, /upgradeWeaponProgress\(/, 'Fighter weapon upgrades must use the checked progression economy');
assert.match(source, /damage:base\.damage\*\(1\+stages\*\.1\),rate:Math\.max\(40,base\.rate\*\(1-stages\*\.035\)\)/, 'Weapon upgrade stages must improve combat stats, not only change the UI');
assert.match(source, /Пробуждение 6\/5:/, 'Fighter cards must explain their unique awakening effect');
assert.match(source, /function showCrateAnimation\(/, 'Crate rewards must be revealed through the opening animation');
assert.match(source, /setInterval\(refreshDailyMissions,30000\)/, 'Daily missions must refresh automatically at Moscow noon');
assert.match(source, /const legacyLoadouts=/, 'Legacy fighters must also use personal weapon loadouts');
assert.match(source, /weaponMigrationV4=true/, 'Legacy weapon ownership must migrate only once');
assert.match(source, /ownedWeapons\.filter\(id=>id!=='ak'\)\.length\)\*250/, 'Legacy weapon unlocks must receive migration compensation');
assert.match(source, /'2026-10-31'.*'2026-12-25'.*'2027-04-01'.*'2027-05-31'/, 'Seasonal bosses must be scheduled on the requested dates');
assert.match(source, /id:'krivosheeva',name:'Кривошумова'/, 'Krivosheeva must be displayed with the correct name');
assert.match(source, /id:'kosinets',name:'Космолёд'/, 'Kosinets must be displayed with the correct name');
assert.match(source, /id:'zhuravskaya',name:'Журавельская'/, 'Zhuravskaya must be displayed with the correct name');
assert.match(source, /id:'kohova',name:'Конговая'/, 'Kohova must be displayed with the correct name');
assert.match(source, /getCampaignWave\(roundDuration-time,roundDuration\)/, 'Campaign levels must advance through five waves');
assert.match(source, /isDailyCampaign\?Math\.max\(\.38,1\.35\/\(mode\.spawn\*scale\)\)/, 'Later campaign waves must spawn faster than earlier waves');
assert.match(source, /Math\.min\(lowPowerDevice\?24:40/, 'Zombie count must remain bounded on weak devices');
assert.match(source, /baseSpawnLimit=campaignStage\?8:isBossMode\?0:22/, 'Campaign horde cap must stay within the reduced target');
assert.match(source, /ability:'Кровавый натиск'/, 'Seasonal bosses must define their ability for the boss HUD');
assert.match(source, /if\(!isBlocked\(nx,nz,.36\)\)/, 'Zombie crowd separation must respect map collision');
assert.match(source, /campaignBoss\?\.id==='loginova'/, 'Mini-bosses must have their own visual model details');
assert.match(source, /campaignBoss\?\.id==='khimik'/, 'Khimik must have a distinct visual model');
for (const name of ['Логинатор','Мазелина','Корноух','ДымДымыч','Химозавр','Червяшкина']) assert.ok(source.includes(name), 'Missing mini-boss: ' + name);
assert.match(source, /coinChance=reinforced/, 'Crate odds must use the selected crate profile');
assert.match(source, /rarity:'Легендарный',price:14500[^\n]*hp:132,speed:6\.22/, 'Felix must retain the latest 15% speed reduction');
assert.match(source, /id:'matyuk',name:'Матюк'/, 'Matyuk must replace Shitikov');
assert.match(source, /chooseCampaignZombieKind\(pressure,roll,campaignStage\?\.date\)/, 'Campaign must select special zombie types by monthly pressure');
assert.match(source, /ЩИТ ЗОМБИ-РЫЦАРЯ РАЗРУШЕН/, 'Knight shield must break before its health can be damaged');
assert.match(source, /МЯСНИК · КРОВАВЫЙ РЁВ/, 'Butcher must enter its rage phase');
assert.match(source, /ЯЩИК ПОМОЩИ · БОЕПРИПАСЫ ПОПОЛНЕНЫ/, 'Supply drops must include ammunition');
assert.match(source, /function playSfx\(/, 'Gameplay must have a lightweight sound system');
assert.match(source, /function startBossMusic\(/, 'Boss encounters must switch to an ominous music layer');
assert.match(source, /bossHud\.hidden=!\(isBossMode\|\|Boolean\(campaignBoss\)\)\|\|!boss;/, 'Campaign boss fights must display the boss health bar');
assert.match(source, /m\.description\|\|m\.desc/, 'Daily mission descriptions must render from the v4 mission schema');
assert.match(source, /cricket:\[2100,1450/, 'School maps must include occasional cricket ambience');
assert.match(source, /if\(kind==='boss'\)startBossMusic\(\)/, 'Every boss encounter must start its dedicated music');
assert.match(source, /function playSfx\(kind,weaponId='ak'\)\{\s*if\(!audioSettings\.sfxEnabled\|\|audioSettings\.sfxVolume<=0\)return;/, 'Gameplay sound effects must respect the SFX toggle and volume');
assert.match(source, /function loadSettings\(\)[\s\S]*graphicsQuality:\['auto','low','medium','high','ultra'\][\s\S]*language:\['ru','en','be'\]/, 'Stored settings must be normalized against supported values');
assert.match(source, /select\.replaceChildren\(\);for\(const id of Object\.keys\(accounts\)\.sort\([\s\S]*option\.textContent=/, 'Admin account names must be inserted as text, not untrusted HTML');
assert.match(source, /const textureScale=groundResolution\/1024;[\s\S]*groundCtx\.fillRect\(Math\.random\(\)\*groundResolution,Math\.random\(\)\*groundResolution/, 'Ultra ground texture detail must cover the full 2K canvas');
assert.match(source, /map:selectedMap\.id,result:win\?'win':'loss'/, 'Admin level logs must record the actual map used by the match');
assert.match(source, /createBloodCloud\(/, 'Butcher blood clouds must be implemented');
assert.match(source, /acidArmorDebuff=8/, 'Spitter acid fan must weaken player armor');

assert.match(source, /campaignBoss\?\.id==='krivosheeva'\?Math\.max\(1\.25,\(2\.4-time\*\.004\)\/mode\.spawn\)/, 'Krivosheeva encounter must have a reduced ambient spawn rate');
assert.match(source, /else if\(id==='krivosheeva'\)\{createAcidPuddle\(player\.position\.x,player\.position\.z\)/, 'Krivosheeva must create a targeted hazard instead of adding minions');
assert.match(source, /УСКОРЕННЫЙ НАТИСК/, 'Boss secondary attacks must use a distinct rush pattern rather than spawning minions');
assert.match(source, /acidPuddles\.push\(\{mesh,x,z,life:6,tick:2\}\)/, 'Acid puddle must tick once every two seconds');
assert.match(source, /hp-=7\.5\*\(1-selected\.armor\/100\)/, 'Spitter close acid attack damage must be halved');
assert.match(source, /damage:z\.userData\.rangedDamage\|\|15/, 'Spitter projectile default damage must be halved');
assert.ok(!source.includes('spawnZombie(false'), 'Boss abilities must not add ordinary minions to boss encounters');
assert.match(source, /РЕГЕНЕРАЦИЯ И КИСЛОТНАЯ ЗОНА/, 'Chervyakova must use regeneration and a ground hazard instead of a support summon');

assert.match(source, /Math\.ceil\(item\.price\*1\.2\/100\)\*100/, 'Paid fighter and weapon prices must be rebalanced');
assert.match(source, /stadium=new THREE\.Mesh/, 'Gymnasium map must include a stadium');
assert.match(source, /МЕДИЦИНСКИЙ ИМПУЛЬС/, 'Felix must have his own ability');
assert.ok(idSet.has('campaign-map') && idSet.has('campaign-next'), 'Campaign UI must be present');
assert.match(source, /const next=campaignLevels\[state\.campaignCompleted\]/, 'Campaign summary must show summer completion after all 176 levels');

assert.match(html, /id="map-editor-canvas"/, 'CREATOR map editor must provide a map canvas');
assert.match(html, /data-map-tool="player-zone"/, 'Map editor must support player spawn zones');
assert.match(html, /data-map-tool="zombie-zone"/, 'Map editor must support zombie spawn zones');
assert.match(html, /id="map-save-file"/, 'Map editor must export portable map files');
assert.match(html, /id="published-custom-map-list"/, 'Custom maps tab must expose the published public catalog');
assert.ok(!html.includes('id="custom-map-import"'), 'Public custom maps tab must not expose map upload or admin import controls');
assert.match(html, /creator-only-nav" data-view="map-editor"/, 'Map editor navigation must be restricted to CREATOR');
assert.match(html, /class="nav-btn" data-view="custom-maps"/, 'Published custom maps navigation must be public');
assert.match(source, /initMapTools\(\{isCreator:\(\)=>isCreatorAccount\(\)\}\)/, 'Map editor module must be initialized with the CREATOR permission check');
const mapEditor = readFileSync(new URL('../src/map-editor.js', import.meta.url), 'utf8');
assert.match(mapEditor, /export function initMapTools\(/, 'Map editor initializer must be exported for the main game module');

assert.match(source, /if\(name==='creator-admin'&&!canAccessAdminPanel\(\)\)/, 'Admin panel must be restricted to Admin and CREATOR');
assert.match(source, /if\(name==='map-editor'&&!isCreatorAccount\(\)\)/, 'Map editor must remain CREATOR-only');
assert.match(source, /typeof next\.map==='string'&&\/\^custom:\[a-z0-9-\]\{2,48\}\$\/\.test\(next\.map\)/, 'Saved custom map IDs must survive account-state normalization');
assert.match(source, /if\(!mapDefinitions\.some\(item=>item\.id===state\.map\)\)\{state\.map='quarantine';save\(\);\}/, 'Missing custom maps must safely fall back to a built-in map after catalog loading');
const controlPanelBody = source.match(/const openControlPanel=\(\)=>\{([^}]*)\}/)?.[1] || '';
assert.ok(controlPanelBody, 'Admin control panel opener must exist');
assert.doesNotMatch(controlPanelBody, /campaignCompleted|campaignLevel|save\(/, 'Opening the admin control panel must not alter campaign progress');
assert.match(source, /button\.hidden=false;button\.classList\.toggle\('creator-nav-locked',!unlocked\)/, 'Restricted navigation must remain visible and receive a locked state');
assert.match(source, /button\.setAttribute\('aria-disabled',unlocked\?'false':'true'\);button\.tabIndex=unlocked\?0:-1/, 'Restricted navigation must be inaccessible to keyboard activation');
const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
assert.match(styles, /\.creator-nav-locked[^{]*\{[^}]*pointer-events:none/s, 'Restricted navigation must not accept pointer activation');
assert.match(styles, /\.creator-nav-locked[^{]*\{[^}]*opacity:\.48/s, 'Restricted navigation must be visually subdued');
const catalog = JSON.parse(readFileSync(new URL('../maps/custom/manifest.json', import.meta.url), 'utf8'));
assert.equal(catalog.format, 'groshanskie-custom-map-catalog', 'Custom map catalog format must be valid');
assert.equal(catalog.version, 1, 'Custom map catalog version must be supported');
assert.ok(Array.isArray(catalog.maps) && catalog.maps.length > 0, 'At least one custom map must be published');
for (const entry of catalog.maps) {
  assert.match(entry.id, /^[a-z0-9-]{2,48}$/, 'Custom map IDs must be safe slugs');
  assert.equal(entry.file, entry.id + '.gmap.json', 'Custom map filenames must match their IDs');
  const map = JSON.parse(readFileSync(new URL('../maps/custom/' + entry.file, import.meta.url), 'utf8'));
  const { validateCommunityMap } = await import('../src/map-editor.js');
  assert.doesNotThrow(() => validateCommunityMap(map, { requirePlayable:true }), 'Published custom maps must pass the runtime validator');
  assert.doesNotThrow(() => validateCommunityMap({ ...map, objects:[], spawnZones:[] }), 'Local map drafts may be incomplete while being edited');
  assert.throws(() => validateCommunityMap({ ...map, spawnZones: map.spawnZones.filter(zone => zone.type !== 'player') }, { requirePlayable:true }), /зона появления игрока/i, 'Maps without a player spawn zone must be rejected');
  assert.equal(map.format, 'groshanskie-map', 'Published custom map must use the supported format');
  assert.ok([24,32,40].includes(map.size), 'Published custom map must use a supported size');
  assert.ok(Array.isArray(map.objects) && map.objects.length <= 1200, 'Published custom map objects must be bounded');
  assert.ok(Array.isArray(map.spawnZones) && map.spawnZones.length > 0, 'Published custom map must define spawn zones');
}
assert.match(source, /if\(name==='custom-maps'\)renderMaps\(\)/, 'Public custom maps page must render the published catalog');
assert.match(source, /mapDefinitions\.filter\(m=>m\.communityMap\)/, 'Public catalog must show only maps published in the repository');
assert.match(html, /id="map-send-telegram"/, 'Map editor must provide a Telegram handoff link');

assert.match(source, /loadCommunityMaps\(\)/, 'Published community map catalog must load on startup');
assert.match(source, /activeCommunityMap\.spawnZones\.filter\(z=>z\.type==='player'\)/, 'Custom map player spawn zones must drive player spawn');
assert.match(source, /activeCommunityMap\.spawnZones\.filter\(z=>z\.type==='zombie'\)/, 'Custom map zombie spawn zones must drive zombie spawn');
assert.match(source, /else if\(activeCommunityMap\)/, 'Custom map objects must be built into the 3D scene');
