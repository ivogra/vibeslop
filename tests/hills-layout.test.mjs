// THE STEEP HILL layout verification — asserts the hill terrain (including the seamless
// skirt fade at the hill radius), the farmhouse at its crest (door interaction,
// foundation) and the summit tree ring are self-consistent.
// No dependencies; deterministic (seeded RNG for the mirrored tree loop).
//
// Layout CONSTANTS are read from js/scenes/hills.js via regex: renaming or retyping a
// constant fails this test loudly instead of letting the mirror silently drift.
// The mirrored MATH duplicates the scene's groundH closure — if you restructure it,
// update this file too (see tests/README.md).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(repoRoot, 'js', 'scenes', 'hills.js'), 'utf8');
const coreSrc = readFileSync(join(repoRoot, 'js', 'core.js'), 'utf8');

function grab(re, what, text = src, file = 'js/scenes/hills.js') {
  const m = re.exec(text);
  if (!m) throw new Error(`could not find "${what}" in ${file} — update tests/hills-layout.test.mjs`);
  return m;
}

const HILL_R = +grab(/const HILL_R = (\d+);/, 'HILL_R')[1];
const SKIRT_FADE = +grab(/const SKIRT_FADE = (\d+);/, 'SKIRT_FADE')[1];
const PEAK_H = +grab(/Math\.max\(0, (\d+) - distFromHill \* steepness\)/, 'peak height')[1];
const STEEP = +grab(/const steepness = ([\d.]+);/, 'steepness')[1];
const HOUSE_HALF = +grab(/const halfSize = ([\d.]+);/, 'farmhouse halfSize')[1];
const DOOR_Z = +grab(/door\.position\.set\(0, 1, ([\d.]+)\)/, 'door z')[1];
const DOOR_LIFT = +grab(/doorPos: new THREE\.Vector3\(position\.x, maxH \+ (\d+), position\.z \+ ([\d.]+)\)/, 'doorPos lift')[1];
const DOOR_Z2 = +grab(/doorPos: new THREE\.Vector3\(position\.x, maxH \+ \d+, position\.z \+ ([\d.]+)\)/, 'doorPos z')[1];
const BOX_HALF = +grab(/const h = ([\d.]+); \/\/ half size/, 'collision half size')[1];
const INTERACT_DIST = +grab(/if \(dist < (\d+) && isEPressed/, 'door interact distance')[1];
const TREE_TRIES = +grab(/i < (\d+) && treePos\.length < (\d+)/, 'tree tries')[1];
const TREE_COUNT = +grab(/i < \d+ && treePos\.length < (\d+)/, 'tree count')[1];
const TREE_BAND = { span: +grab(/const r = Math\.random\(\) \* (\d+) \+ (\d+); \/\/ Place trees around the hill top/, 'tree radius band')[1], base: +grab(/const r = Math\.random\(\) \* (\d+) \+ (\d+); \/\/ Place trees around the hill top/, 'tree radius band')[2] };
const TREE_H_MIN = +grab(/if \(height > (\d+) && Math\.hypot\(x, z\) > (\d+)\)/, 'tree height threshold')[1];
const TREE_R_MIN = +grab(/if \(height > \d+ && Math\.hypot\(x, z\) > (\d+)\)/, 'tree radius threshold')[1];
const SPAWN = { x: +grab(/this\.spawn = new THREE\.Vector3\(([-\d.]+), ([-\d.]+), ([-\d.]+)\)/, 'spawn x')[1], z: +grab(/this\.spawn = new THREE\.Vector3\(([-\d.]+), ([-\d.]+), ([-\d.]+)\)/, 'spawn z')[3] };
const TERRAIN_W = +grab(/makeTerrain\(scene, groundH, \{ width: (\d+), depth: (\d+)/, 'terrain width')[1];
const PLAYER_H = +grab(/height: ([\d.]+),/, 'player height', coreSrc, 'js/core.js')[1];
grab(/const farmhousePos = new THREE\.Vector3\(0, groundH\(0, 0\), 0\)/, 'farmhouse placement'); // must exist: the house sits at the origin
// The skirt fade is the fix for the old cliff ring at r=HILL_R: the mirrored groundH
// below can't see scene-body edits, so pin the exact fade line — removing or altering
// it fails this test instead of silently reintroducing the discontinuity.
grab(/const fade = smooth\(HILL_R - distFromHill, 0, SKIRT_FADE\);/, 'skirt fade line');

// --- mirrored terrain math (must stay in sync with the scene closure) ---
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function groundH(wx, wz) {
  const distFromHill = Math.hypot(wx, wz);
  let h = 0;
  if (distFromHill < HILL_R) {
    h += Math.max(0, PEAK_H - distFromHill * STEEP);
    const fade = smooth(HILL_R - distFromHill, 0, SKIRT_FADE);
    h += (Math.sin(wx * 0.08) * Math.cos(wz * 0.08) * 5 + Math.sin(distFromHill * 0.05) * 3) * fade;
  }
  return Math.max(0, h);
}

// --- farmhouse: mirror the footprint sampling from makeFarmhouse ---
const heights = [
  groundH(-HOUSE_HALF, -HOUSE_HALF), groundH(HOUSE_HALF, -HOUSE_HALF),
  groundH(-HOUSE_HALF, HOUSE_HALF), groundH(HOUSE_HALF, HOUSE_HALF),
  groundH(0, 0)
];
const minH = Math.min(...heights), maxH = Math.max(...heights);
const foundationH = maxH - minH;
const doorPos = { x: 0, y: maxH + DOOR_LIFT, z: DOOR_Z2 };

// Player standing against the collision box face in front of the door (boxCollide
// pushes exactly to the face; pos.y follows the ground snap at player height).
const standY = groundH(0, BOX_HALF) + PLAYER_H;
const doorDist = Math.hypot(doorPos.x - 0, doorPos.y - standY, doorPos.z - BOX_HALF);

// --- mirrored tree placement loop (seeded; the scene uses Math.random) ---
const mulberry = (a) => { let v = a; return () => { v |= 0; v = v + 0x6D2B79F5 | 0; let t = Math.imul(v ^ v >>> 15, 1 | v); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const rand = mulberry(20261219);
const treePos = [];
for (let i = 0; i < TREE_TRIES && treePos.length < TREE_COUNT; i++) {
  const a = rand() * Math.PI * 2;
  const r = rand() * TREE_BAND.span + TREE_BAND.base;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  const height = groundH(x, z);
  if (height > TREE_H_MIN && Math.hypot(x, z) > TREE_R_MIN) treePos.push([x, z]);
}
let badTree = 0;
for (const [x, z] of treePos) {
  const h = groundH(x, z);
  if (!(h > TREE_H_MIN && Math.hypot(x, z) > TREE_R_MIN)) badTree++;
}

// --- steepest gradient across the whole terrain mesh, plus height continuity across
// the hill radius (the old skirt-cliff regression: the undulation used to switch off
// abruptly at r = HILL_R, leaving a ~2 m discontinuity ring in the mesh) ---
const HALF = TERRAIN_W / 2;
let meshGrad = 0;
for (let x = -HALF; x <= HALF; x += 1) {
  for (let z = -HALF; z <= HALF; z += 1) {
    const e = 0.05;
    const g = Math.hypot(
      (groundH(x + e, z) - groundH(x - e, z)) / (2 * e),
      (groundH(x, z + e) - groundH(x, z - e)) / (2 * e));
    meshGrad = Math.max(meshGrad, g);
  }
}
let skirtJump = 0;
for (let i = 0; i < 720; i++) {
  const a = i / 720 * Math.PI * 2, e = 0.01;
  skirtJump = Math.max(skirtJump, Math.abs(
    groundH(Math.cos(a) * (HILL_R - e), Math.sin(a) * (HILL_R - e)) -
    groundH(Math.cos(a) * (HILL_R + e), Math.sin(a) * (HILL_R + e))));
}

// --- assertions (hard failures are things that would break gameplay or the scene) ---
let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!ok) fails++; };

check('foundation-sane', foundationH > 0.01 && foundationH <= 3, `farmhouse foundation is ${foundationH.toFixed(2)} m (house sits on its sampled footprint, no floating or sinking)`);
check('door-on-wall-face', DOOR_Z - BOX_HALF > 0 && DOOR_Z - BOX_HALF <= 0.1, `door mesh (z=${DOOR_Z}) sits just outside the collision box face (z=${BOX_HALF})`);
check('doorpos-matches-door-mesh', Math.abs(DOOR_Z - DOOR_Z2) < 0.01, `the interact point (z=${DOOR_Z2}) is on the visible door (z=${DOOR_Z}) — E works where the player sees the door`);
check('door-reachable', doorDist < INTERACT_DIST, `standing at the door face is ${doorDist.toFixed(2)} m from doorPos — inside the ${INTERACT_DIST} m interact radius`);
check('no-hint-at-spawn', Math.hypot(SPAWN.x - doorPos.x, groundH(SPAWN.x, SPAWN.z) + PLAYER_H - doorPos.y, SPAWN.z - doorPos.z) > INTERACT_DIST, `the "check the door" hint stays hidden at the spawn point (${Math.hypot(SPAWN.x, SPAWN.z - doorPos.z).toFixed(1)} m away)`);
check('summit-grove', treePos.length >= TREE_COUNT && badTree === 0, `${treePos.length} pines placed — the ${TREE_COUNT}-tree cap fills within ${TREE_TRIES} tries (every tree above ${TREE_H_MIN} m and beyond ${TREE_R_MIN} m)`);
check('playable-slope', meshGrad < 1.0, `steepest gradient across the whole ${TERRAIN_W} m mesh is ${meshGrad.toFixed(3)} (a hill, not a cliff)`);
check('skirt-continuous', skirtJump < 0.05, `terrain height jumps only ${skirtJump.toExponential(2)} m across the r=${HILL_R} hill radius — the undulation fades out over the outer ${SKIRT_FADE} m, no cliff ring`);
check('spawn-on-slope', groundH(SPAWN.x, SPAWN.z) > 0 && groundH(SPAWN.x, SPAWN.z) < groundH(0, 0), `spawn (${SPAWN.x}, ${SPAWN.z}) sits on the slope at ${groundH(SPAWN.x, SPAWN.z).toFixed(2)} m, below the crest (${groundH(0, 0).toFixed(2)} m)`);
check('spawn-outside-house', Math.abs(SPAWN.x) > BOX_HALF || Math.abs(SPAWN.z) > BOX_HALF, `spawn is outside the farmhouse collision box`);
check('terrain-covers-hill', TERRAIN_W / 2 > HILL_R, `terrain half-width ${TERRAIN_W / 2} m covers the whole ${HILL_R} m hill`);

console.log('metrics:', JSON.stringify({ minH: +minH.toFixed(3), maxH: +maxH.toFixed(3), foundationH: +foundationH.toFixed(3), doorDist: +doorDist.toFixed(3), trees: treePos.length, meshGrad: +meshGrad.toFixed(3), skirtJump: +skirtJump.toExponential(2) }));
if (fails) { console.error(`\n${fails} check(s) failed — see tests/README.md`); process.exitCode = 1; }
else console.log('\nall hills layout checks passed');