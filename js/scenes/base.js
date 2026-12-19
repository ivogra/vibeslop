// Base scene class
import * as THREE from 'three';
import { PROFILES } from '../audio/music.js';
import { Sitting } from '../utils/sitting.js';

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
    // Reusable sit/stand mechanic (see utils/sitting.js): scenes register
    // seats with registerSeat(); main.js drives the rest.
    this.sitting = new Sitting(this);
    this._hintText = null;
  }

  // Method to be implemented by subclasses. Scenes are long-lived singletons:
  // SceneManager registers them once and never disposes them on scene switch.
  initScene() {
    throw new Error('initScene method must be implemented by subclass');
  }

  // Music profile for this scene. Defaults to PROFILES[this.key] — a scene only
  // overrides it when its key doesn't match the profile (or it needs tuning).
  getMusicProfile() {
    return PROFILES[this.key] || null;
  }

  // Bottom-of-screen HUD message for every scene. `msg` is a string (use "\n"
  // for line breaks) or an array of lines. Each call replaces the previous
  // message and restarts the auto-hide timer.
  showInteractionText(msg, duration = 3000) {
    const el = document.getElementById('interaction-text');
    if (!el) return;
    clearTimeout(this._interactionTimer);
    el.textContent = Array.isArray(msg) ? msg.join('\n') : String(msg);
    el.classList.add('show');
    this._interactionTimer = setTimeout(() => el.classList.remove('show'), duration);
  }

  // Plays `messages` one after another, giving each an equal share of `total`
  // milliseconds (default: 20 s). Cancels any pending sequence first.
  playInteractionSequence(messages, { total = 20000 } = {}) {
    this.stopInteraction();
    if (!messages || !messages.length) return;
    const per = Math.floor(total / messages.length);
    let elapsed = 0;
    for (const msg of messages) {
      this._seqTimers.push(setTimeout(() => this.showInteractionText(msg, per), elapsed));
      elapsed += per;
    }
  }

  // Hides the current message and cancels any running sequence.
  stopInteraction() {
    const el = document.getElementById('interaction-text');
    if (el) el.classList.remove('show');
    clearTimeout(this._interactionTimer);
    for (const t of this._seqTimers || []) clearTimeout(t);
    this._seqTimers = [];
  }

  // Optional per-visit hook: called by SceneManager.enterScene each time this
  // scene becomes active (useful for narration). Scenes are long-lived
  // singletons, so initScene() runs only once.
  onEnter() {}

  // Registers a seat the player can sit on with E (see Sitting.addSeat() in
  // utils/sitting.js for the seat fields: { x, z, seatY?, eye?, yaw?, radius? }).
  // Any scene can offer seating this way — no per-frame code required.
  registerSeat(seat) {
    return this.sitting.addSeat(seat);
  }

  // Shows/hides the "E" chip below the crosshair in #interact-hint. Pass a
  // string to show it as the keycap's action text, or null to hide. Cheap to
  // call every frame — repeated identical state changes no-op. The current
  // text is tracked in _hintText so the sitting mechanic can save and restore
  // whatever hint a scene had set before taking over the chip.
  setInteractHint(text) {
    const el = document.getElementById('interact-hint');
    if (!el) return;
    if (text) {
      const txt = document.getElementById('interact-hint-text');
      if (txt && txt.textContent !== text) txt.textContent = text;
      if (!el.classList.contains('show')) el.classList.add('show');
      this._hintText = text;
    } else {
      if (el.classList.contains('show')) el.classList.remove('show');
      this._hintText = null;
    }
  }
}
