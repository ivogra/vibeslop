// Hills scene implementation
import * as THREE from 'three';
import { BaseScene } from './scene.js';
import { gameState } from './core.js';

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

function makeFarmhouse(scene, position, groundH) {
  const group = new THREE.Group();
  const halfSize = 2.5;

  // Sample terrain height at footprint corners
  const heights = [
    groundH(position.x - halfSize, position.z - halfSize),
    groundH(position.x + halfSize, position.z - halfSize),
    groundH(position.x - halfSize, position.z + halfSize),
    groundH(position.x + halfSize, position.z + halfSize),
    groundH(position.x, position.z)
  ];
  const minH = Math.min(...heights);
  const maxH = Math.max(...heights);

  // Foundation
  const foundationHeight = maxH - minH;
  if (foundationHeight > 0.01) {
    const foundation = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, foundationHeight, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 1 })
    );
    foundation.position.set(position.x, minH + foundationHeight / 2, position.z);
    foundation.castShadow = true;
    foundation.receiveShadow = true;
    scene.add(foundation);
  }

  // Walls
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(5, 4, 5),
    new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 1 })
  );
  walls.position.y = 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  // Roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(4, 3, 4),
    new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 1 })
  );
  roof.position.y = 5.5;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Door
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1, 2, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x1a0f0a, roughness: 1 })
  );
  door.position.set(0, 1, 2.51);
  door.castShadow = true;
  door.receiveShadow = true;
  group.add(door);

  // Windows
  const windowGeo = new THREE.PlaneGeometry(0.8, 0.8);
  const windowMat = new THREE.MeshStandardMaterial({ 
    color: 0xffe48d, 
    emissive: 0xffe48d, 
    emissiveIntensity: 0.5,
    side: THREE.DoubleSide
  });

  const windowPositions = [
    [0.8, 2.0, 2.515],   // Front right
    [-0.8, 2.0, 2.515],  // Front left
  ];

  windowPositions.forEach(pos => {
    const win = new THREE.Mesh(windowGeo, windowMat);
    win.position.set(pos[0], pos[1], pos[2]);
    if (Math.abs(pos[0]) > 1.0) {
      win.rotation.y = Math.PI / 2;
    }
    win.castShadow = true;
    win.receiveShadow = true;
    group.add(win);
  });

  // Interior Light
  const interiorLight = new THREE.PointLight(0xffe48d, 0.8, 8);
  interiorLight.position.set(0, 2, 0);
  group.add(interiorLight);

  group.position.set(position.x, maxH, position.z);
  scene.add(group);

  return { group, doorPos: new THREE.Vector3(position.x, maxH + 1, position.z + 2.51) };
}

