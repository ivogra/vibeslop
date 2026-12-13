// Main game module - simplified version that avoids the makeGlowTexture issue
import * as THREE from 'three';
import { initRenderer, initCamera, initControls, initGameElements, gameState } from './core.js';
import { ForestScene } from './forest.js';
import { TownScene } from './town.js';
import { HillsScene } from './hills.js';

// Scene manager
export class SceneManager {
  constructor() {
    this.scenes = new Map();
    this.currentScene = null;
    this.menuScene = null;
  }

  init() {
    // Initialize core systems
    const container = document.getElementById('app');
    const width = window.innerWidth;
    const height = window.innerHeight;
    gameState.renderer = initRenderer(container, width, height);
    gameState.camera = initCamera(width, height);
    gameState.controls = initControls(gameState.camera, gameState.renderer.domElement);
    initGameElements(document);
    
    // Create scenes
    const forestScene = new ForestScene().initScene();
    const townScene = new TownScene().initScene();
    const hillsScene = new HillsScene().initScene();
    
    this.scenes.set('forest', forestScene);
    this.scenes.set('town', townScene);
    this.scenes.set('hills', hillsScene);
    
    // Set up menu scene - we'll use a simpler approach
    this.menuScene = this.buildMenu();
    gameState.menuScene = this.menuScene;
    
    // Initialize the game
    this.setupEventListeners();
    
    // Start the animation loop
    this.animate();
  }

