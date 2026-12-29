import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const relative = pathname === '/' ? '/index.html' : pathname;
    const target = path.resolve(root, '.' + relative);
    if (!target.startsWith(root + path.sep) && target !== path.join(root, 'index.html')) throw new Error('Invalid path');
    const data = await readFile(target);
    res.writeHead(200, { 'content-type': mime[path.extname(target)] || 'application/octet-stream', 'cache-control':'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
});
await new Promise(resolve => server.listen(4173, '127.0.0.1', resolve));

const browser = await chromium.launch({ headless:true, args:['--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport:{ width:1440, height:1000 } });
const errors = [];
page.on('pageerror', error => errors.push('pageerror: ' + error.message));
page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });
page.on('requestfailed', request => errors.push('request failed: ' + request.url() + ' · ' + (request.failure()?.errorText || 'unknown')));
try {
  await page.goto('http://127.0.0.1:4173/', { waitUntil:'domcontentloaded', timeout:60000 });
  await page.waitForSelector('#account-gate', { state:'visible', timeout:30000 });
  await page.locator('#play-as-guest').click();
  await page.waitForFunction(() => document.querySelector('#account-gate')?.style.display === 'none', null, { timeout:10000 });
  await page.locator('#guest-warning-ok').click();
  assert.equal(await page.locator('.nav-btn[data-view="armory"]').isVisible(), false, 'Legacy armory must be hidden after personal weapon migration');
  assert.equal(await page.locator('#open-armory').isVisible(), false, 'Legacy armory shortcut must be hidden');
  await page.locator('.nav-btn[data-view="fighters"]').click();
  await page.waitForFunction(() => document.querySelector('#view-fighters')?.classList.contains('active'));
  const fighterText = await page.locator('#fighter-list').innerText();
  for (const fighterName of ['Савченко','Юра','Метлицкий','Черников','Требуш','Кутик']) assert.ok(fighterText.toLocaleUpperCase('ru-RU').includes(fighterName.toLocaleUpperCase('ru-RU')), 'Missing new fighter: ' + fighterName);
  for (const view of ['fighters','crates','missions','campaign','difficulty','records','cheats','settings']) {
    await page.locator('.nav-btn[data-view="' + view + '"]').click();
    await page.waitForFunction(name => document.querySelector('#view-' + name)?.classList.contains('active'), view);
  }
  await page.locator('#graphics-quality').selectOption('low');
  await page.locator('#game-language').selectOption('ru');
  const editorNav = page.locator('.nav-btn[data-view="map-editor"]');
  assert.equal(await editorNav.getAttribute('aria-disabled'), 'true', 'Guest must not be allowed to open the map editor');
  assert.equal(await editorNav.isVisible(), true, 'Map editor tab must remain visible to guests');
  assert.equal(await editorNav.evaluate(el => el.classList.contains('creator-nav-locked')), true, 'Guest map editor tab must show its locked state');
  assert.equal(await editorNav.evaluate(el => getComputedStyle(el).pointerEvents), 'none', 'Guest map editor tab must not accept pointer input');
  assert.equal(await editorNav.evaluate(el => el.tabIndex), -1, 'Guest map editor tab must not be keyboard-focusable');
  assert.equal(await page.locator('#view-map-editor').evaluate(el => el.classList.contains('active')), false, 'Guest map-editor view must remain closed');
  await page.locator('.nav-btn[data-view="custom-maps"]').click();
  await page.waitForFunction(() => document.querySelector('#view-custom-maps')?.classList.contains('active'));
  await page.waitForSelector('#published-custom-map-list [data-map="custom:beta"]', { timeout:10000 });
  await page.waitForSelector('#published-custom-map-list [data-map="custom:du-beta"]', { timeout:10000 });
  const secondPublishedMap = page.locator('#published-custom-map-list [data-map="custom:du-beta"]');
  assert.equal(await secondPublishedMap.isVisible(), true, 'Guest must see the second published custom map');
  await secondPublishedMap.click();
  const publishedMap = page.locator('#published-custom-map-list [data-map="custom:beta"]');
  assert.equal(await publishedMap.isVisible(), true, 'Guest must see the published beta map');
  await publishedMap.click();
  assert.equal(await publishedMap.evaluate(el => el.classList.contains('selected')), true, 'Guest must be able to select a published custom map');
  assert.equal(await page.locator('#custom-map-import').count(), 0, 'Public custom maps page must not expose admin import controls');
  await page.locator('.nav-btn[data-view="home"]').click();
  await page.waitForFunction(() => document.querySelector('#view-home')?.classList.contains('active'));
  await page.locator('#start-game').click();
  await page.waitForFunction(() => document.querySelector('#view-game')?.classList.contains('active'));
  await page.waitForSelector('#game-root canvas', { state:'attached', timeout:30000 });
  await page.locator('#toggle-fps').click();
  assert.equal(await page.locator('#fps-counter').isVisible(), true, 'FPS overlay should become visible');
  await page.locator('#leave-game').click();
  await page.waitForFunction(() => document.querySelector('#view-home')?.classList.contains('active'));
  await page.locator('#start-boss').click();
  await page.waitForSelector('#game-root canvas', { state:'attached', timeout:30000 });
  await page.locator('#leave-game').click();
  await page.waitForFunction(() => document.querySelector('#view-home')?.classList.contains('active'));
  await page.locator('.nav-btn[data-view="campaign"]').click();
  await page.locator('[data-campaign-level="1"]').click();
  await page.waitForSelector('#game-root canvas', { state:'attached', timeout:30000 });
  await page.locator('#leave-game').click();
  await page.waitForFunction(() => document.querySelector('#view-home')?.classList.contains('active'));
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForSelector('#account-gate', { state:'visible', timeout:30000 });
  await page.locator('#play-as-guest').click();
  await page.waitForFunction(() => document.querySelector('#account-gate')?.style.display === 'none');
  await page.locator('#guest-warning-ok').click();
  await page.locator('.nav-btn[data-view="custom-maps"]').click();
  await page.waitForSelector('#published-custom-map-list [data-map="custom:beta"]', { timeout:10000 });
  await page.waitForFunction(() => document.querySelector('#published-custom-map-list [data-map="custom:beta"]')?.classList.contains('selected'), null, { timeout:10000 });
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForSelector('#account-gate', { state:'visible', timeout:30000 });
  await page.locator('#account-login').fill('Admin');
  await page.locator('#account-password').fill('Admin');
  await page.locator('#account-submit').click();
  await page.waitForFunction(() => document.querySelector('#account-gate')?.style.display === 'none');
  const adminPanelNav = page.locator('.nav-btn[data-view="creator-admin"]');
  assert.equal(await adminPanelNav.isVisible(), true, 'Admin must see the admin panel tab');
  assert.equal(await adminPanelNav.getAttribute('aria-disabled'), 'false', 'Admin must be allowed to open the admin panel');
  const adminMapEditorNav = page.locator('.nav-btn[data-view="map-editor"]');
  assert.equal(await adminMapEditorNav.isVisible(), true, 'Admin must see the map editor tab');
  assert.equal(await adminMapEditorNav.getAttribute('aria-disabled'), 'true', 'Admin must not be allowed to open the CREATOR map editor');
  assert.equal(await adminMapEditorNav.evaluate(el => getComputedStyle(el).pointerEvents), 'none', 'Admin map editor tab must be locked');
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForSelector('#account-gate', { state:'visible', timeout:30000 });
  await page.locator('#account-login').fill('CREATOR');
  await page.locator('#account-password').fill('2026');
  await page.locator('#account-submit').click();
  await page.waitForFunction(() => document.querySelector('#account-gate')?.style.display === 'none');
  const creatorEditorNav = page.locator('.nav-btn[data-view="map-editor"]');
  assert.equal(await creatorEditorNav.getAttribute('aria-disabled'), 'false', 'CREATOR must be allowed to open the map editor');
  assert.equal(await creatorEditorNav.isVisible(), true, 'Map editor tab must be visible to CREATOR');
  await creatorEditorNav.click();
  await page.waitForFunction(() => document.querySelector('#view-map-editor')?.classList.contains('active'));
  await page.locator('#map-editor-canvas').click({ position:{ x:24, y:24 } });
  assert.equal(Number(await page.locator('#map-object-count').textContent()), 1, 'CREATOR map editor should place an object');
  await page.locator('#map-save-local').click();
  assert.deepEqual(errors, [], 'Browser console/runtime/network errors detected');
  console.log('Browser smoke passed: account gate, guest session, navigation, WebGL game startup, FPS toggle, leave game.');
} catch (error) {
  console.error('BROWSER DIAGNOSTICS', JSON.stringify({ url:page.url(), title:await page.title().catch(()=>''), errors, body:(await page.locator('body').innerText().catch(()=>'' )).slice(0,5000) }, null, 2));
  throw error;
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
