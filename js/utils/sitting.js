// Reusable sit/stand mechanic. Scenes register seats (benches, ledges, ...)
// with BaseScene.registerSeat(); pressing E near a seat sits the player down,
// and pressing E again (or any movement/jump input) stands them back up.
//
// The controller is owned by the player controller, not the scenes: main.js
// routes every E keypress through the current scene's `sitting` before
// forwarding it to onPress(), and calls update() once per frame after physics.
// Scenes therefore need no per-frame wiring — only their registerSeat() calls.
import { gameState } from '../core.js';
import { smooth } from './mathx.js';

// Seat defaults: a bench-like surface 0.5 m high, camera 0.65 m above it
// (≈1.15 m — a natural seated eye height), reachable from 1.6 m away.
const DEFAULTS = { seatY: 0.5, eye: 0.65, radius: 1.6 };
const SIT_DURATION = 0.45;      // seconds for the sit-down glide
const STAND_DURATION = 0.35;    // seconds for the stand-up rise
const HINT_SIT = 'sit';
const HINT_STAND = 'stand up';

export class Sitting {
  constructor(scene) {
    this.scene = scene;         // the BaseScene we serve (hint-chip access)
    this.seats = [];
    this.active = null;         // seat the player currently occupies
    this._anim = null;          // sit-down animation state
    this._rise = null;          // stand-up animation state
    this._hintNear = null;      // seat currently driving the "sit" proximity hint
    this._hintOwned = false;    // whether the hint chip currently shows our text
    this._sceneHint = null;     // the scene's own hint text, saved while we own the chip
  }

  // Registers a seat: { x, z, seatY?, eye?, yaw?, radius? }.
  //   seatY  — height of the seat surface above the ground
  //   eye    — camera height above the seat surface while seated
  //   yaw    — direction the seated player faces (player-yaw convention);
  //            optional — when absent the player keeps their current facing
  //   radius — E-key interaction range around (x, z)
  addSeat(cfg) {
    const seat = { ...DEFAULTS, ...cfg };
    this.seats.push(seat);
    return seat;
  }

  // Nearest seat within its interaction radius, or null.
  nearest(pos) {
    let best = null, bestD = Infinity;
    for (const s of this.seats) {
      const d = Math.hypot(pos.x - s.x, pos.z - s.z);
      if (d < s.radius && d < bestD) { best = s; bestD = d; }
    }
    return best;
  }

  // E-key handler: sit on a nearby seat, or stand up from the current one.
  // Returns true when the press was consumed (the scene's own E handling
  // doesn't fire in that case).
  press(pos) {
    if (this.active) { this.stand(); return true; }
    const s = this.nearest(pos);
    if (!s) return false;
    this.active = s;
    this._rise = null;                        // a new sit supersedes any rise
    this._anim = {
      t: 0,
      fromX: pos.x, fromY: pos.y, fromZ: pos.z,
      fromYaw: gameState.player.yaw
    };
    gameState.player.vy = 0;
    this._claimHint();
    this.scene.setInteractHint(HINT_STAND);
    return true;
  }

  // Stands up with a smooth rise from the seated eye height back to standing
  // height. The rise is played by update() after physics (the ground snap
  // would otherwise pop the camera up in one frame); x/z stay free, so the
  // player can even walk while rising.
  stand() {
    if (!this.active) return;
    this.active = null;
    this._anim = null;
    this._hintNear = null;               // let update() re-arm the proximity hint
    const p = gameState.player.pos;
    this._rise = {
      t: 0,
      fromY: p.y,
      toY: this.scene.groundY(p.x, p.z) + gameState.player.height
    };
    gameState.player.vy = 0;
    this._releaseHint();
  }

  // Per-frame (called by main.js after physics): hold the player on the seat,
  // play the sit-down glide, and stand them up if they try to move or jump.
  // The stand-up rise is played here too. When neither runs, keeps the "sit"
  // proximity hint in sync.
  update(dt, moving) {
    const p = gameState.player.pos;
    const s = this.active;
    if (s) {
      if (moving || gameState.keys['Space']) { this.stand(); return; }
      const a = this._anim;
      if (a && a.t < 1) {
        a.t = Math.min(1, a.t + dt / SIT_DURATION);
        const k = smooth(a.t, 0, 1);
        p.x = a.fromX + (s.x - a.fromX) * k;
        p.y = a.fromY + (s.seatY + s.eye - a.fromY) * k;
        p.z = a.fromZ + (s.z - a.fromZ) * k;
        if (s.yaw != null && gameState.camera) {
          const dy = Math.atan2(Math.sin(s.yaw - a.fromYaw), Math.cos(s.yaw - a.fromYaw));
          gameState.camera.rotation.y = a.fromYaw + dy * k;
        }
      } else {
        p.set(s.x, s.seatY + s.eye, s.z);
      }
      gameState.player.vy = 0;
      gameState.player.grounded = true;
      return;
    }
    if (this._rise) {
      const r = this._rise;
      r.t = Math.min(1, r.t + dt / STAND_DURATION);
      const k = smooth(r.t, 0, 1);
      p.y = r.fromY + (r.toY - r.fromY) * k;
      gameState.player.vy = 0;
      if (r.t >= 1) this._rise = null;
      return;
    }
    const near = this.seats.length ? this.nearest(p) : null;
    if (near && near !== this._hintNear) {
      this._hintNear = near;
      this._claimHint();
      this.scene.setInteractHint(HINT_SIT);
    } else if (!near && this._hintNear) {
      this._hintNear = null;
      this._releaseHint();
    }
  }

  // Clears all state without touching the player or the hint chip — called by
  // SceneManager when entering/leaving a scene, so a mid-seat switch can't
  // strand the player (the chip is hidden by enterScene anyway).
  reset() {
    this.active = null;
    this._anim = null;
    this._rise = null;
    this._hintNear = null;
    this._hintOwned = false;
    this._sceneHint = null;
  }

  // Take over the hint chip, remembering whatever the scene had there.
  _claimHint() {
    if (!this._hintOwned) {
      this._sceneHint = this.scene._hintText ?? null;
      this._hintOwned = true;
    }
  }

  // Give the hint chip back to the scene.
  _releaseHint() {
    if (!this._hintOwned) return;
    this._hintOwned = false;
    this.scene.setInteractHint(this._sceneHint);
    this._sceneHint = null;
  }
}