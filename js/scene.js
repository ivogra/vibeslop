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

  // Method to be implemented by subclasses
  initScene() {
    throw new Error('initScene method must be implemented by subclass');
  }

  // Method to be implemented by subclasses
  update(dt, t) {
    // Default implementation - can be overridden
    for (const fn of this.ticks) fn(t);
  }

  // Method to be implemented by subclasses
  render() {
    // Default implementation - can be overridden
  }
}