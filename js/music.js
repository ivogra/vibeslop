// Music Engine module
import { gameState } from './core.js';

export const PROFILES = {
  hills: {
    name: 'Hills',
    bpm: 72,
    // 16 steps pattern
    pattern: [
      // 0: Pad Chord (A minor) + Bass
      [{ inst: 'pad', midi: 45, vel: 0.15, dur: 4 }, { inst: 'pad', midi: 57, vel: 0.15, dur: 4 }, { inst: 'pad', midi: 60, vel: 0.15, dur: 4 }, { inst: 'bass', midi: 45, vel: 0.3, dur: 0.8 }],
      // 1:
      [{ inst: 'bass', midi: 45, vel: 0.2, dur: 0.4 }],
      // 2:
      [{ inst: 'bell', midi: 69, vel: 0.1, dur: 1.5 }],
      // 3:
      [{ inst: 'bass', midi: 45, vel: 0.2, dur: 0.4 }],
      // 4: Pad Chord (F major) + Bass
      [{ inst: 'pad', midi: 41, vel: 0.15, dur: 4 }, { inst: 'pad', midi: 53, vel: 0.15, dur: 4 }, { inst: 'pad', midi: 57, vel: 0.15, dur: 4 }, { inst: 'bass', midi: 41, vel: 0.3, dur: 0.8 }],
      // 5:
      [{ inst: 'bass', midi: 41, vel: 0.2, dur: 0.4 }],
      // 6:
      [{ inst: 'bell', midi: 72, vel: 0.1, dur: 1.5 }],
      // 7:
      [{ inst: 'bass', midi: 41, vel: 0.2, dur: 0.4 }],
      // 8: Pad Chord (C major) + Bass
      [{ inst: 'pad', midi: 48, vel: 0.15, dur: 4 }, { inst: 'pad', midi: 60, vel: 0.15, dur: 4 }, { inst: 'pad', midi: 64, vel: 0.15, dur: 4 }, { inst: 'bass', midi: 48, vel: 0.3, dur: 0.8 }],
      // 9:
      [{ inst: 'bass', midi: 48, vel: 0.2, dur: 0.4 }],
      // 10:
      [{ inst: 'bell', midi: 76, vel: 0.1, dur: 1.5 }],
      // 11:
      [{ inst: 'bass', midi: 48, vel: 0.2, dur: 0.4 }],
      // 12: Pad Chord (G major) + Bass
      [{ inst: 'pad', midi: 43, vel: 0.15, dur: 4 }, { inst: 'pad', midi: 55, vel: 0.15, dur: 4 }, { inst: 'pad', midi: 59, vel: 0.15, dur: 4 }, { inst: 'bass', midi: 43, vel: 0.3, dur: 0.8 }],
      // 13:
      [{ inst: 'bass', midi: 43, vel: 0.2, dur: 0.4 }],
      // 14:
      [{ inst: 'bell', midi: 69, vel: 0.1, dur: 1.5 }],
      // 15:
      [{ inst: 'bass', midi: 43, vel: 0.2, dur: 0.4 }],
    ]
  }
};

class MusicEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.isStarted = false;
    this.currentProfile = null;
    this.nextNoteTime = 0;
    this.currentStep = 0;
    this.timerId = null;
    this.delay = null;
    this.delayGain = null;
  }

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.5;
    
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-10, this.ctx.currentTime);
    limiter.knee.setValueAtTime(40, this.ctx.currentTime);
    limiter.ratio.setValueAtTime(12, this.ctx.currentTime);
    limiter.attack.setValueAtTime(0, this.ctx.currentTime);
    limiter.release.setValueAtTime(0.25, this.ctx.currentTime);

    this.masterGain.connect(limiter);
    limiter.connect(this.ctx.destination);

    // Reverb-ish effect (simplified with delay and feedback)
    this.delay = this.ctx.createDelay();
    this.delay.delayTime.value = 0.4;
    this.delayGain = this.ctx.createGain();
    this.delayGain.gain.value = 0.4;
    
    this.masterGain.connect(this.delay);
    this.delay.connect(this.delayGain);
    this.delayGain.connect(this.delay);
    this.delayGain.connect(this.ctx.destination);
  }

  async start() {
    if (!this.ctx) this.init();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (this.isStarted) return;

    this.isStarted = true;
    this.nextNoteTime = this.ctx.currentTime;
    
    // Ramp volume back up in case it was stopped
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, this.ctx.currentTime);
    this.masterGain.gain.exponentialRampToValueAtTime(0.5, this.ctx.currentTime + 0.5);

    this.scheduleLoop();
  }

  stop() {
    this.isStarted = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.masterGain) {
      this.masterGain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);
    }
  }

  transitionTo(profile) {
    console.log('Transitioning to music profile:', profile.name);
    this.currentProfile = profile;
    this.currentStep = 0;
    this.nextNoteTime = this.ctx.currentTime;
  }

  scheduleLoop() {
    const tick = () => {
      if (!this.isStarted) return;

      const stepDuration = 60 / (this.currentProfile?.bpm || 120) / 4;

      while (this.nextNoteTime < this.ctx.currentTime + 0.1) {
        this.playStep(this.currentStep, this.nextNoteTime);
        this.nextNoteTime += stepDuration;
        this.currentStep++;
      }
      this.timerId = setTimeout(tick, 25);
    };

    tick();
  }

  playStep(step, time) {
    if (!this.currentProfile) return;

    const { pattern } = this.currentProfile;
    const patternIdx = step % pattern.length;
    const noteData = pattern[patternIdx];

    if (noteData) {
      noteData.forEach(note => {
        this.playInstrument(note.inst, note.midi, note.vel || 0.5, time, note.dur || 0.2);
      });
    }
  }

  playInstrument(instName, midi, vel, time, dur) {
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    switch (instName) {
      case 'pad':
        osc.type = 'sawtooth';
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(200, time);
        filter.frequency.exponentialRampToValueAtTime(600, time + dur);
        osc.connect(filter);
        filter.connect(gain);
        break;
      case 'bass':
        osc.type = 'triangle';
        osc.connect(gain);
        break;
      case 'bell':
        osc.type = 'sine';
        osc.connect(gain);
        break;
      case 'lead':
        osc.type = 'square';
        osc.connect(gain);
        break;
      default:
        osc.connect(gain);
    }

    gain.connect(this.masterGain);

    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(vel, time + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.start(time);
    osc.stop(time + dur + 0.1);
  }
}

export const musicEngine = new MusicEngine();
