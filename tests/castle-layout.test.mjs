// BURG DIESSENBERG layout verification — the scene is walkable, self-consistent and
// structurally sound. No dependencies; fully deterministic.
//
// Unlike the other suites, this one does NOT mirror the scene math: js/world/castleterrain.js
// is a pure module (no three.js) that both the scene and this test import, so every
// assertion runs against the exact groundH/tint/colliders the game uses. If you
// restructure the height field, only this file needs updating — there is no mirror to drift.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from '../js/world/castleterrain.js';

let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!ok) fails++; };

const { groundH, tint, staticColliders, routeSamples, spiralNearest, spiralCenterline, inPlateau,
  southPathNearest, dirtWeight, inScreeGully, forestPositions,
  PAD, PLATEAU, SPIRAL, WALL, GATE, TOWER, HUTS, SPAWN, GRABEN, DITCH } = T;

// --- the pure-module contract: the scene must build on this exact module ---
const sceneSrc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'js', 'scenes', 'castle.js'), 'utf8');
check('scene-uses-pure-terrain-module', /from '\.\.\/world\/castleterrain\.js'/.test(sceneSrc),
  'js/scenes/castle.js imports js/world/castleterrain.js — tests assert the same functions the mesh uses');

// --- groundH is finite everywhere on the map ---
{
  let bad = 0;
  for (let x = -145; x <= 145; x += 5) for (let z = -145; z <= 145; z += 5)
    if (!Number.isFinite(groundH(x, z))) bad++;
  check('groundH-finite-everywhere', bad === 0, `${bad} non-finite samples on a 5 m grid over ±145 m`);
}

// --- tint returns valid rgb ---
{
  let bad = 0;
  for (const [x, z] of [[0, 18], [38, 30], [-15, 26], [16, 19], [-40, 26], [0, -50], [-120, 10]]) {
    const c = tint(x, z);
    if (!Array.isArray(c) || c.length !== 3 || c.some(v => !Number.isFinite(v) || v < 0 || v > 1)) bad++;
  }
  check('tint-valid-rgb', bad === 0, 'tint() returns three finite channels in [0,1] at landmark points');
}

// --- the full route is walkable: spawn → south track → gate → spiral → yard ---
const RS = routeSamples(0.25);
{
  check('route-has-samples', RS.length > 250, `${RS.length} route samples`);
  let worstWalk = 0, worstSpiral = 0, walkAt = null, spAt = null;
  for (let i = 1; i < RS.length; i++) {
    const d = Math.hypot(RS[i][0] - RS[i - 1][0], RS[i][1] - RS[i - 1][1]);
    if (d < 1e-6) continue;
    const g = Math.abs(groundH(RS[i][0], RS[i][1]) - groundH(RS[i - 1][0], RS[i - 1][1])) / d;
    if (spiralNearest(RS[i][0], RS[i][1]).d < SPIRAL.corridor + 0.2) {
      if (g > worstSpiral) { worstSpiral = g; spAt = RS[i]; }
    } else if (g > worstWalk) { worstWalk = g; walkAt = RS[i]; }
  }
  // 0.45 ≈ 24° for the walking legs; the spiral is a cut stair, allowed up to 1.5 (the
  // engine snaps to ground, so steepness is a design convention, not a wall)
  check('route-grade-walking', worstWalk <= 0.45,
    `steepest walking leg ${(worstWalk * 100).toFixed(1)}% at (${walkAt}) — limit 45%`);
  check('route-grade-spiral', worstSpiral <= 1.5,
    `steepest spiral leg ${(worstSpiral * 100).toFixed(1)}% at (${spAt}) — stair limit 150%`);
}

// --- the route stays clear of every static collider ---
{
  const cols = staticColliders();
  let hits = 0, worst = Infinity;
  for (const [x, z] of RS) for (const c of cols) {
    const d = Math.hypot(x - c.x, z - c.z) - c.r;
    worst = Math.min(worst, d);
    if (d < 0.3) hits++;
  }
  check('route-clear-of-colliders', hits === 0,
    `${hits} samples inside collider+0.3 m (worst clearance ${worst.toFixed(2)} m)`);
}

