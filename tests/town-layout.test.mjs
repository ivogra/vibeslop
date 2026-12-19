// THE QUIET TOWN layout verification — asserts the street grid, segmented road surfaces,
// lane dashes, streetlights, plaza furniture and park are self-consistent. No dependencies;
// the town layout is seeded (mulberry32) but this test only mirrors the *rule-driven*
// parts (constants, segment splitting, dash/lamp loops), never the random facade details.
//
// Layout CONSTANTS are read from js/scenes/town.js via regex: renaming or retyping a
// constant fails this test loudly instead of letting the mirror silently drift.
// The in-browser placement assertions (lamps on sidewalks, bench sitting) live in
// tests/smoke/town-smoke.mjs; this file is the fast, dependency-free twin. See tests/README.md.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(repoRoot, 'js', 'scenes', 'town.js'), 'utf8');

function grab(re, what) {
  const m = re.exec(src);
  if (!m) throw new Error(`could not find "${what}" in js/scenes/town.js — update tests/town-layout.test.mjs`);
  return m;
}
function grabAll(re, what) {
  const out = [...src.matchAll(re)];
  if (!out.length) throw new Error(`could not find "${what}" in js/scenes/town.js — update tests/town-layout.test.mjs`);
  return out;
}

const NS_ROADS = JSON.parse(grab(/const NS_ROADS = (\[[^\]]*\]);/, 'NS_ROADS')[1]);
const EW_ROADS = JSON.parse(grab(/const EW_ROADS = (\[[^\]]*\]);/, 'EW_ROADS')[1]);
const ROAD_W = +grab(/const ROAD_W = ([\d.]+);/, 'ROAD_W')[1];
const SIDEWALK = +grab(/const SIDEWALK = ([\d.]+);/, 'SIDEWALK')[1];
// FRONT is defined as an expression (ROAD_W / 2 + SIDEWALK) — evaluate whatever it says
// so the test follows the scene instead of hard-coding the answer.
const FRONT = Function('ROAD_W', 'SIDEWALK', `return ${grab(/const FRONT = ([^;]+);/, 'FRONT')[1].trim()};`)(ROAD_W, SIDEWALK);
const DEPTH = +grab(/const DEPTH = ([\d.]+);/, 'DEPTH')[1];
const NS_LEN = +grab(/const NS_LEN = (\d+);/, 'NS_LEN')[1];
const EW_LEN = +grab(/const EW_LEN = (\d+);/, 'EW_LEN')[1];
const MARGIN = +grab(/const MARGIN = ([\d.]+);/, 'MARGIN')[1];
const BOUNDS = { x: +grab(/Math\.abs\(x\) \+ hw > (\d+) \|\| Math\.abs\(z\) \+ hd > (\d+)\)/, 'rectFree x bound')[1], z: +grab(/Math\.abs\(x\) \+ hw > \d+ \|\| Math\.abs\(z\) \+ hd > (\d+)\)/, 'rectFree z bound')[1] };
const CLAMP = { x: +grab(/clamp\(p\.x, (-?\d+), (\d+)\)/, 'collide clamp x')[2], z: +grab(/clamp\(p\.z, (-?\d+), (\d+)\)/, 'collide clamp z')[2] };
const PLAZA_R = +grab(/plaza = new THREE\.Mesh\(new THREE\.CircleGeometry\(([\d.]+), 48\)/, 'plaza radius')[1];
const FOUNTAIN_PUSH = +grab(/if \(fd < ([\d.]+) && fd > 1e-4\)/, 'fountain push-out')[1];
const BENCH_R = +grab(/const bx = Math\.cos\(a\) \* ([\d.]+), bz = Math\.sin\(a\) \* \1/, 'bench radius')[1];
const BENCH_SEAT_Y = +grab(/const BENCH_SEAT_Y = ([\d.]+);/, 'bench seat height')[1];
const BENCH_LEN = +grab(/new THREE\.BoxGeometry\(([\d.]+), 0\.09, 0\.5\)/, 'bench seat length')[1];
const BILLBOARDS = grabAll(/addBillboard\((-?[\d.]+), (-?[\d.]+), '([^']+)',/g, 'billboards').map(m => ({ x: +m[1], z: +m[2], title: m[3] }));
const CAR_SPOTS = JSON.parse(grab(/const carSpots = (\[\[.*?\]\]);/, 'carSpots')[1]);
const CAR_COL = { hx: +grab(/buildings\.push\(\{ minX: cx - ([\d.]+), maxX: cx \+ \1, minZ: cz - ([\d.]+), maxZ: cz \+ \2 \}\)/, 'car collider half extents')[1], hz: +grab(/buildings\.push\(\{ minX: cx - [\d.]+, maxX: cx \+ [\d.]+, minZ: cz - ([\d.]+), maxZ: cz \+ \1 \}\)/, 'car collider hz')[1] };
const PARK = { w: +grab(/parkGround = new THREE\.Mesh\(new THREE\.PlaneGeometry\(([\d.]+), ([\d.]+)\)/, 'park width')[1], d: +grab(/parkGround = new THREE\.Mesh\(new THREE\.PlaneGeometry\([\d.]+, ([\d.]+)\)/, 'park depth')[1], x: +grab(/parkGround\.position\.set\((-?[\d.]+),/, 'park x')[1], z: +grab(/parkGround\.position\.set\([- \d.]+, [-\d.]+, (-?[\d.]+)\)/, 'park z')[1] };
const INPARK = grab(/return x - hw < (-?[\d.]+) && x \+ hw > (-?[\d.]+) && z - hd < (-?[\d.]+) && z \+ hd > (-?[\d.]+);/, 'inPark rect').slice(1).map(Number);
const PARK_TREES = grab(/parkTrees\.push\(\[(-?[\d.]+) \+ rand\(\) \* (\d+), (-?[\d.]+) \+ rand\(\) \* (\d+)\]\);/, 'parkTrees range').slice(1).map(Number);
const DASH = {
  nsZ: { from: +grab(/for \(let z = (-?\d+); z <= (\d+); z \+= 8\) \{\s*if \(EW_ROADS/, 'NS dash loop')[1], to: +grab(/for \(let z = (-?\d+); z <= (\d+); z \+= 8\)/, 'NS dash loop to')[2], step: 8 },
  ewX: { from: +grab(/for \(let x = (-?\d+); x <= (\d+); x \+= 8\)/, 'EW dash loop')[1], to: +grab(/for \(let x = (-?\d+); x <= (\d+); x \+= 8\)/, 'EW dash loop to')[2] },
  roadClear: +grab(/Math\.abs\(z - rz\) < (\d+)\)\) continue;\s*if \(rx === 0/, 'dash road clearance')[1],
  plazaClear: +grab(/rx === 0 && Math\.abs\(z\) < (\d+)\) continue;/, 'dash plaza clearance')[1]
};
const LAMPS = grabAll(/for \(let i = 0; i < (\d+); i\+\+\) \{\s*const z = -160 \+ i \* (\d+);/g, 'lamp loops').map(m => ({ count: +m[1], step: +m[2] }));
const LAMP_X = { main: +grab(/addLamp\(side \* ([\d.]+), z, side, true\)/, 'main lamp offset')[1], side: +grab(/addLamp\(rx \+ side \* ([\d.]+), z, side, false\)/, 'side lamp offset')[1] };
const LAMP_GUARD = { plaza: +grab(/Math\.abs\(z\) < (\d+) \|\| EW_ROADS/, 'lamp plaza guard')[1], road: +grab(/EW_ROADS\.some\(rz => Math\.abs\(z - rz\) < (\d+)\)/, 'lamp road guard')[1] };

// --- mirrored helpers ---
// Split a full span into segments, cutting out each gap range (mirrors the scene).
function segmentsExcluding([lo, hi], gaps) {
  const out = [];
  let cur = lo;
  for (const [a, b] of gaps.slice().sort((p, q) => p[0] - q[0])) {
    if (a > cur) out.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (cur < hi) out.push([cur, hi]);
  return out;
}
const overlaps = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;
const nsGaps = NS_ROADS.map(rx => [rx - ROAD_W / 2, rx + ROAD_W / 2]);
const ewGaps = EW_ROADS.map(rz => [rz - ROAD_W / 2, rz + ROAD_W / 2]);

// --- measurements ---
// 1. cross-street surfaces are segmented around the avenues: no coplanar overlap.
let ewOverlap = 0, ewTotal = 0;
for (const rz of EW_ROADS) {
  for (const [a, b] of segmentsExcluding([-EW_LEN / 2, EW_LEN / 2], nsGaps)) {
    ewTotal += b - a;
    for (const [g0, g1] of nsGaps) if (overlaps(a, b, g0, g1)) ewOverlap++;
  }
}
// sidewalk segments must avoid the cross-street carriageways too
let swOverlap = 0;
for (const rx of NS_ROADS) {
  for (const s of [-1, 1]) {
    for (const [a, b] of segmentsExcluding([-NS_LEN / 2, NS_LEN / 2], ewGaps)) {
      for (const [g0, g1] of ewGaps) if (overlaps(a, b, g0, g1)) swOverlap++;
    }
  }
}

// 2. lane dashes: mirror both loops, then check the exclusion rules hold for every dash.
const dashes = [];
for (const rx of NS_ROADS) {
  for (let z = DASH.nsZ.from; z <= DASH.nsZ.to; z += DASH.nsZ.step) {
    if (EW_ROADS.some(rz => Math.abs(z - rz) < DASH.roadClear)) continue;
    if (rx === 0 && Math.abs(z) < DASH.plazaClear) continue;
    dashes.push({ rx, z });
  }
}
for (const rz of EW_ROADS) {
  for (let x = DASH.ewX.from; x <= DASH.ewX.to; x += 8) {
    if (NS_ROADS.some(rx => Math.abs(x - rx) < DASH.roadClear)) continue;
    if (rz === 0 && Math.abs(x) < DASH.plazaClear) continue;
    dashes.push({ x, rz });
  }
}
// Geometric invariants (not the scene's conservative dash guards): a dash may never
// sit on a crossing carriageway or inside the plaza disc.
const dashBad = dashes.filter(d =>
  d.rx !== undefined
    ? (EW_ROADS.some(rz => Math.abs(d.z - rz) < ROAD_W / 2) || (d.rx === 0 && Math.abs(d.z) < PLAZA_R))
    : (NS_ROADS.some(rx => Math.abs(d.x - rx) < ROAD_W / 2) || (d.rz === 0 && Math.abs(d.x) < PLAZA_R)));

// 3. streetlights: mirror both loops; every pole must stand on its avenue's sidewalk
//    strip and never in a carriageway or the plaza (the intersection-lamp regression).
const lamps = [];
if (LAMPS.length !== 2) throw new Error('expected two lamp loops in js/scenes/town.js');
for (let i = 0; i < LAMPS[0].count; i++) {
  const z = -160 + i * LAMPS[0].step;
  if (Math.abs(z) < LAMP_GUARD.plaza) continue;
  if (EW_ROADS.some(rz => Math.abs(z - rz) < LAMP_GUARD.road)) continue;
  const side = i % 2 === 0 ? -1 : 1;
  lamps.push({ x: side * LAMP_X.main, z, road: 0 });
}
for (const rx of [-56, 56]) {
  for (let i = 0; i < LAMPS[1].count; i++) {
    const z = -160 + i * LAMPS[1].step;
    if (Math.abs(z) < LAMP_GUARD.plaza || EW_ROADS.some(rz => Math.abs(z - rz) < LAMP_GUARD.road)) continue;
    const side = i % 2 === 0 ? 1 : -1;
    lamps.push({ x: rx + side * LAMP_X.side, z, road: rx });
  }
}
// Geometric invariants, independent of the scene's (conservative) guard constants:
// a pole must stand on its avenue's sidewalk strip, never on a cross-street
// carriageway and never inside the plaza disc (the intersection-lamp regression).
const lampBad = lamps.filter(l => {
  const dx = Math.abs(l.x - l.road);
  const onSidewalk = dx >= ROAD_W / 2 && dx <= ROAD_W / 2 + SIDEWALK;
  const offCrossRoad = EW_ROADS.every(rz => Math.abs(l.z - rz) >= ROAD_W / 2);
  const offPlaza = Math.hypot(l.x, l.z) >= PLAZA_R;
  return !(onSidewalk && offCrossRoad && offPlaza);
});

// 4. benches, billboards, cars, park.
const benchChord = 2 * BENCH_R * Math.sin(Math.PI / 4 / 2);   // adjacent benches are 45° apart
const carBad = CAR_SPOTS.filter(([cx, cz]) => {
  const onRoad = NS_ROADS.some(rx => Math.abs(cx - rx) <= ROAD_W / 2) || EW_ROADS.some(rz => Math.abs(cz - rz) <= ROAD_W / 2);
  const plazaDist = Math.hypot(cx, cz) - Math.hypot(CAR_COL.hx, CAR_COL.hz);
  return !onRoad || plazaDist < PLAZA_R;
});
const parkRect = { minX: PARK.x - PARK.w / 2, maxX: PARK.x + PARK.w / 2, minZ: PARK.z - PARK.d / 2, maxZ: PARK.z + PARK.d / 2 };
const inParkRect = { minX: INPARK[1], maxX: INPARK[0], minZ: INPARK[3], maxZ: INPARK[2] };
const parkTreeRange = { x0: PARK_TREES[0], x1: PARK_TREES[0] + PARK_TREES[1], z0: PARK_TREES[2], z1: PARK_TREES[2] + PARK_TREES[3] };

// --- assertions (hard failures are things that would break gameplay or the scene) ---
let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!ok) fails++; };

check('grid-constants', FRONT === ROAD_W / 2 + SIDEWALK && NS_ROADS.every(r => NS_ROADS.includes(-r)) && EW_ROADS.every(r => EW_ROADS.includes(-r)), `FRONT = ROAD_W/2 + SIDEWALK = ${FRONT}; the road grid is symmetric about both axes`);
check('building-bounds-inside-clamp', BOUNDS.x < CLAMP.x && BOUNDS.z < CLAMP.z, `buildings stay within ±${BOUNDS.x}/±${BOUNDS.z} m, inside the ±${CLAMP.x}/±${CLAMP.z} m movement clamp`);
check('cross-streets-segmented', ewOverlap === 0 && Math.abs(ewTotal - EW_ROADS.length * (EW_LEN - nsGaps.length * ROAD_W)) < 1e-9, `no cross-street surface overlaps an avenue carriageway (z-fight guard); ${EW_ROADS.length} streets tile ${ewTotal / EW_ROADS.length} m of road each`);
check('sidewalks-segmented', swOverlap === 0, `avenue sidewalk strips never overlap a cross-street carriageway`);
check('sidewalk-strip-clear-of-road', SIDEWALK > 0 && ROAD_W / 2 + SIDEWALK <= FRONT, `sidewalk band [${ROAD_W / 2}, ${ROAD_W / 2 + SIDEWALK}] m sits between carriageway and building front line (${FRONT} m)`);
check('lane-dashes-clear', dashBad.length === 0 && dashes.length > 40, `${dashes.length} lane dashes, none on a crossing carriageway (±${ROAD_W / 2} m) or inside the plaza disc (r=${PLAZA_R} m)`);
check('lamps-on-sidewalks', lampBad.length === 0 && lamps.length >= 12, `${lamps.length} streetlight poles, every one on a sidewalk strip and clear of intersections and the plaza`);
check('benches-reachable', BENCH_R > FOUNTAIN_PUSH && BENCH_R < PLAZA_R, `plaza benches at r=${BENCH_R} m stand between the fountain push-out (${FOUNTAIN_PUSH} m) and the plaza rim (${PLAZA_R} m)`);
check('benches-spaced', benchChord > BENCH_LEN, `adjacent benches keep a ${benchChord.toFixed(2)} m chord — wider than the ${BENCH_LEN} m seat`);
check('benches-sittable', BENCH_SEAT_Y > 0.35 && BENCH_SEAT_Y < 0.75, `seat plank at ${BENCH_SEAT_Y} m is a believable seat height`);
check('billboards-in-plaza', BILLBOARDS.length === 2 && BILLBOARDS.every(b => { const d = Math.hypot(b.x, b.z); return d > FOUNTAIN_PUSH && d < PLAZA_R; }), `both billboards stand inside the plaza, clear of the fountain`);
check('cars-on-roads', carBad.length === 0, `${CAR_SPOTS.length} parked cars, every one on a carriageway and clear of the plaza`);
check('park-rejection-covers-ground', inParkRect.minX <= parkRect.minX && inParkRect.maxX >= parkRect.maxX && inParkRect.minZ <= parkRect.minZ && inParkRect.maxZ >= parkRect.maxZ, `the inPark() rejection rect contains the whole park ground (${parkRect.minX}..${parkRect.maxX} × ${parkRect.minZ}..${parkRect.maxZ})`);
check('park-trees-inside', parkTreeRange.x0 >= parkRect.minX && parkTreeRange.x1 <= parkRect.maxX && parkTreeRange.z0 >= parkRect.minZ && parkTreeRange.z1 <= parkRect.maxZ, `park pines (x ${parkTreeRange.x0}..${parkTreeRange.x1}, z ${parkTreeRange.z0}..${parkTreeRange.z1}) stay inside the park`);

console.log('metrics:', JSON.stringify({ dashes: dashes.length, lamps: lamps.length, billboards: BILLBOARDS.map(b => b.title), parkRect, cars: CAR_SPOTS.length }));
if (fails) { console.error(`\n${fails} check(s) failed — see tests/README.md`); process.exitCode = 1; }
else console.log('\nall town layout checks passed');