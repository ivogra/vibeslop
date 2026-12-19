// Graveyard scene implementation — a fenced burial ground under a full moon.
// The player spawns at the south gate facing a shovel stuck in the earth;
// pressing E near the shovel swings it into a fresh grave (hole, dirt mound, wooden stake).
import * as THREE from 'three';
import { BaseScene } from './base.js';
import { gameState } from '../core.js';
import { smooth } from '../utils/mathx.js';
import { makeMoon, makeSky, setupMoonlight, setupAtmosphere, NIGHT_SKY } from '../world/environment.js';
import { makeFireflies, makeTerrain } from '../world/worldgen.js';
import { canvasTex, makeGlowTexture } from '../world/textures.js';
import { circleCollide } from '../utils/collide.js';

function groundH(x, z) {
  return Math.sin(x * 0.045 + 0.8) * Math.cos(z * 0.04 + 2.1) * 0.65
    + Math.sin(x * 0.13) * Math.sin(z * 0.11 + 0.4) * 0.3
    + Math.sin((x + z) * 0.08) * 0.2;
}

// Grave grid: 7 columns × 8 rows, scanned south -> north (first row nearest the gate).
const X_COLS = [-9, -6, -3, 0, 3, 6, 9];
const FENCE = { xMin: -15, xMax: 15, zMin: -32, zMax: 9 };