// --- the summit yard is a flat pad and nothing cuts it ---
{
  let dev = 0;
  for (let a = 0; a < Math.PI * 2; a += 0.2) for (let r = 0; r <= PAD.r; r += 1) {
    const x = Math.cos(a) * r, z = 18 + Math.sin(a) * r;
    if (spiralNearest(x, z).d < SPIRAL.corridor + 0.5) continue;   // ramp mouth cuts the rim
    dev = Math.max(dev, Math.abs(groundH(x, z) - PAD.y));
  }
  check('yard-pad-flat', dev < 0.05, `max deviation ${dev.toFixed(3)} m from ${PAD.y} across the pad disc`);
  check('yard-pad-is-summit', groundH(0, 18) >= PAD.y - 0.01 && groundH(12, 18) < PAD.y - 1,
    `pad centre ${groundH(0, 18).toFixed(2)}, east flank ${groundH(12, 18).toFixed(2)}`);
}

// --- the plateau shelf is flat, tapers to a point west and drops ~20 m at its foot ---
{
  let dev = 0, n = 0;
  for (let x = -26; x <= -14; x += 1) for (let z = 17; z <= 34; z += 1) {
    if (!inPlateau(x, z, 2.5)) continue;
    if (spiralNearest(x, z).d < SPIRAL.corridor + 0.5) continue;      // ramp mouth cuts the rim
    if (southPathNearest(x, z).d < 3.1) continue;                     // gate approach terrace
    dev = Math.max(dev, Math.abs(groundH(x, z) - PLATEAU.y)); n++;
  }
  check('plateau-flat', dev < 0.05 && n > 20, `${n} interior samples, max deviation ${dev.toFixed(3)} m`);
  check('plateau-tapers-west', groundH(-24, 26) < PLATEAU.y - 2 && groundH(-33, 26) < 10,
    `tip ${groundH(-24, 26).toFixed(1)} m, foot ${groundH(-33, 26).toFixed(1)} m (shelf ${PLATEAU.y})`);
  const ditchX = DITCH.x + DITCH.bend * Math.sin((26 + 10) / 30);   // the channel curves north
  check('ditch-at-foot-west', groundH(ditchX, 26) < groundH(ditchX - 3.5, 26) - 0.4,
    `ditch ${groundH(ditchX, 26).toFixed(2)} at x=${ditchX.toFixed(1)} vs rim ${groundH(ditchX - 3.5, 26).toFixed(2)}`);
}

// --- the Halsgraben is a notch cut from the EAST, ~15 m below the summit ---
{
  const floor = groundH(16, 19);
  check('graben-deep-east', PAD.y - floor >= 12 && floor < GRABEN.y + 2,
    `notch floor ${floor.toFixed(2)} m, ${ (PAD.y - floor).toFixed(1) } m below the yard`);
  check('graben-notch-east-only', groundH(0, 19) > PAD.y - 0.05 && groundH(16, 19) < PAD.y - 12,
    `notch stops at the rock head (yard rim ${groundH(0, 19).toFixed(2)}), east of it the floor is ${groundH(16, 19).toFixed(2)}`);
}

// --- the spiral ramp meets both ends flush and climbs monotonically ---
{
  const cl = spiralCenterline();
  const foot = cl.at(-1), head = cl[0];
  check('spiral-foot-flush', Math.abs(groundH(foot.x, foot.z) - PLATEAU.y) < 0.15,
    `foot (${foot.x.toFixed(1)},${foot.z.toFixed(1)}) ${groundH(foot.x, foot.z).toFixed(2)} m vs shelf ${PLATEAU.y}`);
  check('spiral-head-flush', Math.abs(groundH(head.x, head.z) - PAD.y) < 0.15,
    `head (${head.x.toFixed(1)},${head.z.toFixed(1)}) ${groundH(head.x, head.z).toFixed(2)} m vs yard ${PAD.y}`);
  let mono = true, prev = Infinity;
  for (let i = 0; i < cl.length; i++) {           // foot → head must climb
    const h = groundH(cl[i].x, cl[i].z);
    if (h > prev + 0.35) mono = false;
    prev = h;
  }
  check('spiral-climbs-monotonically', mono, 'ramp height never jumps back down by more than 0.35 m');
}

// --- the curtain wall trace has an open gate and clears the spiral ---
{
  const [ax, az] = WALL[GATE.seg], [bx, bz] = WALL[GATE.seg + 1];
  const gx = ax + (bx - ax) * GATE.t, gz = az + (bz - az) * GATE.t;
  const cols = staticColliders();
  let inGap = 0, flanks = 0;
  for (const c of cols) {
    const d = Math.hypot(c.x - gx, c.z - gz);
    if (d < GATE.half) inGap++;
    if (d > GATE.half + 0.4 && d < GATE.half + 3) flanks++;
  }
  check('gate-open', inGap === 0 && flanks >= 4,
    `${inGap} colliders inside the gate gap, ${flanks} wall stones flanking it`);
  let clear = Infinity;
  const cl = spiralCenterline();
  for (const c of cols) for (const p of cl) clear = Math.min(clear, Math.hypot(c.x - p.x, c.z - p.z) - c.r);
  check('wall-clears-spiral', clear > 1.0, `closest wall stone to the ramp is ${clear.toFixed(2)} m away`);
}

