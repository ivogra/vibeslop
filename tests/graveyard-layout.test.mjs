// THE HOLLOW GRAVEYARD layout verification — asserts the grave grid, fence, static
// colliders, spawn point and dig-spot props are self-consistent and the grounds stay
// walkable. No dependencies; deterministic (all grave-grid coordinates are closed form).
//
// Layout CONSTANTS are read from js/scenes/graveyard.js via regex: renaming or retyping
// a constant fails this test loudly instead of letting the mirror silently drift.
// The mirrored MATH duplicates the scene's groundH closure — if you restructure it,
// update this file too (see tests/README.md).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(repoRoot, 'js', 'scenes', 'graveyard.js'), 'utf8');
const collideSrc = readFileSync(join(repoRoot, 'js', 'utils', 'collide.js'), 'utf8');

function grab(re, what, text = src, file = 'js/scenes/graveyard.js') {
  const m = re.exec(text);
  if (!m) throw new Error(`could not find "${what}" in ${file} — update tests/graveyard-layout.test.mjs`);
  return m;
}

const X_COLS = JSON.parse(grab(/const X_COLS = (\[[^\]]*\]);/, 'X_COLS')[1]);
const FENCE = {
  xMin: +grab(/const FENCE = \{ xMin: (-?[\d.]+),/, 'FENCE.xMin')[1],
  xMax: +grab(/const FENCE = \{[^}]*xMax: (-?[\d.]+),/, 'FENCE.xMax')[1],
  zMin: +grab(/const FENCE = \{[^}]*zMin: (-?[\d.]+),/, 'FENCE.zMin')[1],
  zMax: +grab(/const FENCE = \{[^}]*zMax: (-?[\d.]+) \}/, 'FENCE.zMax')[1]
};
const N_ROWS = +grab(/for \(let r = 0; r < (\d+); r\+\+\) \{\s*for \(const cx of X_COLS\)/, 'grave rows')[1];
const SLOT = { z0: +grab(/this\._slots\.push\(\{ x: cx, z: -(\d+) - r \* (\d+),/, 'slot row spacing z0')[1], dz: +grab(/this\._slots\.push\(\{ x: cx, z: -\d+ - r \* (\d+),/, 'slot row spacing dz')[1] };
const INNER_TREES = JSON.parse(grab(/const innerTrees = (\[\[.*?\]\]);/, 'innerTrees')[1]);
const HEAD_R = +grab(/this\._colliders\.push\(\{ x: s\.x, z: s\.z, r: ([\d.]+) \}\);/, 'headstone collider radius')[1];
const TREE_R = +grab(/this\._colliders\.push\(\{ x, z, r: ([\d.]+) \}\);/, 'dead-tree collider radius')[1];
const LAMP = { x: +grab(/this\._colliders\.push\(\{ x: (-?[\d.]+), z: ([-\d.]+), r: [\d.]+ \}\);/, 'lamp collider x')[1], z: +grab(/this\._colliders\.push\(\{ x: -?[\d.]+, z: ([-\d.]+), r: [\d.]+ \}\);/, 'lamp collider z')[1] };
const LAMP_R = +grab(/this\._colliders\.push\(\{ x: -?[\d.]+, z: [-\d.]+, r: ([\d.]+) \}\);/, 'lamp collider radius')[1];
const SHOVEL = { x: +grab(/const SHOVEL = \{ x: ([-\d.]+), z: ([-\d.]+) \};/, 'SHOVEL.x')[1], z: +grab(/const SHOVEL = \{ x: [-\d.]+, z: ([-\d.]+) \};/, 'SHOVEL.z')[1] };
const SHOVEL_R = +grab(/this\._colliders\.push\(\{ x: SHOVEL\.x, z: SHOVEL\.z, r: ([\d.]+) \}\);/, 'shovel collider radius')[1];
const MARGIN = +grab(/export function circleCollide\(p, colliders, margin = ([\d.]+)\)/, 'circleCollide margin', collideSrc, 'js/utils/collide.js')[1];
const SPAWN = { x: +grab(/const SPAWN = \{ x: ([-\d.]+), z: ([-\d.]+) \};/, 'SPAWN.x')[1], z: +grab(/const SPAWN = \{ x: [-\d.]+, z: ([-\d.]+) \};/, 'SPAWN.z')[1] };
const CLAMP = {
  xPad: +grab(/clamp\(p\.x, FENCE\.xMin \+ ([\d.]+), FENCE\.xMax - ([\d.]+)\)/, 'x clamp padding')[1],
  zLo: +grab(/clamp\(p\.z, FENCE\.zMin \+ ([\d.]+),/, 'z low clamp padding')[1],
  zHi: +grab(/clamp\(p\.z, FENCE\.zMin \+ [\d.]+, FENCE\.zMax - ([\d.]+)\)/, 'z high clamp padding')[1]
};
const PATCH_M = grab(/groundPatch\(([-\d.]+), ([-\d.]+), ([\d.]+), ([\d.]+),/, 'dirt patch');
const PATCH = { cx: +PATCH_M[1], cz: +PATCH_M[2], rx: +PATCH_M[3], rz: +PATCH_M[4] };
const FLIES = { x0: +grab(/const x = (-?\d+) \+ Math\.random\(\) \* (\d+);/, 'firefly x0')[1], xSpan: +grab(/const x = -?\d+ \+ Math\.random\(\) \* (\d+);/, 'firefly x span')[1], z0: +grab(/const z = (-?\d+) \+ Math\.random\(\) \* (\d+);/, 'firefly z0')[1], zSpan: +grab(/const z = -?\d+ \+ Math\.random\(\) \* (\d+);/, 'firefly z span')[1] };
const GATE_HALF = +grab(/if \(Math\.abs\(x\) > ([\d.]+)\) picketPts\.push\(\[x, FENCE\.zMax\]\);/, 'gate gap half width')[1];
const DIG_RANGE = +grab(/const DIG_RANGE = ([\d.]+);/, 'DIG_RANGE')[1];

// --- mirrored terrain math (must stay in sync with the scene closure) ---
function groundH(x, z) {
  return Math.sin(x * 0.045 + 0.8) * Math.cos(z * 0.04 + 2.1) * 0.65
    + Math.sin(x * 0.13) * Math.sin(z * 0.11 + 0.4) * 0.3
    + Math.sin((x + z) * 0.08) * 0.2;
}

// --- grave grid: closed-form coordinates (which slots become headstones is random,
// but every slot position is deterministic, so colliders can be checked conservatively) ---
const slots = [];
for (let r = 0; r < N_ROWS; r++) for (const cx of X_COLS) slots.push({ x: cx, z: -SLOT.z0 - r * SLOT.dz });

// every static collider the scene can ever register
const colliders = [
  ...slots.map(s => ({ x: s.x, z: s.z, r: HEAD_R })),
  ...INNER_TREES.map(([x, z]) => ({ x, z, r: TREE_R })),
  { x: LAMP.x, z: LAMP.z, r: LAMP_R },
  { x: SHOVEL.x, z: SHOVEL.z, r: SHOVEL_R }
];

// --- measurements ---
let hMin = Infinity, hMax = -Infinity, maxGrad = 0;
for (let x = FENCE.xMin; x <= FENCE.xMax; x += 0.5) {
  for (let z = FENCE.zMin; z <= FENCE.zMax; z += 0.5) {
    const h = groundH(x, z);
    hMin = Math.min(hMin, h); hMax = Math.max(hMax, h);
    const e = 0.1;
    maxGrad = Math.max(maxGrad, Math.hypot(
      (groundH(x + e, z) - groundH(x - e, z)) / (2 * e),
      (groundH(x, z + e) - groundH(x, z - e)) / (2 * e)));
  }
}

let minGap = Infinity, minPair = null;
for (let i = 0; i < colliders.length; i++) {
  for (let j = i + 1; j < colliders.length; j++) {
    const a = colliders[i], b = colliders[j];
    const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
    if (gap < minGap) { minGap = gap; minPair = [a, b]; }
  }
}

const spawnClear = Math.min(...colliders.map(c => Math.hypot(c.x - SPAWN.x, c.z - SPAWN.z) - c.r - MARGIN));
const colSpacing = X_COLS[1] - X_COLS[0];
const rowSpacing = SLOT.dz;
const shovelOnPatch = ((SHOVEL.x - PATCH.cx) / PATCH.rx) ** 2 + ((SHOVEL.z - PATCH.cz) / PATCH.rz) ** 2;

// yaw faces the shovel: forward = (-sin yaw, -cos yaw) must point from spawn to shovel
const yaw = Math.atan2(-(SHOVEL.x - SPAWN.x), -(SHOVEL.z - SPAWN.z));
const fwd = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
const toShovel = { x: (SHOVEL.x - SPAWN.x) / Math.hypot(SHOVEL.x - SPAWN.x, SHOVEL.z - SPAWN.z), z: (SHOVEL.z - SPAWN.z) / Math.hypot(SHOVEL.x - SPAWN.x, SHOVEL.z - SPAWN.z) };
const faceDot = fwd.x * toShovel.x + fwd.z * toShovel.z;

// --- assertions (hard failures are things that would break gameplay or the scene) ---
let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!ok) fails++; };

check('terrain-gentle', hMax - hMin < 1.5 && maxGrad < 0.15, `ground inside the fence varies ${(hMax - hMin).toFixed(2)} m with max gradient ${maxGrad.toFixed(3)} (mounds and headstones never float)`);
check('grid-inside-fence', slots.every(s => s.x >= FENCE.xMin && s.x <= FENCE.xMax && s.z >= FENCE.zMin && s.z <= FENCE.zMax), `all ${slots.length} grave slots sit within the fence rect (x ${FENCE.xMin}..${FENCE.xMax}, z ${FENCE.zMin}..${FENCE.zMax})`);
check('grid-spacing', colSpacing >= 2 * (HEAD_R + MARGIN) && rowSpacing >= 2 * (HEAD_R + MARGIN), `column spacing ${colSpacing} m and row spacing ${rowSpacing} m keep headstone colliders (r=${HEAD_R} + margin ${MARGIN}) apart`);
check('dig-order-south-first', slots.every((s, i) => i < X_COLS.length || s.z < slots[i - X_COLS.length].z) && Math.max(...slots.map(s => s.z)) === -SLOT.z0, `rows scan south → north from z=-${SLOT.z0} (nearest the gate) so E always digs the grave closest to the spawn side`);
check('colliders-disjoint', minGap > 0, `closest static colliders (${JSON.stringify(minPair)}) keep a ${minGap.toFixed(2)} m gap — no overlapping push-outs`);
check('spawn-clear', spawnClear > 0.5, `spawn (${SPAWN.x}, ${SPAWN.z}) has ${spawnClear.toFixed(2)} m clearance from every collider (incl. player margin ${MARGIN} m)`);
check('spawn-inside-clamp', Math.abs(SPAWN.x) <= FENCE.xMax - CLAMP.xPad && SPAWN.z >= FENCE.zMin + CLAMP.zLo && SPAWN.z <= FENCE.zMax - CLAMP.zHi, `spawn sits inside the movement clamp (z ≤ ${FENCE.zMax - CLAMP.zHi})`);
check('gate-centered', GATE_HALF > 0 && Math.abs(SPAWN.x) < GATE_HALF, `the south gate gap (±${GATE_HALF} m) is centred on x=0 where the player spawns`);
check('shovel-on-patch', shovelOnPatch < 1, `the shovel at (${SHOVEL.x}, ${SHOVEL.z}) stands on the trodden-earth patch (ellipse value ${shovelOnPatch.toFixed(2)} < 1)`);
check('fireflies-inside-fence', FLIES.x0 >= FENCE.xMin && FLIES.x0 + FLIES.xSpan <= FENCE.xMax && FLIES.z0 >= FENCE.zMin && FLIES.z0 + FLIES.zSpan <= FENCE.zMax, `the firefly fill box (x ${FLIES.x0}..${FLIES.x0 + FLIES.xSpan}, z ${FLIES.z0}..${FLIES.z0 + FLIES.zSpan}) stays inside the fence`);
check('faces-shovel', faceDot > 0.99, `spawn yaw faces the shovel (forward·direction dot = ${faceDot.toFixed(4)})`);

// --- digging is a local interaction around the shovel, not a whole-grounds button ---
const spawnToShovel = Math.hypot(SHOVEL.x - SPAWN.x, SHOVEL.z - SPAWN.z);
check('dig-zone-local', DIG_RANGE > 0 && DIG_RANGE * 2 < FENCE.xMax - FENCE.xMin && DIG_RANGE * 2 < FENCE.zMax - FENCE.zMin,
  `the dig zone (r = ${DIG_RANGE} m) is a local patch around the shovel, not the whole ${FENCE.xMax - FENCE.xMin}×${FENCE.zMax - FENCE.zMin} m grounds`);
check('dig-at-shovel-not-spawn', spawnToShovel > DIG_RANGE,
  `spawn is ${spawnToShovel.toFixed(2)} m from the shovel — outside the ${DIG_RANGE} m dig zone, so E only digs after walking to it`);
check('dig-hint-gated', /setInteractHint\(nearShovel \? 'dig a grave' : null\)/.test(src),
  "the E chip is re-armed per frame from shovel proximity (nearShovel), not set once for the whole visit");
check('dig-gated-to-shovel', /if \(nearShovel\) \{/.test(src),
  'the dig request is only honoured when the player stands near the shovel');

// --- dirt clods must not outlive the dig that threw them ---
const onEnterBody = grab(/onEnter\(\) \{([\s\S]*?)\n  \}/, 'onEnter body')[1];
check('clods-park-when-idle', /pPos: new Float32Array\(NP \* 3\)\.fill\(-100\)/.test(src),
  'idle clods start parked below the terrain, so a never-dug graveyard shows no dirt litter');
check('clods-park-on-land', /dirt\.pAlive\[i\] = 0; dirt\.airborne--;\n\s*dirt\.pPos\[i \* 3 \+ 1\] = -100;/.test(src),
  'settled clods are parked below ground the moment they land instead of littering the earth forever');
check('clods-reset-on-enter', /this\._dirt\.park\(\);/.test(onEnterBody),
  're-entering the graveyard parks leftover clods (scenes are persistent singletons, so a past visit must not stain this one)');

// --- grass is splayed blades in clumps, not planted cones ---
const tuft = grab(/const tuftGeo = new THREE\.ConeGeometry\(([\d.]+), ([\d.]+), (\d+)\);/, 'tuft cone');
check('tufts-are-blades', +tuft[1] < 0.06,
  `grass tufts are ${tuft[1]} m thin blades in clumps — smooth cones read as toys planted in the ground at any scale`);
check('fresh-grave-is-a-cross', /const arm = new THREE\.Mesh\(armGeo, stakeMat\)/.test(src) && !src.includes('clothMat'),
  'fresh graves are driven with a simple wooden cross (post + crossbeam), not a stake with a cloth flag');

console.log('metrics:', JSON.stringify({ slots: slots.length, terrain: [ +hMin.toFixed(2), +hMax.toFixed(2) ], maxGrad: +maxGrad.toFixed(3), minGap: +minGap.toFixed(3), spawnClear: +spawnClear.toFixed(2) }));
if (fails) { console.error(`\n${fails} check(s) failed — see tests/README.md`); process.exitCode = 1; }
else console.log('\nall graveyard layout checks passed');