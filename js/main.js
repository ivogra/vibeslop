// Main game module
import * as THREE from 'three';
import { initRenderer, initCamera, initControls, initGameElements, gameState } from './core.js';
import { ForestScene } from './scenes/forest.js';
import { TownScene } from './scenes/town.js';
import { HillsScene } from './scenes/hills.js';
import { HillPathScene } from './scenes/hillpath.js';
import { GraveyardScene } from './scenes/graveyard.js';
import { CastleScene } from './scenes/castle.js';
import { makeMoon, makeSky } from './world/environment.js';
import { makeGlowTexture } from './world/textures.js';
import { musicEngine } from './audio/music.js';

function hideInteractHint() {
  document.getElementById('interact-hint')?.classList.remove('show');
}

// Scene manager
export class SceneManager {
  constructor() {
    this.scenes = new Map();
    this.currentScene = null;
    this.menuScene = null;
    this.isStarted = false;
    this.switchTimer = 0;
    this.autoSwitchInterval = 30;
  }

  init() {
    // Initialize core systems
    const container = document.getElementById('app');
    const width = window.innerWidth;
    const height = window.innerHeight;
    gameState.renderer = initRenderer(container, width, height);
    gameState.camera = initCamera(width, height);
    gameState.controls = initControls(gameState.camera, gameState.renderer.domElement);
    initGameElements(document, () => {
      musicEngine.stop();
      this.showMenuUI();
    });
    
    // Create scenes
    const forestScene = new ForestScene().initScene();
    const townScene = new TownScene().initScene();
    const hillsScene = new HillsScene().initScene();
    const hillpathScene = new HillPathScene().initScene();
    const graveyardScene = new GraveyardScene().initScene();
    const castleScene = new CastleScene().initScene();

    this.scenes.set('forest', forestScene);
    this.scenes.set('town', townScene);
    this.scenes.set('hills', hillsScene);
    this.scenes.set('hillpath', hillpathScene);
    this.scenes.set('graveyard', graveyardScene);
    this.scenes.set('castle', castleScene);
    
    // Set up menu scene - we'll use a simpler approach
    this.menuScene = this.buildMenu();
    gameState.menuScene = this.menuScene;
    
    // Initialize the game
    this.setupEventListeners();
    
    // Start the animation loop
    this.animate();

    document.getElementById('start-btn').addEventListener('click', () => this.start());
  }

  start() {
    this.isStarted = true;
    document.getElementById('start-btn').style.display = 'none';
    this.enterRandomScene();
  }

  showMenuUI() {
    const scenes = document.querySelector('.scenes');
    const controls = document.getElementById('controls-note');
    const hint = document.getElementById('hint');
    if (scenes) scenes.style.display = 'flex';
    if (controls) controls.style.display = 'block';
    if (hint) hint.style.display = 'none';
    hideInteractHint();
  }

  hideMenuUI() {
    const scenes = document.querySelector('.scenes');
    const controls = document.getElementById('controls-note');
    if (scenes) scenes.style.display = 'none';
    if (controls) controls.style.display = 'none';
  }

  enterRandomScene() {
    const keys = Array.from(this.scenes.keys());
    let key;
    do {
      key = keys[Math.floor(Math.random() * keys.length)];
    } while (this.currentScene && this.currentScene.key === key);
    this.enterScene(key);
  }

