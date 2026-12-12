// Game core module
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// Game state
export const gameState = {
  renderer: null,
  camera: null,
  scene: null,
  controls: null,
  clock: new THREE.Clock(),
  currentScene: null,
  player: {
    pos: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    vy: 0,
    grounded: true,
    height: 1.7,
    speed: 5.2,
    runMult: 1.65
  },
  keys: {},
  inMenu: true,
  overlay: null,
  banner: null,
  bannerTitle: null,
  bannerSub: null,
  crosshair: null,
  fade: null
};

// Initialize renderer
export function initRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  document.getElementById('app').appendChild(renderer.domElement);
  return renderer;
}

// Initialize camera
export function initCamera() {
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 2000);
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    gameState.renderer.setSize(innerWidth, innerHeight);
  });
  return camera;
}

// Initialize controls
export function initControls(camera, domElement) {
  const controls = new PointerLockControls(camera, domElement);
  return controls;
}

// Initialize game elements
export function initGameElements() {
  gameState.overlay = document.getElementById('overlay');
  gameState.banner = document.getElementById('banner');
  gameState.bannerTitle = gameState.banner.querySelector('h1');
  gameState.bannerSub = gameState.banner.querySelector('p');
  gameState.crosshair = document.getElementById('crosshair');
  gameState.fade = document.getElementById('fade');
  
  // Set up event listeners
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    gameState.keys[e.code] = true;
  });
  
  addEventListener('keyup', (e) => {
    gameState.keys[e.code] = false;
  });
  
  // Set up mouse movement for camera rotation (this was the original approach)
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== gameState.renderer.domElement) return;
    
    // Update player yaw and pitch based on mouse movement
    gameState.player.yaw -= e.movementX * 0.0021;
    gameState.player.pitch = Math.max(-1.45, Math.min(1.45, gameState.player.pitch - e.movementY * 0.0021));
  });
  
  // Set up pointer lock controls
  gameState.renderer.domElement.addEventListener('click', () => {
    if (!gameState.inMenu && document.pointerLockElement !== gameState.renderer.domElement) {
      const pl = gameState.renderer.domElement.requestPointerLock();
      if (pl && pl.catch) pl.catch(() => {});
    }
  });
  
  // ESC releases pointer lock
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === gameState.renderer.domElement) return;
    gameState.inMenu = true;
    gameState.scene = gameState.menuScene;
    gameState.crosshair.style.display = 'none';
    for (const k in gameState.keys) gameState.keys[k] = false;
    gameState.overlay.style.visibility = 'visible';
    gameState.overlay.style.pointerEvents = 'auto';
  });
}