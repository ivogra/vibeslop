// World-generation builders — static scenery a scene scatters or grows once in `initScene()`.
import * as THREE from 'three';

const rng = (v) => Array.isArray(v) ? v[0] + Math.random() * (v[1] - v[0]) : v;

// Displaced PlaneGeometry terrain. `vertexColors` may be a callback (x, z) => [r, g, b]
// for per-vertex tinting; otherwise a flat-coloured material is used.
export function makeTerrain(scene, groundH, opts = {}) {
  const { width = 380, depth = 380, segmentsW = 140, segmentsD = 140, color = 0x182a1e, vertexColors = null } = opts;
  const geo = new THREE.PlaneGeometry(width, depth, segmentsW, segmentsD);
  const p = geo.attributes.position;
  if (vertexColors) {
    const cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const wx = p.getX(i), wz = -p.getY(i);
      p.setZ(i, groundH(wx, wz));
      const [r, g, b] = vertexColors(wx, wz);
      cols[i * 3] = r; cols[i * 3 + 1] = g; cols[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  } else {
    for (let i = 0; i < p.count; i++) p.setZ(i, groundH(p.getX(i), -p.getY(i)));
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial(vertexColors ? { vertexColors: true, roughness: 1 } : { color, roughness: 1 }));
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// Scattered InstancedMesh rocks (dodecahedra). `ring` places the first `ringCount`
// rocks around a centre — e.g. a lake shore — the rest are scattered within scatterRange.
export function makeRocks(scene, groundH, opts = {}) {
  const { count = 46, ringCount = 14, ring = null, scatterRange = [14, 76] } = opts;
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const rocks = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.95 }), count);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    let x, z;
    if (ring && i < ringCount) {
      const a = Math.random() * Math.PI * 2;
      const r = ring.r + rng(ring.jitter ?? [1.5, 4]);
      x = ring.cx + Math.cos(a) * r;
      z = ring.cz + Math.sin(a) * r;
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = rng(scatterRange);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }
    Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    M.compose(P.set(x, groundH(x, z) + 0.15, z), Q, S.set(rng([0.4, 1.75]), rng([0.3, 1.1]), rng([0.4, 1.75])));
    rocks.setMatrixAt(i, M);
  }
  rocks.receiveShadow = true;
  scene.add(rocks);
  return rocks;
}

// Instanced pines (trunk + two cone layers) with per-tree scale/rotation/HSL variance.
// `opts` overrides any default field — pass numbers or [min, max] ranges.
// Positions may be `[x, z]` pairs or `{x, z}` objects.
export function makePines(scene, positions, groundH, opts = {}) {
  const o = Object.assign({
    yOff: -0.25,
    scale: [0.7, 1.6], heightScale: [0.85, 1.25],
    hue: [0.3, 0.4], sat: [0.25, 0.4], light: [0.05, 0.1], coneShift: null,
    trunk: { r0: 0.22, r1: 0.45, h: 7.5 },
    cone1: { r: 2.7, h: 8.5, y: 9.2 },
    cone2: { r: 1.8, h: 6, y: 13.4 }
  }, opts);
  const t = o.trunk;
  const trunkGeo = new THREE.CylinderGeometry(t.r0, t.r1, t.h, 7);
  trunkGeo.translate(0, t.h / 2, 0);
  const cone1 = new THREE.ConeGeometry(o.cone1.r, o.cone1.h, 8);
  cone1.translate(0, o.cone1.y, 0);
  const cone2 = new THREE.ConeGeometry(o.cone2.r, o.cone2.h, 8);
  cone2.translate(0, o.cone2.y, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 1 }), positions.length);
  const pines1 = new THREE.InstancedMesh(cone1, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), positions.length);
  const pines2 = new THREE.InstancedMesh(cone2, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), positions.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
  for (let i = 0; i < positions.length; i++) {
    const q = positions[i];
    const [x, z] = Array.isArray(q) ? q : [q.x, q.z];
    const s = rng(o.scale);
    Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    M.compose(P.set(x, groundH(x, z) + o.yOff, z), Q, S.set(s, s * rng(o.heightScale), s));
    trunks.setMatrixAt(i, M);
    pines1.setMatrixAt(i, M);
    pines2.setMatrixAt(i, M);
    C.setHSL(rng(o.hue), rng(o.sat), rng(o.light));
    pines1.setColorAt(i, C);
    if (o.coneShift !== null) C.offsetHSL(0, 0, o.coneShift); else C.offsetHSL(0, 0, Math.random() * 0.02 - 0.01);
    pines2.setColorAt(i, C);
  }
  if (pines1.instanceColor) pines1.instanceColor.needsUpdate = true;
  if (pines2.instanceColor) pines2.instanceColor.needsUpdate = true;
  for (const m of [trunks, pines1, pines2]) {
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }
}

// Additive-blended shader fireflies. `fill(i, pos, phases, speeds)` returns true to accept a
// sample (false rejects it and the slot is retried); geometry is sized to only the placed
// points so unplaced slots never render at the world origin. `color` (an [r, g, b] triplet
// in 0..1) tints the glow — scenes pass a cool triplet for spectral wisps.
export function makeFireflies(scene, { count, fill, swayXZ = 1.5, swayY = 0.8, pointSize = 26, color = [0.78, 0.94, 0.55] }) {
  const fpos = new Float32Array(count * 3);
  const ph = new Float32Array(count);
  const spd = new Float32Array(count);
  let n = 0, guard = 0;
  while (n < count && guard++ < count * 40) {
    if (!fill(n, fpos, ph, spd)) continue;
    n++;
  }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fpos.subarray(0, n * 3), 3));
  fGeo.setAttribute('aPhase', new THREE.BufferAttribute(ph.subarray(0, n), 1));
  fGeo.setAttribute('aSpeed', new THREE.BufferAttribute(spd.subarray(0, n), 1));
  const fMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aPhase;
      attribute float aSpeed;
      uniform float uTime;
      varying float vTw;
      void main(){
        vec3 p=position;
        p.x+=sin(uTime*aSpeed+aPhase)*${swayXZ.toFixed(1)};
        p.y+=sin(uTime*aSpeed*.7+aPhase*2.0)*${swayY.toFixed(1)};
        p.z+=cos(uTime*aSpeed*.9+aPhase)*${swayXZ.toFixed(1)};
        vTw=.35+.65*(.5+.5*sin(uTime*(1.5+aSpeed)+aPhase*3.0));
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_PointSize=(${pointSize.toFixed(1)}/-mv.z)*(1.0+.6*vTw);
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader: `
      varying float vTw;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float d=length(uv);
        if(d>.5) discard;
        float a=smoothstep(.5,0.0,d);
        gl_FragColor=vec4(vec3(${color[0]},${color[1]},${color[2]})*a*a*vTw*1.6, a*vTw);
      }
    `
  });
  const flies = new THREE.Points(fGeo, fMat);
  flies.frustumCulled = false;
  scene.add(flies);
  return fMat;
}

// Fireflies scattered over a flat ~52 × 116 m meadow patch — the forest/hills look.
export function makeMeadowFireflies(scene, count = 140) {
  return makeFireflies(scene, { count, fill: (i, pos, phases, speeds) => {
    pos[i * 3] = Math.random() * 52 - 26;
    pos[i * 3 + 1] = Math.random() * 3.1 + 0.4;
    pos[i * 3 + 2] = Math.random() * 116 - 58;
    phases[i] = Math.random() * Math.PI * 2;
    speeds[i] = Math.random() * 0.6 + 0.3;
    return true;
  } });
}