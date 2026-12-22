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
  await page.locator('.nav-btn[data-view="armory"]').click();
  await page.waitForFunction(() => document.querySelector('#view-armory')?.classList.contains('active'));
  for (const view of ['fighters','crates','missions','campaign','difficulty','records','cheats','settings']) {
    await page.locator('.nav-btn[data-view="' + view + '"]').click();
    await page.waitForFunction(name => document.querySelector('#view-' + name)?.classList.contains('active'), view);
  }
  await page.locator('#graphics-quality').selectOption('low');
  await page.locator('#game-language').selectOption('ru');
  const editorNav = page.locator('.nav-btn[data-view="map-editor"]');
  assert.equal(await editorNav.getAttribute('aria-disabled'), 'true', 'Guest must not be allowed to open the map editor');
  assert.equal(await editorNav.isVisible(), false, 'Map editor tab must be hidden from guests');
  assert.equal(await page.locator('#view-map-editor').evaluate(el => el.classList.contains('active')), false, 'Guest map-editor view must remain closed');
  await page.locator('.nav-btn[data-view="custom-maps"]').click();
  await page.waitForFunction(() => document.querySelector('#view-custom-maps')?.classList.contains('active'));
  assert.equal(await page.locator('#published-custom-map-list').count(), 1, 'Guest must see the public custom maps catalog');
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
