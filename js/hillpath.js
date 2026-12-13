// Hillside path scene implementation — winding path to stone stairs beside a hill hut, gravel clearing ringed by pines
import * as THREE from 'three';
import { BaseScene } from './scene.js';
import { makeMoon, makeSky, canvasTex } from './utils.js';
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

    scene.add(new THREE.HemisphereLight(0x2a3f5e, 0x0b120c, 0.45));
    const moonDir = new THREE.Vector3(1.2, 1.0, 0.8).normalize();
    const dl = new THREE.DirectionalLight(0xcfe0ff, 1.4);
    dl.position.copy(moonDir).multiplyScalar(140);
    dl.castShadow = true;
    dl.shadow.mapSize.set(2048, 2048);
    dl.shadow.camera.left = -70;
    dl.shadow.camera.right = 70;
    dl.shadow.camera.top = 70;
    dl.shadow.camera.bottom = -70;
    dl.shadow.camera.near = 1;
    dl.shadow.camera.far = 400;
    dl.shadow.bias = -0.0004;
    scene.add(dl);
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

    // --- hill hut beside the stairs (right of the stair axis) ---
    const bgh = groundH(BC.x, BC.z);
    const found = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx + 1.6, 1.8, 2 * BLDG.hz + 1.6),
      new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 1 }));
    found.position.set(BC.x, bgh + 0.5, BC.z);
    found.rotation.y = BLDG.ry;
    found.castShadow = true; found.receiveShadow = true;
    scene.add(found);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx, BLDG.h, 2 * BLDG.hz),
      new THREE.MeshStandardMaterial({ color: 0x4a4d55, roughness: 1 }));
    walls.position.set(BC.x, bgh + BLDG.h / 2 - 0.3, BC.z);
    walls.rotation.y = BLDG.ry;
    walls.castShadow = true; walls.receiveShadow = true;
    scene.add(walls);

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

    const treeColliders = [];
    groups.forEach(g => { g.list.forEach(t => treeColliders.push({ x: t.x, z: t.z, r: t.dark ? 1.4 : 0.9 })); });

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
    const FN = 80;
    const fpos = new Float32Array(FN * 3), ph = new Float32Array(FN), spd = new Float32Array(FN);
    {
      let fi = 0, guard = 0;
      while (fi < FN && guard++ < FN * 40) {
        const x = -58 + Math.random() * 58, z = -34 + Math.random() * 36;
        if (sideOfPath(x, z) < 1.5 || keepOut(x, z, 2)) continue;            // meadow side only
        fpos[fi * 3] = x;
        fpos[fi * 3 + 1] = groundH(x, z) + 0.4 + Math.random() * 1.6;
        fpos[fi * 3 + 2] = z;
        ph[fi] = Math.random() * Math.PI * 2;
        spd[fi] = Math.random() * 0.6 + 0.3;
        fi++;
      }
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    fGeo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    fGeo.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
    const fMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        attribute float aPhase; attribute float aSpeed;
        uniform float uTime; varying float vTw;
        void main(){
          vec3 p=position;
          p.x+=sin(uTime*aSpeed+aPhase)*1.4;
          p.y+=sin(uTime*aSpeed*.7+aPhase*2.0)*.6;
          p.z+=cos(uTime*aSpeed*.9+aPhase)*1.4;
          vTw=.35+.65*(.5+.5*sin(uTime*(1.5+aSpeed)+aPhase*3.0));
          vec4 mv=modelViewMatrix*vec4(p,1.0);
          gl_PointSize=(24.0/-mv.z)*(1.0+.6*vTw);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        varying float vTw;
        void main(){
          vec2 uv=gl_PointCoord-.5;
          float d=length(uv);
          if(d>.5) discard;
          float a=smoothstep(.5,0.0,d);
          gl_FragColor=vec4(vec3(.78,.94,.55)*a*a*vTw*1.6, a*vTw);
        }`
    });
    const flies = new THREE.Points(fGeo, fMat);
    flies.frustumCulled = false;
    scene.add(flies);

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

      for (const c of treeColliders) {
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

  getMusicProfile() {
    return PROFILES.hillpath;
  }
}