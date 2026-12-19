// BURG DIESSENBERG height field + layout — a PURE module (no three.js imports) so that
// tests/castle-layout.test.mjs can assert the exact functions the scene mesh is built from.
//
// The layout follows the survey material (dillum.ch) and the 19th-century watercolour:
//  - a north–south Nagelfluh ridge; the summit cone (Nagelfluhkopf) sits at its south end,
//    a forested shoulder runs north, Falkenfluh rises behind to the south;
//  - a TRIANGULAR plateau west of and below the summit, tapering to a point west, carrying
//    the one or two small buildings that leaned against the rock head;
//  - the curtain wall around that plateau: long front facing north-west, acute angle at the
//    western tip, ending north of the head, gate on the south-west edge where the access
//    path arrives;
//  - the Halsgraben: a notch cut from the EAST, floor 15 m below the summit (no bridge —
//    the original access climbs the SOUTH edge in switchbacks, per the survey);
//  - a ~20 m scree drop west of the plateau with a lightly curved ditch at its foot;
//  - a spiral ascent up the west face from plateau to summit (photo-attested).
// World axes: +x east, +z south (north = -z), 1 unit = 1 m.

// --- summit yard pad on the cone top ---
export const PAD = { r: 7.5, fade: 4, y: 31.9 };

// --- ridge crest keyframes along z: [z, crest height, half-width] ---
export const CREST = [
  [-80, 22.0, 10],   // north shoulder end
  [-50, 24.5, 10],   // north shoulder knoll country
  [-20, 27.5, 12],
  [4, 30.5, 16],     // shoulder meets the cone
  [18, 31.9, 24],    // Nagelfluhkopf summit (wide west shoulder = the plateau shelf)
  [32, 29.0, 14],    // south face
  [42, 21.5, 10],    // south saddle (the access edge)
  [60, 30.0, 12],    // rising ground toward Falkenfluh
  [85, 41.0, 14],    // Falkenfluh backdrop
];

// --- triangular plateau west of and below the summit (tapers to a point west).
// The east edge (x = -13) stops short of the pad rim (x = -7.5) so the spiral
// corridor fits in the gap between plateau and rock head without overlapping. ---
export const PLATEAU = { ax: -27, az: 26, bx: -13, bz: 15, cx: -13, cz: 35, y: 23.6, edge: 2 };

// --- Halsgraben: notch cut from the east; floor 15 m below the summit ---
export const GRABEN = { z0: 12, z1: 26, x0: 6, x1: 27, y: 16.9, soft: 4 };
// --- eastern spur beyond the notch (valley-side ground, 24 m) ---
export const SPUR = { x: 34, z: 31, rx: 13, rz: 9, y: 24, soft: 5 };

// --- scree drop foot + lightly curved ditch running north, west of the plateau ---
export const DITCH = { x: -40, bend: 4, depth: 1.3, width: 2.5 };

// --- spiral ascent up the west face: plateau foot -> pad gate (angles atan2(dz,dx)) ---
export const SPIRAL = { rTop: 6.5, rBot: 17.5, tTop: Math.PI, tBot: 2.6, yTop: PAD.y, yBot: PLATEAU.y, corridor: 2.2 };

// --- curtain wall around the plateau rim; GATE sits on segment `seg` at `t`,
// where the south access path arrives ---
export const WALL = [[-6, 12], [-13, 16], [-27, 26], [-13, 34]];
export const GATE = { seg: 2, t: 0.66, half: 1.3 };

// --- summit ring wall; its gate faces the spiral head on the pad ---
export const TOWER = { x: 0, z: 18, r: 3.0, ringR: 6.0, ringH: 2.7, gateTheta: Math.PI, gateHalf: 0.22 };

// --- the one or two small buildings leaned against the rock head, west below ---
export const HUTS = [{ x: -19, z: 24, yaw: -1.27 }, { x: -21, z: 29, yaw: -1.1 }];

// --- the original access: switchbacks up the south edge to the gate ---
export const SOUTH_PATH = [
  [-26, 54], [-30, 48], [-24, 46], [-14, 44], [-22, 40], [-12, 38], [-19, 33], [-17.8, 31.3],
];
export const PATH = { corridor: 2.6 };

export const SPAWN = { x: -26, z: 54, yaw: -0.35 };

