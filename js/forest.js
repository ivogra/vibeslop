// Forest scene implementation
import * as THREE from 'three';
import { BaseScene } from './scene.js';
import { makeMoon, makeSky, setupMoonlight, makePines, makeFireflies } from './utils.js';
import { PROFILES } from './music.js';

export class ForestScene extends BaseScene {
  constructor() {
    super('forest', 'THE OLD FOREST', 'a moonlit clearing · a still lake · ten thousand fireflies');
  }

  initScene() {
    const scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x07100e);
    scene.background = fogColor.clone();
    scene.fog = new THREE.FogExp2(fogColor, 0.016);

    const moonDir = setupMoonlight(scene);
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
    makePines(scene, treePos, groundH);

    // --- rocks + bushes ---
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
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
    const fMat = makeFireflies(scene, { count: 140, fill: (i, pos, phases, speeds) => {
      pos[i * 3] = Math.random() * 52 - 26;
      pos[i * 3 + 1] = Math.random() * 3.1 + 0.4;
      pos[i * 3 + 2] = Math.random() * 116 - 58;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = Math.random() * 0.6 + 0.3;
      return true;
    } });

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

  getMusicProfile() {
    return PROFILES.forest;
  }
}