// The shovel stuck in the trodden earth by the gate. Digging only works within
// DIG_RANGE metres of it — the E chip appears when the player walks up to the
// shovel, not for the whole visit.
const SHOVEL = { x: 1.05, z: 2.3 };
const DIG_RANGE = 3.0;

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
    setupAtmosphere(scene, NIGHT_SKY, 0.017);

    // Low moon over the north end of the grounds: long headstone shadows rake
    // toward the gate, and the disc itself hangs in view from the spawn.
    const moonDir = setupMoonlight(scene, {
      hemiIntensity: 0.38, dirIntensity: 1.25,
      moonDir: new THREE.Vector3(-0.32, 0.45, -0.85), shadowExtent: 80
    });
    makeSky(scene);
    makeMoon(scene, moonDir);

    // --- terrain ---
    const TERRAIN = 260;
    makeTerrain(scene, groundH, {
      width: TERRAIN, depth: TERRAIN, segmentsW: 120, segmentsD: 120,
      vertexColors: (wx, wz) => {
        // Cold dead-grass green matched to the other night scenes' palettes
        // (their ground sits near 0x182a1e in linear space — the old bright
        // mint read as a different game). Large soft patches of browner winter
        // earth break up the field.
        const v = 0.5 + 0.5 * Math.sin(wx * 0.07) * Math.cos(wz * 0.06) + 0.2 * Math.sin((wx + wz) * 0.11);
        const patch = smooth(Math.sin(wx * 0.021 + 1.7) * Math.cos(wz * 0.017 - 0.6), 0.1, 0.8);
        return [
          0.030 + 0.010 * v + 0.016 * patch,
          0.048 + 0.013 * v - 0.012 * patch,
          0.034 + 0.008 * v - 0.007 * patch
        ];
      }
    });

    // --- trodden earth around the shovel spot: small irregular fans (the old
    // perfect-ellipse patch read as a black toy hole), plus a footpath from
    // the south gate so the gate, the shovel and the graves read as one place ---
    function groundPatch(cx, cz, rx, rz, color, jitter = 0.22) {
      const N = 48;
      const pos = [cx, groundH(cx, cz) + 0.03, cz];
      for (let j = 0; j < N; j++) {
        const th = j / N * Math.PI * 2;
        const f = 1 + jitter * (Math.sin(th * 3 + cx * 2.1) * 0.6 + Math.sin(th * 7 + cz * 1.3) * 0.4);
        const x = cx + rx * f * Math.cos(th), z = cz + rz * f * Math.sin(th);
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
    groundPatch(0.9, 2.5, 2.4, 1.9, 0x3a3024);
    groundPatch(1.05, 2.3, 1.15, 0.95, 0x2e261c, 0.3);   // darker churn right at the blade

    {
      const A = { x: 0.1, z: 8.7 }, B = { x: 0.55, z: 5.6 }, C = { x: SHOVEL.x, z: SHOVEL.z + 0.5 };
      const pos = [], idx = [];
      const N = 24;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const px = (1 - t) * (1 - t) * A.x + 2 * (1 - t) * t * B.x + t * t * C.x;
        const pz = (1 - t) * (1 - t) * A.z + 2 * (1 - t) * t * B.z + t * t * C.z;
        const t2 = Math.min(1, t + 1 / N), t1 = Math.max(0, t - 1 / N);
        const qx = (1 - t2) * (1 - t2) * A.x + 2 * (1 - t2) * t2 * B.x + t2 * t2 * C.x;
        const qz = (1 - t2) * (1 - t2) * A.z + 2 * (1 - t2) * t2 * B.z + t2 * t2 * C.z;
        const rx = (1 - t1) * (1 - t1) * A.x + 2 * (1 - t1) * t1 * B.x + t1 * t1 * C.x;
        const rz = (1 - t1) * (1 - t1) * A.z + 2 * (1 - t1) * t1 * B.z + t1 * t1 * C.z;
        const dx = qx - rx, dz = qz - rz;
        const l = Math.hypot(dx, dz) || 1;
        const w = 0.8 * (0.45 + 0.55 * Math.sin(Math.PI * t));               // taper at both ends
        const ox = -dz / l * w, oz = dx / l * w;
        pos.push(px + ox, groundH(px + ox, pz + oz) + 0.04, pz + oz,
                 px - ox, groundH(px - ox, pz - oz) + 0.04, pz - oz);
        if (i < N) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const path = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x33291d, roughness: 1 }));
      path.receiveShadow = true;
      scene.add(path);
    }

    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3();
    const S = new THREE.Vector3(), C = new THREE.Color();

    // --- grave slots: some already hold weathered graves (old ones are permanent) ---
    for (let r = 0; r < 8; r++) {
      for (const cx of X_COLS) {
        const used = Math.random() < 0.63;
        this._slots.push({ x: cx, z: -4 - r * 4, used, type: used ? (Math.random() < 0.55 ? 'head' : 'mound') : null });
      }
    }

    // --- old headstones: rounded, gothic-pointed and cross silhouettes (instanced,
    // tilted, sunken, some snapped off, jittered off-grid) + flat old mounds ---
    {
      const mkGeo = (shape) => {
        const g = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false });
        g.translate(0, 0, -0.08);
        return g;
      };
      const roundShape = new THREE.Shape();
      roundShape.moveTo(-0.37, 0);
      roundShape.lineTo(-0.37, 0.98);
      roundShape.quadraticCurveTo(0, 1.26, 0.37, 0.98);
      roundShape.lineTo(0.37, 0);
      roundShape.closePath();
      const pointShape = new THREE.Shape();
      pointShape.moveTo(-0.33, 0);
      pointShape.lineTo(-0.33, 0.82);
      pointShape.lineTo(0, 1.38);
      pointShape.lineTo(0.33, 0.82);
      pointShape.lineTo(0.33, 0);
      pointShape.closePath();
      const crossShape = new THREE.Shape();
      crossShape.moveTo(-0.09, 0);
      crossShape.lineTo(-0.09, 0.52);
      crossShape.lineTo(-0.32, 0.52);
      crossShape.lineTo(-0.32, 0.72);
      crossShape.lineTo(-0.09, 0.72);
      crossShape.lineTo(-0.09, 1.3);
      crossShape.lineTo(0.09, 1.3);
      crossShape.lineTo(0.09, 0.72);
      crossShape.lineTo(0.32, 0.72);
      crossShape.lineTo(0.32, 0.52);
      crossShape.lineTo(0.09, 0.52);
      crossShape.lineTo(0.09, 0);
      crossShape.closePath();

      const heads = this._slots.filter(s => s.type === 'head');
      const mounds = this._slots.filter(s => s.type === 'mound');
      const groups = [[], [], []];
      for (const s of heads) {
        const v = Math.random();
        groups[v < 0.5 ? 0 : v < 0.8 ? 1 : 2].push(s);
      }

      const placeHead = (mesh, i, s) => {
        const broken = Math.random() < 0.22;                  // some snapped off at the knee
        const jx = (Math.random() - 0.5) * 0.6, jz = (Math.random() - 0.5) * 0.5;
        E.set((Math.random() - 0.5) * 0.16, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * (broken ? 0.34 : 0.14));
        Q.setFromEuler(E);
        S.set(0.8 + Math.random() * 0.35, broken ? 0.35 + Math.random() * 0.3 : 0.8 + Math.random() * 0.35, 1);
        M.compose(P.set(s.x + jx, groundH(s.x + jx, s.z + jz) - (broken ? 0.06 : 0.14), s.z + jz), Q, S);
        mesh.setMatrixAt(i, M);
        C.setHSL(0.09 + Math.random() * 0.07, 0.02 + Math.random() * 0.06, 0.24 + Math.random() * 0.34);
        mesh.setColorAt(i, C);
        this._colliders.push({ x: s.x, z: s.z, r: 0.45 });
      };

      const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
      [roundShape, pointShape, crossShape].forEach((shape, gi) => {
        const list = groups[gi];
        const mesh = new THREE.InstancedMesh(mkGeo(shape), stoneMat, Math.max(1, list.length));
        mesh.count = list.length;
        list.forEach((s, i) => placeHead(mesh, i, s));
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = true; mesh.receiveShadow = true;
        scene.add(mesh);
      });

      const moundGeo = new THREE.IcosahedronGeometry(1, 1);
      const moundMesh = new THREE.InstancedMesh(moundGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), Math.max(1, mounds.length));
      moundMesh.count = mounds.length;
      mounds.forEach((s, i) => {
        Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
        const jx = (Math.random() - 0.5) * 0.5, jz = (Math.random() - 0.5) * 0.5;
        S.set(0.85 + Math.random() * 0.5, 0.4 + Math.random() * 0.35, 0.85 + Math.random() * 0.5);
        M.compose(P.set(s.x + jx, groundH(s.x + jx, s.z + jz) - 0.42, s.z + jz), Q, S);
        moundMesh.setMatrixAt(i, M);
        C.setHSL(0.07 + Math.random() * 0.05, 0.28 + Math.random() * 0.14, 0.09 + Math.random() * 0.07);
        moundMesh.setColorAt(i, C);
      });
      if (moundMesh.instanceColor) moundMesh.instanceColor.needsUpdate = true;
      moundMesh.castShadow = true; moundMesh.receiveShadow = true;
      scene.add(moundMesh);
    }

    // --- dead trees inside the fence: branches down the whole trunk, leaning,
    // snapped stubs — silhouettes against the moon, not brooms on poles ---
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x241c14, roughness: 1 });
    function deadTree(x, z) {
      const g = new THREE.Group();
      g.position.set(x, groundH(x, z) - 0.12, z);
      g.rotation.y = Math.random() * Math.PI * 2;
      g.rotation.z = (Math.random() - 0.5) * 0.1;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.52, 7.6, 7), barkMat);
      trunk.position.y = 3.6;
      trunk.castShadow = true; trunk.receiveShadow = true;
      g.add(trunk);
      const n = 8 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        const h = 2.0 + (i / n) * 4.6 + Math.random() * 0.5;
        const tilt = 0.55 + Math.random() * 0.75;
        const len = 1.3 + Math.random() * 2.3 * Math.max(0.25, 1 - h / 9);
        const pivot = new THREE.Object3D();
        pivot.position.y = h;
        pivot.rotation.set(tilt, Math.random() * Math.PI * 2, 0);
        g.add(pivot);
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.09, len, 5), barkMat);
        br.position.y = len / 2;
        br.castShadow = true;
        pivot.add(br);
        if (Math.random() < 0.65) {                       // forked tip
          const sub = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, len * 0.55, 4), barkMat);
          sub.position.set(0, len * 0.8, 0);
          sub.rotation.z = (Math.random() - 0.5) * 1.4;
          pivot.add(sub);
        }
      }
      for (let i = 0; i < 2; i++) {                       // snapped stubs mid-trunk
        const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.5, 5), barkMat);
        stub.position.set(0.25, 1.6 + Math.random() * 2.5, 0);
        stub.rotation.z = 1.2 + Math.random() * 0.5;
        g.add(stub);
      }
      scene.add(g);
    }
    const innerTrees = [[-12.5, -6], [12.6, -10], [-11, -27], [11, -29]];
    innerTrees.forEach(([x, z]) => { deadTree(x, z); this._colliders.push({ x, z, r: 1.0 }); });
    deadTree(-18, 15); deadTree(19, 16);                  // outside silhouettes (unreachable)

    // --- iron fence around the burial ground, gate gap on the south side;
    // pickets lean and vary in height, a few rusted away entirely ---
    {
      const picketPts = [];
      for (let x = -15; x <= 15.01; x += 0.3) picketPts.push([x, FENCE.zMin]);          // north rail: solid
      for (let x = -15; x <= 15.01; x += 0.3) { if (Math.abs(x) > 1.4) picketPts.push([x, FENCE.zMax]); } // south: gate gap
      for (let z = FENCE.zMin; z <= FENCE.zMax + 0.01; z += 0.3) picketPts.push([-FENCE.xMax, z], [FENCE.xMax, z]);

      const standing = picketPts.filter(() => Math.random() > 0.05);
      const pGeo = new THREE.CylinderGeometry(0.03, 0.04, 1.85, 6);
      pGeo.translate(0, 0.925, 0);
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x262e3c, roughness: 0.45, metalness: 0.5 });
      const pickets = new THREE.InstancedMesh(pGeo, ironMat, Math.max(1, standing.length));
      pickets.count = standing.length;
      standing.forEach(([x, z], i) => {
        E.set((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1);
        Q.setFromEuler(E);
        S.set(1, 0.88 + Math.random() * 0.18, 1);
        M.compose(P.set(x, groundH(x, z) - 0.03, z), Q, S);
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

    // --- lantern post by the gate: iron hood over a guttering amber flame,
    // warm halo, flickering pool of light on the trodden earth ---
    const lampPost = new THREE.Group();
    lampPost.position.set(-2.6, groundH(-2.6, 4.7), 4.7);
    scene.add(lampPost);
    let lampHalo;
    {
      const iron = new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.6, metalness: 0.4 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 2.3, 8), iron);
      pole.position.y = 1.15;
      pole.castShadow = true;
      lampPost.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.045), iron);
      arm.position.set(0.18, 2.3, 0);
      lampPost.add(arm);
      const lantern = new THREE.Group();
      lantern.position.set(0.36, 2.28, 0);
      lampPost.add(lantern);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.13, 6), iron);
      hood.position.y = -0.03;
      lantern.add(hood);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), iron);
      finial.position.y = 0.06;
      lantern.add(finial);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x241505, emissive: 0xffa254, emissiveIntensity: 1.6, roughness: 0.4 }));
      globe.scale.y = 0.88;
      globe.position.y = -0.16;
      lantern.add(globe);
      lampHalo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTexture('255,186,116'), transparent: true, opacity: 0.3,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      lampHalo.scale.setScalar(1.5);
      lampHalo.position.y = -0.16;
      lantern.add(lampHalo);
    }
    const lampLight = new THREE.PointLight(0xffa050, 2.2, 9, 1.8);
    lampLight.position.set(0.36, 2.12, 0);
    lampPost.add(lampLight);
    this._colliders.push({ x: -2.6, z: 4.7, r: 0.3 });

    // --- the shovel, stuck in the trodden earth by the gate ---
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
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x40464e, roughness: 0.6, metalness: 0.35 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5d4429, roughness: 0.9 });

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

    // --- dead grass tufts and field stones breaking up the frozen ground ---
    {
      // Dry-grass tufts: clumps of thin tilted blades. Single smooth cones read
      // as toys planted in the ground at any scale — tall ones: black shards,
      // stubby ones: grey pyramids — so each tuft is six splayed blades.
      const tuftGeo = new THREE.ConeGeometry(0.035, 0.5, 3);
      tuftGeo.translate(0, 0.25, 0);
      const N_TUFT = 80 * 6;
      const tufts = new THREE.InstancedMesh(tuftGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), N_TUFT);
      let placed = 0, guard = 0;
      while (placed < N_TUFT && guard++ < N_TUFT * 6) {
        const cx = -14 + Math.random() * 28, cz = -31 + Math.random() * 39;
        let ok = Math.hypot(cx - SHOVEL.x, cz - SHOVEL.z) > 1.1;
        for (const s of this._slots) if (Math.hypot(cx - s.x, cz - s.z) < 1.25) { ok = false; break; }
        if (!ok) continue;
        const gy = groundH(cx, cz) - 0.03;
        for (let b = 0; b < 6 && placed < N_TUFT; b++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * 0.16;
          E.set((Math.random() - 0.5) * 0.9, a, (Math.random() - 0.5) * 0.9);   // blades splay outward
          Q.setFromEuler(E);
          M.compose(P.set(cx + Math.cos(a) * r, gy, cz + Math.sin(a) * r), Q, S.set(1, 0.6 + Math.random() * 0.8, 1));
          tufts.setMatrixAt(placed, M);
          C.setHSL(0.09 + Math.random() * 0.04, 0.3 + Math.random() * 0.15, 0.15 + Math.random() * 0.11);
          tufts.setColorAt(placed, C);
          placed++;
        }
      }
      tufts.count = placed;
      tufts.instanceMatrix.needsUpdate = true;
      if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
      tufts.receiveShadow = true;
      scene.add(tufts);

      const stoneGeo = new THREE.DodecahedronGeometry(1, 0);
      const stones = new THREE.InstancedMesh(stoneGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), 22);
      let sp = 0, sg = 0;
      while (sp < 22 && sg++ < 300) {
        const x = -14 + Math.random() * 28, z = -31 + Math.random() * 39;
        let ok = true;
        for (const s of this._slots) if (Math.hypot(x - s.x, z - s.z) < 1.0) { ok = false; break; }
        if (!ok) continue;
        const sc = 0.12 + Math.random() * 0.33;
        Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
        M.compose(P.set(x, groundH(x, z) - sc * 0.5, z), Q, S.set(sc, sc * 0.7, sc));
        stones.setMatrixAt(sp, M);
        C.setHSL(0.6, 0.02 + Math.random() * 0.05, 0.16 + Math.random() * 0.14);
        stones.setColorAt(sp, C);
        sp++;
      }
      stones.count = sp;
      stones.instanceMatrix.needsUpdate = true;
      if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
      stones.receiveShadow = true;
      scene.add(stones);
    }

    // --- low ground mist: soft patches drifting over the graves, catching the moon ---
    const mistTex = canvasTex(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const mists = [];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: mistTex, color: 0x39435c, transparent: true,
        opacity: 0.06 + Math.random() * 0.05, depthWrite: false
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(8 + Math.random() * 8, 8 + Math.random() * 8), mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.random() * Math.PI * 2;
      const bx = -13 + Math.random() * 26, bz = -28 + Math.random() * 34;
      m.position.set(bx, groundH(bx, bz) + 0.3 + Math.random() * 0.5, bz);
      scene.add(m);
      mists.push({ m, bx, bz, ph: Math.random() * Math.PI * 2, sp: 0.4 + Math.random() * 0.5, base: mat.opacity });
    }

    // --- shared fresh-grave assets (geometries/materials reused; meshes per grave) ---
    const holeGeo = new THREE.CircleGeometry(1.02, 26);
    const ringGeo = new THREE.CircleGeometry(1.55, 28);
    const moundGeo = new THREE.IcosahedronGeometry(1, 1);
    // Simple wooden cross for fresh graves: a post plus a crossbeam, both with
    // their bases at y=0 so the group can rise out of the earth when driven.
    const postGeo = new THREE.CylinderGeometry(0.045, 0.06, 1.15, 6);
    postGeo.translate(0, 0.575, 0);
    const armGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.62, 6);
    armGeo.rotateZ(Math.PI / 2);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x030201 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x33291c, roughness: 1 });
    const moundMat = new THREE.MeshStandardMaterial({ color: 0x423324, roughness: 1 });
    const stakeMat = new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.9 });

    // --- clods of dirt thrown up by each strike. State lives on `this._dirt`
    // because scenes are persistent singletons: onEnter() parks the buffer so
    // clods can never outlive the dig that threw them (settled clods are parked
    // below ground the moment they land, so nothing litter's the earth). ---
    const NP = 30;
    const dirt = this._dirt = {
      pPos: new Float32Array(NP * 3).fill(-100),          // parked below ground while idle
      pVel: new Float32Array(NP * 3),
      pAlive: new Uint8Array(NP),
      airborne: 0,
      geo: null,
      park() {
        this.pPos.fill(-100); this.pAlive.fill(0); this.airborne = 0;
        this.geo.attributes.position.needsUpdate = true;
      }
    };
    const dirtGeo = dirt.geo = new THREE.BufferGeometry();
    dirtGeo.setAttribute('position', new THREE.BufferAttribute(dirt.pPos, 3));
    // Round soft clods: an untextured PointsMaterial draws hard screen squares.
    const clodTex = canvasTex(64, 64, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const dirtPoints = new THREE.Points(dirtGeo,
      new THREE.PointsMaterial({ color: 0x7d6a4d, size: 0.22, sizeAttenuation: true,
        map: clodTex, transparent: true, alphaTest: 0.08 }));
    dirtPoints.frustumCulled = false;
    scene.add(dirtPoints);

    function burstClods(slot) {
      const gy = groundH(slot.x, slot.z);
      dirt.airborne = NP;
      for (let i = 0; i < NP; i++) {
        dirt.pAlive[i] = 1;
        dirt.pPos[i * 3] = slot.x + (Math.random() - 0.5) * 1.6;
        dirt.pPos[i * 3 + 1] = gy + 0.1 + Math.random() * 0.3;
        dirt.pPos[i * 3 + 2] = slot.z + (Math.random() - 0.5) * 1.4;
        dirt.pVel[i * 3] = (Math.random() - 0.5) * 3.2;                     // spread sideways
        dirt.pVel[i * 3 + 1] = 2.2 + Math.random() * 3.4;                   // upward
        dirt.pVel[i * 3 + 2] = 0.4 + Math.random() * 1.6;                   // back toward the player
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

      const stake = new THREE.Group();                     // simple wooden cross, driven in
      stake.scale.set(1, 0.05, 1);
      stake.rotation.z = (Math.random() - 0.5) * 0.08;     // barely-weathered lean
      const post = new THREE.Mesh(postGeo, stakeMat);
      post.castShadow = true;
      stake.add(post);
      const arm = new THREE.Mesh(armGeo, stakeMat);
      arm.position.y = 0.8;                                // crossbeam at ~70% of the post
      arm.castShadow = true;
      stake.add(arm);
      stake.position.y = gy - 0.05;
      g.add(stake);

      scene.add(g);
      this._freshGraves.push(g);
      return { group: g, mound, stake };
    };

    function startDig(t) {
      const slot = this._slots.find(s => !s.used);
      if (!slot) {
        this.showInteractionText('the graveyard holds every sleeper now.', 2600);
        return;
      }
      slot.used = true;
      slot.fresh = makeFreshGrave(slot);
      this._dig = { t0: t, slot };
    }

    const pickNote = () => GRAVE_NOTES[Math.floor(Math.random() * GRAVE_NOTES.length)];

    // --- per-frame ticks: shovel swing, mound growth, clod physics, lantern
    // flicker, drifting mist, wisps — and the shovel-proximity dig gate ---
    let lastT = 0;
    const tick = (t) => {
      const d = t - lastT;
      const dt = (d > 0 && d < 1) ? Math.min(d, 0.05) : 1 / 60;
      lastT = t;

      // The dig zone is local to the shovel: the E chip only appears within
      // DIG_RANGE of it, and E anywhere else does nothing at all — no nag text.
      const pp = gameState.player.pos;
      const nearShovel = Math.hypot(pp.x - SHOVEL.x, pp.z - SHOVEL.z) < DIG_RANGE;
      this.setInteractHint(nearShovel ? 'dig a grave' : null);

      if (this.wantDig) {
        this.wantDig = false;
        if (nearShovel) {
          if (!this._dig && t >= this._digEnd) startDig.call(this, t);
        }
      }

      if (this._dig) {
        const a = (t - this._dig.t0) / 1.1;               // the whole dig runs over ~1.1 s
        if (a <= 1) {
          shovelPivot.rotation.x = a < 0.3                // coil back, chop forward...
            ? SH_REST + (SH_HIT - SH_REST) * smooth(a / 0.3, 0, 1)
            : SH_HIT + (SH_REST - SH_HIT) * smooth((a - 0.3) / 0.7, 0, 1);   // ...then recover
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

      if (dirt.airborne > 0) {                                // clod physics until they settle
        for (let i = 0; i < NP; i++) {
          if (!dirt.pAlive[i]) continue;
          dirt.pVel[i * 3 + 1] -= 11 * dt;
          dirt.pPos[i * 3] += dirt.pVel[i * 3] * dt;
          dirt.pPos[i * 3 + 1] += dirt.pVel[i * 3 + 1] * dt;
          dirt.pPos[i * 3 + 2] += dirt.pVel[i * 3 + 2] * dt;
          if (dirt.pPos[i * 3 + 1] < groundH(dirt.pPos[i * 3], dirt.pPos[i * 3 + 2]) + 0.04) {
            dirt.pAlive[i] = 0; dirt.airborne--;
            dirt.pPos[i * 3 + 1] = -100;                       // settle into the earth
          }
        }
        dirtGeo.attributes.position.needsUpdate = true;
      }

      const flick = 0.78 + 0.18 * Math.sin(t * 5.1) + 0.09 * Math.sin(t * 13.7);
      lampLight.intensity = 2.2 * flick;
      lampHalo.material.opacity = 0.3 * (0.8 + 0.2 * flick);

      for (const f of mists) {                             // slow drifting fog patches
        f.m.position.x = f.bx + Math.sin(t * 0.05 * f.sp + f.ph) * 2.4;
        f.m.position.z = f.bz + Math.cos(t * 0.04 * f.sp + f.ph) * 1.9;
        f.m.material.opacity = f.base * (0.75 + 0.25 * Math.sin(t * 0.09 + f.ph));
      }

      fMat.uniforms.uTime.value = t;                       // wisp twinkle + sway
    };

    // --- collision: circle push-outs + clamp to the fenced grounds ---
    function collide(p) {
      p.x = THREE.MathUtils.clamp(p.x, FENCE.xMin + 0.5, FENCE.xMax - 0.5);
      p.z = THREE.MathUtils.clamp(p.z, FENCE.zMin + 0.8, FENCE.zMax - 1.4);
      circleCollide(p, this._colliders);
    }

    // --- pale wisp-fireflies drifting over the burial ground ---
    const fMat = makeFireflies(scene, { count: 30, swayXZ: 0.9, swayY: 0.4, pointSize: 17, color: [0.6, 0.82, 0.9], fill: (i, pos, phases, speeds) => {
      const x = -13 + Math.random() * 26;
      const z = -30 + Math.random() * 34;
      pos[i * 3] = x;
      pos[i * 3 + 1] = groundH(x, z) + 0.5 + Math.random() * 1.7;
      pos[i * 3 + 2] = z;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = Math.random() * 0.3 + 0.12;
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
    this._dirt.park();                                  // no leftover dirt clods from past visits
    this._dig = null;
    this.wantDig = false;
    this._digEnd = -1;
    this.playInteractionSequence([
      'Full moon over THE HOLLOW GRAVEYARD.',
      'Old headstones lean in the frozen ground.',
      'A shovel waits by the south gate — walk to it.',
      'Press E at the shovel, and let the earth answer.'
    ], { total: 20000 });
  }

  // Key-press hook: main.js dispatches every non-repeat keydown to the current scene.
  // The dig itself is gated to the shovel's vicinity in the tick (see DIG_RANGE).
  onPress(code) {
    if (code === 'KeyE') this.wantDig = true;
  }
}