// ------------------------------------------------------------------ helpers
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function crestAt(z) {
  const C = CREST;
  if (z <= C[0][0]) return [C[0][1], C[0][2]];
  for (let i = 0; i < C.length - 1; i++) {
    if (z <= C[i + 1][0]) {
      const t = (z - C[i][0]) / (C[i + 1][0] - C[i][0]);
      return [lerp(C[i][1], C[i + 1][1], t), lerp(C[i][2], C[i + 1][2], t)];
    }
  }
  return [C[C.length - 1][1], C[C.length - 1][2]];
}

// signed-ish distance inside a triangle edge: min of the three cross products / edge len
function triMask(x, z) {
  const P = PLATEAU;
  const cs = [
    (P.bx - P.ax) * (z - P.az) - (P.bz - P.az) * (x - P.ax),
    (P.cx - P.bx) * (z - P.bz) - (P.cz - P.bz) * (x - P.bx),
    (P.ax - P.cx) * (z - P.cz) - (P.az - P.cz) * (x - P.cx),
  ];
  const lens = [
    Math.hypot(P.bx - P.ax, P.bz - P.az),
    Math.hypot(P.cx - P.bx, P.cz - P.bz),
    Math.hypot(P.ax - P.cx, P.az - P.cz),
  ];
  // vertices are ordered so that the inside of the triangle reads positive on all
  // three cross products; the mask softens over `edge` metres
  let d = Infinity;
  for (let i = 0; i < 3; i++) d = Math.min(d, cs[i] / lens[i]);
  return smooth(d, 0, P.edge);
}

const ellMask = (x, z, e, soft) =>
  smooth(1 - Math.hypot((x - e.x) / e.rx, (z - e.z) / e.rz), 0, soft / Math.min(e.rx, e.rz));

function grabenMask(x, z) {
  const g = GRABEN;
  const mz = smooth(z, g.z0 - g.soft, g.z0 + g.soft) * (1 - smooth(z, g.z1 - g.soft, g.z1 + g.soft));
  const mx = smooth(x, g.x0 - g.soft, g.x0 + g.soft) * (1 - smooth(x, g.x1 - g.soft, g.x1 + g.soft));
  return mz * mx;
}

// ------------------------------------------------------------------ the height field
export function groundH(x, z) {
  // lowlands: west valley 6, east valley 16, south valley +4
  let h = 6 + 10 * smooth(x, -50, 40) + 4 * smooth(z, 40, 90);

  // ridge cross-section along the north-south crest
  const [ch, cw] = crestAt(z);
  const prof = Math.max(0, 1 - (Math.abs(x) / cw) ** 2);
  h = Math.max(h, (prof ** 1.35) * ch);

  // triangular plateau shelf (raises the west flank to a flat triangle)
  const pm = triMask(x, z);
  h = Math.max(h, PLATEAU.y * pm);

  // eastern spur beyond the notch
  h = Math.max(h, SPUR.y * ellMask(x, z, SPUR, SPUR.soft));

  // flat summit pad
  const padM = 1 - smooth(Math.hypot(x, z - 18), PAD.r, PAD.r + PAD.fade);
  h = lerp(h, PAD.y, padM);

  // Halsgraben: cut down to the notch floor where the mask says so; the notch
  // must never eat the summit yard, so the pad mask blocks it at the rock head
  const nm = grabenMask(x, z) * (1 - padM);
  if (nm > 0) h = h + (Math.min(h, GRABEN.y) - h) * nm;

  // spiral ramp carve + south access ramp (flat corridors win over the slope)
  const sp = spiralNearest(x, z);
  if (sp) h = lerp(h, sp.h, sp.w);
  const sop = southPathNearest(x, z);
  if (sop.d < PATH.corridor)
    h = lerp(h, sop.h, 1 - smooth(sop.d, PATH.corridor * 0.45, PATH.corridor));

  // scree-foot ditch: shallow curved channel, only on the low west flank
  const dx = DITCH.x + DITCH.bend * Math.sin((z + 10) / 30);
  const dt = 1 - smooth(Math.abs(x - dx), 0, DITCH.width);
  h -= DITCH.depth * dt * smooth(h, 3, 6) * (1 - smooth(h, 9, 13));

  // Nagelfluh roughness: two angular octaves, muted on the flat walkable zones
  const rough = (1 - padM) * (1 - pm) * (1 - (sp ? sp.w : 0)) * (1 - (sop.d < PATH.corridor ? 1 : 0));
  h += rough * (0.45 * Math.sin(x * 0.09 + z * 0.06 + 1.7) * Math.sin(z * 0.11 - x * 0.05)
    + 0.22 * Math.sin(x * 0.23 + 4.1) * Math.sin(z * 0.19 + 2.3));
  return h;
}

