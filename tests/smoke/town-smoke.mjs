// Headless-browser walkthrough of THE QUIET TOWN: opens the game, starts it (real user gesture so
// Strudel audio can initialise), switches to the town scene with key "2", wanders the plaza and
// avenues while taking screenshots, then asserts lamp placement against the built scene graph.
//
// Two kinds of checks live here:
//   1. walkthrough checks — every frame renders (not blank/black), the camera moves, the render
//      loop stays alive, no page/console errors. Holding keys blindly can stall against buildings
//      (normal gameplay), so the pass criteria are "moved at least once" + "still animating".
//   2. placement assertions — build a fresh TownScene in-page (importing js/scenes/town.js for
//      real) and assert scene content: every streetlight pole stands on a sidewalk strip, never
//      in a carriageway (the regression guard for lamps placed at cross-street intersections,
//      where the avenue sidewalk is interrupted); and the four plaza benches are registered
//      seats whose sit/stand round-trip drops the camera to seat height and back.
//
// Requirements:
//   - a local server serving the repo on port 8000 (npm run dev) — pass --port=NNN to override
//   - Playwright resolvable from the repo root (npm i -D playwright) with Chromium installed
//     (npx playwright install --with-deps chromium)
// Usage: npm run smoke:town   (or: node tests/smoke/town-smoke.mjs)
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

await page.keyboard.press('2');                  // switch to THE QUIET TOWN
await page.waitForTimeout(4000);                 // fade-in + first frames after CDN imports

const shots = [];
const snap = async (name) => {
  const path = join(SHOTS, `${name}.png`);
  await page.screenshot({ path });
  const img = decodePNG(readFileSync(path));
  const stats = frameStats(img);
  check(`render-${name}`, stats.meanLum > 4 && stats.darkPct < 97, `meanLum=${stats.meanLum} dark=${stats.darkPct}% (not blank/black; neon night can be very dark)`);
  let delta = null;
  if (shots.length) { delta = frameDiff(shots[shots.length - 1].img, img); }
  shots.push({ name, path, stats, delta, img });
};

await snap('town-01-spawn');
await page.keyboard.down('Shift'); await page.keyboard.down('w');   // toward the plaza
await page.waitForTimeout(4000);
await snap('town-02-plaza');
await page.keyboard.up('w');
await page.keyboard.down('d'); await page.waitForTimeout(1500);     // wander the square
await page.keyboard.up('d');
await page.keyboard.down('w'); await page.waitForTimeout(4000);
await page.keyboard.up('w');
await snap('town-03-street');
await page.keyboard.down('a'); await page.waitForTimeout(1500);
await page.keyboard.up('a');
await page.keyboard.down('w'); await page.waitForTimeout(3000);
await page.keyboard.up('w'); await page.keyboard.up('Shift');
await page.waitForTimeout(500);
await snap('town-04-far');

// Scene-reuse regression: leave to THE OLD FOREST and come back. Scenes are persistent
// singletons, so a disposed/rebuilt scene would render as blank garbage on the return.
await page.keyboard.press('1');
await page.waitForTimeout(2500);
await snap('town-05-forest');
await page.keyboard.press('2');
await page.waitForTimeout(2500);
await snap('town-06-revisit');

const deltas = shots.slice(1).map(s => s.delta);
check('camera-moved', Math.max(...deltas) > 2, `peak frame-to-frame delta ${Math.max(...deltas)} (walking input moves the camera)`);
check('scene-alive-at-end', deltas.at(-1) > 0.02, `final-frame delta ${deltas.at(-1)} (render loop + idle animation still running)`);

// Placement assertion: build a fresh TownScene in-page and check every streetlight
// pole stands on a sidewalk strip. Road geometry mirrors the scene constants:
// carriageways are |x - rx| < 5.5 on NS roads / |z - rz| < 5.5 on EW roads; the
// sidewalk strips are the 3 m band beyond each carriageway edge, interrupted at
// intersections (which is exactly where a misplaced lamp would end up mid-road).
const lamps = await page.evaluate(async () => {
  const { TownScene } = await import('/js/scenes/town.js');
  const s = new TownScene().initScene();
  const NS = [-56, 0, 56], EW = [-96, 0, 96];
  const poles = [];
  s.scene.traverse(o => {
    const g = o.geometry;
    // lamp poles are the only CylinderGeometry(0.09, 0.13, 4.7) in the scene
    if (g && g.type === 'CylinderGeometry' &&
      Math.abs(g.parameters.radiusTop - 0.09) < 1e-6 &&
      Math.abs(g.parameters.radiusBottom - 0.13) < 1e-6 &&
      Math.abs(g.parameters.height - 4.7) < 1e-6) poles.push([o.position.x, o.position.z]);
  });
  const onSidewalk = (x, z) => {
    const ns = NS.some(rx => Math.abs(x - rx) >= 5.5 && Math.abs(x - rx) <= 8.5) && EW.every(rz => Math.abs(z - rz) >= 5.5);
    const ew = EW.some(rz => Math.abs(z - rz) >= 5.5 && Math.abs(z - rz) <= 8.5) && NS.every(rx => Math.abs(x - rx) >= 5.5);
    return ns || ew;
  };
  return { count: poles.length, bad: poles.filter(([x, z]) => !onSidewalk(x, z)) };
});
check('lamps-on-sidewalks', lamps.count > 0 && lamps.bad.length === 0,
  lamps.bad.length ? `poles off sidewalk: ${JSON.stringify(lamps.bad)}` : `${lamps.count} poles, all on sidewalk strips`);