// --- the huts lean inside the plateau, clear of the ramp ---
{
  let ok = true, detail = '';
  for (const h of HUTS) {
    const inP = inPlateau(h.x, h.z, 0);
    const dSp = spiralNearest(h.x, h.z).d;
    if (!inP || dSp < 3) ok = false;
    detail = `huts at (${HUTS.map(h2 => `(${h2.x},${h2.z})`).join(' ')}), ramp clearance ${dSp.toFixed(1)} m`;
  }
  check('huts-on-plateau-clear-of-ramp', ok, detail);
}

// --- spawn sits on the valley track and faces the castle ---
{
  const d = Math.hypot(RS[0][0] - SPAWN.x, RS[0][1] - SPAWN.z);
  const [ax, az] = WALL[GATE.seg], [bx, bz] = WALL[GATE.seg + 1];
  const gx = ax + (bx - ax) * GATE.t, gz = az + (bz - az) * GATE.t;
  const want = Math.atan2(-(gx - SPAWN.x), -(gz - SPAWN.z));
  let dy = Math.abs(SPAWN.yaw - want);
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  check('spawn-on-track-facing-gate', d < 1.5 && dy < 0.25,
    `route starts ${d.toFixed(2)} m from spawn; yaw off by ${(dy * 57.3).toFixed(1)}°`);
  const cols = staticColliders();
  let near = Infinity;
  for (const c of cols) near = Math.min(near, Math.hypot(SPAWN.x - c.x, SPAWN.z - c.z) - c.r);
  check('spawn-clear', near > 0.5, `nearest collider ${near.toFixed(2)} m away`);
}

// --- the ridge reads as a ridge: Falkenfluh backdrop south, shoulder north ---
{
  check('falkenfluh-backdrop', groundH(0, 85) > PAD.y && groundH(0, 85) > groundH(0, 60),
    `Falkenfluh ${groundH(0, 85).toFixed(1)} m vs saddle ${groundH(0, 60).toFixed(1)} m`);
  check('north-shoulder', groundH(0, -50) > 15 && groundH(0, -50) < PAD.y,
    `shoulder ${groundH(0, -50).toFixed(1)} m — wooded country below the summit`);
}

// --- dressing: faint trodden trace, open scree gully, deterministic forest ---
{
  let maxDirt = 0;
  for (let x = -60; x <= 60; x += 2) for (let z = -40; z <= 80; z += 2) {
    maxDirt = Math.max(maxDirt, dirtWeight(x, z));
  }
  check('path-trace-faint', maxDirt <= 0.45,
    `max dirt blend ${maxDirt.toFixed(2)} — the old 0.85 ribbon read as a brown landmass`);

  const fp = forestPositions();
  let gully = 0, plateau = 0, yard = 0, huts = 0;
  for (const [x, z] of fp) {
    if (inScreeGully(x, z)) gully++;
    if (inPlateau(x, z, -2)) plateau++;
    if (Math.hypot(x - TOWER.x, z - TOWER.z) < 14) yard++;
    if (HUTS.some(h => Math.hypot(x - h.x, z - h.z) < 2.5)) huts++;
  }
  const route = routeSamples(2);
  let onRoute = 0;
  for (const [x, z] of fp) if (route.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < 4.5)) onRoute++;
  check('forest-count', fp.length >= 250 && fp.length <= 300, `${fp.length} pines placed`);
  check('forest-openings-clear', gully === 0 && plateau === 0 && yard === 0 && huts === 0,
    `gully ${gully}, plateau ${plateau}, yard ${yard}, huts ${huts} — all must be 0`);
  check('forest-clear-of-route', onRoute === 0, `${onRoute} pines inside the route corridor`);
  check('forest-deterministic', JSON.stringify(fp) === JSON.stringify(forestPositions()),
    'forestPositions() is seeded — same forest on every boot');
}

console.log(fails === 0 ? '\nALL CASTLE CHECKS PASS' : `\n${fails} CHECKS FAILED`);
process.exit(fails === 0 ? 0 : 1);