// ------------------------------------------------------------------ nearest-point helpers
// The spiral and the access ramp are polylines sampled once and cached: both the carve
// in groundH and the route need the same centreline.

let _spiralPts = null;
function spiralPts() {
  if (_spiralPts) return _spiralPts;
  const S = SPIRAL, pts = [];
  const N = 220;
  for (let i = 0; i <= N; i++) {
    const u = i / N;                                  // u=0 head at the pad, u=1 foot
    const r = lerp(S.rTop, S.rBot, u);
    const th = lerp(S.tTop, S.tBot, u);
    pts.push({ x: Math.cos(th) * r, z: 18 + Math.sin(th) * r, h: lerp(S.yTop, S.yBot, u) });
  }
  _spiralPts = pts;
  return pts;
}

export function spiralNearest(x, z) {
  let best = null, bd = Infinity;
  for (const p of spiralPts()) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bd) { bd = d; best = p; }
  }
  const c = SPIRAL.corridor;
  return { d: bd, w: 1 - smooth(bd, c * 0.45, c), h: best.h };
}

// the ramp centreline itself (foot last), for kerb stones and scatter exclusions
export function spiralCenterline() {
  return spiralPts();
}

// inside the triangular plateau shelf (inset in metres from the rim)
export function inPlateau(x, z, inset = 0) {
  const P = PLATEAU;
  const lens = [
    Math.hypot(P.bx - P.ax, P.bz - P.az),
    Math.hypot(P.cx - P.bx, P.cz - P.bz),
    Math.hypot(P.ax - P.cx, P.az - P.cz),
  ];
  const cs = [
    (P.bx - P.ax) * (z - P.az) - (P.bz - P.az) * (x - P.ax),
    (P.cx - P.bx) * (z - P.bz) - (P.cz - P.bz) * (x - P.bx),
    (P.ax - P.cx) * (z - P.cz) - (P.az - P.cz) * (x - P.cx),
  ];
  for (let i = 0; i < 3; i++) if (cs[i] / lens[i] < inset) return false;
  return true;
}

let _pathPts = null;
function pathPts() {
  if (_pathPts) return _pathPts;
  const pts = [];
  let total = 0;
  for (let i = 0; i < SOUTH_PATH.length - 1; i++) {
    const [ax, az] = SOUTH_PATH[i], [bx, bz] = SOUTH_PATH[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(len));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      pts.push({ x: lerp(ax, bx, t), z: lerp(az, bz, t), s: total + len * t });
    }
    total += len;
  }
  pts.push({ x: SOUTH_PATH.at(-1)[0], z: SOUTH_PATH.at(-1)[1], s: total });
  _pathPts = { pts, total };
  return _pathPts;
}

export function southPathNearest(x, z) {
  const { pts, total } = pathPts();
  let best = null, bd = Infinity;
  for (const p of pts) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bd) { bd = d; best = p; }
  }
  return { d: bd, h: lerp(12, PLATEAU.y, best.s / total) };
}

// ------------------------------------------------------------------ trodden traces
// The survey and the site photos show no bare dirt ribbon: the access path reads as a
// slightly worn line. The blend weight is capped and exported so the suite can pin it.
export function dirtWeight(x, z) {
  return 0.4 * Math.max(
    1 - smooth(spiralNearest(x, z).d, PATH.corridor * 0.4, PATH.corridor * 0.75),
    1 - smooth(southPathNearest(x, z).d, PATH.corridor * 0.4, PATH.corridor * 0.75)
  );
}

// The scree gully below the plateau tip stays open of forest (photos: bare rock drop).
export function inScreeGully(x, z) {
  return x < -22 && x > -56 && z > 15 && z < 37;
}

// ------------------------------------------------------------------ forest placement
// Deterministic (seeded, like THE QUIET TOWN's layout RNG) so tests/castle-layout can pin
// that pines respect every opening: plateau, yard, gate approach, scree gully, route, huts.
export function forestPositions() {
  let s = 0x5eed1;
  const rnd = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const route = routeSamples(2);
  const out = [];
  for (let i = 0; i < 900 && out.length < 300; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 18 + rnd() * 105;
    const x = Math.cos(a) * r, z = 20 + Math.sin(a) * r;
    if (inPlateau(x, z, -2)) continue;
    if (inScreeGully(x, z)) continue;
    if (Math.hypot(x - TOWER.x, z - TOWER.z) < 14) continue;
    if (HUTS.some(h => Math.hypot(x - h.x, z - h.z) < 2.5)) continue;
    if (route.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < 4.5)) continue;
    out.push([x, z]);
  }
  return out;
}

