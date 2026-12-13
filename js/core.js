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
  isStarted: false,
  overlay: null,
  banner: null,
  bannerTitle: null,
  bannerSub: null,
  crosshair: null,
  fade: null,
  menuScene: null
};

// Initialize renderer
export function initRenderer(container, width, height) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);
  return renderer;
}

// Initialize camera
export function initCamera(width, height) {
  const camera = new THREE.PerspectiveCamera(70, width / height, 0.1, 2000);
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    if (gameState.renderer) {
      gameState.renderer.setSize(window.innerWidth, window.innerHeight);
    }
  });
  return camera;
}

// Initialize controls
export function initControls(camera, domElement) {
  const controls = new PointerLockControls(camera, domElement);
  return controls;
}

// Initialize game elements
export function initGameElements(document, onMenuEnter) {
  gameState.overlay = document.getElementById('overlay');
  gameState.banner = document.getElementById('banner');
  gameState.bannerTitle = gameState.banner.querySelector('h1');
  gameState.bannerSub = gameState.banner.querySelector('p');
  gameState.crosshair = document.getElementById('crosshair');
  gameState.fade = document.getElementById('fade');
  
  // Set up event listeners
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    gameState.keys[e.code] = true;
  });
  
  window.addEventListener('keyup', (e) => {
    gameState.keys[e.code] = false;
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
    
    if (document.visibilityState === 'visible' && !gameState.inMenu) {
      gameState.inMenu = true;
      gameState.scene = gameState.menuScene;
      gameState.crosshair.style.display = 'none';
      for (const k in gameState.keys) gameState.keys[k] = false;
      gameState.overlay.style.visibility = 'visible';
      gameState.overlay.style.pointerEvents = 'auto';
      if (onMenuEnter) onMenuEnter();
    }
  });
}
