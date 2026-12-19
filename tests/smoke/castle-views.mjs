// Posed-screenshot tool for visual review of BURG DIESSENBERG (not a regression test):
// boots the game, switches to the castle scene, then teleports the camera to a list of
// authored vantage points (pos + yaw + look-down) and captures each as a PNG into
// tests/out/views/. Use it while iterating on terrain/masonry/lighting: it answers
// "what does the scene actually look like from here?" without walking.
//
// Requirements: local server on port 8000 (npm run dev), Playwright + Chromium.
// Usage: npm run views:castle   (or: node tests/smoke/castle-views.mjs)
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const port = process.argv.find(a => a.startsWith('--port='))?.split('=')[1] ?? 8000;
const BASE = `http://127.0.0.1:${port}/`;
const OUT = join(root, 'tests', 'out', 'views');
mkdirSync(OUT, { recursive: true });

// Vantage points: name, [x, z], yaw (radians, project convention), optional pitch.
// Posed on the new layout: valley track → switchbacks → curtain-wall gate → plateau →
// spiral ramp → summit yard, plus the east graben and the south/north vistas.
const VIEWS = [
  ['01-spawn',           [-26, 54],   -0.35],            // authored spawn, facing the gate
  ['02-switchbacks',     [-24, 46],   -0.43],            // climbing the south track
  ['03-curtain-gate',    [-20.5, 34], -0.68],            // on the track at the gate, looking in
  ['04-plateau-huts',    [-16, 28],    1.21],            // shelf centre toward the huts
  ['05-plateau-tip',     [-21, 26],    Math.PI / 2, -0.5],  // back from the edge, over the scree drop
  ['06-spiral-foot',     [-15, 27],   -0.32],            // foot of the ramp, looking up
  ['07-spiral-mid',      [-11.5, 23.6], 2.35],           // mid-ramp, looking back down
  ['08-yard-door',       [-6.5, 18],  -Math.PI / 2],     // yard, facing the stump door
  ['09-plateau-west',    [-14, 25],    1.49, -0.1],      // shelf edge, across to the tip
  ['10-huts-west',       [-26, 29],   -1.18],            // huts against the rock head
  ['11-valley-aerial',   [-55, 45],   -1.12, -0.3, 12],  // whole ridge, raised vantage
  ['12-graben-east',     [32, 19],     Math.PI / 2],     // east spur + notch head
  ['13-ring-gate',       [-8, 18.5],  -1.40],            // outside the ring gate, into the yard
];

const pageErrors = [];
const launchArgs = process.env.CI ? ['--enable-unsafe-swiftshader'] : [];
const browser = await chromium.launch({ headless: true, args: launchArgs });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', e => pageErrors.push(e.message));

for (let i = 0; i < 30; i++) {
  try { const r = await fetch(BASE + 'index.html'); if (r.ok) break; } catch {}
  await new Promise(res => setTimeout(res, 1000));
}

await page.goto(BASE, { waitUntil: 'load' });
let started = false;
for (let i = 0; i < 40 && !started; i++) {
  try { await page.click('#start-btn', { timeout: 2000 }); } catch {}
  await page.waitForTimeout(500);
  started = await page.evaluate(() => getComputedStyle(document.getElementById('start-btn')).display === 'none');
}
if (!started) { console.error('game did not start'); process.exit(1); }

await page.keyboard.press('6');
await page.waitForTimeout(4000);

for (const [name, [x, z], yaw, pitch = 0, dy = 0] of VIEWS) {
  // re-enter the scene before each shot: enterScene() resets the 30 s auto-switch timer,
  // so the rotation can never interrupt the capture sequence (setting gameState.inMenu
  // would instead render the menu scene — the render loop picks it from that flag).
  await page.keyboard.press('6');
  await page.waitForTimeout(900);
  await page.evaluate(async ([x, z, yaw, pitch, dy]) => {
    const { gameState } = await import('/js/core.js');
    const T = await import('/js/world/castleterrain.js');
    gameState.player.pos.x = x;
    gameState.player.pos.z = z;
    // snap to the surface exactly: a stale y from the previous pose can bury the camera
    // in a slope (blank frame) or float it above the ground
    gameState.player.pos.y = T.groundH(x, z) + 1.75 + dy;
    gameState.player.yaw = yaw;
    gameState.camera.rotation.set(pitch, yaw, 0);
  }, [x, z, yaw, pitch, dy]);
  await page.waitForTimeout(1200);                 // let shadow maps + flicker settle
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  console.log('shot', name);
}

if (pageErrors.length) console.error('PAGE ERRORS:', pageErrors.join('; '));
await browser.close();
console.log(`views written to tests/out/views/ (${VIEWS.length} shots)`);