// ------------------------------------------------------------------ vertex tint
// Steep ground and the notch read as Nagelfluh rock; flats, plateau and pad as grass;
// the carved corridors as trodden dirt. Rock gets faint horizontal strata banding.
export function tint(x, z) {
  const e = 0.7;
  const gx = (groundH(x + e, z) - groundH(x - e, z)) / (2 * e);
  const gz = (groundH(x, z + e) - groundH(x, z - e)) / (2 * e);
  const slope = Math.hypot(gx, gz);
  const rock = Math.max(
    smooth(slope, 0.55, 1.1),
    grabenMask(x, z),
    smooth(groundH(x, z), 26, 31) * smooth(Math.hypot(x, z - 18), 9, 15) * 0.6
  );
  const dirt = dirtWeight(x, z);
  // break the bare-rock mask up so steep faces read as mottled Nagelfluh, not a grey wedge
  const rock1 = rock * (0.55 + 0.45 * Math.abs(Math.sin(x * 0.21 + Math.sin(z * 0.33) * 1.7)
    * Math.sin(z * 0.17 - Math.sin(x * 0.13))));
  const band = 0.05 * Math.sin(groundH(x, z) * 0.9);
  const grass = [0.10, 0.16, 0.11];
  const rockC = [0.16 + band, 0.18 + band, 0.21 + band];
  const dirtC = [0.17, 0.14, 0.11];
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    out[i] = lerp(lerp(grass[i], rockC[i], clamp01(rock1)), dirtC[i], clamp01(dirt));
  }
  return out;
}

// ------------------------------------------------------------------ static colliders
export function staticColliders() {
  const out = [];
  // summit ring wall: skip the gate arc facing the spiral head
  const n = Math.ceil((Math.PI * 2 * TOWER.ringR) / 0.8);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    let da = a - TOWER.gateTheta;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < TOWER.gateHalf + 0.06) continue;
    out.push({ x: TOWER.x + Math.cos(a) * TOWER.ringR, z: TOWER.z + Math.sin(a) * TOWER.ringR, r: 0.5 });
  }
  // keep stump itself
  out.push({ x: TOWER.x, z: TOWER.z, r: TOWER.r + 0.4 });
  // curtain wall posts, skipping the gate gap on GATE.seg
  for (let s = 0; s < WALL.length - 1; s++) {
    const [ax, az] = WALL[s], [bx, bz] = WALL[s + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(len / 1.0);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const x = lerp(ax, bx, t), z = lerp(az, bz, t);
      if (s === GATE.seg) {
        const gx = lerp(ax, bx, GATE.t), gz = lerp(az, bz, GATE.t);
        if (Math.hypot(x - gx, z - gz) < GATE.half) continue;
      }
      out.push({ x, z, r: 0.5 });
    }
  }
  // huts leaned against the rock
  for (const hut of HUTS) out.push({ x: hut.x, z: hut.z, r: 2.3 });
  return out;
}

// ------------------------------------------------------------------ the walkable spine
// Valley track -> switchbacks -> plateau gate -> spiral foot -> spiral -> pad gate -> yard.
export function routeSamples(step = 0.25) {
  const push = (arr, x, z) => arr.push([x, z]);
  const out = [];
  // 1. south access track
  const { pts } = pathPts();
  for (let i = 0; i < pts.length - 1; i += Math.max(1, Math.round(step))) {
    push(out, pts[i].x, pts[i].z);
  }
  // 2. plateau: gate to the spiral foot
  const foot = spiralPts().at(-1);
  const [gax, gaz] = WALL[GATE.seg], [gbx, gby] = WALL[GATE.seg + 1];
  const gx = lerp(gax, gbx, GATE.t), gz = lerp(gaz, gby, GATE.t);
  for (let t = 0; t <= 1; t += step / 4) push(out, lerp(gx, foot.x, t), lerp(gz, foot.z, t));
  // 3. spiral climb (foot -> head)
  const sp = spiralPts();
  for (let i = sp.length - 1; i >= 0; i -= Math.max(1, Math.round(step * 1.2))) push(out, sp[i].x, sp[i].z);
  // 4. pad: from the ring gate to the stump door
  for (let t = 0; t <= 1; t += step / 4) push(out, lerp(TOWER.x - TOWER.ringR, -(TOWER.r + 0.8), t), lerp(TOWER.z, TOWER.z, t));
  return out;
}