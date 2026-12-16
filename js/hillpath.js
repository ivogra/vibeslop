// Hillside path scene implementation — winding path to stone stairs beside a hill hut, gravel clearing ringed by pines
import * as THREE from 'three';
import { BaseScene } from './scene.js';
import { makeMoon, makeSky, canvasTex, setupMoonlight, makeFireflies } from './utils.js';
import { PROFILES } from './music.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Diagonal grade direction (-54,-37) meadow -> (+60,+46) ridge
const GX = 0.8, GZ = 0.6;
const U_LO = -64, U_HI = 61;

function baseH(x, z) {
  const u = clamp01((x * GX + z * GZ - U_LO) / (U_HI - U_LO));
  return 14 * (3 * u * u - 2 * u * u * u);
}

function undulation(x, z) {
  return 0.5 * Math.sin(x * 0.032 + 0.9) * Math.cos(z * 0.027 + 2.2)
       + 0.28 * Math.sin(x * 0.061 + 1.8) * Math.sin(z * 0.048 + 0.7);
}

function detailNoise(x, z) {
  return 0.07 * Math.sin(x * 0.31) * Math.cos(z * 0.23 + 1)
       + 0.05 * Math.sin((x + z) * 0.15);
}

const nat = (x, z) => baseH(x, z) + undulation(x, z) + detailNoise(x, z);

function flattenDisc(cx, cz, r, target) {
  return (x, z) => -(baseH(x, z) + undulation(x, z) - target)
    * (1 - smooth(Math.hypot(x - cx, z - cz), r * 0.45, r));
}

// Hermite/Catmull-Rom spline through the control points — exact at every control point
function crAt(pts, t) {
  const n = pts.length - 1;
  const i = Math.min(n - 1, Math.floor(t * n));
  const t2 = t * n - i;
  const m = [];
  for (let k = 0; k <= n; k++) {
    const p = pts[Math.max(0, k - 1)], nx = pts[Math.min(n, k + 1)];
    m.push([(nx[0] - p[0]) / 2, (nx[1] - p[1]) / 2]);
  }
  const P = pts[i], Pn = pts[i + 1];
  const hh = (a, b, ma, mb, x) => (2 * x * x * x - 3 * x * x + 1) * a
    + (x * x * x - 2 * x * x + x) * ma + (-2 * x * x * x + 3 * x * x) * b
    + (x * x * x - x * x) * mb;
  return { x: hh(P[0], Pn[0], m[i][0], m[i + 1][0], t2), z: hh(P[0], Pn[1], m[i][1], m[i + 1][1], t2) };
}

export class HillPathScene extends BaseScene {
  constructor() {
    super('hillpath', 'THE RIDGEWAY', 'a winding path up a moonlit hill · stone stairs to the forest ridge');
  }

  initScene() {
    const scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x081020);
    scene.background = fogColor.clone();
    scene.fog = new THREE.FogExp2(fogColor, 0.015);

    const moonDir = setupMoonlight(scene, { hemiIntensity: 0.45, dirIntensity: 1.4, moonDir: new THREE.Vector3(1.2, 1.0, 0.8), shadowExtent: 70 });
    makeSky(scene);
    makeMoon(scene, moonDir);

    // --- layout constants ---
    const STAIR_TREAD = 0.45, STEP_RISE = 0.216, N_STEPS = 16;
    const RUN = STAIR_TREAD * N_STEPS, RAMP = STEP_RISE * N_STEPS;

    // stair axis: uphill, aligned with the grade gradient; building on the right-hand (nr) side
    const ry = -0.6435;
    const d = { x: Math.cos(ry), z: -Math.sin(ry) };
    const nr = { x: -d.z, z: d.x };

    const FA0 = { x: -30.5, z: -19.5 };                                  // stair foot
    const O = 10;                                                          // building offset from the stair axis
    const GRAVEL = { rx: 9, rz: 6.5 };
    const BLDG = { hx: 8, hz: 5, h: 6, ry };

    const rEdge = Math.sqrt(1 / ((d.x * d.x) / (GRAVEL.rx * GRAVEL.rx) + (d.z * d.z) / (GRAVEL.rz * GRAVEL.rz)));
    const Dg = RUN + rEdge + 1.5;                                          // clearing centre along the axis
    const G = { x: FA0.x + d.x * Dg, z: FA0.z + d.z * Dg };                 // gravel clearing centre
    const E = { x: G.x - d.x * rEdge, z: G.z - d.z * rEdge };               // near ellipse edge (on axis)
    const BC = { x: FA0.x + nr.x * O, z: FA0.z + nr.z * O };                 // building centre

    const feetBase = nat(FA0.x, FA0.z);
    const H = Math.max(nat(G.x, G.z), feetBase + RAMP) + 0.25;               // flat top height
    const TRAMP = Math.max(2, Dg - RUN);                                        // gentle rise from stair top to the flat clearing
    const S_END = Dg + rEdge + 6;

    const FL_B = flattenDisc(BC.x, BC.z, 9, nat(BC.x, BC.z));                // building pad

