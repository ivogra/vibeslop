// Night environment: fog + background, starfield, moon disc with glow sprites,
// and the shared moonlight rig. Scenes set all of these up in `initScene()`.
import * as THREE from 'three';
import { makeGlowTexture } from './textures.js';

// The shared night-sky colour — a deep summer-night navy. Every scene passes this (or
// leaves `fogHex` at its default) so the horizon reads consistently across landscapes.
export const NIGHT_SKY = 0x0a0d18;

// Fog + background for a night scene. Returns the fog colour so shaders can reuse it.
export function setupAtmosphere(scene, fogHex = NIGHT_SKY, density = 0.016) {
  const c = new THREE.Color(fogHex);
  scene.background = c.clone();
  scene.fog = new THREE.FogExp2(c, density);
  return c;
}

// Static starfield hemisphere (fog-free point cloud).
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

// Full moon disc + additive glow sprites placed along `dir`. Returns the normalized direction.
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