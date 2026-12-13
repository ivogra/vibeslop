import * as THREE from 'three';

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeGlowTexture(color = '255,255,255') {
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, `rgba(${color},1)`);
    g.addColorStop(.3, `rgba(${color},.45)`);
    g.addColorStop(.65, `rgba(${color},.1)`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

export function makeMoon(scene, dir) {
  const d = dir.clone().normalize();
  const moon = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 32), new THREE.MeshBasicMaterial({ color: 0xf4f1e4, fog: false }));
  moon.position.copy(d).multiplyScalar(650);
  scene.add(moon);
  const tex = makeGlowTexture();
  const mk = (s, o) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: o, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    sp.scale.setScalar(s);
    sp.position.copy(moon.position);
    scene.add(sp);
    return sp;
  };
  mk(300, .85);
  mk(640, .22);
  return d;
}

// Moonlight rig shared by all scenes: hemisphere fill + a shadow-casting directional "moon".
// Returns the (normalized) moon direction so scenes can reuse it for shaders/skyline.
export function setupMoonlight(scene, opts = {}) {
  const {
    hemiSky = 0x2a3f5e, hemiGround = 0x0b120c, hemiIntensity = 0.55,
    dirColor = 0xcfe0ff, dirIntensity = 1.5,
    moonDir = new THREE.Vector3(-0.18, 0.62, 0.77),
    shadowExtent = 60
  } = opts;
  scene.add(new THREE.HemisphereLight(hemiSky, hemiGround, hemiIntensity));
  moonDir.normalize();
  const dl = new THREE.DirectionalLight(dirColor, dirIntensity);
  dl.position.copy(moonDir).multiplyScalar(140);
  dl.castShadow = true;
  dl.shadow.mapSize.set(2048, 2048);
  dl.shadow.camera.left = -shadowExtent;
  dl.shadow.camera.right = shadowExtent;
  dl.shadow.camera.top = shadowExtent;
  dl.shadow.camera.bottom = -shadowExtent;
  dl.shadow.camera.near = 1;
  dl.shadow.camera.far = 400;
  dl.shadow.bias = -0.0004;
  scene.add(dl);
  return moonDir;
}

// Instanced pines (trunk + two cone layers) with per-tree scale/rotation/HSL variance.
export function makePines(scene, positions, groundH) {
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.45, 7.5, 7);
  trunkGeo.translate(0, 3.75, 0);
  const cone1 = new THREE.ConeGeometry(2.7, 8.5, 8);
  cone1.translate(0, 9.2, 0);
  const cone2 = new THREE.ConeGeometry(1.8, 6, 8);
  cone2.translate(0, 13.4, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 1 }), positions.length);
  const pines1 = new THREE.InstancedMesh(cone1, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), positions.length);
  const pines2 = new THREE.InstancedMesh(cone2, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), positions.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
  for (let i = 0; i < positions.length; i++) {
    const [x, z] = positions[i];
    const s = Math.random() * 0.9 + 0.7;
    Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    M.compose(P.set(x, groundH(x, z) - 0.25, z), Q, S.set(s, s * (Math.random() * 0.4 + 0.85), s));
    trunks.setMatrixAt(i, M);
    pines1.setMatrixAt(i, M);
    pines2.setMatrixAt(i, M);
    C.setHSL(Math.random() * 0.1 + 0.3, Math.random() * 0.15 + 0.25, Math.random() * 0.05 + 0.05);
    pines1.setColorAt(i, C);
    C.offsetHSL(0, 0, Math.random() * 0.02 - 0.01);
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
// points so unplaced slots never render at the world origin.
export function makeFireflies(scene, { count, fill, swayXZ = 1.5, swayY = 0.8, pointSize = 26 }) {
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
        gl_FragColor=vec4(vec3(.78,.94,.55)*a*a*vTw*1.6, a*vTw);
      }
    `
  });
  const flies = new THREE.Points(fGeo, fMat);
  flies.frustumCulled = false;
  scene.add(flies);
  return fMat;
}

export function makeSky(scene) {
  const N = 1600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.94 + 0.06), r = 900;
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) + 40;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const b = Math.random() * 0.55 + 0.45, warm = Math.random() < 0.12;
    col[i * 3] = b * (warm ? 1 : 0.82);
    col[i * 3 + 1] = b * 0.92;
    col[i * 3 + 2] = b * (warm ? 0.72 : 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, fog: false })));
}