    // stepped shelf: walkable stair profile embedded in the terrain, widening into the clearing
    function shelfT(s) {
      if (s < 0) return feetBase;                                           // flat landing apron at foot level
      if (s < RUN) { const k = Math.min(N_STEPS - 1, Math.floor(s / (RUN / N_STEPS))); return feetBase + STEP_RISE * (k + 1); }
      if (s < RUN + TRAMP) return (feetBase + RAMP) + (H - (feetBase + RAMP)) * smooth((s - RUN) / TRAMP, 0, 1);
      return H;
    }
    function shelfW(s) { return s <= RUN ? 2.0 : 2.0 + (7.5 - 2.0) * smooth((s - RUN) / 4, 0, 1); }
    function shelf(x, z) {
      const dx = x - FA0.x, dz = z - FA0.z;
      const s = dx * d.x + dz * d.z;
      if (s < -8 || s > S_END) return 0;
      const lat = Math.abs(-dx * d.z + dz * d.x);
      let fall = 1 - smooth(lat, shelfW(s), shelfW(s) + 3.5);
      if (fall <= 0) return 0;
      // taper the clearing disc so the west rim doesn't dip into the narrow corridor
      const dg = Math.hypot(x - G.x, z - G.z);
      if (dg < 14) fall = Math.max(fall, 1 - smooth(dg, 11.5, 14));
      const wIn = smooth(s, -8, -2);                                         // apron fade-in, no wall at the foot
      const wOut = s > S_END - TRAMP ? smooth(S_END - s, 0, TRAMP) : 1;
      const pre = nat(x, z) + FL_B(x, z);
      return fall * wIn * wOut * Math.max(0, shelfT(s) - pre);
    }

    function groundH(x, z) { return nat(x, z) + FL_B(x, z) + shelf(x, z); }