  setupEventListeners() {
    // Scene selection buttons
    document.getElementById('btn-forest').addEventListener('click', () => this.enterScene('forest'));
    document.getElementById('btn-city').addEventListener('click', () => this.enterScene('town'));
    document.getElementById('btn-hills').addEventListener('click', () => this.enterScene('hills'));
    document.getElementById('btn-hillpath').addEventListener('click', () => this.enterScene('hillpath'));
    document.getElementById('btn-graveyard').addEventListener('click', () => this.enterScene('graveyard'));
    document.getElementById('btn-castle').addEventListener('click', () => this.enterScene('castle'));
    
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
      } else if (e.code === 'Digit4' || e.code === 'Numpad4') {
        if (this.currentScene && this.currentScene.key !== 'hillpath') {
          this.enterScene('hillpath');
        }
      } else if (e.code === 'Digit5' || e.code === 'Numpad5') {
        if (this.currentScene && this.currentScene.key !== 'graveyard') {
          this.enterScene('graveyard');
        }
      } else if (e.code === 'Digit6' || e.code === 'Numpad6') {
        if (this.currentScene && this.currentScene.key !== 'castle') {
          this.enterScene('castle');
        }
      }
    });

    // Scene-specific key interactions: every non-repeat keypress is forwarded to the
    // active scene's optional onPress(code) hook while in play. The sitting
    // mechanic claims E first (sit on a nearby seat / stand up from one); the
    // scene only sees E when sitting didn't consume it.
    addEventListener('keydown', (e) => {
      if (!e.repeat && this.isStarted && !gameState.inMenu && this.currentScene) {
        if (e.code === 'KeyE' && this.currentScene.sitting?.press(gameState.player.pos)) return;
        this.currentScene.onPress?.(e.code);
      }
    });
  }

  enterScene(key) {
    const scene = this.scenes.get(key);
    if (!scene) return;

    // Scenes are long-lived singletons registered once in init() — they are never
    // disposed on switch, since the same objects are reused by the auto-switcher.
    // Clear any lingering interaction message from the previous scene.
    const prev = this.currentScene;
    if (prev && prev !== scene) prev.stopInteraction?.();
    // A mid-seat scene switch must not strand the player: clear the sit state
    // on the outgoing scene. The incoming scene is reset below too — the player
    // can re-enter the same scene through the menu while still "seated".
    prev?.sitting?.reset();

    // A fresh visit starts without a hint chip; the new scene may re-arm it in onEnter().
    hideInteractHint();

    this.currentScene = scene;
    scene.setInteractHint(null);
    scene.sitting?.reset();
    gameState.scene = scene.scene;
    gameState.inMenu = false;
    this.switchTimer = 0;
    
    gameState.overlay.style.visibility = 'hidden';
    gameState.overlay.style.pointerEvents = 'none';
    this.hideMenuUI();

    // Optional per-visit hook (e.g. scene narration); no-op by default
    scene.onEnter?.();

    const hint = document.getElementById('hint');
    if (hint) {
      hint.style.display = 'block';
      clearTimeout(this._hintTimer);
      this._hintTimer = setTimeout(() => { hint.style.display = 'none'; }, 8000);
    }
    
    // Lock pointer
    const pl = gameState.renderer.domElement.requestPointerLock();
    if (pl && pl.catch) pl.catch(() => {});
    
    // Reset player position
    gameState.player.pos.copy(scene.spawn);
    gameState.player.yaw = scene.yaw;
    gameState.player.pitch = 0;
    gameState.player.vy = 0;
    gameState.player.grounded = true;
    
    // Start music
    musicEngine.start();
    const profile = scene.getMusicProfile();
    if (profile) {
      musicEngine.transitionTo(profile);
    }

    gameState.camera.rotation.order = 'YXZ';
    // Apply the scene's authored spawn facing to the camera. PointerLockControls owns
    // camera.rotation (it re-reads camera.quaternion on every mousemove), and the tick
    // derives player.yaw from the camera — so without this, scene.yaw never reaches the
    // player and every scene spawns facing wherever the camera happened to point.
    gameState.camera.rotation.set(0, scene.yaw, 0);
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
    if (this.isStarted && !gameState.inMenu && this.currentScene) {
      this.switchTimer += dt;
      if (this.switchTimer >= this.autoSwitchInterval) {
        this.enterRandomScene();
      }
    }

    if (this.currentScene) {
      gameState.player.yaw = gameState.camera.rotation.y;
      gameState.player.pitch = gameState.camera.rotation.x;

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
        gameState.player.pos.x += ((-sy) * iz + cy * ix) * spd * dt;
        gameState.player.pos.z += ((-cy) * iz - sy * ix) * spd * dt;
      }
      
      this.currentScene.collide(gameState.player.pos);
      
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

      // Sitting: lock the player to the seat (or stand up if they try to move
      // or jump). Runs after physics so the seated eye height wins over the
      // ground snap; also keeps the "sit" proximity hint in sync.
      this.currentScene.sitting?.update(dt, moving);

      let bobT = 0;
      if (moving && gameState.player.grounded) bobT += dt * spd * 1.9;
      else bobT += dt * 0.6;
      
      const bobY = Math.sin(bobT * 2) * 0.035 * (moving ? 1 : 0.2);
      const bobX = Math.cos(bobT) * 0.02 * (moving ? 1 : 0.2);
      
      gameState.camera.position.set(gameState.player.pos.x + bobX, gameState.player.pos.y + bobY, gameState.player.pos.z);
      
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

const sceneManager = new SceneManager();
sceneManager.init();
