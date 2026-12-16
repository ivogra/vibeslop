// Graveyard scene implementation — a fenced burial ground under a full moon.
// The player spawns at the south gate facing a shovel stuck in the earth;
// pressing E swings it into a fresh grave (hole, dirt mound, wooden stake).
import * as THREE from 'three';
import { BaseScene } from './scene.js';
import { makeMoon, makeSky, setupMoonlight, makeFireflies } from './utils.js';
import { PROFILES } from './music.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function groundH(x, z) {
  return Math.sin(x * 0.045 + 0.8) * Math.cos(z * 0.04 + 2.1) * 0.65
    + Math.sin(x * 0.13) * Math.sin(z * 0.11 + 0.4) * 0.3
    + Math.sin((x + z) * 0.08) * 0.2;
}

// Grave grid: 7 columns × 8 rows, scanned south -> north (first row nearest the gate).
const X_COLS = [-9, -6, -3, 0, 3, 6, 9];
const FENCE = { xMin: -15, xMax: 15, zMin: -32, zMax: 9 };

// Narration shown when a dig completes; rotated randomly.
const GRAVE_NOTES = [
  'Fresh earth for someone forgotten.',
  'The blade bites the cold ground.',
  'Another grave sleeps under moonlight.',
  'The soil keeps its secrets tonight.'
];

export class GraveyardScene extends BaseScene {
  constructor() {
    super('graveyard', 'THE HOLLOW GRAVEYARD', 'a moonlit burial ground · fresh graves dug with E');
    this._slots = [];
    this._freshGraves = [];   // meshes added while playing; cleared on re-entry
    this._colliders = [];     // shared circle colliders (initScene registers the statics)
    this.wantDig = false;     // set by onPress, consumed on the next frame's tick
    this._dig = null;         // active dig animation state
    this._digEnd = -1;        // cooldown expiry (scene-time)
  }

  initScene() {
    const scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x0a0d18);
    scene.background = fogColor.clone();
    scene.fog = new THREE.FogExp2(fogColor, 0.017);

    const moonDir = setupMoonlight(scene, {
      hemiIntensity: 0.5, dirIntensity: 1.6,
      moonDir: new THREE.Vector3(-0.38, 1.0, -0.42), shadowExtent: 80
    });
    makeSky(scene);
    makeMoon(scene, moonDir);