    // --- terrain mesh with zone-tinted vertex colors ---
    const TERRAIN_W = 170, TERRAIN_D = 130;
    const gGeo = new THREE.PlaneGeometry(TERRAIN_W, TERRAIN_D, 200, 150);
    {
      const p = gGeo.attributes.position;
      const cols = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const wx = p.getX(i), wz = -p.getY(i);
        p.setZ(i, groundH(wx, wz));
        const u = clamp01((wx * GX + wz * GZ - U_LO) / (U_HI - U_LO));
        // meadow olive-green low on the slope -> fresher green near the ridge
        cols[i * 3] = 0.165 + 0.05 * u;
        cols[i * 3 + 1] = 0.225 + 0.075 * u;
        cols[i * 3 + 2] = 0.10 + 0.04 * u;
        if (Math.hypot((wx - G.x) / GRAVEL.rx, (wz - G.z) / GRAVEL.rz) < 1.6) { // dirt around the clearing rim
          cols[i * 3] *= 0.78; cols[i * 3 + 1] *= 0.82; cols[i * 3 + 2] *= 0.8;
        }
        if (Math.hypot(wx - BC.x, wz - BC.z) < 11) {                          // trodden earth around the hut
          cols[i * 3] = 0.24; cols[i * 3 + 1] = 0.19; cols[i * 3 + 2] = 0.13;
        }
      }
      gGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      gGeo.rotateX(-Math.PI / 2);
      gGeo.computeVertexNormals();
    }
    const ground = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    ground.receiveShadow = true;
    scene.add(ground);

    // --- winding path from the meadow to the stair foot ---
    const MAIN_PATH = [[-54, -35], [-46, -29.5], [-40, -26], [-36.2, -23.7], [-34.0, -21.8]];
    const pathPts = [];
    for (let i = 0; i <= 64; i++) pathPts.push(crAt(MAIN_PATH, i / 64));

    function distToPaths(x, z) {
      let dmin = Infinity;
      for (const q of pathPts) dmin = Math.min(dmin, Math.hypot(x - q.x, z - q.z));
      return dmin;
    }

    // signed lateral offset from the walking direction of the main path; > 0 = left side
    function sideOfPath(x, z) {
      let best = Infinity, bx = 0, bz = 0, bdx = 1, bdz = 0;
      for (let i = 0; i < MAIN_PATH.length - 1; i++) {
        const a = MAIN_PATH[i], b = MAIN_PATH[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const l2 = dx * dx + dz * dz;
        const t = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / l2);
        const px = a[0] + dx * t, pz = a[1] + dz * t;
        const dd = Math.hypot(x - px, z - pz);
        if (dd < best) {
          const l = Math.sqrt(l2);
          best = dd; bx = px; bz = pz; bdx = dx / l; bdz = dz / l;
        }
      }
      return (x - bx) * bdz - (z - bz) * bdx;
    }

    function distSegDist(px, pz, ax, az, bx, bz) {
      const dx = bx - ax, dz = bz - az;
      const t = clamp01(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz));
      return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
    }

    function keepOut(x, z, rPath, rStairLat = 5.5) {
      if (distToPaths(x, z) < rPath) return true;
      const s = (x - FA0.x) * d.x + (z - FA0.z) * d.z;
      const lat = Math.abs((x - FA0.x) * d.z - (z - FA0.z) * d.x);
      if (s > -3 && s < S_END && lat < rStairLat) return true;               // stair corridor + clearing approach
      const ex = (x - G.x) / GRAVEL.rx, ez = (z - G.z) / GRAVEL.rz;
      if (ex * ex + ez * ez < 1.3) return true;                               // gravel clearing interior
      const relx = x - BC.x, relz = z - BC.z;
      if (Math.abs(relx * d.x + relz * d.z) < BLDG.hx + 0.6
        && Math.abs(relx * nr.x + relz * nr.z) < BLDG.hz + 0.6) return true;  // building footprint
      return false;
    }

    // --- path: flat ribbon draped over the terrain ---
    function buildRibbon(pts, width, color, yOff) {
      const samples = [];
      for (let i = 0; i <= 96; i++) samples.push(crAt(pts, i / 96));
      const pos = [], idx = [];
      for (let i = 0; i < samples.length; i++) {
        const p = samples[i];
        const nxt = samples[Math.min(samples.length - 1, i + 1)];
        const prv = samples[Math.max(0, i - 1)];
        const dirx = nxt.x - prv.x, dirz = nxt.z - prv.z;
        const l = Math.hypot(dirx, dirz) || 1;
        const px = (-dirz / l) * width / 2, pz = (dirx / l) * width / 2;
        for (const off of [-1, 1]) {
          pos.push(p.x + px * off, groundH(p.x + px * off, p.z + pz * off) + yOff, p.z + pz * off);
        }
        if (i < samples.length - 1) {
          const b = i * 2;
          idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1 }));
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    buildRibbon(MAIN_PATH, 2.8, 0x4a3f31, 0.05);

    // --- gravel clearing on the flat ridge top ---
    const gravelTex = canvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#8d8a80';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const v = Math.random() * 40 - 20;
        ctx.fillStyle = `rgb(${125 + v},${122 + v},${115 + v})`;
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 3 + 1, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    gravelTex.wrapS = gravelTex.wrapT = THREE.RepeatWrapping;
    gravelTex.repeat.set(6, 4);

    // both patches are fans sampled from groundH so they hug the terrain and never float at the west rim
    const ASEG = 64;
    {
      const pos = [], uvs = [], idx = [];
      pos.push(G.x, groundH(G.x, G.z) + 0.04, G.z);
      uvs.push(0.5, 0.5);
      for (let j = 0; j < ASEG; j++) {
        const th = j / ASEG * Math.PI * 2;
        const x = G.x + GRAVEL.rx * Math.cos(th), z = G.z + GRAVEL.rz * Math.sin(th);
        pos.push(x, groundH(x, z) + 0.04, z);
        uvs.push((Math.cos(th) + 1) / 2, (Math.sin(th) + 1) / 2);          // planar mapping across the footprint
      }
      for (let j = 0; j < ASEG; j++) idx.push(0, ((j + 1) % ASEG) + 1, j + 1);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const gravel = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 1 }));
      gravel.receiveShadow = true;
      scene.add(gravel);
    }
    {
      const pos = [], idx = [];
      const v = (f, j) => {
        const th = j / ASEG * Math.PI * 2;
        const x = G.x + GRAVEL.rx * f * Math.cos(th), z = G.z + GRAVEL.rz * f * Math.sin(th);
        pos.push(x, groundH(x, z) + 0.05, z);
      };
      for (let j = 0; j < ASEG; j++) v(0.99, j);                            // inner ring, overlapped by the gravel rim
      for (let j = 0; j < ASEG; j++) v(1.08, j);                            // outer ring on trodden earth
      for (let j = 0; j < ASEG; j++) {
        const i1 = (j + 1) % ASEG, o1 = i1 + ASEG;
        idx.push(j, i1, o1, j, o1, j + ASEG);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const border = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3d352b, roughness: 1 }));
      scene.add(border);
    }

    // --- outdoor stone oven on the far (moon-facing) end of the clearing ---
    // A domed masonry hearth set just inside the far rim on axis d, opposite the stairs:
    // its arched mouth opens onto the gravel plaza and a tapered stone chimney rises
    // on the lateral flank; a low ember glow lights the opening at night.
    const OV_OFF = rEdge - 1.9;                        // centre ~2 m inside the far rim, on the stair axis
    const OV = { x: G.x + d.x * OV_OFF, z: G.z + d.z * OV_OFF };
    const ovy = groundH(OV.x, OV.z);

    const oven = new THREE.Group();
    oven.position.set(OV.x, ovy, OV.z);
    oven.rotation.y = ry;                              // local +x ↔ d (the far end); mouth centred on -x, toward the stairs
    scene.add(oven);

    const MOUTH_TOP = 1.6, OPEN_HALF = 0.58;           // springline of the arch / half-angle of the mouth arc
    const TIERS = [                                    // staggered masonry courses up into the dome
      [0.20, 0.95, 14], [0.63, 0.95, 14], [1.07, 0.95, 14],
      [1.52, 0.92, 12], [1.93, 0.76, 10], [2.28, 0.56, 8]
    ];

    const stoneGeo = new THREE.DodecahedronGeometry(0.34, 0);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const blocks = [];                                 // {x,y,z,s} in oven-local space; one instanced draw builds the whole oven
    TIERS.forEach(([y, r, n], ti) => {
      for (let i = 0; i < n; i++) {
        const ang = i / n * Math.PI * 2 + (ti % 2 ? Math.PI / n : 0);   // running bond between courses
        const da = Math.atan2(Math.sin(ang - Math.PI), Math.cos(ang - Math.PI));
        if (y < MOUTH_TOP + 0.25 && Math.abs(da) < OPEN_HALF) continue; // leave the mouth open up to the springline
        blocks.push({ x: Math.cos(ang) * r, y, z: Math.sin(ang) * r });
      }
    });

    const CH = { x: 0.05, z: 1.32 };                   // tapering chimney beside the lateral (nr) flank of the drum
    for (let ring = 0; ring < 6; ring++) {
      const y = 0.15 + ring * 0.55, r = 0.34 - ring * 0.032;
      for (let i = 0; i < 7; i++) {
        const ang = i / 7 * Math.PI * 2 + ring * 0.4 + (Math.random() - 0.5) * 0.12;
        blocks.push({ x: CH.x + Math.cos(ang) * r, y, z: CH.z + Math.sin(ang) * r });
      }
    }
    blocks.push({ x: CH.x, y: 3.08, z: CH.z, s: 1.25 }); // capstone

    const walls = new THREE.InstancedMesh(stoneGeo, stoneMat, blocks.length);
    {
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3();
      const S = new THREE.Vector3(), C = new THREE.Color();
      blocks.forEach((b, i) => {
        b.s = b.s || 1;
        E.set((Math.random() - 0.5) * 0.4, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.4);
        S.set(b.s * (0.88 + Math.random() * 0.2), b.s * (0.82 + Math.random() * 0.3), b.s * (0.88 + Math.random() * 0.2));
        M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E), S);
        walls.setMatrixAt(i, M);
        C.setHSL(0.09 + Math.random() * 0.05, 0.04 + Math.random() * 0.06, 0.33 + Math.random() * 0.27);
        walls.setColorAt(i, C);
      });
      walls.instanceMatrix.needsUpdate = true;
      if (walls.instanceColor) walls.instanceColor.needsUpdate = true;
      walls.castShadow = true; walls.receiveShadow = true;
      oven.add(walls);
    }

    // dark interior lining so the gaps between stones never show the scene through them
    const lining = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, MOUTH_TOP + 0.7, 14),
      new THREE.MeshStandardMaterial({ color: 0x1c140b, roughness: 1 }));
    lining.position.y = (MOUTH_TOP + 0.7) / 2;
    oven.add(lining);

    // ember bed in the hearth — charred stones with a canvas glow — plus warm light over the gravel
    const emberTex = canvasTex(64, 64, (ctx, w, h) => {
      ctx.fillStyle = '#1d130a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const v = Math.random(), r = Math.random() * 5 + 2;
        ctx.fillStyle = `rgba(${170 + v * 85 | 0},${60 + v * 45 | 0},${12 + v * 18 | 0},${(0.45 + v * 0.55).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const embers = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20),
      new THREE.MeshStandardMaterial({ color: 0x2b1a10, roughness: 1, map: emberTex, emissiveMap: emberTex, emissive: 0xff7a2a, emissiveIntensity: 1.6 }));
    embers.rotation.x = -Math.PI / 2;
    embers.position.set(-0.12, 0.34, 0);
    oven.add(embers);

    const ovenLight = new THREE.PointLight(0xff6a26, 4.5, 10, 1.9);
    ovenLight.position.set(-0.28, 0.7, 0);
    oven.add(ovenLight);

    // --- hill hut beside the stairs (right of the stair axis) ---
    // stone plinth, weathered wooden plank walls with a door and glowing windows,
    // thatched gable roof, green shield sign facing the stairs.
    const bgh = groundH(BC.x, BC.z);

    const hut = new THREE.Group();                        // local +x ↔ stair axis d, local +z ↔ nr (forest side)
    hut.position.set(BC.x, 0, BC.z);
    hut.rotation.y = BLDG.ry;
    scene.add(hut);

    const found = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx + 1.6, 1.8, 2 * BLDG.hz + 1.6),
      new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 1 }));
    found.position.set(0, bgh + 0.5, 0);
    found.castShadow = true; found.receiveShadow = true;
    hut.add(found);

    const WALL_Y0 = bgh + 1.45;                           // planks rise from the plinth top
    const WALL_Y1 = bgh + BLDG.h - 0.3;                   // wall top, just under the eaves
    const PLK_W = 0.3, PLK_GAP = 0.05, PLK_TH = 0.12, PLK_T = 0.07;

    // faces: la = axis the boards run along, na = outward normal axis, sign = side of the footprint
    const FACES = [
      { la: 'x', na: 'z', sign: -1 },                     // wall facing the stair corridor (door + sign)
      { la: 'x', na: 'z', sign:  1 },                     // back wall
      { la: 'z', na: 'x', sign: -1 },                     // gable end
      { la: 'z', na: 'x', sign:  1 },                     // gable end facing the clearing
    ];

    const win = (u0, u1) => ({ u0, u1, v0: bgh + 2.6, v1: bgh + 3.8 });
    FACES[0].openings = [{ u0: -0.9, u1: 0.9, v0: bgh + 1.55, v1: bgh + 3.85 }, win(-4.2, -2.8), win(2.8, 4.2)];
    FACES[1].openings = [win(-2.9, -1.7), win(1.7, 2.9)];
    FACES[2].openings = [win(-0.7, 0.7)];
    FACES[3].openings = [win(-0.7, 0.7)];

    // facePoint(u, v, t): local position on a wall surface; t > 0 is outside the footprint
    const halfNa = (F) => F.na === 'z' ? BLDG.hz : BLDG.hx;
    const facePoint = (F, u, v, t) => {
      const p = new THREE.Vector3();
      p[F.la] = u; p.y = v; p[F.na] = F.sign * (halfNa(F) + t);
      return p;
    };

    // dark interior shell so the plank gaps never show the scene through them
    const backing = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx - 0.6, WALL_Y1 - WALL_Y0, 2 * BLDG.hz - 0.6),
      new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 1 }));
    backing.position.set(0, (WALL_Y0 + WALL_Y1) / 2, 0);
    hut.add(backing);

    // vertical boards; opening columns are skipped so holes stay clean rectangles
    const planks = [];
    for (const F of FACES) {
      const boardW = PLK_W - PLK_GAP;
      const lenHalf = F.la === 'x' ? BLDG.hx : BLDG.hz;   // wall half-span along the board axis
      for (let c = -lenHalf + PLK_W / 2; c <= lenHalf - PLK_W / 2 + 1e-9; c += PLK_W) {
        const bu0 = c - boardW / 2, bu1 = c + boardW / 2;
        // y intervals cut out of this column by the openings it overlaps
        const cuts = [];
        for (const o of F.openings) {
          if (o.u0 < bu1 && o.u1 > bu0 && o.v1 > WALL_Y0 && o.v0 < WALL_Y1)
            cuts.push([Math.max(o.v0, WALL_Y0), Math.min(o.v1, WALL_Y1)]);
        }
        cuts.sort((a, b) => a[0] - b[0]);
        const merged = [];
        for (const ct of cuts) {
          const last = merged[merged.length - 1];
          if (last && last[1] >= ct[0]) last[1] = Math.max(last[1], ct[1]);
          else merged.push([ct[0], ct[1]]);
        }
        let y = WALL_Y0; const segs = [];
        for (const m of merged) { if (m[0] - y > 0.08) segs.push([y, m[0]]); y = Math.max(y, m[1]); }
        if (WALL_Y1 - y > 0.08) segs.push([y, WALL_Y1]);
        for (const s of segs) {
          planks.push({ F, c, v: (s[0] + s[1]) / 2, h: s[1] - s[0], w: boardW });
        }
      }
    }
    const plankMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), planks.length);
    {
      const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), C = new THREE.Color();
      planks.forEach((pk, i) => {
        P.copy(facePoint(pk.F, pk.c, pk.v, PLK_T));
        S.set(pk.F.la === 'x' ? pk.w : PLK_TH, pk.h, pk.F.la === 'z' ? pk.w : PLK_TH);
        M.compose(P, Q, S);
        plankMesh.setMatrixAt(i, M);
        C.setHSL(0.07 + Math.random() * 0.04, 0.3 + Math.random() * 0.2, 0.3 + Math.random() * 0.22);
        plankMesh.setColorAt(i, C);
      });
      plankMesh.instanceMatrix.needsUpdate = true;
      if (plankMesh.instanceColor) plankMesh.instanceColor.needsUpdate = true;
      plankMesh.castShadow = true; plankMesh.receiveShadow = true;
      hut.add(plankMesh);
    }

    // frames around every opening — dark trim bars standing slightly proud of the planks
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2e2418, roughness: 0.9 });
    const FB = 0.16, FR_D = 0.26, FR_T = 0.18;
    for (const F of FACES) {
      for (const o of F.openings) {
        const bars = [
          [(o.u0 + o.u1) / 2, o.v1 + FB / 2, (o.u1 - o.u0) + 2 * FB, FB],
          [(o.u0 + o.u1) / 2, o.v0 - FB / 2, (o.u1 - o.u0) + 2 * FB, FB],
          [o.u0 - FB / 2, (o.v0 + o.v1) / 2, FB, o.v1 - o.v0],
          [o.u1 + FB / 2, (o.v0 + o.v1) / 2, FB, o.v1 - o.v0],
        ];
        for (const b of bars) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(
            F.la === 'z' ? FR_D : b[2], b[3], F.la === 'z' ? b[2] : FR_D), frameMat);
          m.position.copy(facePoint(F, b[0], b[1], FR_T));
          m.castShadow = true; m.receiveShadow = true;
          hut.add(m);
        }
      }
    }

    // warm glass in every window: canvas glow with drawn mullion bars (shared material)
    const glassTex = canvasTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#0f0b07';
      ctx.fillRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, 52);
      g.addColorStop(0, '#ffe3ae');
      g.addColorStop(1, '#7a4a20');
      ctx.fillStyle = g;
      ctx.fillRect(w / 2 - 56, h / 2 - 56, 112, 112);
      ctx.strokeStyle = '#2a1d13';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0d0a07, map: glassTex, emissiveMap: glassTex,
      emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.35,
    });
    for (const F of FACES) {
      for (const o of F.openings) {
        if (o.door) continue;
        const g = new THREE.Mesh(new THREE.PlaneGeometry(o.u1 - o.u0 - 0.08, o.v1 - o.v0 - 0.08), glassMat);
        g.position.copy(facePoint(F, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, -0.14));
        if (F.na === 'z') g.rotation.y = F.sign < 0 ? Math.PI : 0;
        else g.rotation.y = F.sign < 0 ? -Math.PI / 2 : Math.PI / 2;
        hut.add(g);
      }
    }

    // recessed wooden door on the stairs-facing wall + threshold step outside
    {
      const o = FACES[0].openings[0];
      const panel = new THREE.Mesh(new THREE.BoxGeometry(o.u1 - o.u0 - 0.08, o.v1 - o.v0 - 0.06, 0.09),
        new THREE.MeshStandardMaterial({ color: 0x4d3a26, roughness: 0.9 }));
      panel.position.copy(facePoint(FACES[0], 0, (o.v0 + o.v1) / 2, -0.2));
      panel.receiveShadow = true;
      hut.add(panel);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0x8f7a45, roughness: 0.35, metalness: 0.5 }));
      knob.position.copy(facePoint(FACES[0], 0.6, o.v0 + (o.v1 - o.v0) / 2 - 0.1, -0.1));
      hut.add(knob);
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.35, 1.0), frameMat);
      step.position.copy(facePoint(FACES[0], 0, bgh + 1.62, 0.5));
      step.castShadow = true; step.receiveShadow = true;
      hut.add(step);
    }

    // --- green shield sign facing the stairs: tricolor band tilted ~60° with a torch in white, "2007" below ---
    const signTex = canvasTex(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const CX = 256, CY = 235;                             // shield centre; band axis rotates about it
      const th = Math.PI / 6;                               // bands at ~60° to the horizon, rising right
      const shieldPath = () => {                           // heater shield with rounded top corners
        ctx.beginPath();
        ctx.moveTo(134, 80);
        ctx.lineTo(378, 80);
        ctx.quadraticCurveTo(398, 80, 398, 104);
        ctx.lineTo(398, 300);
        ctx.quadraticCurveTo(360, 352, CX, 390);
        ctx.quadraticCurveTo(152, 352, 114, 300);
        ctx.lineTo(114, 104);
        ctx.quadraticCurveTo(114, 80, 134, 80);
        ctx.closePath();
      };

      shieldPath();
      ctx.clip();

      // base green, then the tilted white stripe with the torch inside it
      ctx.fillStyle = '#2f9e4f';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(th);
      const WB = 86;                                        // white half-width in band space
      ctx.fillStyle = '#f0ece0';
      ctx.fillRect(-WB, -400, 2 * WB, 800);

      // torch, centred so it stays inside the white stripe
      ctx.fillStyle = '#1f1712';                            // handle
      ctx.beginPath();
      ctx.moveTo(-6, 84); ctx.lineTo(6, 84); ctx.lineTo(9, -34); ctx.lineTo(-9, -34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5b4a33';                            // cup
      ctx.fillRect(-13, -40, 26, 14);
      const fg = ctx.createRadialGradient(0, -60, 4, 0, -62, 40);
      fg.addColorStop(0, 'rgba(255,190,70,.85)');
      fg.addColorStop(1, 'rgba(255,190,70,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(-44, -116, 88, 88);
      ctx.fillStyle = '#ff9e2e';                            // outer flame
      ctx.beginPath();
      ctx.moveTo(0, -36);
      ctx.bezierCurveTo(20, -40, 22, -58, 10, -70);
      ctx.bezierCurveTo(4, -84, 0, -88, 0, -88);
      ctx.bezierCurveTo(-4, -84, -10, -66, -12, -52);
      ctx.bezierCurveTo(-16, -44, -18, -40, 0, -36);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd34e';                            // core
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.bezierCurveTo(9, -50, 8, -62, 2, -72);
      ctx.bezierCurveTo(-1, -76, 0, -78, 0, -78);
      ctx.bezierCurveTo(-3, -74, -6, -64, -5, -56);
      ctx.bezierCurveTo(-9, -50, -8, -46, 0, -44);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // shield outline on top of the bands
      ctx.strokeStyle = '#175a2c';
      ctx.lineWidth = 7;
      shieldPath();
      ctx.stroke();

      // "2007" beneath the shield, cream with a soft shadow for legibility on timber
      ctx.font = 'bold 90px Arial, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#f2ecd8';
      const txt = '2007';
      let tx = CX - (ctx.measureText(txt).width + 4 * 10) / 2;
      for (const ch of txt) { ctx.fillText(ch, tx + 5, 458); tx += ctx.measureText(ch).width + 10; }
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3),
      new THREE.MeshStandardMaterial({ map: signTex, transparent: true, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.38 }));
    sign.position.copy(facePoint(FACES[0], 0, bgh + 4.9, PLK_T + PLK_TH / 2 + 0.035)); // just proud of the plank face
    sign.rotation.y = Math.PI;                                // faces local -z, toward the stairs
    hut.add(sign);

    // --- thatched gable roof along the stair axis ---
    const ROOF = { over: 1.3, rise: 2.4, thick: 0.7 };
    const EAVE_Y = WALL_Y1 + 0.35;
    const RIDGE_Y = EAVE_Y + ROOF.rise;
    const halfSpan = BLDG.hz + ROOF.over;
    const phi = Math.atan2(ROOF.rise, halfSpan);
    const slopeLen = Math.hypot(halfSpan, ROOF.rise);

    function thatchTexture(repeatX, repeatY) {
      const t = canvasTex(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#8a7440';
        ctx.fillRect(0, 0, w, h);
        const tones = ['#b59a63', '#a08347', '#8c6f3e', '#6f5830', '#caa55c', '#7d6335'];
        ctx.lineCap = 'round';
        for (let i = 0; i < 1500; i++) {                    // straw strokes, mostly horizontal
          ctx.strokeStyle = tones[(Math.random() * tones.length) | 0];
          ctx.lineWidth = 1 + Math.random() * 3;
          ctx.globalAlpha = 0.4 + Math.random() * 0.5;
          const x = Math.random() * w, y = Math.random() * h, a = (Math.random() - 0.5) * 0.7, l = 18 + Math.random() * 80;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
          ctx.stroke();
        }
        for (let i = 0; i < 60; i++) {                       // shadowed reed bundles
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = '#5d4722';
          ctx.beginPath();
          ctx.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
      return t;
    }
    const thatchMat = new THREE.MeshStandardMaterial({ map: thatchTexture(5, 2), color: 0xffffff, roughness: 1 });
    for (const s of [-1, 1]) {                               // one slab per slope, top face on the roof plane
      const nrm = new THREE.Vector3(0, Math.cos(phi), s * Math.sin(phi));
      const mid = new THREE.Vector3(0, (EAVE_Y + RIDGE_Y) / 2, s * halfSpan / 2);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx + 2 * ROOF.over, ROOF.thick, slopeLen), thatchMat);
      slab.position.copy(mid).sub(nrm.clone().multiplyScalar(ROOF.thick / 2));
      slab.rotation.x = s * phi;                              // tilt the top face outward-downhill
      slab.castShadow = true; slab.receiveShadow = true;
      hut.add(slab);
    }
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx + 2 * ROOF.over, 0.4, 1.7),
      new THREE.MeshStandardMaterial({ map: thatchTexture(9, 1), color: 0xffffff, roughness: 1 }));
    ridgeCap.position.set(0, RIDGE_Y + 0.18, 0);
    ridgeCap.castShadow = true; ridgeCap.receiveShadow = true;
    hut.add(ridgeCap);

    // --- stone stairs: one flight embedded in the shelf terrain, no floating rails ---
    const stepGeo = new THREE.BoxGeometry(STAIR_TREAD + 0.08, 0.55, 1.9);
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 1 });
    const steps = new THREE.InstancedMesh(stepGeo, stepMat, N_STEPS);
    {
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-d.z, d.x));
      for (let i = 0; i < N_STEPS; i++) {
        const s = Math.min((i + 0.5) * STAIR_TREAD, RUN - 0.01);
        const sx = FA0.x + d.x * s, sz = FA0.z + d.z * s;
        P.set(sx, groundH(sx, sz) - 0.15, sz);
        M.compose(P, Q, S);
        steps.setMatrixAt(i, M);
      }
      steps.instanceMatrix.needsUpdate = true;
      steps.castShadow = true; steps.receiveShadow = true;
      scene.add(steps);
    }

    // --- low vegetation on the building-side flank ---
    const VEG = { x: -50, z: -10 };
    function inBuildingMargin(x, z, extra) {
      const relx = x - BC.x, relz = z - BC.z;
      return Math.abs(relx * d.x + relz * d.z) < BLDG.hx + extra
        && Math.abs(relx * nr.x + relz * nr.z) < BLDG.hz + extra;
    }

    const shrubGeo = new THREE.IcosahedronGeometry(1, 1);
    const shrubMat = new THREE.MeshStandardMaterial({ color: 0x2f4a26, roughness: 1 });
    const N_SHRUB = 70;
    const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, N_SHRUB);
    {
      const Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4();
      let placed = 0, guard = 0;
      while (placed < N_SHRUB && guard++ < 2000) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * 4.5;
        const x = VEG.x + Math.cos(a) * r, z = VEG.z + Math.sin(a) * r;
        if (keepOut(x, z, 1.6) || inBuildingMargin(x, z, 2)) continue;
        Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
        S.set(0.5 + Math.random() * 0.7, 0.45 + Math.random() * 0.6, 0.5 + Math.random() * 0.7);
        M.compose(P.set(x, groundH(x, z) - 0.15, z), Q, S);
        shrubs.setMatrixAt(placed, M);
        placed++;
      }
      shrubs.count = placed;
      shrubs.instanceMatrix.needsUpdate = true;
      shrubs.castShadow = true; shrubs.receiveShadow = true;
      scene.add(shrubs);
    }

    const flowerGeo = new THREE.IcosahedronGeometry(0.12, 0);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const N_FLOWER = 45;
    const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, N_FLOWER);
    {
      const M = new THREE.Matrix4();
      let placed = 0, guard = 0;
      while (placed < N_FLOWER && guard++ < 1200) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * 4.5;
        const x = VEG.x + Math.cos(a) * r, z = VEG.z + Math.sin(a) * r;
        if (keepOut(x, z, 1.2) || inBuildingMargin(x, z, 2)) continue;
        M.makeTranslation(x, groundH(x, z) + 0.25 + Math.random() * 0.35, z);
        flowers.setMatrixAt(placed, M);
        flowers.setColorAt(placed, new THREE.Color().setHSL(Math.random() * 0.14 + 0.8, 0.6, 0.72));
        placed++;
      }
      flowers.count = placed;
      flowers.instanceMatrix.needsUpdate = true;
      if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
      scene.add(flowers);
    }

    // --- trees: a ring around the gravel clearing, plus flank forest on the right of the path ---
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.5, 7.5, 6);
    trunkGeo.translate(0, 3.75, 0);
    const coneGeo = new THREE.ConeGeometry(2.6, 8.5, 7);
    coneGeo.translate(0, 9.3, 0);
    const cone2Geo = new THREE.ConeGeometry(1.7, 6, 7);
    cone2Geo.translate(0, 13.4, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 1 });

    const allTrees = [];

    // ring of pines standing off the clearing edge (skip keep-outs; the opening faces the stairs)
    {
      const nRing = 34;
      for (let i = 0; i < nRing; i++) {
        const th = i / nRing * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
        const ex = Math.cos(th), ez = Math.sin(th);
        const edgeDist = Math.sqrt(1 / ((ex * ex) / (GRAVEL.rx * GRAVEL.rx) + (ez * ez) / (GRAVEL.rz * GRAVEL.rz)));
        const rf = 1.22 + Math.random() * 0.14;
        const x = G.x + ex * edgeDist * rf, z = G.z + ez * edgeDist * rf;
        if (keepOut(x, z, 2.6)) continue;
        allTrees.push({ x, z, dark: false });
      }
    }

    // flank forest: right of the main path only — the left slope stays open meadow
    {
      let tries = 0;
      while (allTrees.length < 34 + 95 && tries++ < 6000) {
        const x = -74 + Math.random() * 110, z = -52 + Math.random() * 78;   // wide band: only the risen half of the hill is sampled
        if (sideOfPath(x, z) > -1.5) continue;                               // never on the meadow side
        if (keepOut(x, z, 2.6)) continue;
        if (inBuildingMargin(x, z, 3)) continue;
        if (Math.hypot(x - VEG.x, z - VEG.z) < 8) continue;                   // keep the shrub patch clear
        const h = groundH(x, z);
        if (h < 2) continue;                                                  // trees only where the hill has risen
        allTrees.push({ x, z, dark: true });
      }
    }

    // two instanced draws share one geometry set: open ring pines + darker flank forest
    const groups = [false, true].map(dark => ({
      list: allTrees.filter(t => t.dark === dark),
      trunk: new THREE.InstancedMesh(trunkGeo, trunkMat, allTrees.length),
      c1: new THREE.InstancedMesh(coneGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), allTrees.length),
      c2: new THREE.InstancedMesh(cone2Geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), allTrees.length)
    }));

    const colliders = [];                              // trees + fixed structures the player cannot walk through
    groups.forEach(g => { g.list.forEach(t => colliders.push({ x: t.x, z: t.z, r: t.dark ? 1.4 : 0.9 })); });
    colliders.push({ x: OV.x, z: OV.z, r: 1.35 });       // stone oven drum

    const Mt = new THREE.Matrix4(), Qt = new THREE.Quaternion(), St = new THREE.Vector3(), Pt = new THREE.Vector3(), Ct = new THREE.Color();
    groups.forEach(g => {
      g.list.forEach((t, i) => {
        Qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
        const s = t.dark ? 0.9 + Math.random() * 0.5 : 0.7 + Math.random() * 0.6;
        Mt.compose(Pt.set(t.x, groundH(t.x, t.z) - 0.3, t.z), Qt, St.set(s, s * (0.8 + Math.random() * 0.45), s));
        g.trunk.setMatrixAt(i, Mt);
        g.c1.setMatrixAt(i, Mt);
        g.c2.setMatrixAt(i, Mt);
        const hue = t.dark ? 0.33 + Math.random() * 0.03 : 0.29 + Math.random() * 0.04;
        Ct.setHSL(hue, t.dark ? 0.42 : 0.38, t.dark ? 0.16 : 0.28);
        g.c1.setColorAt(i, Ct);
        Ct.offsetHSL(0, 0, t.dark ? -0.02 : 0.02);
        g.c2.setColorAt(i, Ct);
      });
      for (const m of [g.trunk, g.c1, g.c2]) {
        m.count = g.list.length;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.castShadow = true; m.receiveShadow = true;
        scene.add(m);
      }
    });

    // --- grass tufts ---
    const grassGeo = new THREE.ConeGeometry(0.28, 0.75, 3);
    grassGeo.translate(0, 0.375, 0);
    const N_GRASS = 750;
    const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const grass = new THREE.InstancedMesh(grassGeo, grassMat, N_GRASS);
    {
      const Qt = new THREE.Quaternion(), Mt = new THREE.Matrix4(), Pt = new THREE.Vector3(), St = new THREE.Vector3(), Ct = new THREE.Color();
      let gp = 0, gt = 0;
      while (gp < N_GRASS && gt++ < N_GRASS * 4) {
        const x = -62 + Math.random() * 124, z = -58 + Math.random() * 116;
        if (keepOut(x, z, 0.9)) continue;
        Qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
        const s = 0.6 + Math.random() * 0.9;
        Mt.compose(Pt.set(x, groundH(x, z) - 0.05, z), Qt, St.set(s, s, s));
        grass.setMatrixAt(gp, Mt);
        Ct.setHSL(0.27 + Math.random() * 0.06, 0.4 + Math.random() * 0.2, 0.18 + Math.random() * 0.1);
        grass.setColorAt(gp, Ct);
        gp++;
      }
      grass.count = gp;
      grass.instanceMatrix.needsUpdate = true;
      if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
      grass.receiveShadow = true;
      scene.add(grass);
    }

    // --- fireflies over the open meadow side of the path ---
    const fMat = makeFireflies(scene, { count: 80, swayXZ: 1.4, swayY: 0.6, pointSize: 24, fill: (i, pos, phases, speeds) => {
      const x = -58 + Math.random() * 58, z = -34 + Math.random() * 36;
      if (sideOfPath(x, z) < 1.5 || keepOut(x, z, 2)) return false;           // meadow side only
      pos[i * 3] = x;
      pos[i * 3 + 1] = groundH(x, z) + 0.4 + Math.random() * 1.6;
      pos[i * 3 + 2] = z;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = Math.random() * 0.6 + 0.3;
      return true;
    } });

    // --- per-frame ticks + collision ---
    function collide(p) {
      p.x = THREE.MathUtils.clamp(p.x, -78, 78);
      p.z = THREE.MathUtils.clamp(p.z, -58, 58);

      // oriented bounding box for the hut (local frame: long axis d, short axis nr)
      const relx = p.x - BC.x, relz = p.z - BC.z;
      const lx = relx * d.x + relz * d.z;
      const lz = relx * nr.x + relz * nr.z;
      const hx2 = BLDG.hx + 0.45, hz2 = BLDG.hz + 0.45;
      if (Math.abs(lx) < hx2 && Math.abs(lz) < hz2) {
        const dp = hx2 - Math.abs(lx), dq = hz2 - Math.abs(lz);
        if (dp < dq) lx += (lx >= 0 ? dp : -dp); else lz += (lz >= 0 ? dq : -dq);
        p.x = BC.x + lx * d.x + lz * nr.x;
        p.z = BC.z + lx * d.z + lz * nr.z;
      }

      for (const c of colliders) {
        const dx = p.x - c.x, dz = p.z - c.z;
        const d2 = dx * dx + dz * dz;
        const rr = c.r + 0.35;
        if (d2 < rr * rr && d2 > 1e-6) {
          const dd = Math.sqrt(d2);
          p.x = c.x + dx / dd * rr;
          p.z = c.z + dz / dd * rr;
        }
      }
    }

    this.scene = scene;
    const sp = MAIN_PATH[0];
    const dirToNext = { x: MAIN_PATH[1][0] - sp[0], z: MAIN_PATH[1][1] - sp[1] };
    const dn = Math.hypot(dirToNext.x, dirToNext.z);
    this.spawn = new THREE.Vector3(sp[0], groundH(sp[0], sp[1]) + 1.7, sp[1]);
    this.yaw = Math.atan2(-dirToNext.x / dn, -dirToNext.z / dn);
    this.groundY = (x, z) => groundH(x, z);
    this.collide = collide;
    this.ticks = [t => { fMat.uniforms.uTime.value = t; }];

    return this;
  }

  // Sample narration shown when entering THE RIDGEWAY: 4 messages split across
  // a 20 s window (5 s each). Edit or extend freely.
  onEnter() {
    this.playInteractionSequence([
      'The meadow hums under the full moon.',
      'A winding path climbs through the tall grass.',
      'Stone steps rise toward the hut on the ridge.',
      'Beyond them, a warm oven glows in the clearing.'
    ], { total: 20000 });
  }

  getMusicProfile() {
    return PROFILES.hillpath;
  }
}