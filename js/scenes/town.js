// Town scene implementation — THE QUIET TOWN: a moonlit grid of streets where
// the only light that matters comes from the signs.
import * as THREE from 'three';
import { BaseScene } from './base.js';
import { makeMoon, makeSky, setupMoonlight, setupAtmosphere, NIGHT_SKY } from '../world/environment.js';
import { makeGlowTexture } from '../world/textures.js';
import { makePines } from '../world/worldgen.js';
import { boxCollide, circleCollide } from '../utils/collide.js';

// Deterministic RNG (mulberry32) so the town layout is identical on every visit.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Neon palette shared by every glowing thing in town.
const NEON = [
  { hex: 0x00e5ff, css: '#00e5ff' }, // cyan
  { hex: 0xff2bd6, css: '#ff2bd6' }, // magenta
  { hex: 0x9d4dff, css: '#9d4dff' }, // violet
  { hex: 0x39ff88, css: '#39ff88' }, // green
  { hex: 0xffa02e, css: '#ffa02e' }, // amber
  { hex: 0xff5e7e, css: '#ff5e7e' }, // pink
  { hex: 0xf4ff3c, css: '#f4ff3c' }, // yellow
  { hex: 0x4d7bff, css: '#4d7bff' }, // blue
];

const SIGN_WORDS = ['HOTEL', 'MOTEL', 'BAR', 'JAZZ', 'RAMEN', 'OPEN', '24H', 'VIDEO', 'DINER', 'TATTOO', 'DISCO', 'LIQUOR', 'SUSHI', 'CAFE', 'ARCADE', 'PAWN', 'CAB', 'LUNAR', 'GALAXY', 'COMET', 'RADIO', 'TAXI', 'VELVET', 'ORBIT', 'MOON', 'NEON'];

// Street grid: three north–south avenues crossed by three east–west streets.
const NS_ROADS = [-56, 0, 56];
const EW_ROADS = [-96, 0, 96];
const ROAD_W = 11;                    // carriageway width
const SIDEWALK = 3;                   // sidewalk width on each side
const FRONT = ROAD_W / 2 + SIDEWALK;  // road centre → building front line (8.5)
const DEPTH = 14;                     // standard building depth
const NS_LEN = 400;                   // avenues run z = -200..200
const EW_LEN = 232;                   // cross streets run x = -116..116

export class TownScene extends BaseScene {
  constructor() {
    super('town', 'THE QUIET TOWN', 'the street that never sleeps — except tonight');
  }

