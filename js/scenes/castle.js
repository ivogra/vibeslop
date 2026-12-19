// Castle scene implementation — the night ruin of Burg Diessenberg on its Nagelfluh ridge:
// a south access track through the forest, the gate of the walled Burgplateau, a spiral
// ramp cut up the west face to the rock head, and the valley lights far to the north-west.
// All terrain/layout math lives in js/world/castleterrain.js (pure, no three.js) so
// tests/castle-layout.test.mjs can assert against the exact functions used here.
// The dressing follows the survey photos of the site today: a forested ridge, pale
// Nagelfluh boulders at the summit, and the wall preserved as low rubble traces.
import * as THREE from 'three';
import { gameState } from '../core.js';
import { BaseScene } from './base.js';
import { canvasTex, makeGlowTexture } from '../world/textures.js';
import { makeMoon, makeSky, setupMoonlight, setupAtmosphere, NIGHT_SKY } from '../world/environment.js';
import { makeFireflies, makeTerrain, makePines } from '../world/worldgen.js';
import { circleCollide } from '../utils/collide.js';
import {
  groundH, tint, staticColliders, routeSamples, spiralCenterline, inPlateau, forestPositions,
  PLATEAU, SPIRAL, WALL, GATE, TOWER, HUTS, SPAWN, GRABEN, PAD
} from '../world/castleterrain.js';

export class CastleScene extends BaseScene {
  constructor() {
    super('castle', 'BURG DIESSENBERG', 'a twelfth-century hill castle ruin · gate, spiral ramp and summit under the moon');
  }

