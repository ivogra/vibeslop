// THE OLD FOREST layout verification — asserts the lake basin, tree ring, props and spawn
// area are self-consistent, walkable and visually clean. No dependencies; deterministic
// (seeded RNG for the mirrored tree loop) so results are reproducible.
//
// Layout CONSTANTS are read from js/scenes/forest.js via regex: renaming or retyping a
// constant fails this test loudly instead of letting the mirror silently drift.
// The mirrored MATH duplicates the scene's groundH closure — if you restructure it,
// update this file too (see tests/README.md).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(repoRoot, 'js', 'scenes', 'forest.js'), 'utf8');
const worldgenSrc = readFileSync(join(repoRoot, 'js', 'world', 'worldgen.js'), 'utf8');

function grab(re, what, text = src, file = 'js/scenes/forest.js') {
  const m = re.exec(text);
  if (!m) throw new Error(`could not find "${what}" in ${file} — update tests/forest-layout.test.mjs`);
  return m;
}

const LAKE = { x: +grab(/const lakeC = new THREE\.Vector2\(([-\d.]+), ([-\d.]+)\)/, 'lakeC')[1], y: +grab(/const lakeC = new THREE\.Vector2\(([-\d.]+), ([-\d.]+)\)/, 'lakeC')[2] };
const LAKE_R = +grab(/const lakeR = ([\d.]+);/, 'lakeR')[1];
const WATER_Y = +grab(/const WATER_Y = ([-\d.]+);/, 'water level')[1];
const LAKE_BED = +grab(/const LAKE_BED = ([-\d.]+);/, 'lake bed')[1];
const LAKE_BANK = +grab(/const LAKE_BANK = ([-\d.]+);/, 'lake bank')[1];
// load-bearing lines of the lake height field, pinned so deleting them fails the test
// instead of passing against a stale mirror (the floating-water regression guard)
const LAKE_ZONE = { r: +grab(/const m = 1 - sm\(dL, (\d+), (\d+)\);/, 'lake ownership mask')[1], fade: +grab(/const m = 1 - sm\(dL, (\d+), (\d+)\);/, 'lake ownership mask')[2] };
const BOWL = { rise: +grab(/const bowlH = THREE\.MathUtils\.lerp\(LAKE_BED, LAKE_BANK, sm\(dL, (\d+), (\d+)\)\);/, 'bowl rise')[1], bank: +grab(/const bowlH = THREE\.MathUtils\.lerp\(LAKE_BED, LAKE_BANK, sm\(dL, (\d+), (\d+)\)\);/, 'bowl rise')[2] };
const WATER_R = +grab(/new THREE\.CircleGeometry\(([\d.]+), 72\)/, 'water disc radius')[1];
const TREE_TRIES = +grab(/i < (\d+) && treePos\.length < (\d+)/, 'tree tries')[1];
const TREE_COUNT = +grab(/i < \d+ && treePos\.length < (\d+)/, 'tree count')[1];
const TREE_BAND = { span: +grab(/const r = Math\.random\(\) \* (\d+) \+ (\d+);/, 'tree radius band')[1], base: +grab(/const r = Math\.random\(\) \* (\d+) \+ (\d+);/, 'tree radius band')[2] };
const TREE_ORIGIN_MIN = +grab(/if \(Math\.hypot\(x, z\) < (\d+)\) continue;/, 'tree origin exclusion')[1];
const TREE_LAKE_MARGIN = +grab(/lakeC\.distanceTo\(new THREE\.Vector2\(x, z\)\) < lakeR \+ (\d+)/, 'tree lake margin')[1];
const LAKE_PUSH = +grab(/if \(dL < ([\d.]+) && dL > 1e-4\)/, 'lake push-out radius')[1];
const WORLD_CLAMP = +grab(/if \(dC > (\d+)\)/, 'world clamp')[1];
const SPAWN = { x: +grab(/this\.spawn = new THREE\.Vector3\(([-\d.]+), ([-\d.]+), ([-\d.]+)\)/, 'spawn x')[1], z: +grab(/this\.spawn = new THREE\.Vector3\(([-\d.]+), ([-\d.]+), ([-\d.]+)\)/, 'spawn z')[3] };
const LOG = { x: +grab(/log\.position\.set\(([-\d.]+), groundH\([^)]*\) \+ [\d.]+, ([-\d.]+)\)/, 'log x')[1], z: +grab(/log\.position\.set\(([-\d.]+), groundH\([^)]*\) \+ [\d.]+, ([-\d.]+)\)/, 'log z')[2] };
const STUMP = { x: +grab(/stump\.position\.set\(([-\d.]+), groundH\([^)]*\) \+ [\d.]+, ([-\d.]+)\)/, 'stump x')[1], z: +grab(/stump\.position\.set\(([-\d.]+), groundH\([^)]*\) \+ [\d.]+, ([-\d.]+)\)/, 'stump z')[2] };
const MEADOW = { hx: +grab(/Math\.random\(\) \* (\d+) - 26/, 'meadow firefly half-width', worldgenSrc, 'js/world/worldgen.js')[1], hz: +grab(/Math\.random\(\) \* (\d+) - 58/, 'meadow firefly half-depth', worldgenSrc, 'js/world/worldgen.js')[1] };