  initScene() {
    const rand = mulberry32(0x7EAD5);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const scene = new THREE.Scene();
    const fogColor = setupAtmosphere(scene, NIGHT_SKY, 0.0115);

    const moonDir = setupMoonlight(scene, { hemiSky: 0x27324a, hemiGround: 0x0d0e12, hemiIntensity: 0.4, dirColor: 0xbcd0e8, dirIntensity: 1.1, moonDir: new THREE.Vector3(-0.2, 0.58, -0.79), shadowExtent: 70 });
    makeSky(scene);
    makeMoon(scene, moonDir);

    const glowTex = makeGlowTexture();

    // Neon flicker registry: entries dim/brown-out on noisy sine cycles.
    const flickers = [];
    function addFlicker(f) {
      flickers.push(Object.assign({ phase: rand() * 12, speed: 0.7 + rand() * 1.6, colorMats: [], glowMats: [], lights: [] }, f));
    }

    // --- ground / roads / sidewalks ---
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(290, 440), new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Split a full span into segments, cutting out each gap range.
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
    const nsGaps = NS_ROADS.map(rx => [rx - ROAD_W / 2, rx + ROAD_W / 2]);
    const ewGaps = EW_ROADS.map(rz => [rz - ROAD_W / 2, rz + ROAD_W / 2]);

    const roadMat = new THREE.MeshStandardMaterial({ color: 0x0d0f14, roughness: 0.9 });
    for (const rx of NS_ROADS) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, NS_LEN), roadMat);
      r.rotation.x = -Math.PI / 2;
      r.position.set(rx, 0.01, 0);
      r.receiveShadow = true;
      scene.add(r);
    }
    // Cross streets are segmented around the avenues so no two coplanar
    // surfaces overlap (that would z-fight at the intersections).
    for (const rz of EW_ROADS) {
      for (const [a, b] of segmentsExcluding([-EW_LEN / 2, EW_LEN / 2], nsGaps)) {
        const r = new THREE.Mesh(new THREE.PlaneGeometry(b - a, ROAD_W), roadMat);
        r.rotation.x = -Math.PI / 2;
        r.position.set((a + b) / 2, 0.01, rz);
        r.receiveShadow = true;
        scene.add(r);
      }
    }

    const swMat = new THREE.MeshStandardMaterial({ color: 0x1c2027, roughness: 0.95 });
    for (const rx of NS_ROADS) {
      for (const s of [-1, 1]) {
        for (const [a, b] of segmentsExcluding([-NS_LEN / 2, NS_LEN / 2], ewGaps)) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(SIDEWALK, b - a), swMat);
          m.rotation.x = -Math.PI / 2;
          m.position.set(rx + s * (ROAD_W / 2 + SIDEWALK / 2), 0.015, (a + b) / 2);
          m.receiveShadow = true;
          scene.add(m);
        }
      }
    }
    for (const rz of EW_ROADS) {
      for (const s of [-1, 1]) {
        for (const [a, b] of segmentsExcluding([-EW_LEN / 2, EW_LEN / 2], nsGaps)) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(b - a, SIDEWALK), swMat);
          m.rotation.x = -Math.PI / 2;
          m.position.set((a + b) / 2, 0.015, rz + s * (ROAD_W / 2 + SIDEWALK / 2));
          m.receiveShadow = true;
          scene.add(m);
        }
      }
    }

    // --- lane dashes (gapped at intersections and the plaza) ---
    const nsDashPos = [], ewDashPos = [];
    for (const rx of NS_ROADS) {
      for (let z = -192; z <= 192; z += 8) {
        if (EW_ROADS.some(rz => Math.abs(z - rz) < 10)) continue;
        if (rx === 0 && Math.abs(z) < 15) continue;
        nsDashPos.push([rx, z]);
      }
    }
    for (const rz of EW_ROADS) {
      for (let x = -108; x <= 108; x += 8) {
        if (NS_ROADS.some(rx => Math.abs(x - rx) < 10)) continue;
        if (rz === 0 && Math.abs(x) < 15) continue;
        ewDashPos.push([x, rz]);
      }
    }
    const dashMat = new THREE.MeshStandardMaterial({ color: 0x8a7d4a, roughness: 0.8 });
    function addDashes(list, geo) {
      const m = new THREE.InstancedMesh(geo, dashMat, list.length);
      const M = new THREE.Matrix4();
      list.forEach(([x, z], i) => { M.makeTranslation(x, 0.02, z); m.setMatrixAt(i, M); });
      scene.add(m);
    }
    const nsDashGeo = new THREE.PlaneGeometry(0.22, 3);
    nsDashGeo.rotateX(-Math.PI / 2);
    const ewDashGeo = new THREE.PlaneGeometry(3, 0.22);
    ewDashGeo.rotateX(-Math.PI / 2);
    addDashes(nsDashPos, nsDashGeo);
    addDashes(ewDashPos, ewDashGeo);

    // --- facades + buildings ---
    function facadeTexture(w, h) {
      const cols = Math.max(2, Math.round(w / 3));
      const rows = Math.max(3, Math.round(h / 3.4));
      const cw = 60, ch = 52, pad = 14;
      const cv = document.createElement('canvas');
      cv.width = cols * (cw + pad) + pad;
      cv.height = rows * (ch + pad) + pad;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#161b26';
      ctx.fillRect(0, 0, cv.width, cv.height);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * (cw + pad) + pad;
          const y = r * (ch + pad) + pad;
          if (rand() < 0.28) {
            ctx.fillStyle = `rgba(255,${190 + Math.floor(rand() * 40)},130,${rand() * 0.4 + 0.55})`;
          } else {
            ctx.fillStyle = '#1e2634';
          }
          ctx.fillRect(x, y, cw, ch);
        }
      }
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter;
      return t;
    }

    function storefrontTexture() {
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 96;
      const ctx = cv.getContext('2d');
      const hue = rand() < 0.6 ? rand() * 27 + 18 : rand() * 50 + 180;
      ctx.fillStyle = '#0b0e13';
      ctx.fillRect(0, 0, 256, 96);
      ctx.fillStyle = `hsl(${hue},70%,${rand() * 17 + 45}%)`;
      ctx.fillRect(8, 8, 240, 52);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      let x = 18;
      while (x < 230) {
        const w = rand() * 36 + 24;
        ctx.fillRect(x, 26, w, 16);
        x += w + rand() * 16 + 14;
      }
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }

    // Vertical neon blade sign texture: glowing letters stacked top-to-bottom.
    function bladeTexture(word, css) {
      const n = word.length, cw = 160, ch = 128;
      const cv = document.createElement('canvas');
      cv.width = cw;
      cv.height = n * ch + 64;
      const ctx = cv.getContext('2d');
      ctx.strokeStyle = css;
      ctx.shadowColor = css;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 5;
      ctx.strokeRect(9, 9, cw - 18, cv.height - 18);
      ctx.strokeRect(9, 9, cw - 18, cv.height - 18);
      ctx.font = '700 88px Verdana, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        const y = 32 + ch / 2 + i * ch;
        ctx.shadowBlur = 24;
        ctx.fillStyle = css;
        ctx.fillText(word[i], cw / 2, y);
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillText(word[i], cw / 2, y);
      }
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }

    // Big plaza billboard texture: glowing title + subtitle inside a tube border.
    function billboardTexture(title, sub, css) {
      const cv = document.createElement('canvas');
      cv.width = 1024;
      cv.height = 460;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#04060c';
      ctx.fillRect(0, 0, 1024, 460);
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      for (let y = 0; y < 460; y += 6) ctx.fillRect(0, y, 1024, 1);
      ctx.strokeStyle = css;
      ctx.shadowColor = css;
      ctx.shadowBlur = 22;
      ctx.lineWidth = 7;
      ctx.strokeRect(16, 16, 992, 428);
      ctx.strokeRect(16, 16, 992, 428);
      ctx.textAlign = 'center';
      ctx.font = `700 ${title.length > 12 ? 86 : 108}px Verdana, Arial, sans-serif`;
      const ty = 216;
      ctx.shadowBlur = 30;
      ctx.fillStyle = css;
      ctx.fillText(title, 512, ty);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillText(title, 512, ty);
      ctx.font = '600 44px Verdana, Arial, sans-serif';
      ctx.shadowBlur = 16;
      ctx.fillStyle = css;
      ctx.fillText(sub, 512, 330);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(235,242,255,0.85)';
      ctx.fillText(sub, 512, 330);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }

    // --- building placement (overlap-rejected rows) ---
    const buildings = []; // AABB colliders
    const circles = [];   // {x, z, r} circle colliders
    const placed = [];    // footprints used for overlap rejection
    const MARGIN = 2.2;   // alley width kept between buildings

    function rectFree(x, z, hw, hd) {
      if (Math.abs(x) + hw > 110 || Math.abs(z) + hd > 190) return false;
      for (const p of placed) {
        if (x - hw - MARGIN < p.maxX && x + hw + MARGIN > p.minX &&
          z - hd - MARGIN < p.maxZ && z + hd + MARGIN > p.minZ) return false;
      }
      return true;
    }

    // South-west corner is reserved for the park.
    function inPark(x, z, hw, hd) {
      return x - hw < -62 && x + hw > -112 && z - hd < -102 && z + hd > -192;
    }

    // Attach neon dressing to a placed building: storefront, sign strip,
    // blade sign, roofline tube, corner tube.
    function decorate(x, z, w, h, d, ry) {
      const nx = Math.sin(ry), nz = Math.cos(ry);          // facade normal
      const tx = Math.cos(ry), tz = -Math.sin(ry);         // facade tangent
      const fx = x + nx * (d / 2), fz = z + nz * (d / 2);  // facade centre

      if (rand() < 0.7) {
        const st = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, 3), new THREE.MeshBasicMaterial({ map: storefrontTexture(), toneMapped: false }));
        st.position.set(fx + nx * 0.02, 2.6, fz + nz * 0.02);
        st.rotation.y = ry;
        scene.add(st);
      }
      if (rand() < 0.5) {
        const col = pick(NEON);
        const mat = new THREE.MeshBasicMaterial({ color: col.hex, toneMapped: false });
        const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.13, 0.13), mat);
        strip.position.set(fx + nx * 0.12, 4.55, fz + nz * 0.12);
        strip.rotation.y = ry;
        scene.add(strip);
        if (rand() < 0.25 && flickers.length < 26) addFlicker({ colorMats: [{ mat, col: new THREE.Color(col.hex) }] });
      }
      if (h >= 11 && rand() < 0.4) {
        const col = pick(NEON);
        const word = pick(SIGN_WORDS);
        const tex = bladeTexture(word, col.css);
        const sh = 1.15 * tex.image.height / tex.image.width;
        if (h > sh + 4.2) {
          const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false });
          const off = (rand() < 0.5 ? -1 : 1) * (w / 2 - 1.5);
          const px = fx + nx * 1.05 + tx * off;
          const pz = fz + nz * 1.05 + tz * off;
          const py = 3.3 + sh / 2;
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, sh), mat);
          sign.position.set(px, py, pz);
          sign.rotation.y = ry + Math.PI / 2; // face along the street
          scene.add(sign);
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col.hex, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
          glow.scale.set(3.2, sh * 1.7, 1);
          glow.position.set(px, py, pz);
          scene.add(glow);
          const flick = rand() < 0.45 && flickers.length < 26;
          if (flick) addFlicker({ colorMats: [{ mat, col: new THREE.Color(0xffffff) }], glowMats: [{ mat: glow.material, base: 0.45 }] });
          if (signLights < 10 && rand() < 0.45) {
            signLights++;
            const pl = new THREE.PointLight(col.hex, 22, 18, 2);
            pl.position.set(px + nx * 0.9, py - 0.6, pz + nz * 0.9);
            scene.add(pl);
            if (flick) flickers[flickers.length - 1].lights = [{ l: pl, base: 22 }];
          }
        }
      }
      if (rand() < 0.34) {
        const col = pick(NEON);
        const mat = new THREE.MeshBasicMaterial({ color: col.hex, toneMapped: false });
        const tube = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.12, 0.12), mat);
        tube.position.set(fx + nx * 0.1, h - 0.14, fz + nz * 0.1);
        tube.rotation.y = ry;
        scene.add(tube);
      }
      if (rand() < 0.14) {
        const col = pick(NEON);
        const mat = new THREE.MeshBasicMaterial({ color: col.hex, toneMapped: false });
        const tube = new THREE.Mesh(new THREE.BoxGeometry(0.12, h * 0.8, 0.12), mat);
        const off = (rand() < 0.5 ? -1 : 1) * (w / 2 - 0.15);
        tube.position.set(fx + nx * 0.1 + tx * off, h * 0.45, fz + nz * 0.1 + tz * off);
        scene.add(tube);
      }
    }

    let signLights = 0;
    function addBuilding(x, z, w, h, d, ry) {
      const alongX = Math.abs(Math.sin(ry)) > 0.5; // facade faces ±x
      const hw = alongX ? d / 2 : w / 2;
      const hd = alongX ? w / 2 : d / 2;
      if (!rectFree(x, z, hw, hd) || inPark(x, z, hw, hd)) return false;
      placed.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
      buildings.push({ minX: x - hw - 0.3, maxX: x + hw + 0.3, minZ: z - hd - 0.3, maxZ: z + hd + 0.3 });

      const sideMat = new THREE.MeshStandardMaterial({ color: 0x12161f, roughness: 0.95 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x0d1017, roughness: 1 });
      // The facade texture doubles as an emissive map, so lit windows glow on
      // their own — the town reads as inhabited without extra point lights.
      const facadeTex = facadeTexture(w, h);
      const facMat = new THREE.MeshStandardMaterial({ map: facadeTex, emissive: 0xffffff, emissiveMap: facadeTex, emissiveIntensity: 0.55, roughness: 0.9 });
      const backMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.95 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sideMat, sideMat, roofMat, roofMat, facMat, backMat]);
      mesh.position.set(x, h / 2, z);
      mesh.rotation.y = ry;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      decorate(x, z, w, h, d, ry);
      return true;
    }

    // Rows walk along a street, dropping a building every few metres.
    const nearCross = (c, w, roads) => roads.every(r => c - w / 2 > r + 9.5 || c + w / 2 < r - 9.5);
    function rowNS(rx, side) {
      const x = rx + side * (FRONT + DEPTH / 2);
      const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2; // facades face the road
      let z = -186 + rand() * 8;
      while (z < 184) {
        const w = 11 + rand() * 9;
        let h = 11 + rand() * 19;
        if (rand() < 0.12) h *= 1.5; // occasional landmark tower
        const cz = z + w / 2;
        const clear = nearCross(cz, w, EW_ROADS) && (rx !== 0 || Math.abs(cz) > 15 + w / 2);
        if (clear) addBuilding(x, cz, w, h, DEPTH, ry);
        z += w + 5 + rand() * 8;
      }
    }
    function rowEdge(side) {
      // Outer perimeter rows closing the town, facades face inward.
      const x = side * 96;
      const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      let z = -180 + rand() * 10;
      while (z < 178) {
        const w = 13 + rand() * 9;
        let h = 13 + rand() * 19;
        if (rand() < 0.12) h *= 1.5;
        const cz = z + w / 2;
        if (nearCross(cz, w, EW_ROADS)) addBuilding(x, cz, w, h, DEPTH, ry);
        z += w + 6 + rand() * 10;
      }
    }
    function rowEW(rz, side) {
      const z = rz + side * (FRONT + DEPTH / 2);
      const ry = side < 0 ? 0 : Math.PI;
      let x = -100 + rand() * 8;
      while (x < 98) {
        const w = 11 + rand() * 9;
        let h = 11 + rand() * 19;
        if (rand() < 0.12) h *= 1.5;
        const cx = x + w / 2;
        const clear = nearCross(cx, w, NS_ROADS) && (rz !== 0 || Math.abs(cx) > 15 + w / 2);
        if (clear) addBuilding(cx, z, w, h, DEPTH, ry);
        x += w + 5 + rand() * 8;
      }
    }
    for (const rx of NS_ROADS) { rowNS(rx, -1); rowNS(rx, 1); }
    rowEdge(-1); rowEdge(1);
    for (const rz of EW_ROADS) { rowEW(rz, -1); rowEW(rz, 1); }

    // --- plaza + fountain ---
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.9 }));
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.02;
    plaza.receiveShadow = true;
    scene.add(plaza);
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.9, 32), new THREE.MeshStandardMaterial({ color: 0x2c313c, roughness: 0.8 }));
    fBase.position.y = 0.45;
    fBase.castShadow = true;
    fBase.receiveShadow = true;
    scene.add(fBase);
    const wGeo = new THREE.CircleGeometry(3.9, 48);
    wGeo.rotateX(-Math.PI / 2);
    const wMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMoonDir: { value: moonDir.clone() },
        uFogColor: { value: fogColor.clone() }
      },
      vertexShader: `
        varying vec3 vPos;
        void main(){
          vec4 wp=modelMatrix*vec4(position,1.0);
          vPos=wp.xyz;
          gl_Position=projectionMatrix*viewMatrix*wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uMoonDir;
        uniform vec3 uFogColor;
        varying vec3 vPos;
        void main(){
          vec3 n=normalize(vec3(
            sin(vPos.x*1.4+uTime*1.6)*.5 + sin(vPos.x*3.1-vPos.y*2.3+uTime*2.6)*.25,
            6.0,
            cos(vPos.y*1.5-uTime*1.3)*.5 + cos(vPos.y*3.4+vPos.x*1.7+uTime*2.2)*.25));
          vec3 V=normalize(cameraPosition-vPos);
          float fres=pow(1.0-max(dot(V,n),0.0),3.0);
          vec3 col=mix(vec3(.012,.03,.05),vec3(.06,.11,.17),fres);
          vec3 R=reflect(-V,n);
          float moon=pow(max(dot(R,uMoonDir),0.0),240.0);
          col+=vec3(1.0,.98,.9)*moon*2.2;
          col+=vec3(.6,.75,1.0)*pow(max(dot(R,vec3(0.,1.,0.)),0.0),6.0)*.15;
          float fg=smoothstep(15.0,80.0,length(cameraPosition-vPos));
          col=mix(col,uFogColor,fg*.8);
          gl_FragColor=vec4(col,1.0);
        }
      `
    });
    const fWater = new THREE.Mesh(wGeo, wMat);
    fWater.position.y = 0.92;
    scene.add(fWater);
    const fCol = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.6, 12), new THREE.MeshStandardMaterial({ color: 0x343a46, roughness: 0.7 }));
    fCol.position.y = 2.1;
    fCol.castShadow = true;
    scene.add(fCol);
    const upLight = new THREE.PointLight(0x8fb7ff, 50, 30, 2);
    upLight.position.set(0, 3.4, 0);
    scene.add(upLight);
    const plazaGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x6f9fe0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    plazaGlow.scale.set(14, 8, 1);
    plazaGlow.position.set(0, 2.6, 0);
    scene.add(plazaGlow);

    // Neon framing for the square: a glowing rim ring around the plaza and
    // curb-light lines running down the main avenue (cyan) and cross street
    // (magenta), segmented so nothing overlaps the side streets.
    const rim = new THREE.Mesh(new THREE.TorusGeometry(12, 0.07, 8, 96), new THREE.MeshBasicMaterial({ color: 0x00e5ff, toneMapped: false }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.06;
    scene.add(rim);
    const curbCyan = new THREE.MeshBasicMaterial({ color: 0x00e5ff, toneMapped: false });
    const curbMagenta = new THREE.MeshBasicMaterial({ color: 0xff2bd6, toneMapped: false });
    for (const s of [-1, 1]) {
      for (const [a, b] of segmentsExcluding([-NS_LEN / 2, NS_LEN / 2], [...ewGaps, [-13, 13]])) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.14, b - a), curbCyan);
        m.rotation.x = -Math.PI / 2;
        m.position.set(s * 5.75, 0.03, (a + b) / 2);
        scene.add(m);
      }
    }
    for (const s of [-1, 1]) {
      for (const [a, b] of segmentsExcluding([-EW_LEN / 2, EW_LEN / 2], [...nsGaps, [-13, 13]])) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 0.14), curbMagenta);
        m.rotation.x = -Math.PI / 2;
        m.position.set((a + b) / 2, 0.03, s * 5.75);
        scene.add(m);
      }
    }

    // --- plaza billboards (face the fountain from opposite corners) ---
    function addBillboard(x, z, title, sub, col) {
      const ry = Math.atan2(-x, -z);
      const g = new THREE.Group();
      const metalMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.7, metalness:0.6 });
      for (const lx of [-2.9, 2.9]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.1, 10), metalMat);
        leg.position.set(lx, 1.55, 0);
        leg.castShadow = true;
        g.add(leg);
        circles.push({ x: x + lx * Math.cos(ry), z: z - lx * Math.sin(ry), r: 0.55 });
      }
      const faceMat = new THREE.MeshBasicMaterial({ map: billboardTexture(title, sub, col.css), toneMapped: false });
      const darkMat = new THREE.MeshBasicMaterial({ color: 0x05070d });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.4, 0.24), [darkMat, darkMat, darkMat, darkMat, faceMat, darkMat]);
      panel.position.y = 4.7;
      g.add(panel);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col.hex, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.set(11, 6, 1);
      glow.position.set(0, 4.7, -0.4);
      g.add(glow);
      const pl = new THREE.PointLight(col.hex, 26, 24, 2);
      pl.position.set(0, 4.3, 2.0);
      g.add(pl);
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      scene.add(g);
      addFlicker({ colorMats: [{ mat: faceMat, col: new THREE.Color(0xffffff) }], glowMats: [{ mat: glow.material, base: 0.3 }], lights: [{ l: pl, base: 26 }] });
    }
    addBillboard(7.6, -7.6, 'STARDUST CINEMA', 'TONIGHT - DOUBLE FEATURE', NEON[1]);
    addBillboard(-7.6, 7.6, 'BLUE HOUR DINER', 'OPEN ALL NIGHT - COFFEE & PIE', NEON[0]);

    // --- benches ---
    function makeBench(x, z, ry) {
      const g = new THREE.Group();
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2c1e, roughness: 0.9 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.5), woodMat);
      seat.position.y = 0.46;
      g.add(seat);
      for (const lx of [-0.8, 0.8]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.46, 0.42), new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.9 }));
        leg.position.set(lx, 0.23, 0);
        g.add(leg);
      }
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      scene.add(g);
      return g;
    }
    // The four plaza benches double as seats: E near one sits the player down
    // facing the fountain (see utils/sitting.js). The seat plank top is at
    // y = 0.505; seated players face the plaza centre (yaw = atan2(x, z)).
    const BENCH_SEAT_Y = 0.505;
    for (const a of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) {
      const bx = Math.cos(a) * 5.9, bz = Math.sin(a) * 5.9;
      makeBench(bx, bz, Math.atan2(-bx, -bz));
      this.registerSeat({ x: bx, z: bz, seatY: BENCH_SEAT_Y, yaw: Math.atan2(bx, bz) });
    }

    // --- park (south-west corner) ---
    const parkGround = new THREE.Mesh(new THREE.PlaneGeometry(46, 86), new THREE.MeshStandardMaterial({ color: 0x101f14, roughness: 1 }));
    parkGround.rotation.x = -Math.PI / 2;
    parkGround.position.set(-87, 0.02, -147);
    parkGround.receiveShadow = true;
    scene.add(parkGround);
    // Fence along the park's east + north edges (posts, rails, colliders).
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x1a2b20, roughness: 0.9 });
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), fenceMat, 34);
    {
      const M = new THREE.Matrix4();
      let i = 0;
      for (let z = -188; z <= -106; z += 4) { M.makeTranslation(-64.5, 0.575, z); posts.setMatrixAt(i++, M); }
      for (let x = -108; x <= -68; x += 4) { M.makeTranslation(x, 0.575, -104.5); posts.setMatrixAt(i++, M); }
      posts.count = i;
    }
    scene.add(posts);
    for (const ry of [0.42, 0.98]) {
      const railE = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 84), fenceMat);
      railE.position.set(-64.5, ry, -147);
      scene.add(railE);
      const railN = new THREE.Mesh(new THREE.BoxGeometry(44, 0.09, 0.07), fenceMat);
      railN.position.set(-87, ry, -104.5);
      scene.add(railN);
    }
    buildings.push({ minX: -65.1, maxX: -63.9, minZ: -191, maxZ: -103.5 });
    buildings.push({ minX: -110, maxX: -63.5, minZ: -105.1, maxZ: -103.9 });
    const parkTrees = [];
    for (let i = 0; i < 18; i++) {
      parkTrees.push([-106 + rand() * 37, -186 + rand() * 76]);
    }
    makePines(scene, parkTrees, () => 0, {
      yOff: 0.02, scale: [0.8, 1.5], heightScale: [0.9, 1.2],
      trunk: { r0: 0.25, r1: 0.45, h: 6.5 },
      cone1: { r: 2.6, h: 8, y: 8.6 },
      cone2: { r: 1.7, h: 5.6, y: 12.4 }
    });
    makeBench(-84, -150, 0);
    makeBench(-92, -124, Math.PI);

    // --- streetlights ---
    // The main avenue keeps warm sodium lamps with real point lights; the side
    // avenues get the same look for free (emissive head + glow sprite only).
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.7, metalness: 0.6 });
    const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0x332a18, emissive: 0xffc97a, emissiveIntensity: 4 });
    const lampPoleGeo = new THREE.CylinderGeometry(0.09, 0.13, 4.7, 8);
    const lampArmGeo = new THREE.BoxGeometry(1.6, 0.09, 0.09);
    const lampHeadGeo = new THREE.SphereGeometry(0.22, 10, 8);
    function addLamp(x, z, side, withLight) {
      const pole = new THREE.Mesh(lampPoleGeo, lampMat);
      pole.position.set(x, 2.35, z);
      pole.castShadow = true;
      scene.add(pole);
      const arm = new THREE.Mesh(lampArmGeo, lampMat);
      arm.position.set(x - side * 0.75, 4.62, z);
      scene.add(arm);
      const head = new THREE.Mesh(lampHeadGeo, lampHeadMat);
      head.position.set(x - side * 1.5, 4.56, z);
      scene.add(head);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc97a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.set(3.2, 3.2, 1);
      glow.position.copy(head.position);
      scene.add(glow);
      if (withLight) {
        const pl = new THREE.PointLight(0xffb86b, 70, 36, 2);
        pl.position.set(x - side * 1.5, 4.4, z);
        scene.add(pl);
      }
    }
    for (let i = 0; i < 9; i++) {
      const z = -160 + i * 40;
      if (Math.abs(z) < 16) continue; // keep the plaza clear
      if (EW_ROADS.some(rz => Math.abs(z - rz) < 10)) continue; // keep intersections clear
      const side = i % 2 === 0 ? -1 : 1;
      addLamp(side * 7.1, z, side, true);
    }
    for (const rx of [-56, 56]) {
      for (let i = 0; i < 5; i++) {
        const z = -160 + i * 80;
        // z = 0 is the cross-street intersection, where the avenue's sidewalk
        // is interrupted — a lamp there would stand in the middle of the road.
        if (Math.abs(z) < 16 || EW_ROADS.some(rz => Math.abs(z - rz) < 10)) continue;
        const side = i % 2 === 0 ? 1 : -1;
        addLamp(rx + side * 7.1, z, side, false);
      }
    }

    // --- parked cars ---
    function makeCar(color) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.6, 4.2), new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 }));
      body.position.y = 0.6;
      body.castShadow = true;
      g.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 2.1), new THREE.MeshStandardMaterial({ color: 0x0a0e14, roughness: 0.15, metalness: 0.8 }));
      cab.position.set(0, 1.1, -0.15);
      g.add(cab);
      const wGeo2 = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12);
      wGeo2.rotateZ(Math.PI / 2);
      const wMat2 = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.9 });
      for (const [wx, wz] of [[-0.98, 1.35], [0.98, 1.35], [-0.98, -1.35], [0.98, -1.35]]) {
        const w = new THREE.Mesh(wGeo2, wMat2);
        w.position.set(wx, 0.34, wz);
        g.add(w);
      }
      for (const hx of [-0.6, 0.6]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), new THREE.MeshStandardMaterial({ color: 0x221a08, emissive: 0xffe9b0, emissiveIntensity: 0.6 }));
        hl.position.set(hx, 0.68, 2.1);
        g.add(hl);
      }
      return g;
    }

    const carCols = [0x3d4654, 0x54403a, 0x2e3b33, 0x4a4f63, 0x575348, 0x39414d, 0x4c3f35, 0x333d4a];
    const carSpots = [[-4.3, -64], [4.3, -136], [-4.3, 24], [4.3, -168], [-4.3, 72], [4.3, 48], [-4.3, 116], [4.3, 92], [-4.3, -28], [4.3, 156], [-60.3, -48], [51.7, 120], [-51.7, 148], [60.3, -132]];
    carSpots.forEach(([cx, cz], i) => {
      const c = makeCar(carCols[i % carCols.length]);
      c.position.set(cx, 0.02, cz);
      c.rotation.y = (i % 3 === 0) ? Math.PI : 0;
      scene.add(c);
      buildings.push({ minX: cx - 1.4, maxX: cx + 1.4, minZ: cz - 2.6, maxZ: cz + 2.6 });
    });

    // --- updates + collision ---
    const ticks = [
      t => { wMat.uniforms.uTime.value = t; },
      t => {
        for (const f of flickers) {
          const s = Math.sin(t * f.speed + f.phase) + Math.sin(t * f.speed * 2.63 + f.phase * 1.71) + Math.sin(t * f.speed * 0.517 + f.phase * 3.13);
          let k;
          if (s < -2.3) k = 0.12;          // deep dropout
          else if (s < -1.85) k = 0.45;    // brownout
          else k = 0.88 + 0.12 * Math.sin(t * 10.7 + f.phase * 5.0); // shimmer
          for (const m of f.colorMats) m.mat.color.copy(m.col).multiplyScalar(k);
          for (const m of f.glowMats) m.mat.opacity = m.base * k;
          for (const l of f.lights) l.l.intensity = l.base * (0.5 + 0.5 * k);
        }
      }
    ];
    function collide(p) {
      for (const b of buildings) boxCollide(p, b);
      circleCollide(p, circles);
      const fd = Math.hypot(p.x, p.z);
      if (fd < 5.6 && fd > 1e-4) {
        p.x *= 5.6 / fd;
        p.z *= 5.6 / fd;
      }
      p.x = THREE.MathUtils.clamp(p.x, -112, 112);
      p.z = THREE.MathUtils.clamp(p.z, -192, 192);
    }

    this.scene = scene;
    this.spawn = new THREE.Vector3(0, 1.7, 34);
    this.yaw = 0;
    this.groundY = (x, z) => 0;
    this.collide = collide;
    this.ticks = ticks;

    return this;
  }
}