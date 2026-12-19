// Headless-browser walkthrough of BURG DIESSENBERG: opens the game, starts it (real user
// gesture so Strudel audio can initialise), switches to the castle scene with key "6",
// then follows the walkable spine exported by js/world/castleterrain.js — valley track,
// plateau gate, spiral ramp, summit yard — steering between waypoints and taking
// screenshots. Every frame is pixel-checked (not blank/black), the camera must actually
// move, the player must end at the route end (the stump door), and the render loop must
// still be alive at the end. The scene's authored spawn yaw must be applied to the camera
// on entry (spawn-facing check). Any page or console error fails the run; a JSON summary
// lands in tests/out/castle-smoke-result.json.
//
// Requirements:
//   - a local server serving the repo on port 8000 (npm run dev) — pass --port=NNN to override
//   - Playwright resolvable from the repo root (npm i -D playwright) with Chromium installed
//     (npx playwright install chromium)
// Usage: npm run smoke:castle   (or: node tests/smoke/castle-smoke.mjs)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { decodePNG, frameStats, frameDiff } from './png-stats.mjs';
import * as T from '../../js/world/castleterrain.js';   // pure module: the route to walk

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

await page.keyboard.press('6');                  // switch to BURG DIESSENBERG
await page.waitForTimeout(4000);                 // fade-in + first frames after CDN imports

// Spawn-facing regression: enterScene must apply the scene's authored yaw to the camera.
const facing = await page.evaluate(async () => {
  const { gameState } = await import('/js/core.js');
  const { CastleScene } = await import('/js/scenes/castle.js');
  const fresh = new CastleScene().initScene();
  const cam = gameState.camera.rotation.y;
  let d = Math.abs(cam - fresh.yaw) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return { cam, yaw: fresh.yaw, diff: d };
});
check('spawn-facing-applied', facing.diff < 1e-6,
  `camera yaw ${facing.cam.toFixed(4)} matches BURG DIESSENBERG's authored spawn yaw ${facing.yaw.toFixed(4)} (diff ${facing.diff.toExponential(1)})`);

const shots = [];
const snap = async (name) => {
  const path = join(SHOTS, `${name}.png`);
  await page.screenshot({ path });
  const img = decodePNG(readFileSync(path));
  const stats = frameStats(img);
  check(`render-${name}`, stats.meanLum > 6 && stats.darkPct < 95, `meanLum=${stats.meanLum} dark=${stats.darkPct}% (not blank/black)`);
  let delta = null;
  if (shots.length) { delta = frameDiff(shots[shots.length - 1].img, img); }
  shots.push({ name, path, stats, delta, img });
};

const pos = () => page.evaluate(async () => {
  const { gameState } = await import('/js/core.js');
  const p = gameState.player.pos;
  return { x: p.x, y: p.y, z: p.z };
});
// PointerLockControls only rewrites camera rotation on mousemove, and the movement tick
// derives yaw from the camera — so steering between waypoints by setting camera.rotation.y
// works headless without synthetic mouse events.
const face = (x, z) => page.evaluate(async ([tx, tz]) => {
  const { gameState } = await import('/js/core.js');
  const p = gameState.player.pos;
  gameState.camera.rotation.y = Math.atan2(-(tx - p.x), -(tz - p.z));
}, [x, z]);
const walkTo = async (x, z, maxSteps = 24) => {
  await face(x, z);
  await page.keyboard.down('w');
  for (let i = 0; i < maxSteps; i++) {
    await page.waitForTimeout(350);
    const p = await pos();
    if (Math.hypot(p.x - x, p.z - z) < 2.2) { await page.keyboard.up('w'); return true; }
  }
  await page.keyboard.up('w');
  return false;
};

// The walkable spine (valley track → gate → spiral → yard) is exported by the pure
// terrain module, so the walkthrough follows exactly the route the tests assert.
const WAYPOINTS = T.routeSamples(2.5);
await snap('01-spawn');                          // spawn on the valley track, castle ahead
let maxY = 0, sawPlateau = false;
for (let i = 1; i < WAYPOINTS.length; i++) {
  const [x, z] = WAYPOINTS[i];
  await walkTo(x, z);
  const p = await pos();
  maxY = Math.max(maxY, p.y);
  if (T.inPlateau(p.x, p.z, 0)) sawPlateau = true;
  if (i === Math.floor(WAYPOINTS.length * 0.3)) await snap('02-track');
  if (i === Math.floor(WAYPOINTS.length * 0.62)) await snap('03-spiral');
}
const posEnd = await pos();
await page.keyboard.up('w');
// The route ends at the stump door, so the walk finishes pressed against the keep wall —
// a frame taken there is a point-blank stone face (and varies with where the poll stops).
// Turn on the spot to look back across the yard at the curtain-wall gate, the spiral and
// its torch: a deterministic arrival shot, and it keeps the dark-frame guard watching the
// gate/spiral stretch of the route.
const [gax, gaz] = T.WALL[T.GATE.seg], [gbx, gbz] = T.WALL[T.GATE.seg + 1];
await face(gax + (gbx - gax) * T.GATE.t, gaz + (gbz - gaz) * T.GATE.t);
await page.waitForTimeout(500);
await snap('04-yard');

// Scene-reuse regression: leave to THE OLD FOREST and come back. Scenes are persistent
// singletons, so a disposed/rebuilt scene would render as blank garbage on the return.
await page.keyboard.press('1');
await page.waitForTimeout(2500);
await snap('06-forest');
await page.keyboard.press('6');
await page.waitForTimeout(2500);
await snap('07-revisit');

// Gameplay assertion: following the spine must end at the stump door on the yard,
// having crossed the plateau shelf and climbed the spiral to the pad.
const [ex, ez] = WAYPOINTS.at(-1);
check('route-walked-end-to-end', Math.hypot(posEnd.x - ex, posEnd.z - ez) < 3,
  `player ended at (${posEnd.x.toFixed(1)},${posEnd.z.toFixed(1)}), route end (${ex.toFixed(1)},${ez.toFixed(1)})`);
check('plateau-crossed', sawPlateau, 'walked across the triangular plateau shelf');
check('climbed-to-pad', maxY > 30, `peak height ${maxY.toFixed(1)} — the spiral reaches the yard`);

const deltas = shots.slice(1).map(s => s.delta);
check('camera-moved', Math.max(...deltas) > 2, `peak frame-to-frame delta ${Math.max(...deltas)} (walking input moves the camera)`);
check('scene-alive-at-end', deltas.at(-1) > 0.02, `final-frame delta ${deltas.at(-1)} (render loop + idle animation still running)`);
if (deltas.at(-1) < 1) console.warn('note: player stalled near the end — expected when walking blind (W only) into the tower or steep ground; a real player steers with the mouse');

check('no-page-errors', pageErrors.length === 0, pageErrors.join('; ') || 'none');
check('no-console-errors', consoleErrors.length === 0, consoleErrors.join('; ') || 'none');
if (warnings.length) console.warn('WARN music fallbacks:', warnings);
writeFileSync(join(SHOTS, 'castle-smoke-result.json'), JSON.stringify({
  ok: fails === 0, port, posEnd, maxY, sawPlateau, shots: shots.map(({ name, path, stats, delta }) => ({ name, path, stats, delta })), pageErrors, consoleErrors, warnings
}, null, 1));

await browser.close();
console.log(fails ? `\n${fails} smoke check(s) failed — screenshots in tests/out/` : '\nsmoke test passed — screenshots in tests/out/, result in tests/out/castle-smoke-result.json');
process.exitCode = fails ? 1 : 0;