// --- mirrored terrain math (must stay in sync with the scene closure) ---
const sm = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function groundH(wx, wz) {
  let u = Math.sin(wx * 0.12) * Math.cos(wz * 0.10) * 1.5 +
          Math.sin(wx * 0.05 + wz * 0.07) * 1.0 +
          Math.sin(wx * 0.31) * Math.sin(wz * 0.27) * 0.3;
  u *= sm(Math.hypot(wx, wz), 6, 26);
  const dL = Math.hypot(wx - LAKE.x, wz - LAKE.y);
  const m = 1 - sm(dL, LAKE_ZONE.r, LAKE_ZONE.fade);
  const bowlH = lerp(LAKE_BED, LAKE_BANK, sm(dL, BOWL.rise, BOWL.bank));
  return lerp(u, bowlH, m);
}

// --- mirrored tree placement loop (seeded; the scene uses Math.random) ---
const mulberry = (a) => { let v = a; return () => { v |= 0; v = v + 0x6D2B79F5 | 0; let t = Math.imul(v ^ v >>> 15, 1 | v); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const rand = mulberry(987654321);
const treePos = [];
for (let i = 0; i < TREE_TRIES && treePos.length < TREE_COUNT; i++) {
  const a = rand() * Math.PI * 2;
  const r = rand() * TREE_BAND.span + TREE_BAND.base;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  if (Math.hypot(x, z) < TREE_ORIGIN_MIN) continue;
  if (Math.hypot(x - LAKE.x, z - LAKE.y) < LAKE_R + TREE_LAKE_MARGIN) continue;
  treePos.push([x, z]);
}

// --- measurements ---
const lakeBed = groundH(LAKE.x, LAKE.y);
const shoreH = groundH(LAKE.x, LAKE.y - 20);

// Per direction: is the water disc's rim buried, and where does the waterline cross?
// (The old additive dip had directions with no waterline at all — the flat disc's rim
// floated over dry land there. A submerged-area grid could not see that: those directions
// counted as "submerged" even though the water hung over a drop.)
let rimMin = Infinity, maxWaterline = 0, floatingDirs = 0;
for (let i = 0; i < 144; i++) {
  const a = (i / 144) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  rimMin = Math.min(rimMin, groundH(LAKE.x + ca * WATER_R, LAKE.y + sa * WATER_R));
  let prev = groundH(LAKE.x, LAKE.y), found = null;
  for (let r = 0.25; r <= 25; r += 0.25) {
    const h = groundH(LAKE.x + ca * r, LAKE.y + sa * r);
    if (prev < WATER_Y && h >= WATER_Y) { found = r; break; }
    prev = h;
  }
  if (found === null) floatingDirs++;
  else maxWaterline = Math.max(maxWaterline, found);
}

let minTreeLake = Infinity, minTreeOrigin = Infinity;
for (const [x, z] of treePos) {
  minTreeLake = Math.min(minTreeLake, Math.hypot(x - LAKE.x, z - LAKE.y));
  minTreeOrigin = Math.min(minTreeOrigin, Math.hypot(x, z));
}

const dryLand = (p) => Math.hypot(p.x - LAKE.x, p.z - LAKE.y) > LAKE_PUSH && Math.hypot(p.x, p.z) < WORLD_CLAMP;

// steepest terrain gradient: meadow outside the lake zone, and the shore ring the
// player can actually stand in (between the push-out ring and the lake zone's edge)
const grad = (x, z) => { const e = 0.1; return Math.hypot(
  (groundH(x + e, z) - groundH(x - e, z)) / (2 * e),
  (groundH(x, z + e) - groundH(x, z - e)) / (2 * e)); };
let maxGrad = 0, bankGrad = 0;
for (let x = -WORLD_CLAMP; x <= WORLD_CLAMP; x += 1) {
  for (let z = -WORLD_CLAMP; z <= WORLD_CLAMP; z += 1) {
    if (Math.hypot(x, z) > WORLD_CLAMP) continue;
    const dL = Math.hypot(x - LAKE.x, z - LAKE.y);
    if (dL >= LAKE_PUSH && dL <= LAKE_ZONE.fade) bankGrad = Math.max(bankGrad, grad(x, z));
    if (dL < LAKE_ZONE.fade) continue;
    maxGrad = Math.max(maxGrad, grad(x, z));
  }
}

// --- assertions (hard failures are things that would break gameplay or the scene) ---
let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!ok) fails++; };