    // --- terrain ---
    const TERRAIN = 260;
    const gGeo = new THREE.PlaneGeometry(TERRAIN, TERRAIN, 120, 120);
    {
      const p = gGeo.attributes.position;
      const cols = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const wx = p.getX(i), wz = -p.getY(i);
        p.setZ(i, groundH(wx, wz));
        const v = 0.5 + 0.5 * Math.sin(wx * 0.07) * Math.cos(wz * 0.06) + 0.2 * Math.sin((wx + wz) * 0.11);
        cols[i * 3] = 0.085 + 0.03 * v;
        cols[i * 3 + 1] = 0.14 + 0.05 * v;
        cols[i * 3 + 2] = 0.075 + 0.03 * v;
      }
      gGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      gGeo.rotateX(-Math.PI / 2);
      gGeo.computeVertexNormals();
    }
    const ground = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    ground.receiveShadow = true;
    scene.add(ground);

    // terrain-conforming dirt patch around the south gate / shovel spot
    function groundPatch(cx, cz, rx, rz, color) {
      const N = 48;
      const pos = [cx, groundH(cx, cz) + 0.03, cz];
      for (let j = 0; j < N; j++) {
        const th = j / N * Math.PI * 2;
        const x = cx + rx * Math.cos(th), z = cz + rz * Math.sin(th);
        pos.push(x, groundH(x, z) + 0.03, z);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const idx = [];
      for (let j = 0; j < N; j++) idx.push(0, ((j + 1) % N) + 1, j + 1);
      geo.setIndex(idx);
      geo.computeVertexNormals();
      scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1 })));
    }
    groundPatch(0.4, 2.6, 3.4, 2.6, 0x352c21);

    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3();
    const S = new THREE.Vector3(), C = new THREE.Color();

    // --- grave slots: some already hold weathered graves (old ones are permanent) ---
    for (let r = 0; r < 8; r++) {
      for (const cx of X_COLS) {
        const used = Math.random() < 0.63;
        this._slots.push({ x: cx, z: -4 - r * 4, used, type: used ? (Math.random() < 0.55 ? 'head' : 'mound') : null });
      }
    }

    // --- old headstones (instanced, tilted and weathered) + flat old mounds ---
    {
      const hs = new THREE.Shape();
      hs.moveTo(-0.37, 0);
      hs.lineTo(-0.37, 0.98);
      hs.quadraticCurveTo(0, 1.26, 0.37, 0.98);
      hs.lineTo(0.37, 0);
      hs.closePath();
      const headGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.16, bevelEnabled: false });
      headGeo.translate(0, 0, -0.08);

      const heads = this._slots.filter(s => s.type === 'head');
      const mounds = this._slots.filter(s => s.type === 'mound');
      const moundGeo = new THREE.IcosahedronGeometry(1, 1);

      const headMesh = new THREE.InstancedMesh(headGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), Math.max(1, heads.length));
      const moundMesh = new THREE.InstancedMesh(moundGeo,
        new THREE.MeshStandardMaterial({ color: 0x392c20, roughness: 1 }), Math.max(1, mounds.length));

      headMesh.count = heads.length;
      moundMesh.count = mounds.length;
      const place = (i, s) => {
        E.set((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.1);
        Q.setFromEuler(E);
        S.set(0.8 + Math.random() * 0.35, 0.8 + Math.random() * 0.35, 1);
        M.compose(P.set(s.x, groundH(s.x, s.z) - 0.12, s.z), Q, S);
        headMesh.setMatrixAt(i, M);
        C.setHSL(0.09 + Math.random() * 0.05, 0.03 + Math.random() * 0.04, 0.3 + Math.random() * 0.28);
        headMesh.setColorAt(i, C);
        this._colliders.push({ x: s.x, z: s.z, r: 0.45 });
      };
      heads.forEach((s, i) => place(i, s));

      const placeMound = (i, s) => {
        Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
        S.set(0.9 + Math.random() * 0.4, 0.55 + Math.random() * 0.25, 0.9 + Math.random() * 0.4);
        M.compose(P.set(s.x, groundH(s.x, s.z) - 0.35, s.z), Q, S);
        moundMesh.setMatrixAt(i, M);
      };
      mounds.forEach((s, i) => placeMound(i, s));

      headMesh.castShadow = true; headMesh.receiveShadow = true;
      moundMesh.castShadow = true; moundMesh.receiveShadow = true;
      scene.add(headMesh, moundMesh);
    }

    // --- dead trees inside the fence (silhouettes against the moon) ---
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x2a2119, roughness: 1 });
    function deadTree(x, z) {
      const g = new THREE.Group();
      g.position.set(x, groundH(x, z), z);
      g.rotation.y = Math.random() * Math.PI * 2;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 6.8, 7), barkMat);
      trunk.position.y = 3.2;
      trunk.castShadow = true; trunk.receiveShadow = true;
      g.add(trunk);
      for (let i = 0; i < 6; i++) {
        const tilt = 0.5 + Math.random() * 0.7;
        const len = 1.6 + Math.random() * 2.2;
        const pivot = new THREE.Object3D();
        pivot.position.y = 5.2 + Math.random() * 1.2;
        pivot.rotation.set(tilt, Math.random() * Math.PI * 2, 0);
        g.add(pivot);
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, len, 5), barkMat);
        br.position.y = len / 2;
        br.castShadow = true;
        pivot.add(br);
        if (Math.random() < 0.6) {                       // forked tip
          const sub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, len * 0.5, 4), barkMat);
          sub.position.set(0, len * 0.8, 0);
          sub.rotation.z = (Math.random() - 0.5) * 1.2;
          pivot.add(sub);
        }
      }
      scene.add(g);
    }
    const innerTrees = [[-12.5, -6], [12.6, -10], [-11, -27], [11, -29]];
    innerTrees.forEach(([x, z]) => { deadTree(x, z); this._colliders.push({ x, z, r: 1.0 }); });
    deadTree(-18, 15); deadTree(19, 16);                  // outside silhouettes (unreachable)

    // --- iron fence around the burial ground, gate gap on the south side ---
    {
      const picketPts = [];
      for (let x = -15; x <= 15.01; x += 0.3) picketPts.push([x, FENCE.zMin]);          // north rail: solid
      for (let x = -15; x <= 15.01; x += 0.3) { if (Math.abs(x) > 1.4) picketPts.push([x, FENCE.zMax]); } // south: gate gap
      for (let z = FENCE.zMin; z <= FENCE.zMax + 0.01; z += 0.3) picketPts.push([-FENCE.xMax, z], [FENCE.xMax, z]);

      const pGeo = new THREE.CylinderGeometry(0.03, 0.04, 1.85, 6);
      pGeo.translate(0, 0.925, 0);
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x262e3c, roughness: 0.45, metalness: 0.5 });
      const pickets = new THREE.InstancedMesh(pGeo, ironMat, picketPts.length);
      picketPts.forEach(([x, z], i) => {
        M.makeTranslation(x, groundH(x, z), z);
        pickets.setMatrixAt(i, M);
      });
      pickets.instanceMatrix.needsUpdate = true;
      pickets.castShadow = true; pickets.receiveShadow = true;
      scene.add(pickets);

      for (const y of [0.58, 1.28]) {                       // horizontal rails on both fence planes
        const railN = new THREE.Mesh(new THREE.BoxGeometry(30.6, 0.06, 0.06), ironMat);
        railN.position.set(0, groundH(0, FENCE.zMin) + y, FENCE.zMin); scene.add(railN);
        for (const sx of [-1, 1]) {                         // split around the gate gap
          const railS = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.06, 0.06), ironMat);
          railS.position.set(sx * 8.2, groundH(sx * 8.2, FENCE.zMax) + y, FENCE.zMax); scene.add(railS);
        }
        for (const sx of [-1, 1]) {
          const railW = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 41.6), ironMat);
          railW.position.set(sx * FENCE.xMax, groundH(sx * FENCE.xMax, -11.5) + y, -11.5); scene.add(railW);
        }
      }
      const postGeo = new THREE.CylinderGeometry(0.07, 0.09, 2.0, 8);
      for (const [px, pz] of [[FENCE.xMin, FENCE.zMin], [FENCE.xMax, FENCE.zMin], [FENCE.xMin, FENCE.zMax], [FENCE.xMax, FENCE.zMax]]) {
        const post = new THREE.Mesh(postGeo, ironMat);
        post.position.set(px, groundH(px, pz) + 0.85, pz);
        post.castShadow = true;
        scene.add(post);
      }
    }

    // --- lantern post by the gate (flickering warm light) ---
    const lampPost = new THREE.Group();
    lampPost.position.set(-2.6, groundH(-2.6, 4.7), 4.7);
    scene.add(lampPost);
    {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.3, 8),
        new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: 0.7 }));
      pole.position.y = 1.15;
      lampPost.add(pole);
      const glass = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x1a1408, emissive: 0xffcf8a, emissiveIntensity: 2.2 }));
      glass.position.y = 2.35;
      lampPost.add(glass);
    }
    const lampLight = new THREE.PointLight(0xffb266, 2.4, 9, 1.8);
    lampLight.position.set(0, 2.45, 0);
    lampPost.add(lampLight);
    this._colliders.push({ x: -2.6, z: 4.7, r: 0.3 });

    // --- the shovel, stuck in the trodden earth by the gate ---
    const SHOVEL = { x: 1.05, z: 2.3 };
    const SH_REST = -0.2;       // pivot angle at rest (handle leans back toward the player)
    const SH_HIT = 0.78;        // pivot angle at the strike

    const shovelPivot = new THREE.Group();
    shovelPivot.position.set(SHOVEL.x, groundH(SHOVEL.x, SHOVEL.z) - 0.18, SHOVEL.z);
    shovelPivot.rotation.y = Math.PI;                      // blade faces north, toward the graves
    shovelPivot.rotation.x = SH_REST;
    scene.add(shovelPivot);

    {
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(-0.165, 0.62);
      bladeShape.lineTo(0.165, 0.62);
      bladeShape.lineTo(0.14, -0.32);
      bladeShape.lineTo(0.075, -0.7);
      bladeShape.lineTo(0, -0.82);
      bladeShape.lineTo(-0.075, -0.7);
      bladeShape.lineTo(-0.14, -0.32);
      bladeShape.closePath();
      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.03, bevelEnabled: false });
      bladeGeo.translate(0, 0, -0.015);
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.6, metalness: 0.35 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4f31, roughness: 0.9 });

      const blade = new THREE.Mesh(bladeGeo, steelMat);
      blade.castShadow = true;
      shovelPivot.add(blade);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.1), woodMat);
      collar.position.y = 0.68;
      shovelPivot.add(collar);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 1.35, 8), woodMat);
      handle.position.y = 1.27;
      handle.castShadow = true;
      shovelPivot.add(handle);

      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.028, 8, 20), steelMat);
      loop.position.y = 2.02;
      shovelPivot.add(loop);
    }
    this._colliders.push({ x: SHOVEL.x, z: SHOVEL.z, r: 0.3 });

    // --- shared fresh-grave assets (geometries/materials reused; meshes per grave) ---
    const holeGeo = new THREE.CircleGeometry(1.02, 26);
    const ringGeo = new THREE.CircleGeometry(1.55, 28);
    const moundGeo = new THREE.IcosahedronGeometry(1, 1);
    const stakeGeo = new THREE.CylinderGeometry(0.03, 0.05, 0.9, 6);
    stakeGeo.translate(0, 0.45, 0);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x030201 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x2b2117, roughness: 1 });
    const moundMat = new THREE.MeshStandardMaterial({ color: 0x392c20, roughness: 1 });
    const stakeMat = new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.9 });
    const clothMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a2, roughness: 0.8 });

    // --- clods of dirt thrown up by each strike ---
    const NP = 30;
    const pPos = new Float32Array(NP * 3).fill(-100);     // parked below ground while idle
    const pVel = new Float32Array(NP * 3);
    const pAlive = new Uint8Array(NP);
    let airborne = 0;
    const dirtGeo = new THREE.BufferGeometry();
    dirtGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const dirtPoints = new THREE.Points(dirtGeo,
      new THREE.PointsMaterial({ color: 0x7d6a4d, size: 0.18, sizeAttenuation: true }));
    dirtPoints.frustumCulled = false;
    scene.add(dirtPoints);

    function burstClods(slot) {
      const gy = groundH(slot.x, slot.z);
      airborne = NP;
      for (let i = 0; i < NP; i++) {
        pAlive[i] = 1;
        pPos[i * 3] = slot.x + (Math.random() - 0.5) * 1.6;
        pPos[i * 3 + 1] = gy + 0.1 + Math.random() * 0.3;
        pPos[i * 3 + 2] = slot.z + (Math.random() - 0.5) * 1.4;
        pVel[i * 3] = (Math.random() - 0.5) * 3.2;                     // spread sideways
        pVel[i * 3 + 1] = 2.2 + Math.random() * 3.4;                   // upward
        pVel[i * 3 + 2] = 0.4 + Math.random() * 1.6;                   // back toward the player
      }
    }

    const makeFreshGrave = (slot) => {                       // arrow: captures `this` for slot/scene bookkeeping
      const g = new THREE.Group();
      const gy = groundH(slot.x, slot.z);
      g.position.set(slot.x, 0, slot.z);
      g.rotation.y = Math.random() * Math.PI * 2;

      const ring = new THREE.Mesh(ringGeo, ringMat);       // trampled earth hiding the seam
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = gy + 0.015;
      g.add(ring);

      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.rotation.x = -Math.PI / 2;
      hole.position.y = gy + 0.02;
      g.add(hole);

      const mound = new THREE.Mesh(moundGeo, moundMat);    // grows during the dig animation
      mound.scale.set(0.5, 0.34, 0.5);
      mound.position.y = gy - 0.32;
      mound.castShadow = true; mound.receiveShadow = true;
      g.add(mound);

      const stake = new THREE.Group();                     // freshly driven wooden marker
      stake.scale.set(1, 0.05, 1);
      const stick = new THREE.Mesh(stakeGeo, stakeMat);
      stick.rotation.z = (Math.random() - 0.5) * 0.2;
      stick.castShadow = true;
      stake.add(stick);
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.01), clothMat);
      cloth.position.set(0.09, 0.72, 0);
      cloth.rotation.z = (Math.random() - 0.5) * 0.3;
      stake.add(cloth);
      stake.position.y = gy - 0.05;
      g.add(stake);

      scene.add(g);
      this._freshGraves.push(g);
      return { group: g, mound, stake };
    }

    function startDig(t) {
      const slot = this._slots.find(s => !s.used);
      if (!slot) {
        this.showInteractionText('the graveyard holds every sleeper now.', 2600);
        return;
      }
      slot.used = true;
      slot.fresh = makeFreshGrave(slot);
      this._dig = { t0: t, slot };
      this.showInteractionText('the blade bites the cold earth', 2600);
    }

    const pickNote = () => GRAVE_NOTES[Math.floor(Math.random() * GRAVE_NOTES.length)];

    // --- per-frame ticks: shovel swing, mound growth, clod physics, lantern flicker ---
    let lastT = 0;
    const tick = (t) => {
      const d = t - lastT;
      const dt = (d > 0 && d < 1) ? Math.min(d, 0.05) : 1 / 60;
      lastT = t;

      if (this.wantDig) {
        this.wantDig = false;
        if (!this._dig && t >= this._digEnd) startDig.call(this, t);
      }

      if (this._dig) {
        const a = (t - this._dig.t0) / 1.1;               // the whole dig runs over ~1.1 s
        if (a <= 1) {
          shovelPivot.rotation.x = a < 0.3                // coil back, chop forward...
            ? SH_REST + (SH_HIT - SH_REST) * smooth(a / 0.3)
            : SH_HIT + (SH_REST - SH_HIT) * smooth((a - 0.3) / 0.7);   // ...then recover
          if (a > 0.29 && !this._dig.fired) {             // strike: clods fly once
            this._dig.fired = true;
            burstClods(this._dig.slot);
          }
          const grow = smooth(a, 0.3, 0.85);              // mound closes over the hole
          const f = this._dig.slot.fresh;
          f.mound.scale.set(0.5 + 0.7 * grow, 0.34 + 0.44 * grow, 0.5 + 0.7 * grow);
          f.stake.scale.y = 0.05 + 0.95 * smooth(a, 0.32, 0.8);
        } else {
          shovelPivot.rotation.x = SH_REST;
          this._digEnd = t + 0.7;                          // brief cooldown between graves
          this.showInteractionText(pickNote(), 2800);
          this._dig = null;
        }
      }

      if (airborne > 0) {                                  // clod physics until they settle
        airborne = 0;
        for (let i = 0; i < NP; i++) {
          if (!pAlive[i]) continue;
          pVel[i * 3 + 1] -= 11 * dt;
          pPos[i * 3] += pVel[i * 3] * dt;
          pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
          pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
          if (pPos[i * 3 + 1] < groundH(pPos[i * 3], pPos[i * 3 + 2]) + 0.04) { pAlive[i] = 0; airborne--; }
        }
        dirtGeo.attributes.position.needsUpdate = true;
      }

      lampLight.intensity = 2.2 * (0.78 + 0.18 * Math.sin(t * 5.1) + 0.09 * Math.sin(t * 13.7));
    };

    // --- collision: circle push-outs + clamp to the fenced grounds ---
    function collide(p) {
      p.x = THREE.MathUtils.clamp(p.x, FENCE.xMin + 0.5, FENCE.xMax - 0.5);
      p.z = THREE.MathUtils.clamp(p.z, FENCE.zMin + 0.8, FENCE.zMax - 1.4);
      for (const c of this._colliders || []) {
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

    // --- wisp fireflies over the burial ground ---
    makeFireflies(scene, { count: 48, swayXZ: 1.2, swayY: 0.5, pointSize: 22, fill: (i, pos, phases, speeds) => {
      const x = -13 + Math.random() * 26;
      const z = -30 + Math.random() * 34;
      pos[i * 3] = x;
      pos[i * 3 + 1] = groundH(x, z) + 0.5 + Math.random() * 1.7;
      pos[i * 3 + 2] = z;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = Math.random() * 0.6 + 0.3;
      return true;
    } });

    const SPAWN = { x: 0, z: 6 };
    this.scene = scene;
    this.spawn = new THREE.Vector3(SPAWN.x, groundH(SPAWN.x, SPAWN.z) + 1.7, SPAWN.z);
    this.yaw = Math.atan2(-(SHOVEL.x - SPAWN.x), -(SHOVEL.z - SPAWN.z));   // face the shovel
    this.groundY = (x, z) => groundH(x, z);
    this.collide = collide;
    this.ticks = [tick];

    return this;
  }

  onEnter() {
    // Freshly dug graves don't linger between visits — clear them and free the slots.
    for (const g of this._freshGraves) this.scene.remove(g);
    this._freshGraves = [];
    for (const s of this._slots) if (!s.type) { s.used = false; s.fresh = null; }
    this._colliders = this._colliders.filter(c => !c.fresh);
    this._dig = null;
    this.wantDig = false;
    this._digEnd = -1;
    this.playInteractionSequence([
      'Full moon over THE HOLLOW GRAVEYARD.',
      'Old headstones lean in the frozen ground.',
      'A shovel waits by the south gate.',
      'Press E — and let the earth answer.'
    ], { total: 20000 });
    this.setInteractHint('dig a grave');
  }

  // Key-press hook: main.js dispatches every non-repeat keydown to the current scene.
  onPress(code) {
    if (code === 'KeyE') this.wantDig = true;
  }

  getMusicProfile() {
    return PROFILES.graveyard;
  }
}