  initScene() {
    const scene = new THREE.Scene();
    setupAtmosphere(scene, NIGHT_SKY, 0.0135);

    const moonDir = setupMoonlight(scene, {
      hemiIntensity: 0.42, dirIntensity: 1.45,
      moonDir: new THREE.Vector3(-0.55, 0.58, 0.35),   // high west-south-west: lights the plateau + spiral
      shadowExtent: 80
    });
    makeSky(scene);
    makeMoon(scene, moonDir);

    // --- terrain: one closed-form height field, zone-tinted (grass / Nagelfluh / dirt) ---
    makeTerrain(scene, groundH, {
      width: 300, depth: 300, segmentsW: 190, segmentsD: 190,
      vertexColors: (wx, wz) => tint(wx, wz)
    });

    // --- shared masonry look for every stone structure ---
    const stoneTex = canvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#3c4048';
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      for (let r = 0; r < rows; r++) {
        const y0 = (r / rows) * h, rh = h / rows;
        const off = (r % 2) * 16;
        for (let c = -1; c < 9; c++) {
          const x0 = c * 32 + off, sw = 30, sh = rh - 2.5;
          const v = 0.82 + Math.random() * 0.36;
          const g = Math.round(74 * v), b = Math.round(82 * v);
          ctx.fillStyle = `rgb(${g},${b},${Math.round(90 * v)})`;
          ctx.fillRect(x0 + 1, y0 + 1.5, sw, sh);
        }
      }
    });
    stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
    const stoneMat = (rx, ry) => {
      const t = stoneTex.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      return new THREE.MeshStandardMaterial({ map: t, color: 0xb9c0cc, roughness: 1 });
    };
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4d3a26, roughness: 0.95 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x2e2418, roughness: 0.95 });
    // pale Nagelfluh boulder stone for rubble traces and scree
    const nagelfluhMat = new THREE.MeshStandardMaterial({ color: 0x9aa0aa, roughness: 1 });

    // keep every route + structure clear for vegetation/scatter placement
    const ROUTE = routeSamples(1.2);
    const colliders = staticColliders();
    const extraColliders = [];   // scene-only props with colliders (torches)
    function nearRoute(x, z, r) {
      for (const [rx, rz] of ROUTE) if (Math.hypot(x - rx, z - rz) < r) return true;
      return false;
    }
    function nearStructures(x, z, r) {
      for (const c of colliders.concat(extraColliders)) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true;
      return false;
    }

    // --- the keep: a broken stump on the yard (burnt 1331, never rebuilt) ---
    const keep = new THREE.Group();
    keep.position.set(TOWER.x, groundH(TOWER.x, TOWER.z), TOWER.z);
    scene.add(keep);
    {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(TOWER.r - 0.25, TOWER.r + 0.3, 3.4, 18, 1, true), stoneMat(3, 2));
      stump.position.y = 1.7;
      stump.castShadow = true; stump.receiveShadow = true;
      keep.add(stump);
      // broken crown: tilted jagged blocks around the rim, open to the sky
      const BROK = 9;
      const brocks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.7, 0.55), stoneMat(1, 1), BROK);
      {
        const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
        for (let i = 0; i < BROK; i++) {
          const a = (i / BROK) * Math.PI * 2 + 0.3;
          Q.setFromEuler(new THREE.Euler(0.25 * Math.sin(i * 2.1), -a, 0.3 * Math.cos(i * 1.7)));
          const s = 0.7 + ((i * 37) % 10) / 12;
          S.set(s, s, s);
          M.compose(P.set(Math.cos(a) * (TOWER.r - 0.1), 3.4 + 0.2 * Math.sin(i * 1.3), Math.sin(a) * (TOWER.r - 0.1)), Q, S);
          brocks.setMatrixAt(i, M);
        }
        brocks.instanceMatrix.needsUpdate = true;
        brocks.castShadow = true;
        keep.add(brocks);
      }
      // collapsed rubble skirt at the foot of the stump
      const SKIRT = 26;
      const skirt = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.42, 0), nagelfluhMat, SKIRT);
      {
        const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
        for (let i = 0; i < SKIRT; i++) {
          const a = (i / SKIRT) * Math.PI * 2 + 0.17;
          const r = TOWER.r + 0.5 + ((i * 53) % 10) / 6;
          Q.setFromEuler(new THREE.Euler(i, i * 2.3, 0));
          const s = 0.6 + ((i * 71) % 10) / 9;
          S.set(s, s * 0.75, s);
          M.compose(P.set(Math.cos(a) * r, 0.18, Math.sin(a) * r), Q, S);
          skirt.setMatrixAt(i, M);
        }
        skirt.instanceMatrix.needsUpdate = true;
        skirt.castShadow = true;
        keep.add(skirt);
      }
      // dark door recess on the ring-gate side (gateTheta faces the spiral head)
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.7, 1.1), darkWoodMat);
      door.position.set(Math.cos(TOWER.gateTheta) * (TOWER.r - 0.05), 0.95, Math.sin(TOWER.gateTheta) * (TOWER.r - 0.05));
      door.rotation.y = -TOWER.gateTheta;
      keep.add(door);
    }

    // --- summit ring wall: low rubble trace with the gate gap facing the spiral head ---
    {
      const stones = [];
      const n = Math.ceil((Math.PI * 2 * TOWER.ringR) / 0.7);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        let da = a - TOWER.gateTheta;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) < TOWER.gateHalf + 0.1) continue;
        stones.push([TOWER.x + Math.cos(a) * TOWER.ringR, TOWER.z + Math.sin(a) * TOWER.ringR, a]);
      }
      const ring = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 0.55, 0.5), nagelfluhMat, stones.length);
      const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
      stones.forEach(([x, z, a], i) => {
        Q.setFromEuler(new THREE.Euler(0.08 * Math.sin(i), -a, 0.1 * Math.cos(i * 1.9)));
        const s = 0.8 + ((i * 41) % 10) / 14;
        S.set(s, 0.7 + ((i * 29) % 10) / 9, s);
        M.compose(P.set(x, groundH(x, z) + 0.16, z), Q, S);
        ring.setMatrixAt(i, M);
      });
      ring.instanceMatrix.needsUpdate = true;
      ring.castShadow = true;
      scene.add(ring);
    }

    // --- curtain wall: the plateau rim survives as a low rubble trace, gate gap on the
    // south-west edge where the access path arrives (survey: "only weak traces remain") ---
    {
      const [gax, gaz] = WALL[GATE.seg], [gbx, gby] = WALL[GATE.seg + 1];
      const gx = gax + (gbx - gax) * GATE.t, gz = gaz + (gby - gaz) * GATE.t;
      const pts = [];
      for (let s = 0; s < WALL.length - 1; s++) {
        const [ax, az] = WALL[s], [bx, bz] = WALL[s + 1];
        const len = Math.hypot(bx - ax, bz - az);
        const steps = Math.ceil(len / 0.9);
        for (let k = 0; k <= steps; k++) {
          const x = ax + (bx - ax) * (k / steps), z = az + (bz - az) * (k / steps);
          if (Math.hypot(x - gx, z - gz) < GATE.half) continue;
          if (((k * 5 + s * 3) % 13) === 0) continue;                 // gaps: the trace collapses in places
          const jx = 0.22 * Math.sin(k * 2.7 + s * 1.3), jz = 0.22 * Math.cos(k * 3.1 + s);
          pts.push([x + jx, z + jz, Math.atan2(bz - az, bx - ax)]);
        }
      }
      const trace = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), nagelfluhMat, pts.length);
      const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
      pts.forEach(([x, z, a], i) => {
        Q.setFromEuler(new THREE.Euler(0.2 * Math.sin(i * 1.7), -a + 0.4 * Math.sin(i * 0.7), 0.15 * Math.cos(i)));
        const s = 0.5 + ((i * 47) % 10) / 11;
        S.set(s * 1.3, s * 0.8, s);
        M.compose(P.set(x, groundH(x, z) + 0.1, z), Q, S);
        trace.setMatrixAt(i, M);
      });
      trace.instanceMatrix.needsUpdate = true;
      trace.castShadow = true;
      scene.add(trace);
      // gate kerb stones mark the opening
      const ga = Math.atan2(gby - gaz, gbx - gax);
      for (const side of [-1, 1]) {
        const kx = gx + Math.cos(ga + Math.PI / 2) * side * GATE.half;
        const kz = gz + Math.sin(ga + Math.PI / 2) * side * GATE.half;
        const kerb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), nagelfluhMat);
        kerb.position.set(kx, groundH(kx, kz) + 0.25, kz);
        kerb.scale.set(1.2, 0.9, 1.2);
        kerb.castShadow = true;
        scene.add(kerb);
      }
    }

    // --- spiral ramp kerbs: pale stones edging the cut terrace, in broken clusters with
    // gaps — a continuous single-file chain reads as a boulder stream, not as rock ---
    {
      const cl = spiralCenterline();
      const kerbs = [];
      for (let i = 2; i < cl.length - 2; i += 4 + ((i * 13) % 5)) {
        const [x, z] = [cl[i].x, cl[i].z];
        const dx = cl[i + 1].x - cl[i - 1].x, dz = cl[i + 1].z - cl[i - 1].z;
        const l = Math.hypot(dx, dz) || 1;
        const ux = dx / l, uz = dz / l;                    // along-ramp unit vector
        const side = ((i * 7) % 3) - 1;                    // hug one edge, or the middle
        const n = 1 + ((i * 5) % 3);
        for (let k = 0; k < n; k++) {
          const along = (k - (n - 1) / 2) * 1.15;
          const lat = side * SPIRAL.corridor * 0.72 + (((k * 3 + i) % 5) - 2) * 0.13;
          kerbs.push([x + ux * along - uz * lat, z + uz * along + ux * lat, Math.atan2(dz, dx)]);
        }
      }
      const kerbMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.4, 0), nagelfluhMat, kerbs.length);
      const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
      kerbs.forEach(([x, z, a], i) => {
        Q.setFromEuler(new THREE.Euler(0.3 * Math.sin(i * 1.7), -a + 0.4 * Math.sin(i), 0.3 * Math.cos(i * 1.3)));
        const s = 0.5 + ((i * 31) % 11) / 8;
        // blocky, not pancaked: fully flattened stones read as plates lying on the cut
        S.set(s * (0.9 + 0.35 * Math.sin(i * 2.1)), s * (0.75 + 0.35 * Math.cos(i)), s * (0.9 + 0.3 * Math.sin(i * 1.7)));
        M.compose(P.set(x, groundH(x, z) - 0.18 * s, z), Q, S);   // settled into the cut face
        kerbMesh.setMatrixAt(i, M);
      });
      kerbMesh.instanceMatrix.needsUpdate = true;
      kerbMesh.castShadow = true;
      scene.add(kerbMesh);
    }

    // --- the one or two small buildings: stone huts leaning at the rock head's west foot ---
    for (const hut of HUTS) {
      const g = new THREE.Group();
      const y = groundH(hut.x, hut.z);
      g.position.set(hut.x, y, hut.z);
      g.rotation.y = hut.yaw;
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.9, 2.4), stoneMat(2, 1));
      body.position.y = 0.95;
      body.castShadow = true; body.receiveShadow = true;
      g.add(body);
      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 1.55), darkWoodMat);
        slope.position.set(0, 2.25, side * 0.62);
        slope.rotation.x = side * 0.62;
        slope.castShadow = true;
        g.add(slope);
      }
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.14, 0.3), woodMat);
      ridge.position.y = 2.62;
      g.add(ridge);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.1), darkWoodMat);
      door.position.set(0.7, 0.7, 1.21);
      g.add(door);
      scene.add(g);
    }

    // --- torches: gate and stump door, the only warm light on the ridge ---
    const flickers = [];
    function makeTorch(x, z) {
      const g = new THREE.Group();
      const y = groundH(x, z);
      g.position.set(x, y, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.6, 6), darkWoodMat);
      pole.position.y = 0.8;
      g.add(pole);
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTexture('255,170,90'), color: 0xffa050, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      flame.scale.setScalar(0.9);
      flame.position.y = 1.75;
      g.add(flame);
      const light = new THREE.PointLight(0xff9a4a, 1.15, 13, 2);
      light.position.y = 1.8;
      g.add(light);
      scene.add(g);
      flickers.push({ flame, light, seed: Math.random() * 10 });
      extraColliders.push({ x, z, r: 0.22 });
    }
    const [gax2, gaz2] = WALL[GATE.seg], [gbx2, gby2] = WALL[GATE.seg + 1];
    makeTorch(gax2 + (gbx2 - gax2) * GATE.t + 1.9, gaz2 + (gby2 - gaz2) * GATE.t + 1.4);
    makeTorch(
      TOWER.x + Math.cos(TOWER.gateTheta + 0.35) * (TOWER.r + 0.9),
      TOWER.z + Math.sin(TOWER.gateTheta + 0.35) * (TOWER.r + 0.9)
    );

    // --- Nagelfluh boulders: summit knoll scree and the notch head (photos: bare rock
    // only in patches; the ridge itself is forest) ---
    {
      const spots = [];
      // boulders come in clusters (2–5 stones huddled within ~3 m), never as an even
      // sprinkle: uniform scatter reads as poured gravel, clusters read as fallen rock
      const scatter = (cx, cz, r0, r1, clusters, per) => {
        for (let c = 0; c < clusters; c++) {
          const a = Math.random() * Math.PI * 2;
          const r = r0 + Math.random() * (r1 - r0);
          const bx = cx + Math.cos(a) * r, bz = cz + Math.sin(a) * r;
          for (let k = 0; k < per + Math.floor(Math.random() * 3); k++) {
            const x = bx + (Math.random() - 0.5) * 3.0, z = bz + (Math.random() - 0.5) * 3.0;
            if (nearRoute(x, z, 3.2) || nearStructures(x, z, 1.2)) continue;
            spots.push([x, z]);
          }
        }
      };
      scatter(TOWER.x, TOWER.z, 8.5, 17, 13, 3);       // summit knoll
      scatter(14, 19, 2, 10, 6, 2);                    // notch head
      scatter(-24, 30, 2, 8, 4, 2);                    // plateau scree rim
      const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.8, 0), nagelfluhMat, spots.length);
      const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
      spots.forEach(([x, z], i) => {
        Q.setFromEuler(new THREE.Euler(Math.random(), Math.random() * 6, Math.random() * 0.7));
        // skewed size distribution: a few big slabs among many small ones
        const s = 0.35 + Math.pow(Math.random(), 2) * 1.9;
        S.set(s, s * (0.5 + Math.random() * 0.45), s * (0.8 + Math.random() * 0.4));
        M.compose(P.set(x, groundH(x, z) - 0.12 * s, z), Q, S);   // settled into the ground
        rocks.setMatrixAt(i, M);
      });
      rocks.instanceMatrix.needsUpdate = true;
      rocks.castShadow = true;
      scene.add(rocks);
    }

    // --- forest: the ridge is wooded (survey photos); only the plateau, the yard, the
    // gate approach and the scree gully stay open. Placement is deterministic and pinned
    // by tests/castle-layout.test.mjs (`forest-openings-clear`, `forest-clear-of-route`). ---
    makePines(scene, forestPositions(), groundH, { scale: [0.75, 1.35], heightScale: [0.9, 1.2] });

    // --- wisps over the plateau shelf and the yard: the open ground at night ---
    makeFireflies(scene, {
      count: 90,
      fill(i, pos, phases, speeds) {
        let x, z;
        if (i % 3 === 0) {                       // summit yard
          const a = Math.random() * Math.PI * 2, r = Math.random() * 9;
          x = TOWER.x + Math.cos(a) * r; z = TOWER.z + Math.sin(a) * r;
        } else {                                 // plateau shelf
          x = -25 + Math.random() * 11; z = 18 + Math.random() * 14;
          if (!inPlateau(x, z, 1)) return false;
        }
        pos[i * 3] = x;
        pos[i * 3 + 1] = groundH(x, z) + 0.6 + Math.random() * 1.8;
        pos[i * 3 + 2] = z;
        phases[i] = Math.random() * Math.PI * 2;
        speeds[i] = 0.6 + Math.random() * 1.2;
        return true;
      },
      color: [0.8, 0.95, 0.55]
    });

    // --- the world below: Oberdiessbach's lights and valley mist to the north-west ---
    {
      const warm = makeGlowTexture('255,196,130');
      for (let i = 0; i < 10; i++) {
        const x = -60 - Math.random() * 30;
        const z = -70 - Math.random() * 30;
        const s = new THREE.Sprite(new THREE.SpriteMaterial({
          map: warm, color: 0xffc27a, transparent: true, opacity: 0.35 + Math.random() * 0.3,
          blending: THREE.AdditiveBlending, depthWrite: false
        }));
        s.scale.setScalar(2.5 + Math.random() * 4.5);
        s.position.set(x, groundH(x, z) + 1.5 + Math.random() * 3.5, z);
        scene.add(s);
      }
      const mist = makeGlowTexture('120,140,180');
      for (let i = 0; i < 5; i++) {
        const x = -55 - Math.random() * 45;
        const z = -75 - Math.random() * 40;
        const s = new THREE.Sprite(new THREE.SpriteMaterial({
          map: mist, color: 0x8fa3c8, transparent: true, opacity: 0.10 + Math.random() * 0.07,
          depthWrite: false
        }));
        s.scale.set(45 + Math.random() * 30, 12 + Math.random() * 8, 1);
        s.position.set(x, 17.5 + Math.random() * 2.5, z);
        scene.add(s);
      }
    }

    // --- torch flicker + stump door interaction: proximity hint and lore on E ---
    const doorPos = new THREE.Vector3(
      TOWER.x + Math.cos(TOWER.gateTheta) * (TOWER.r + 0.4),
      groundH(TOWER.x + Math.cos(TOWER.gateTheta) * (TOWER.r + 0.4), TOWER.z + Math.sin(TOWER.gateTheta) * (TOWER.r + 0.4)) + 1.2,
      TOWER.z + Math.sin(TOWER.gateTheta) * (TOWER.r + 0.4)
    );
    this.doorPos = doorPos;
    this.ticks = [
      t => {
        for (const f of flickers) {
          const n = 0.75 + 0.25 * Math.sin(t * 11 + f.seed) * Math.sin(t * 7.3 + f.seed * 2);
          f.light.intensity = 1.15 * n;
          f.flame.scale.setScalar(0.8 + 0.25 * n);
        }
      },
      () => {
        const near = gameState.player.pos.distanceTo(doorPos) < 3.6;
        this.setInteractHint(near ? 'listen to the tower' : null);
      }
    ];

    // --- collision: world bounds + terrain colliders + scene props ---
    const allColliders = colliders.concat(extraColliders);
    function collide(p) {
      p.x = THREE.MathUtils.clamp(p.x, -140, 140);
      p.z = THREE.MathUtils.clamp(p.z, -140, 140);
      circleCollide(p, allColliders);
    }

    this.scene = scene;
    this.spawn = new THREE.Vector3(SPAWN.x, groundH(SPAWN.x, SPAWN.z) + 1.7, SPAWN.z);
    this.yaw = SPAWN.yaw;
    this.groundY = (x, z) => groundH(x, z);
    this.collide = collide;

    return this;
  }

  onEnter() {
    this.playInteractionSequence([
      'Burg Diessenberg — a twelfth-century hill castle on its Nagelfluh ridge.',
      'The track climbs the south edge to the gate of the walled Burgplateau.',
      'A spiral ramp cuts up the west face to the rock head above.',
      'In 1331 the armies of Bern burned it down. It was never rebuilt.'
    ], { total: 24000 });
  }

  onPress(code) {
    if (code !== 'KeyE') return;
    if (gameState.player.pos.distanceTo(this.doorPos) < 3.6) {
      this.playInteractionSequence([
        'The stump of the tower is open to the sky.',
        'Once, guards answered the valley road from up here — bell, horn and beacon.',
        'Now only wind comes through the broken crown.'
      ], { total: 15000 });
    }
  }
}