// Sitting-mechanic assertion: the four plaza benches are registered seats, and
// driving the reusable controller sits the player down (camera drops to seat
// height, seatY + eye = 0.505 + 0.65) and stands them back up on a second E.
// Both transitions are glides, so a frame sampled mid-stand-up must land
// strictly between the seated and standing eye heights — no one-frame pop.
// Driven against the real gameState on a throwaway TownScene, then restored so
// the live game is unaffected.
const sitting = await page.evaluate(async () => {
  const { TownScene } = await import('/js/scenes/town.js');
  const { gameState } = await import('/js/core.js');
  const s = new TownScene().initScene();
  const seats = s.sitting.seats;
  const p = gameState.player.pos;
  const savedPos = p.clone();
  const savedYaw = gameState.camera.rotation.y;
  p.set(4.2, 1.7, 4.2);                        // right beside the NE plaza bench
  const pressed = s.sitting.press(p);
  for (let i = 0; i < 45; i++) s.sitting.update(1 / 60, false);  // settle the sit-down glide
  const seatedY = p.y;
  const stood = s.sitting.press(p);
  const activeAfterStand = s.sitting.active !== null;
  for (let i = 0; i < 6; i++) s.sitting.update(1 / 60, false);   // 0.1 s into the 0.35 s rise
  const midRiseY = p.y;
  for (let i = 0; i < 30; i++) s.sitting.update(1 / 60, false);  // finish the rise
  const standY = p.y;
  const fountainIsSeat = s.sitting.nearest({ x: 0, z: 0 }) !== null;
  s.sitting.reset();
  gameState.player.pos.copy(savedPos);
  gameState.camera.rotation.y = savedYaw;
  return {
    count: seats.length,
    radii: seats.map(se => Math.hypot(se.x, se.z)),
    pressed, seatedY, stood, activeAfterStand, midRiseY, standY, fountainIsSeat
  };
});
check('benches-are-seats', sitting.count === 4 && sitting.radii.every(r => Math.abs(r - 5.9) < 0.01),
  `${sitting.count} seats at radius ${sitting.radii.map(r => r.toFixed(2)).join(', ')} (expected 4 @ 5.90)`);
check('sit-stands-on-e', sitting.pressed && Math.abs(sitting.seatedY - 1.155) < 0.02 && sitting.stood &&
  !sitting.activeAfterStand && !sitting.fountainIsSeat &&
  sitting.midRiseY > sitting.seatedY + 0.05 && sitting.midRiseY < sitting.standY - 0.05 &&
  Math.abs(sitting.standY - 1.7) < 0.01,
  `E sat the player (eye ${sitting.seatedY.toFixed(3)}), second E rose smoothly ` +
  `(${sitting.midRiseY.toFixed(3)} mid-rise) to ${sitting.standY.toFixed(3)}, fountain centre is not a seat`);

check('no-page-errors', pageErrors.length === 0, pageErrors.join('; ') || 'none');
check('no-console-errors', consoleErrors.length === 0, consoleErrors.join('; ') || 'none');
if (warnings.length) console.warn('WARN music fallbacks:', warnings);
writeFileSync(join(SHOTS, 'town-smoke-result.json'), JSON.stringify({
  ok: fails === 0, port, shots: shots.map(({ name, path, stats, delta }) => ({ name, path, stats, delta })), lamps, sitting, pageErrors, consoleErrors, warnings
}, null, 1));

await browser.close();
console.log(fails ? `\n${fails} smoke check(s) failed — screenshots in tests/out/` : '\nTown smoke passed — screenshots in tests/out/, result in tests/out/town-smoke-result.json');
process.exitCode = fails ? 1 : 0;