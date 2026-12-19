// Hills scene implementation
import * as THREE from 'three';
import { BaseScene } from './base.js';
import { gameState } from '../core.js';
import { makeMoon, makeSky, setupMoonlight, setupAtmosphere, NIGHT_SKY } from '../world/environment.js';
import { makePines, makeMeadowFireflies, makeTerrain, makeRocks } from '../world/worldgen.js';
import { boxCollide } from '../utils/collide.js';
import { smooth } from '../utils/mathx.js';

// The hill is a cone of PEAK_H metres; its radius is HILL_R and the terrain undulation
// fades to zero over the outer SKIRT_FADE metres, so the hill blends seamlessly into
// the flat plain instead of ending in a cliff ring at the radius boundary.
const HILL_R = 100;
const SKIRT_FADE = 25;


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
  }

  initScene() {
    const scene = new THREE.Scene();
    setupAtmosphere(scene, NIGHT_SKY, 0.016);

    const moonDir = setupMoonlight(scene);
    makeSky(scene);
    makeMoon(scene, moonDir);

    // --- terrain ---
    function groundH(wx, wz) {
      // Central steep hill with very pronounced elevation
      const distFromHill = Math.hypot(wx, wz);
      
      // Steep hill with sharp gradient
      let h = 0;
      if (distFromHill < HILL_R) {
        const steepness = 0.3;
        const height = Math.max(0, 30 - distFromHill * steepness);
        h += height;
        
        // Undulation fades out over the outer SKIRT_FADE metres (zero slope at the
        // boundary), so the terrain meets the plain without a discontinuity.
        const fade = smooth(HILL_R - distFromHill, 0, SKIRT_FADE);
        h += (Math.sin(wx * 0.08) * Math.cos(wz * 0.08) * 5 + Math.sin(distFromHill * 0.05) * 3) * fade;
      }
      
      // Make the ground not disappear at the base
      h = Math.max(0, h);
      
      return h;
    }
    makeTerrain(scene, groundH, { width: 800, depth: 800, segmentsW: 200, segmentsD: 200 });

    // --- trees at top of hill only ---
    const treePos = [];
    // Generate trees only at the top of the hill (where height is highest). The
    // qualifying region is sparse (~4% of samples), so the guard allows many tries
    // to fill the 80-tree cap.
    for (let i = 0; i < 4000 && treePos.length < 80; i++) {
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
    
    makePines(scene, treePos, groundH);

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
    makeRocks(scene, groundH, { ring: { cx: 0, cz: 0, r: 13 } });

    // --- fireflies (shader points) ---
    const fMat = makeMeadowFireflies(scene);

    // --- farmhouse ---
    const farmhousePos = new THREE.Vector3(0, groundH(0, 0), 0);
    const { group, doorPos } = makeFarmhouse(scene, farmhousePos, groundH);
    this.doorPos = doorPos;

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
        // E chip only while standing at the locked farmhouse door
        const nearDoor = dist < 4;
        if (nearDoor !== this.doorNear) {
          this.doorNear = nearDoor;
          this.setInteractHint(nearDoor ? 'check the door' : null);
        }
      }
    ];
    function collide(p) {
      // Keep player within bounds
      p.x = THREE.MathUtils.clamp(p.x, -400, 400);
      p.z = THREE.MathUtils.clamp(p.z, -400, 400);

      // Farmhouse collision
      const h = 2.5; // half size
      boxCollide(p, { minX: -h, maxX: h, minZ: -h, maxZ: h });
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