export class HillsScene extends BaseScene {
  constructor() {
    super('hills', 'THE STEEP HILL', 'a grassy slope · a forest at the top · lights in the distance');
    this.doorPos = new THREE.Vector3();
    this.lastEState = false;
    this.interactionText = null;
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
    function groundH(wx, wz) {
      // Central steep hill with very pronounced elevation
      const hillCenter = new THREE.Vector2(0, 0);
      const distFromHill = Math.hypot(wx, wz);
      
      // Steep hill with sharp gradient
      let h = 0;
      if (distFromHill < 100) {
        // Very steep hill - sharper gradient
        const steepness = 0.3;  // Increased steepness
        const height = Math.max(0, 30 - distFromHill * steepness);
        h += height;
        
        // Add more pronounced elevation for steeper hill
        h += Math.sin(wx * 0.08) * Math.cos(wz * 0.08) * 5;
        h += Math.sin(distFromHill * 0.05) * 3;
      }
      
      // Make the ground not disappear at the base
      h = Math.max(0, h);
      
      return h;
    }
    
    // Create larger terrain for better visibility
    const gGeo = new THREE.PlaneGeometry(800, 800, 200, 200);  // Increased resolution and size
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

    // --- trees at top of hill only ---
    const treePos = [];
    // Generate trees only at the top of the hill (where height is highest)
    for (let i = 0; i < 500 && treePos.length < 80; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 50 + 30; // Place trees around the hill top
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      
      // Only place trees at the top of the hill (where height is highest)
      const height = groundH(x, z);
      if (height > 25 && Math.hypot(x, z) > 30) {  // Only at top of hill
        treePos.push([x, z]);
      }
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

    // --- distant city lights ---
    const cityLights = new THREE.Group();
    // Create distant buildings with point lights
    for (let i = 0; i < 30; i++) {
      const x = (Math.random() - 0.5) * 800;  // Increased spread
      const z = -Math.random() * 300 - 200; // Further back, more distant
      const height = Math.random() * 20 + 10;
      const width = Math.random() * 5 + 3;
      const depth = Math.random() * 5 + 3;
      
      // Building
      const building = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        new THREE.MeshStandardMaterial({ color: 0x1a2532, roughness: 0.95 })
      );
      building.position.set(x, height / 2, z);
      building.castShadow = true;
      building.receiveShadow = true;
      cityLights.add(building);
      
      // Windows
      const windowGeo = new THREE.BoxGeometry(0.3, 0.3, 0.1);
      const windowMat = new THREE.MeshStandardMaterial({ color: 0xffe48d, emissive: 0xffe48d, emissiveIntensity: 0.3 });
      const windows = new THREE.InstancedMesh(windowGeo, windowMat, 100);
      const windowPositions = [];
      
      for (let j = 0; j < 100; j++) {
        const wx = (Math.random() - 0.5) * (width - 0.5);
        const wz = (Math.random() - 0.5) * (depth - 0.5);
        const wy = Math.random() * (height - 0.5);
        windowPositions.push([wx, wy, wz]);
      }
      
      const M2 = new THREE.Matrix4();
      for (let j = 0; j < windowPositions.length; j++) {
        const [wx, wy, wz] = windowPositions[j];
        M2.makeTranslation(wx, wy, wz);
        windows.setMatrixAt(j, M2);
      }
      
      windows.count = windowPositions.length;
      windows.castShadow = true;
      windows.receiveShadow = true;
      cityLights.add(windows);
      
      // Point light for this building
      const light = new THREE.PointLight(0xffe48d, 2, 200);  // Increased intensity and range
      light.position.set(x, height + 1, z);
      scene.add(light);
    }
    scene.add(cityLights);

    // --- other hills in the distance ---
    const otherHills = new THREE.Group();
    for (let i = 0; i < 20; i++) {
      const distance = Math.random() * 300 + 200;  // Much further away
      const angle = Math.random() * Math.PI * 2;
      const x = Math.cos(angle) * distance;
      const z = -Math.sin(angle) * distance;
      
      // Create a hill with a specific height
      const hillHeight = Math.random() * 15 + 5;
      const hillRadius = Math.random() * 30 + 20;
      
      const hillGeo = new THREE.SphereGeometry(hillRadius, 16, 16);
      const hillMat = new THREE.MeshStandardMaterial({ color: 0x1a3022, roughness: 1 });
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(x, hillHeight / 2, z);
      hill.scale.set(1, hillHeight / 10, 1);
      hill.castShadow = true;
      hill.receiveShadow = true;
      otherHills.add(hill);
    }
    scene.add(otherHills);

    // --- rocks ---
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.95 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 46);
    for (let i = 0; i < 46; i++) {
      let x, z;
      if (i < 14) {
        const a = Math.random() * Math.PI * 2;
        const r = 13 + Math.random() * 2.5 + 1.5;
        x = 0 + Math.cos(a) * r;
        z = 0 + Math.sin(a) * r;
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

    // --- farmhouse ---
    const farmhousePos = new THREE.Vector3(0, groundH(0, 0), 0);
    const { group, doorPos } = makeFarmhouse(scene, farmhousePos, groundH);
    this.doorPos = doorPos;
    this.interactionText = document.getElementById('interaction-text');

    // --- per-frame updates + collision ---
    const ticks = [
      t => { fMat.uniforms.uTime.value = t; },
      t => {
        const dist = gameState.player.pos.distanceTo(this.doorPos);
        const isEPressed = gameState.keys['KeyE'];
        if (dist < 4 && isEPressed && !this.lastEState) {
          this.showInteractionText("The farmhouse looks quiet. The door is locked.");
        }
        this.lastEState = isEPressed;
      }
    ];
    function collide(p) {
      // Keep player within bounds
      p.x = THREE.MathUtils.clamp(p.x, -400, 400);
      p.z = THREE.MathUtils.clamp(p.z, -400, 400);
    }

    this.scene = scene;
    this.spawn = new THREE.Vector3(0, 1.7, -8);
    this.yaw = Math.PI;
    this.groundY = (x, z) => groundH(x, z);
    this.collide = collide;
    this.ticks = ticks;
    
    return this;
  }

  showInteractionText(msg) {
    if (this.interactionText) {
      this.interactionText.textContent = msg;
      this.interactionText.classList.add('show');
      setTimeout(() => {
        this.interactionText.classList.remove('show');
      }, 3000);
    }
  }
}
