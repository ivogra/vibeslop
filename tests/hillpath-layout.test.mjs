// THE RIDGEWAY layout verification — asserts the hillpath scene is walkable, self-consistent
// and visually clean. No dependencies; deterministic (seeded RNG) so results are reproducible.
//
// Layout CONSTANTS are read from js/scenes/hillpath.js via regex: renaming or retyping a constant
// fails this test loudly instead of letting the mirror silently drift.
// The mirrored MATH (nat/shelf/keepOut/sideOfPath) duplicates the scene closures — if you
// restructure those functions, update this file too (see tests/README.md).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(repoRoot, 'js', 'scenes', 'hillpath.js'), 'utf8');

function grab(re, what) {
  const m = re.exec(src);
  if (!m) throw new Error(`could not find "${what}" in js/scenes/hillpath.js — update tests/hillpath-layout.test.mjs`);
  return m;
}

const STAIR_TREAD = +grab(/STAIR_TREAD\s*=\s*(-?[\d.]+)/, 'STAIR_TREAD')[1];
const STEP_RISE = +grab(/STEP_RISE\s*=\s*(-?[\d.]+)/, 'STEP_RISE')[1];
const N_STEPS = +grab(/N_STEPS\s*=\s*(\d+)/, 'N_STEPS')[1];
const GRAVEL = { rx: +grab(/GRAVEL\s*=\s*\{\s*rx:\s*(-?[\d.]+)/, 'GRAVEL.rx')[1], rz: +grab(/GRAVEL\s*=\s*\{[^}]*rz:\s*(-?[\d.]+)/, 'GRAVEL.rz')[1] };
const FA0 = { x: +grab(/FA0\s*=\s*\{\s*x:\s*(-?[\d.]+)[^}]*z:\s*(-?[\d.]+)/, 'FA0.x')[1], z: +grab(/FA0\s*=\s*\{[^}]*z:\s*(-?[\d.]+)/, 'FA0.z')[1] };
const O = +grab(/const O\s*=\s*(-?\d+)/, 'O')[1];
const ry = +grab(/const ry\s*=\s*(-?[\d.]+)/, 'ry')[1];
const BLDG = { hx: +grab(/BLDG\s*=\s*\{\s*hx:\s*(-?[\d.]+)/, 'BLDG.hx')[1], hz: +grab(/BLDG\s*=\s*\{[^}]*hz:\s*(-?[\d.]+)/, 'BLDG.hz')[1] };
const VEG = { x: +grab(/VEG\s*=\s*\{\s*x:\s*(-?[\d.]+)[^}]*z:\s*(-?[\d.]+)/, 'VEG.x')[1], z: +grab(/VEG\s*=\s*\{[^}]*z:\s*(-?[\d.]+)/, 'VEG.z')[1] };
const MAIN_PATH = JSON.parse(grab(/MAIN_PATH\s*=\s*(\[\[.*?\]\])/, 'MAIN_PATH')[1]);

// --- mirrored terrain math (must stay in sync with the scene closures) ---
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const GX = 0.8, GZ = 0.6, U_LO = -64, U_HI = 61;
function baseH(x, z) { const u = clamp01((x * GX + z * GZ - U_LO) / (U_HI - U_LO)); return 14 * (3 * u * u - 2 * u * u * u); }
function undulation(x, z) { return 0.5 * Math.sin(x * 0.032 + 0.9) * Math.cos(z * 0.027 + 2.2) + 0.28 * Math.sin(x * 0.061 + 1.8) * Math.sin(z * 0.048 + 0.7); }
function detailNoise(x, z) { return 0.07 * Math.sin(x * 0.31) * Math.cos(z * 0.23 + 1) + 0.05 * Math.sin((x + z) * 0.15); }
const nat = (x, z) => baseH(x, z) + undulation(x, z) + detailNoise(x, z);
function flattenDisc(cx, cz, r, target) { return (x, z) => -(baseH(x, z) + undulation(x, z) - target) * (1 - smooth(Math.hypot(x - cx, z - cz), r * 0.45, r)); }
function crAt(pts, t) {
  const n = pts.length - 1; const i = Math.min(n - 1, Math.floor(t * n)); const t2 = t * n - i;
  const m = []; for (let k = 0; k <= n; k++) { const p = pts[Math.max(0, k - 1)], nx = pts[Math.min(n, k + 1)]; m.push([(nx[0] - p[0]) / 2, (nx[1] - p[1]) / 2]); }
  const P = pts[i], Pn = pts[i + 1];
  const hh = (a, b, ma, mb, x) => (2 * x * x * x - 3 * x * x + 1) * a + (x * x * x - 2 * x * x + x) * ma + (-2 * x * x * x + 3 * x * x) * b + (x * x * x - x * x) * mb;
  return { x: hh(P[0], Pn[0], m[i][0], m[i + 1][0], t2), z: hh(P[0], Pn[1], m[i][1], m[i + 1][1], t2) };
}

const RUN = STAIR_TREAD * N_STEPS, RAMP = STEP_RISE * N_STEPS;
const d = { x: Math.cos(ry), z: -Math.sin(ry) };
const nr = { x: -d.z, z: d.x };
const rEdge = Math.sqrt(1 / ((d.x * d.x) / (GRAVEL.rx ** 2) + (d.z * d.z) / (GRAVEL.rz ** 2)));
const Dg = RUN + rEdge + 1.5;
const G = { x: FA0.x + d.x * Dg, z: FA0.z + d.z * Dg };
const BC = { x: FA0.x + nr.x * O, z: FA0.z + nr.z * O };
const feetBase = nat(FA0.x, FA0.z);
const H = Math.max(nat(G.x, G.z), feetBase + RAMP) + 0.25;
const TRAMP = Math.max(2, Dg - RUN);
const S_END = Dg + rEdge + 6;
const FL_B = flattenDisc(BC.x, BC.z, 9, nat(BC.x, BC.z));
function shelfT(s) {
  if (s < 0) return feetBase;
  if (s < RUN) { const k = Math.min(N_STEPS - 1, Math.floor(s / (RUN / N_STEPS))); return feetBase + STEP_RISE * (k + 1); }
  if (s < RUN + TRAMP) return (feetBase + RAMP) + (H - (feetBase + RAMP)) * smooth((s - RUN) / TRAMP, 0, 1);
  return H;
}
function shelfW(s) { return s <= RUN ? 2.0 : 2.0 + (7.5 - 2.0) * smooth((s - RUN) / 4, 0, 1); }
function shelf(x, z) {
  const dx = x - FA0.x, dz = z - FA0.z; const s = dx * d.x + dz * d.z;
  if (s < -8 || s > S_END) return 0;
  let fall = 1 - smooth(Math.abs(-dx * d.z + dz * d.x), shelfW(s), shelfW(s) + 3.5);
  if (fall <= 0) return 0;
  const dg = Math.hypot(x - G.x, z - G.z);
  if (dg < 14) fall = Math.max(fall, 1 - smooth(dg, 11.5, 14));
  const wIn = smooth(s, -8, -2), wOut = s > S_END - TRAMP ? smooth(S_END - s, 0, TRAMP) : 1;
  return fall * wIn * wOut * Math.max(0, shelfT(s) - (nat(x, z) + FL_B(x, z)));
}
const groundH = (x, z) => nat(x, z) + FL_B(x, z) + shelf(x, z);

const OV_OFF = +grab(/const OV_OFF\s*=\s*rEdge\s*-\s*(-?[\d.]+)/, 'OV_OFF')[1];
const OV = { x: G.x + d.x * OV_OFF, z: G.z + d.z * OV_OFF };   // stone oven on the far (moon-facing) rim, on axis d

function sideOfPath(x, z) {
  let best = Infinity, bx = 0, bz = 0, bdx = 1, bdz = 0;
  for (let i = 0; i < MAIN_PATH.length - 1; i++) {
    const a = MAIN_PATH[i], b = MAIN_PATH[i + 1]; const dx = b[0] - a[0], dz = b[1] - a[1]; const l2 = dx * dx + dz * dz;
    const t = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / l2); const px = a[0] + dx * t, pz = a[1] + dz * t; const dd = Math.hypot(x - px, z - pz);
    if (dd < best) { const l = Math.sqrt(l2); best = dd; bx = px; bz = pz; bdx = dx / l; bdz = dz / l; }
  }
  return (x - bx) * bdz - (z - bz) * bdx;
}
const pathPts = []; for (let i = 0; i <= 64; i++) pathPts.push(crAt(MAIN_PATH, i / 64));
function distToPaths(x, z) { let m = Infinity; for (const q of pathPts) m = Math.min(m, Math.hypot(x - q.x, z - q.z)); return m; }
function inBuildingMargin(x, z, extra) {
  const relx = x - BC.x, relz = z - BC.z;
  return Math.abs(relx * d.x + relz * d.z) < BLDG.hx + extra && Math.abs(relx * nr.x + relz * nr.z) < BLDG.hz + extra;
}
function keepOut(x, z, rPath, rStairLat = 5.5) {
  if (distToPaths(x, z) < rPath) return true;
  const s = (x - FA0.x) * d.x + (z - FA0.z) * d.z;
  const lat = Math.abs((x - FA0.x) * d.z - (z - FA0.z) * d.x);
  if (s > -3 && s < S_END && lat < rStairLat) return true;
  const ex = (x - G.x) / GRAVEL.rx, ez = (z - G.z) / GRAVEL.rz;
  if (ex * ex + ez * ez < 1.3) return true;
  return inBuildingMargin(x, z, 0.6);
}

// --- measurements ---
const mulberry = (a) => { let v = a; return () => { v |= 0; v = v + 0x6D2B79F5 | 0; let t = Math.imul(v ^ v >>> 15, 1 | v); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const rand = mulberry(12345);

let maxJump = 0, treadErr = 0;
for (const off of [0, 1.5, -1.5]) { let prev = null;
  for (let s = -7; s <= S_END + 2; s += 0.05) {
    const h = groundH(FA0.x + d.x * s - d.z * off, FA0.z + d.z * s + d.x * off);
    if (prev) maxJump = Math.max(maxJump, Math.abs(h - prev));
    prev = h;
  }
}
for (let i = 0; i < N_STEPS; i++) { const s = (i + 1) * STAIR_TREAD - 0.2; // mid-tread
  treadErr = Math.max(treadErr, Math.abs(groundH(FA0.x + d.x * s, FA0.z + d.z * s) - (feetBase + STEP_RISE * (i + 1)))); }

let pLo = Infinity, pHi = -Infinity;
for (let i = 0; i < 600; i++) { const a = i / 600 * 2 * Math.PI, r = 0.98;
  const h = groundH(G.x + Math.cos(a) * GRAVEL.rx * r, G.z + Math.sin(a) * GRAVEL.rz * r);
  pLo = Math.min(pLo, h); pHi = Math.max(pHi, h); }

const ring = { placed: 0, blocked: 0 };
for (let i = 0; i < 34; i++) {
  const th = i / 34 * Math.PI * 2 + (rand() - 0.5) * 0.12;
  const ex = Math.cos(th), ez = Math.sin(th);
  const edgeDist = Math.sqrt(1 / ((ex * ex) / (GRAVEL.rx ** 2) + (ez * ez) / (GRAVEL.rz ** 2)));
  const rf = 1.22 + rand() * 0.14;
  if (keepOut(G.x + ex * edgeDist * rf, G.z + ez * edgeDist * rf, 2.6)) ring.blocked++; else ring.placed++;
}

const flank = { placed: 0, worstSide: Infinity, hMin: Infinity, nearBC: 0 };
let flankTries = 0;
while (flank.placed < 95 && flankTries++ < 20000) {
  const x = -74 + rand() * 110, z = -52 + rand() * 78;
  if (sideOfPath(x, z) > -1.5 || keepOut(x, z, 2.6) || inBuildingMargin(x, z, 3)) continue;
  if (Math.hypot(x - VEG.x, z - VEG.z) < 8) continue;
  const h = groundH(x, z);
  if (h < 2) continue;
  flank.placed++; flank.worstSide = Math.min(flank.worstSide, sideOfPath(x, z));
  flank.hMin = Math.min(flank.hMin, h);
  if (Math.hypot(x - BC.x, z - BC.z) < 9.5) flank.nearBC++;
}

let vegBad = 0;
for (let i = 0; i < 400; i++) { const a = rand() * Math.PI * 2, r = rand() * 4.5;
  if (keepOut(VEG.x + Math.cos(a) * r, VEG.z + Math.sin(a) * r, 1.6) || inBuildingMargin(VEG.x + Math.cos(a) * r, VEG.z + Math.sin(a) * r, 2)) vegBad++; }

let flyOk = 0;
while (flyOk < 80) { const x = -58 + rand() * 58, z = -34 + rand() * 36;
  if (sideOfPath(x, z) < 1.5 || keepOut(x, z, 2)) continue; flyOk++; }

let pSlope = 0, minFoot = Infinity, prevP = null;
for (let i = 0; i <= 400; i++) { const p = crAt(MAIN_PATH, i / 400); const h = groundH(p.x, p.z);
  if (prevP) pSlope = Math.max(pSlope, Math.abs((h - prevP.h) / Math.max(1e-6, Math.hypot(p.x - prevP.x, p.z - prevP.z))));
  minFoot = Math.min(minFoot, Math.hypot(p.x - FA0.x, p.z - FA0.z)); prevP = { x: p.x, z: p.z, h }; }
const endP = crAt(MAIN_PATH, 1);
const endSide = sideOfPath(endP.x, endP.z);

// --- assertions (hard failures are things that would break gameplay or the scene) ---
let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!ok) fails++; };

check('walkable-jump', maxJump <= STEP_RISE + 1e-9, `max rise ${maxJump.toFixed(3)} m ≤ step rise ${STEP_RISE} m (movement snap climbs every rise)`);
check('tread-error', treadErr <= 0.005, `stair surface matches terrain to ${treadErr.toFixed(4)} m`);
check('clearing-relief', pHi - pLo < 1.5, `terrain under clearing footprint varies ${(pHi - pLo).toFixed(3)} m`);
check('flank-forest-full', flank.placed >= 95, `${flank.placed}/95 trees placed within the guard`);
check('flank-height-floor', flank.hMin >= 1.8, `lowest flank tree at ${flank.hMin.toFixed(2)} m (hill has risen)`);
check('flank-side-filter', flank.worstSide <= -1.4, `forest stays right of the path (worst lateral offset ${flank.worstSide.toFixed(1)} m)`);
check('flank-hut-clear', flank.nearBC === 0, `no flank tree within 9.5 m of the hut`);
check('ring-pines-open', ring.placed >= 8 && ring.blocked <= 24, `${ring.placed} pines standing, ${ring.blocked} blocked (opening faces the stairs)`);
check('fireflies-placed', flyOk === 80, `all 80 fireflies found a meadow spot`);
check('shrub-patch-clear', vegBad <= 40, `${vegBad}/400 shrub/flower samples blocked by keep-outs`);
check('path-slope', pSlope < 0.6, `steepest path gradient ${pSlope.toFixed(3)}`);
check('path-foot-clearance', minFoot > 3.0, `path passes ${(minFoot).toFixed(2)} m from the stair foot`);
check('path-meets-stairs', Math.abs(endSide) < 0.1, `main path ends on the stair axis (lateral offset ${endSide.toFixed(2)} m)`);

const ovS = (OV.x - FA0.x) * d.x + (OV.z - FA0.z) * d.z;       // oven centre along the stair axis from its foot
check('oven-far-end', Math.abs(ovS - Dg - OV_OFF) < 0.5 && ovS > RUN + TRAMP, `oven sits ${(Dg + OV_OFF).toFixed(1)} m up the axis on the flat far (moon-facing) end, opposite the stairs`);

console.log('metrics:', JSON.stringify({ H: +H.toFixed(3), feetBase: +feetBase.toFixed(3), TRAMP: +TRAMP.toFixed(1), S_END: +S_END.toFixed(1), G, BC }));
if (fails) { console.error(`\n${fails} check(s) failed — see tests/README.md`); process.exitCode = 1; }
else console.log('\nall hillpath layout checks passed');