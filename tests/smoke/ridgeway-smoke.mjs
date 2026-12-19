// Headless-browser walkthrough of THE RIDGEWAY: opens the game, starts it (real user gesture so
// Strudel audio can initialise), switches to the hillpath scene with key "4", walks toward the
// stairs while taking screenshots. Every frame is pixel-checked (not blank/black), the camera must
// actually move during the walk, and the render loop must still be alive at the end. The scene's
// authored spawn yaw must be applied to the camera on entry (spawn-facing check). Any page or
// console error fails the run; a JSON summary lands in tests/out/smoke-result.json.
// Note: holding W blindly can stall against a tree or map edge — that is normal gameplay, so the
// pass criteria are "moved at least once" + "still animating" (a real player steers with the mouse).
//
// Requirements:
//   - a local server serving the repo on port 8000 (npm run dev) — pass --port=NNN to override
//   - Playwright resolvable from the repo root (npm i -D playwright) with Chromium installed
//     (npx playwright install chromium)
// Usage: npm run smoke   (or: node tests/smoke/ridgeway-smoke.mjs)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { decodePNG, frameStats, frameDiff } from './png-stats.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const port = process.argv.find(a => a.startsWith('--port='))?.split('=')[1] ?? 8000;
const BASE = `http://127.0.0.1:${port}/`;
const SHOTS = join(root, 'tests', 'out');
mkdirSync(SHOTS, { recursive: true });

let fails = 0; const warnings = [];
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!ok) fails++; };

// wait for the dev server to be up
for (let i = 0; i < 30; i++) {
  try { const r = await fetch(BASE + 'index.html'); if (r.ok) break; } catch {}
  await new Promise(res => setTimeout(res, 1000));
}
try { const r = await fetch(BASE + 'index.html'); if (!r.ok) throw new Error('status ' + r.status); }
catch { console.error(`cannot reach ${BASE} — start the server first (npm run dev)`); process.exit(1); }

const pageErrors = [], consoleErrors = [];
// CI runners have no GPU: allow Chromium's software WebGL (SwiftShader) fallback so
// three.js can create a context in headless mode. GitHub Actions sets CI=true.
const launchArgs = process.env.CI ? ['--enable-unsafe-swiftshader'] : [];
const browser = await chromium.launch({ headless: true, args: launchArgs });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', e => pageErrors.push(e.message));
page.on('console', m => {
  if (m.type() === 'error') consoleErrors.push(m.text());
  else if (/strudel/i.test(m.text()) && /unavailable|failed|error/i.test(m.text())) warnings.push(m.text());
});

await page.goto(BASE, { waitUntil: 'load' });
// SceneManager.init() runs after module evaluation; click start until it actually registers
let started = false;
for (let i = 0; i < 40 && !started; i++) {
  try { await page.click('#start-btn', { timeout: 2000 }); } catch {}
  await page.waitForTimeout(500);
  started = await page.evaluate(() => getComputedStyle(document.getElementById('start-btn')).display === 'none');
}
check('game-starts', started, started ? '"Begin the walk" click registered' : 'start button never activated (main.js did not initialise)');

await page.keyboard.press('4');                  // switch to THE RIDGEWAY
await page.waitForTimeout(4000);                 // fade-in + first frames after CDN imports

// Spawn-facing regression: enterScene must apply the scene's authored yaw to the camera.
// PointerLockControls owns camera.rotation (it re-reads camera.quaternion on mousemove) and
// the tick derives player.yaw from the camera, so without that sync every scene would spawn
// facing wherever the camera happened to point last — the authored spawn facing (e.g. the
// graveyard's "face the shovel") would never reach the player.
const facing = await page.evaluate(async () => {
  const { gameState } = await import('/js/core.js');
  const { HillPathScene } = await import('/js/scenes/hillpath.js');
  const fresh = new HillPathScene().initScene();
  const cam = gameState.camera.rotation.y;
  let d = Math.abs(cam - fresh.yaw) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return { cam, yaw: fresh.yaw, diff: d };
});
check('spawn-facing-applied', facing.diff < 1e-6,
  `camera yaw ${facing.cam.toFixed(4)} matches THE RIDGEWAY's authored spawn yaw ${facing.yaw.toFixed(4)} (diff ${facing.diff.toExponential(1)})`);

const shots = [];
const snap = async (name) => {
  const path = join(SHOTS, `${name}.png`);
  await page.screenshot({ path });
  const img = decodePNG(readFileSync(path));
  const stats = frameStats(img);
  check(`render-${name}`, stats.meanLum > 6 && stats.darkPct < 95, `meanLum=${stats.meanLum} dark=${stats.darkPct}% (not blank/black; deep forest night can be very dark)`);
  let delta = null;
  if (shots.length) { delta = frameDiff(shots[shots.length - 1].img, img); }
  shots.push({ name, path, stats, delta, img });
};

await snap('01-spawn');
await page.keyboard.down('Shift'); await page.keyboard.down('w');   // run along the path to the stairs
await page.waitForTimeout(6000);
await snap('02-midpath');
await page.waitForTimeout(8000);
await snap('03-stairs');
await page.waitForTimeout(10000);
await snap('04-clearing');
await page.keyboard.up('w'); await page.keyboard.up('Shift');
await page.waitForTimeout(500);
await snap('05-stop');

// Scene-reuse regression: leave to THE OLD FOREST and come back. Scenes are persistent
// singletons, so a disposed/rebuilt scene would render as blank garbage on the return.
await page.keyboard.press('1');
await page.waitForTimeout(2500);
await snap('06-forest');
await page.keyboard.press('4');
await page.waitForTimeout(2500);
await snap('07-revisit');

const deltas = shots.slice(1).map(s => s.delta);
check('camera-moved', Math.max(...deltas) > 2, `peak frame-to-frame delta ${Math.max(...deltas)} (walking input moves the camera)`);
check('scene-alive-at-end', deltas.at(-1) > 0.02, `final-frame delta ${deltas.at(-1)} (render loop + idle animation still running)`);
if (deltas.at(-1) < 1) console.warn('note: player stalled near the end — expected when walking blind (W only) into trees or map edges; a real player steers with the mouse');

check('no-page-errors', pageErrors.length === 0, pageErrors.join('; ') || 'none');
check('no-console-errors', consoleErrors.length === 0, consoleErrors.join('; ') || 'none');
if (warnings.length) console.warn('WARN music fallbacks:', warnings);
writeFileSync(join(SHOTS, 'smoke-result.json'), JSON.stringify({
  ok: fails === 0, port, shots: shots.map(({ name, path, stats, delta }) => ({ name, path, stats, delta })), pageErrors, consoleErrors, warnings
}, null, 1));

await browser.close();
console.log(fails ? `\n${fails} smoke check(s) failed — screenshots in tests/out/` : '\nsmoke test passed — screenshots in tests/out/, result in tests/out/smoke-result.json');
process.exitCode = fails ? 1 : 0;