  setupEventListeners() {
    // Scene selection buttons
    document.getElementById('btn-forest').addEventListener('click', () => this.enterScene('forest'));
    document.getElementById('btn-city').addEventListener('click', () => this.enterScene('town'));
    document.getElementById('btn-hills').addEventListener('click', () => this.enterScene('hills'));
    
    // Keyboard controls
    addEventListener('keydown', (e) => {
      if (e.code === 'Digit1' || e.code === 'Numpad1') {
        if (this.currentScene && this.currentScene.key !== 'forest') {
          this.enterScene('forest');
        }
      } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
        if (this.currentScene && this.currentScene.key !== 'town') {
          this.enterScene('town');
        }
      } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
        if (this.currentScene && this.currentScene.key !== 'hills') {
          this.enterScene('hills');
        }
      }
    });
  }

  enterScene(key) {
    const scene = this.scenes.get(key);
    if (!scene) return;
    
    if (this.currentScene && typeof this.currentScene.dispose === 'function') {
      this.currentScene.dispose();
    }

    this.currentScene = scene;
    gameState.scene = scene.scene;
    gameState.inMenu = false;
    
    gameState.overlay.style.visibility = 'hidden';
    gameState.overlay.style.pointerEvents = 'none';
    
    // Lock pointer
    const pl = gameState.renderer.domElement.requestPointerLock();
    if (pl && pl.catch) pl.catch(() => {});
    
    // Reset player position
    gameState.player.pos.copy(scene.spawn);
    gameState.player.yaw = scene.yaw;
    gameState.player.pitch = 0;
    gameState.player.vy = 0;
    gameState.player.grounded = true;
    
    gameState.camera.rotation.order = 'YXZ';
    gameState.camera.position.copy(gameState.player.pos);
    
    gameState.crosshair.style.display = 'block';
    
    // Update banner
    gameState.bannerTitle.textContent = scene.name;
    gameState.bannerSub.textContent = scene.sub;
    gameState.banner.classList.add('show');
    setTimeout(() => gameState.banner.classList.remove('show'), 3400);
  }

  buildMenu() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04060c);
    scene.fog = new THREE.FogExp2(0x04060c, 0.05);
    scene.add(new THREE.HemisphereLight(0x33415e, 0x0a0d14, 0.7));
    const dl = new THREE.DirectionalLight(0xcfe0ff, 0.8);
    dl.position.set(-30, 60, 20);
    scene.add(dl);
    
    // Sky function (inline version from original)
    const makeSky = (scene) => {
      const N = 1600;
      const pos = new Float32Array(N * 3);
      const col = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(Math.random() * 0.94 + 0.06);
        const r = 900;
        pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
        pos[i * 3 + 1] = r * Math.cos(ph) + 40;
        pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
        const b = Math.random() * 0.55 + 0.45;
        const warm = Math.random() < 0.12;
        col[i * 3] = b * (warm ? 1 : 0.82);
        col[i * 3 + 1] = b * 0.92;
        col[i * 3 + 2] = b * (warm ? 0.72 : 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, fog: false })));
    };
    
    makeSky(scene);
    
    // Moon function (inline version from original)
    const makeMoon = (scene, dir) => {
      const d = dir.clone().normalize();
      const moon = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 32), new THREE.MeshBasicMaterial({ color: 0xf4f1e4, fog: false }));
      moon.position.copy(d).multiplyScalar(650);
      scene.add(moon);
      // Inline version of makeGlowTexture to avoid scope issues
      const makeGlowTexture = (color = '255,255,255') => {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        g.addColorStop(0, `rgba(${color},1)`);
        g.addColorStop(0.3, `rgba(${color},0.45)`);
        g.addColorStop(0.65, `rgba(${color},0.1)`);
        g.addColorStop(1, `rgba(${color},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      };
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
    };
    
    makeMoon(scene, new THREE.Vector3(-0.25, 0.42, 0.87).normalize());
    
    // Stone circle floor
    const disc = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.95 }));
    disc.rotation.x = -Math.PI / 2;
    scene.add(disc);
    
    const ring = new THREE.Mesh(new THREE.TorusGeometry(13.2, 0.28, 10, 72), new THREE.MeshStandardMaterial({ color: 0x2a3446, roughness: 0.8 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.15;
    scene.add(ring);
    
    // Pillars
    const pillarGeo = new THREE.CylinderGeometry(0.9, 1.15, 7.5, 10);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const p = new THREE.Mesh(pillarGeo, new THREE.MeshStandardMaterial({ color: 0x232c3d, roughness: 0.9 }));
      p.position.set(Math.cos(a) * 13.2, 3.75, Math.sin(a) * 13.2);
      p.castShadow = true;
      scene.add(p);
    }
    
    // Portals - simplified version
    const makeGlowTexture = (color = '255,255,255') => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, `rgba(${color},1)`);
      g.addColorStop(0.3, `rgba(${color},0.45)`);
      g.addColorStop(0.65, `rgba(${color},0.1)`);
      g.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    
    const portal = (x, z, ry, color, label) => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.34, 12, 48), new THREE.MeshStandardMaterial({ color: 0x2c3548, roughness: 0.7 }));
      g.add(frame);
      
      const inner = new THREE.Mesh(new THREE.CircleGeometry(2.5, 48), new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } },
        vertexShader: `
          varying vec2 vUv;
          void main(){
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main(){
            vec2 p = vUv - 0.5;
            float r = length(p) * 2.0;
            float a = sin(r * 9.0 - uTime * 2.2) * 0.5 + 0.5;
            vec3 col = uColor * (0.35 + 0.65 * a) + uColor * a * 0.8;
            float fade = 1.0 - smoothstep(0.82, 1.0, r);
            gl_FragColor = vec4(col, fade);
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false
      }));
      g.add(inner);
      
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(), color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.set(9, 9, 1);
      g.add(glow);
      
      // Sign
      const cv = document.createElement('canvas');
      cv.width = 512;
      cv.height = 128;
      const ctx = cv.getContext('2d');
      ctx.font = '600 64px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(230,238,255,0.95)';
      ctx.shadowColor = color;
      ctx.shadowBlur = 24;
      ctx.fillText(label, 256, 78);
      
      const txt = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, toneMapped: false }));
      txt.position.y = 3.9;
      g.add(txt);
      
      g.position.set(x, 3.2, z);
      g.rotation.y = ry;
      scene.add(g);
      return { group: g, inner };
    };
    
    const p1 = portal(-8, -4, 0.5, 0x7fd4ff, 'THE OLD FOREST');
    const p2 = portal(8, -4, -0.5, 0xffc97a, 'THE QUIET TOWN');
    
    scene.userData.ticks = [t => {
      p1.inner.material.uniforms.uTime.value = t;
      p2.inner.material.uniforms.uTime.value = t;
    }];
    
    return scene;
  }

  updateGame(dt, t) {
    if (this.currentScene) {
      // Sync player rotation with camera
      gameState.player.yaw = gameState.camera.rotation.y;
      gameState.player.pitch = gameState.camera.rotation.x;

      // movement input (camera-relative)
      let ix = 0, iz = 0;
      if (gameState.keys['KeyW'] || gameState.keys['ArrowUp']) iz += 1;
      if (gameState.keys['KeyS'] || gameState.keys['ArrowDown']) iz -= 1;
      if (gameState.keys['KeyD'] || gameState.keys['ArrowRight']) ix += 1;
      if (gameState.keys['KeyA'] || gameState.keys['ArrowLeft']) ix -= 1;
      
      const moving = (ix !== 0 || iz !== 0);
      const spd = gameState.player.speed * ((gameState.keys['ShiftLeft'] || gameState.keys['ShiftRight']) ? gameState.player.runMult : 1);
      
      if (moving) {
        const l = Math.hypot(ix, iz);
        ix /= l;
        iz /= l;
        const sy = Math.sin(gameState.player.yaw);
        const cy = Math.cos(gameState.player.yaw);
        // forward = (-sy, -cy) in xz ; right = (cy, -sy)
        gameState.player.pos.x += ((-sy) * iz + cy * ix) * spd * dt;
        gameState.player.pos.z += ((-cy) * iz - sy * ix) * spd * dt;
      }
      
      this.currentScene.collide(gameState.player.pos);
      
      // vertical
      const gy = this.currentScene.groundY(gameState.player.pos.x, gameState.player.pos.z) + gameState.player.height;
      if (gameState.keys['Space'] && gameState.player.grounded) {
        gameState.player.vy = 4.6;
        gameState.player.grounded = false;
      }
      
      gameState.player.vy -= 13 * dt;
      gameState.player.pos.y += gameState.player.vy * dt;
      
      if (gameState.player.pos.y <= gy) {
        gameState.player.pos.y = gy;
        gameState.player.vy = 0;
        gameState.player.grounded = true;
      }
      
      // head bob
      let bobT = 0;
      if (moving && gameState.player.grounded) bobT += dt * spd * 1.9;
      else bobT += dt * 0.6;
      
      const bobY = Math.sin(bobT * 2) * 0.035 * (moving ? 1 : 0.2);
      const bobX = Math.cos(bobT) * 0.02 * (moving ? 1 : 0.2);
      
      gameState.camera.position.set(gameState.player.pos.x + bobX, gameState.player.pos.y + bobY, gameState.player.pos.z);
      // Camera rotation is handled by mouse look - do not override it here
      // gameState.camera.rotation.set(gameState.player.pitch, gameState.player.yaw, 0);
      
      // scene ticks
      for (const fn of this.currentScene.ticks) fn(t);
    }
  }

  animate() {
    const clock = new THREE.Clock();
    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      
      if (gameState.inMenu) {
        for (const fn of this.menuScene.userData.ticks) fn(t);
        const a = t * 0.06;
        gameState.camera.position.set(Math.sin(a) * 10.5, 3.4 + Math.sin(t * 0.13) * 0.25, Math.cos(a) * 10.5);
        gameState.camera.lookAt(0, 2.4, 0);
        gameState.renderer.render(this.menuScene, gameState.camera);
      } else {
        this.updateGame(dt, t);
        gameState.renderer.render(gameState.scene, gameState.camera);
      }
      
      requestAnimationFrame(animate);
    };
    
    animate();
  }
}

// Initialize the game
const sceneManager = new SceneManager();
sceneManager.init();