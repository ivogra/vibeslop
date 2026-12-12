// Forest scene implementation
import * as THREE from 'three';
import { BaseScene } from './scene.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeGlowTexture(color = '255,255,255') {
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

function makeSky(scene) {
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

function makeMoon(scene, dir) {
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

export class ForestScene extends BaseScene {
  constructor() {
    super('forest', 'THE OLD FOREST', 'a moonlit clearing · a still lake · ten thousand fireflies');
  }

  initScene() {
    const scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x07100e);
    scene.background = fogColor.clone();
    scene.fog = new THREE.FogExp2(fogColor, 0.016);

    scene.add(new THREE.HemisphereLight(0x2a3f5e, 0x0b120c, 0.55));
    const moonDir = new THREE.Vector3(-0.18, 0.62, 0.77).normalize();
    const dl = new THREE.DirectionalLight(0xcfe0ff, 1.5);
    dl.position.copy(moonDir).multiplyScalar(140);
    dl.castShadow = true;
    dl.shadow.mapSize.set(2048, 2048);
    dl.shadow.camera.left = -60;
    dl.shadow.camera.right = 60;
    dl.shadow.camera.top = 60;
    dl.shadow.camera.bottom = -60;
    dl.shadow.camera.near = 1;
    dl.shadow.camera.far = 400;
    dl.shadow.bias = -0.0004;
    scene.add(dl);
    makeSky(scene);
    makeMoon(scene, moonDir);

    // --- terrain ---
    const lakeC = new THREE.Vector2(0, 44);
    const lakeR = 13;
    const sm = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
    function groundH(wx, wz) {
      let h = Math.sin(wx * 0.12) * Math.cos(wz * 0.10) * 1.5 + 
              Math.sin(wx * 0.05 + wz * 0.07) * 1.0 + 
              Math.sin(wx * 0.31) * Math.sin(wz * 0.27) * 0.3;
      h *= sm(Math.hypot(wx, wz), 6, 26);
      const dL = Math.hypot(wx - lakeC.x, wz - lakeC.y);
      h += -2.6 * (1 - sm(dL, 9, 18));
      return h;
    }
    const gGeo = new THREE.PlaneGeometry(380, 380, 140, 140);
    {
      const p = gGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const lx = p.getX(i);
        const ly = p.getY(i);
        p.setZ(i, groundH(lx, -ly));
      }
      gGeo.rotateX(-Math.PI / 2);
      gGeo.computeVertexNormals();
    }
    const ground = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ color: 0x182a1e, roughness: 1 }));
    ground.receiveShadow = true;
    scene.add(ground);

    // --- pines (instanced trunks + two cone layers) ---
    const treePos = [];
    for (let i = 0; i < 4000 && treePos.length < 170; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 134 + 16;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.hypot(x, z) < 17) continue;
      if (lakeC.distanceTo(new THREE.Vector2(x, z)) < lakeR + 6) continue;
      treePos.push([x, z]);
    }
    const nT = treePos.length;
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.45, 7.5, 7);
    trunkGeo.translate(0, 3.75, 0);
    const cone1 = new THREE.ConeGeometry(2.7, 8.5, 8);
    cone1.translate(0, 9.2, 0);
    const cone2 = new THREE.ConeGeometry(1.8, 6, 8);
    cone2.translate(0, 13.4, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 1 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, nT);
    const pines1 = new THREE.InstancedMesh(cone1, pineMat, nT);
    const pines2 = new THREE.InstancedMesh(cone2, pineMat.clone(), nT);
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const S = new THREE.Vector3();
    const P = new THREE.Vector3();
    const C = new THREE.Color();
    for (let i = 0; i < nT; i++) {
      const [x, z] = treePos[i];
      const h = groundH(x, z);
      const s = Math.random() * 0.9 + 0.7;
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
      M.compose(P.set(x, h - 0.25, z), Q, S.set(s, s * (Math.random() * 0.4 + 0.85), s));
      trunks.setMatrixAt(i, M);
      pines1.setMatrixAt(i, M);
      pines2.setMatrixAt(i, M);
      C.setHSL(Math.random() * 0.1 + 0.3, Math.random() * 0.15 + 0.25, Math.random() * 0.05 + 0.05);
      pines1.setColorAt(i, C);
      C.offsetHSL(0, 0, Math.random() * 0.02 - 0.01);
      pines2.setColorAt(i, C);
    }
    pines1.instanceColor.needsUpdate = true;
    pines2.instanceColor.needsUpdate = true;
    for (const m of [trunks, pines1, pines2]) {
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    }

    // --- rocks + bushes ---
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.95 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 46);
    for (let i = 0; i < 46; i++) {
      let x, z;
      if (i < 14) {
        const a = Math.random() * Math.PI * 2;
        const r = lakeR + Math.random() * 2.5 + 1.5;
        x = lakeC.x + Math.cos(a) * r;
        z = lakeC.y + Math.sin(a) * r;
      } else {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 76 + 14;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      }
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
      M.compose(P.set(x, groundH(x, z) + 0.15, z), Q, S.set(Math.random() * 1.35 + 0.4, Math.random() * 0.8 + 0.3, Math.random() * 1.35 + 0.4));
      rocks.setMatrixAt(i, M);
    }
    rocks.receiveShadow = true;
    scene.add(rocks);

    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    bushGeo.scale(1, 0.6, 1);
    const bushes = new THREE.InstancedMesh(bushGeo, new THREE.MeshStandardMaterial({ color: 0x0f2417, roughness: 1 }), 50);
    for (let i = 0; i < 50; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 70 + 10;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
      M.compose(P.set(x, groundH(x, z) + 0.1, z), Q, S.set(Math.random() * 1 + 0.5, 1, Math.random() * 1 + 0.5));
      bushes.setMatrixAt(i, M);
    }
    bushes.receiveShadow = true;
    scene.add(bushes);

    // fallen log + stump
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 1 });
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 6.4, 9), barkMat);
    log.rotation.set(0, 0.7, Math.PI / 2);
    log.position.set(9, groundH(9, 18) + 0.5, 18);
    log.castShadow = true;
    scene.add(log);
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 1.1, 9), barkMat);
    stump.position.set(-7, groundH(-7, 24) + 0.5, 24);
    stump.castShadow = true;
    scene.add(stump);

    // --- lake (shader water with moon path) ---
    const wGeo = new THREE.CircleGeometry(15.75, 72);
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
            sin(vPos.x*.8+uTime*1.4)*.5 + sin(vPos.x*2.1-vPos.y*1.7+uTime*2.3)*.25,
            6.0,
            cos(vPos.y*.9-uTime*1.1)*.5 + cos(vPos.y*2.3+vPos.x*1.3+uTime*1.9)*.25));
          vec3 V=normalize(cameraPosition-vPos);
          float fres=pow(1.0-max(dot(V,n),0.0),3.0);
          vec3 col=mix(vec3(.010,.030,.045),vec3(.05,.10,.16),fres);
          vec3 R=reflect(-V,n);
          float moon=pow(max(dot(R,uMoonDir),0.0),240.0);
          col+=vec3(1.0,.98,.9)*moon*2.2;
          col+=vec3(.5,.6,.7)*pow(max(dot(R,uMoonDir),0.0),8.0)*.08;
          float fg=smoothstep(20.0,110.0,length(cameraPosition-vPos));
          col=mix(col,uFogColor,fg*.8);
          gl_FragColor=vec4(col,1.0);
        }
      `
    });
    const water = new THREE.Mesh(wGeo, wMat);
    water.position.set(lakeC.x, -0.4, lakeC.y);
    scene.add(water);

    // --- fireflies (shader points) ---
    const FN = 140;
    const fpos = new Float32Array(FN * 3);
    const ph = new Float32Array(FN);
    const spd = new Float32Array(FN);
    for (let i = 0; i < FN; i++) {
      fpos[i * 3] = Math.random() * 52 - 26;
      fpos[i * 3 + 1] = Math.random() * 3.1 + 0.4;
      fpos[i * 3 + 2] = Math.random() * 116 - 58;
      ph[i] = Math.random() * Math.PI * 2;
      spd[i] = Math.random() * 0.6 + 0.3;
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    fGeo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    fGeo.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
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
          p.x+=sin(uTime*aSpeed+aPhase)*1.5;
          p.y+=sin(uTime*aSpeed*.7+aPhase*2.0)*.8;
          p.z+=cos(uTime*aSpeed*.9+aPhase)*1.5;
          vTw=.35+.65*(.5+.5*sin(uTime*(1.5+aSpeed)+aPhase*3.0));
          vec4 mv=modelViewMatrix*vec4(p,1.0);
          gl_PointSize=(26.0/-mv.z)*(1.0+.6*vTw);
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

    // --- per-frame updates + collision ---
    const ticks = [t => { wMat.uniforms.uTime.value = t; fMat.uniforms.uTime.value = t; }];
    function collide(p) {
      for (const [tx, tz] of treePos) {
        const dx = p.x - tx;
        const dz = p.z - tz;
        const d = Math.hypot(dx, dz);
        const r = 1.05;
        if (d < r && d > 1e-4) {
          p.x = tx + dx / d * r;
          p.z = tz + dz / d * r;
        }
      }
      const dC = Math.hypot(p.x, p.z);
      if (dC > 95) {
        p.x *= 95 / dC;
        p.z *= 95 / dC;
      }
      const dx = p.x - lakeC.x;
      const dz = p.z - lakeC.y;
      const dL = Math.hypot(dx, dz);
      if (dL < 16.5 && dL > 1e-4) {
        p.x = lakeC.x + dx / dL * 16.5;
        p.z = lakeC.y + dz / dL * 16.5;
      }
    }

    this.scene = scene;
    this.spawn = new THREE.Vector3(0, 1.7, -8);
    this.yaw = Math.PI;
    this.groundY = (x, z) => groundH(x, z);
    this.collide = collide;
    this.ticks = ticks;
    
    return this;
  }
}