// Base scene class
import * as THREE from 'three';

export class BaseScene {
  constructor(key, name, sub) {
    this.key = key;
    this.name = name;
    this.sub = sub;
    this.scene = new THREE.Scene();
    this.ticks = [];
    this.spawn = new THREE.Vector3();
    this.yaw = 0;
    this.groundY = () => 0;
    this.collide = () => {};
  }

  // Method to be implemented by subclasses. Scenes are long-lived singletons:
  // SceneManager registers them once and never disposes them on scene switch.
  initScene() {
    throw new Error('initScene method must be implemented by subclass');
  }

  // Method to return music profile
  getMusicProfile() {
    return null;
  }
}
