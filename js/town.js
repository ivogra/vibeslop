// Town scene implementation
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

export class TownScene extends BaseScene {
  constructor() {
    super('town', 'THE QUIET TOWN', 'the street that never sleeps — except tonight');
  }

  initScene() {
    const scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x0a0f16);
    scene.background = fogColor.clone();
    scene.fog = new THREE.FogExp2(fogColor, 0.0115);

    scene.add(new THREE.HemisphereLight(0x27324a, 0x0d0e12, 0.4));
    const moonDir = new THREE.Vector3(-0.2, 0.58, -0.79).normalize();
    const dl = new THREE.DirectionalLight(0xbcd0e8, 1.1);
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

    const glowTex = makeGlowTexture();

    // --- ground / road / sidewalks ---
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 380), new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 360), new THREE.MeshStandardMaterial({ color: 0x0d0f14, roughness: 0.9 }));
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.01;
    road.receiveShadow = true;
    scene.add(road);
    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 360), new THREE.MeshStandardMaterial({ color: 0x1c2027, roughness: 0.95 }));
      sw.rotation.x = -Math.PI / 2;
      sw.position.set(sx * 6.85, 0.015, 0);
      sw.receiveShadow = true;
      scene.add(sw);
    }
    const dashGeo = new THREE.PlaneGeometry(0.22, 3);
    dashGeo.rotateX(-Math.PI / 2);
    const dashes = new THREE.InstancedMesh(dashGeo, new THREE.MeshStandardMaterial({ color: 0x8a7d4a, roughness: 0.8 }), 46);
    {
      const M = new THREE.Matrix4();
      let i = 0;
      for (let z = -176; z <= 176 && i < 46; z += 8) {
        if (Math.abs(z) < 13) continue; // plaza gap
        M.makeTranslation(0, 0.02, z);
        dashes.setMatrixAt(i++, M);
      }
      dashes.count = i;
    }
    scene.add(dashes);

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
          if (Math.random() < 0.28) {
            ctx.fillStyle = `rgba(255,${190 + Math.floor(Math.random() * 40)},130,${Math.random() * 0.4 + 0.55})`;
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
      const hue = Math.random() < 0.6 ? Math.random() * 27 + 18 : Math.random() * 50 + 180;
      ctx.fillStyle = '#0b0e13';
      ctx.fillRect(0, 0, 256, 96);
      ctx.fillStyle = `hsl(${hue},70%,${Math.random() * 17 + 45}%)`;
      ctx.fillRect(8, 8, 240, 52);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      let x = 18;
      while (x < 230) {
        const w = Math.random() * 36 + 24;
        ctx.fillRect(x, 26, w, 16);
        x += w + Math.random() * 16 + 14;
      }
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }

    const buildings = [];

    function addBuilding(side, z, w, h, d) {
      const x = side < 0 ? -15 : 15;
      const tex = facadeTexture(w, h);
      const sideMat = new THREE.MeshStandardMaterial({ color: 0x12161f, roughness: 0.95 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x0d1017, roughness: 1 });
      const facMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
      const backMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.95 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sideMat, sideMat, roofMat, roofMat, facMat, backMat]);
      mesh.position.set(x, h / 2, z);
      mesh.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      if (Math.random() < 0.55) {
        const st = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, 3), new THREE.MeshBasicMaterial({ map: storefrontTexture(), toneMapped: false }));
        st.position.set(x + (side < 0 ? 1 : -1) * (d / 2 + 0.02), 2.6, z);
        st.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(st);
      }
      buildings.push({ minX: Math.min(x - d / 2, x + d / 2) - 0.4, maxX: Math.max(x - d / 2, x + d / 2) + 0.4, minZ: z - w / 2 - 0.4, maxZ: z + w / 2 + 0.4 });
    }

    const W = [[-70, 16, 22], [-44, 18, 30], [-18, 16, 18], [20, 18, 24], [46, 16, 30], [72, 20, 26], [100, 16, 20], [128, 18, 32], [156, 16, 24]];
    const E = [[-150, 18, 26], [-122, 16, 20], [-96, 20, 34], [-70, 16, 22], [-44, 18, 30], [-18, 16, 18], [20, 18, 24], [46, 16, 30], [72, 20, 26], [100, 16, 20], [128, 18, 32], [156, 16, 24]];
    for (const [z, w, h] of W) addBuilding(-1, z, w, h, 14);
    for (const [z, w, h] of E) addBuilding(1, z, w, h, 14);

    // --- plaza + fountain ---
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(11, 48), new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.9 }));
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
    makeBench(-3.6, 4.2, Math.PI / 2);
    makeBench(3.6, -4.2, Math.PI / 2);

    // --- park (west end) ---
    const parkGround = new THREE.Mesh(new THREE.PlaneGeometry(50, 86), new THREE.MeshStandardMaterial({ color: 0x101f14, roughness: 1 }));
    parkGround.rotation.x = -Math.PI / 2;
    parkGround.position.set(-37, 0.02, -137);
    parkGround.receiveShadow = true;
    scene.add(parkGround);
    // fence along x=-12
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), new THREE.MeshStandardMaterial({ color: 0x1a2b20, roughness: 0.9 }), 22);
    {
      const M = new THREE.Matrix4();
      let i = 0;
      for (let z = -180; z <= -96 && i < 22; z += 4) {
        M.makeTranslation(-12, 0.575, z);
        posts.setMatrixAt(i++, M);
      }
    }
    scene.add(posts);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x1a2b20, roughness: 0.9 });
    for (const ry of [0.42, 0.98]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 86), railMat);
      rail.position.set(-12, ry, -138);
      scene.add(rail);
    }
    // park trees
    const PN = 16;
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.45, 6.5, 7);
    trunkGeo.translate(0, 3.25, 0);
    const cone1 = new THREE.ConeGeometry(2.6, 8, 8);
    cone1.translate(0, 8.6, 0);
    const cone2 = new THREE.ConeGeometry(1.7, 5.6, 8);
    cone2.translate(0, 12.4, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 1 }), PN);
    const pines1 = new THREE.InstancedMesh(cone1, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), PN);
    const pines2 = new THREE.InstancedMesh(cone2, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), PN);
    const M4 = new THREE.Matrix4();
    const Q4 = new THREE.Quaternion();
    const S4 = new THREE.Vector3();
    const P4 = new THREE.Vector3();
    const C4 = new THREE.Color();
    for (let i = 0; i < PN; i++) {
      const x = Math.random() * 38 - 56;
      const z = Math.random() * 68 - 172;
      const s = Math.random() * 0.7 + 0.8;
      Q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
      M4.compose(P4.set(x, 0.02, z), Q4, S4.set(s, s * (Math.random() * 0.3 + 0.9), s));
      trunks.setMatrixAt(i, M4);
      pines1.setMatrixAt(i, M4);
      pines2.setMatrixAt(i, M4);
      C4.setHSL(Math.random() * 0.1 + 0.3, Math.random() * 0.15 + 0.25, Math.random() * 0.05 + 0.05);
      pines1.setColorAt(i, C4);
      C4.offsetHSL(0, 0, Math.random() * 0.02 - 0.01);
      pines2.setColorAt(i, C4);
    }
    for (const m of [trunks, pines1, pines2]) {
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    }
    makeBench(-30, -150, 0);
    makeBench(-24, -124, Math.PI);

    // --- streetlights ---
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.7, metalness: 0.6 });
    for (let i = 0; i < 13; i++) {
      const z = -156 + i * 26;
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * 9.6;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 4.7, 8), lampMat);
      pole.position.set(x, 2.35, z);
      pole.castShadow = true;
      scene.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.09, 0.09), lampMat);
      arm.position.set(x - side * 0.75, 4.62, z);
      scene.add(arm);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color: 0x332a18, emissive: 0xffc97a, emissiveIntensity: 4 }));
      head.position.set(x - side * 1.5, 4.56, z);
      scene.add(head);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc97a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.set(3.4, 3.4, 1);
      glow.position.copy(head.position);
      scene.add(glow);
      const pl = new THREE.PointLight(0xffb86b, 90, 42, 2);
      pl.position.set(x - side * 1.5, 4.4, z);
      scene.add(pl);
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
      const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12);
      wGeo.rotateZ(Math.PI / 2);
      const wMat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.9 });
      for (const [wx, wz] of [[-0.98, 1.35], [0.98, 1.35], [-0.98, -1.35], [0.98, -1.35]]) {
        const w = new THREE.Mesh(wGeo, wMat);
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
    const carSpots = [[-7.4, -56], [7.4, -140], [-7.4, 16], [7.4, -110], [-7.4, 52], [7.4, 36], [-7.4, 96], [7.4, 66], [7.4, 118]];
    carSpots.forEach(([cx, cz], i) => {
      const c = makeCar(carCols[i % carCols.length]);
      c.position.set(cx, 0.02, cz);
      c.rotation.y = (i % 3 === 0) ? Math.PI : 0;
      scene.add(c);
      buildings.push({ minX: cx - 1.4, maxX: cx + 1.4, minZ: cz - 2.6, maxZ: cz + 2.6 });
    });

    // --- updates + collision ---
    const ticks = [t => { wMat.uniforms.uTime.value = t; }];
    function collide(p) {
      for (const b of buildings) {
        if (p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ) {
          const dl1 = p.x - b.minX;
          const dr1 = b.maxX - p.x;
          const d1 = p.z - b.minZ;
          const d2 = b.maxZ - p.z;
          const m = Math.min(dl1, dr1, d1, d2);
          if (m === dl1) p.x = b.minX;
          else if (m === dr1) p.x = b.maxX;
          else if (m === d1) p.z = b.minZ;
          else p.z = b.maxZ;
        }
      }
      const fd = Math.hypot(p.x, p.z);
      if (fd < 5.6 && fd > 1e-4) {
        p.x *= 5.6 / fd;
        p.z *= 5.6 / fd;
      }
      if (p.z < -93 && p.x < -11.5) p.x = -11.5;
      p.x = THREE.MathUtils.clamp(p.x, -72, 72);
      p.z = THREE.MathUtils.clamp(p.z, -180, 180);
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