check('lake-holds-water', lakeBed < WATER_Y, `lake bed at ${lakeBed.toFixed(2)} m sits below the water surface at ${WATER_Y} m`);
check('lake-bank-above-water', LAKE_BANK > WATER_Y + 0.25 && LAKE_BED < WATER_Y, `lake bed ${LAKE_BED} m is below the waterline ${WATER_Y} m and the bank ${LAKE_BANK} m above it — the shore can't be washed through`);
check('shore-above-basin', shoreH > lakeBed, `shore (${shoreH.toFixed(2)} m) rises above the lake bed (${lakeBed.toFixed(2)} m)`);
check('water-rim-buried', rimMin > WATER_Y + 0.25, `the lowest terrain at the water-disc rim (r=${WATER_R} m) is ${rimMin.toFixed(2)} m — ${(rimMin - WATER_Y).toFixed(2)} m above the water surface, so no edge floats (the old additive-dip bug)`);
check('waterline-inside-disc', floatingDirs === 0 && maxWaterline < WATER_R - 1, `all 144 directions have a waterline inside the disc (widest ${maxWaterline.toFixed(2)} m vs rim ${WATER_R} m, floating directions: ${floatingDirs})`);
check('waterline-at-lake-radius', Math.abs(maxWaterline - LAKE_R) < 1.5, `the visible waterline (r=${maxWaterline.toFixed(2)} m) matches the lake radius r=${LAKE_R} m`);
check('water-disc-wider-than-lake', WATER_R > LAKE_R, `water disc r=${WATER_R} m covers the lake radius r=${LAKE_R} m`);
check('swim-proof', LAKE_PUSH > WATER_R, `player push-out ring (${LAKE_PUSH} m) fully contains the water surface (${WATER_R} m) — the lake can't be waded`);
check('tree-ring-full', treePos.length === TREE_COUNT, `${treePos.length}/${TREE_COUNT} pines placed within ${TREE_TRIES} tries`);
check('trees-avoid-lake', minTreeLake >= LAKE_R + TREE_LAKE_MARGIN - 1e-9, `nearest pine is ${minTreeLake.toFixed(2)} m from the lake centre (rule ≥ ${LAKE_R + TREE_LAKE_MARGIN} m)`);
check('trees-avoid-clearing', minTreeOrigin >= TREE_ORIGIN_MIN - 1e-9, `nearest pine is ${minTreeOrigin.toFixed(2)} m from the spawn clearing (rule ≥ ${TREE_ORIGIN_MIN} m)`);
check('log-dry-land', dryLand(LOG), `fallen log at (${LOG.x}, ${LOG.z}) is on dry land inside the world clamp`);
check('stump-dry-land', dryLand(STUMP), `stump at (${STUMP.x}, ${STUMP.z}) is on dry land inside the world clamp`);
check('spawn-safe', Math.hypot(SPAWN.x - LAKE.x, SPAWN.z - LAKE.y) > LAKE_PUSH && Math.hypot(SPAWN.x, SPAWN.z) < WORLD_CLAMP && Number.isFinite(groundH(SPAWN.x, SPAWN.z)), `spawn (${SPAWN.x}, ${SPAWN.z}) is on dry, walkable ground`);
check('meadow-fireflies-cover-spawn', Math.abs(SPAWN.x) <= MEADOW.hx && Math.abs(SPAWN.z) <= MEADOW.hz, `the firefly meadow patch (±${MEADOW.hx} × ±${MEADOW.hz} m) contains the spawn point`);
check('meadow-walkable', maxGrad < 0.6, `steepest gradient outside the lake zone (dL ≥ ${LAKE_ZONE.fade} m) is ${maxGrad.toFixed(3)} (gentle meadow)`);
check('lake-bank-walkable', bankGrad < 0.6, `steepest gradient on the walkable shore ring (${LAKE_PUSH}–${LAKE_ZONE.fade} m from the lake centre) is ${bankGrad.toFixed(3)}`);

console.log('metrics:', JSON.stringify({ lakeBed: +lakeBed.toFixed(3), shoreH: +shoreH.toFixed(3), rimMin: +rimMin.toFixed(3), maxWaterline: +maxWaterline.toFixed(2), floatingDirs, trees: treePos.length, meadowGrad: +maxGrad.toFixed(3), bankGrad: +bankGrad.toFixed(3) }));
if (fails) { console.error(`\n${fails} check(s) failed — see tests/README.md`); process.exitCode = 1; }
else console.log('\nall forest layout checks passed');