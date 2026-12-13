// Music Engine module — powered by Strudel (https://strudel.cc)
//
// Strudel (@strudel/web) is a browser live-coding music engine implementing
// the Tidal Cycles pattern language. It is loaded lazily from a CDN and
// initialized on the first user gesture ("Begin the walk"), satisfying the
// browser autoplay policy. Scene music is written as Strudel pattern code
// and played via evaluate().
//
// Note: Strudel is AGPL-3.0 licensed. If this game is distributed publicly,
// the whole application must be under an AGPL-compatible license.

const STRUDEL_SRC = 'https://unpkg.com/@strudel/web@1.0.3';

export const PROFILES = {
  forest: {
    name: 'Forest',
    code: `
setcpm(13)
stack(
  // airy pad drifting through Dm - C - Dm - Am
  note("[d4 f4 a4] ~ [c4 e4 g4] ~ [d4 f4 a4] ~ [a3 c4 e4] ~")
    .s("triangle")
    .attack(0.4).decay(0.5).sustain(0.5).release(2.5)
    .lpf(sine.range(700, 1300).slow(8))
    .gain(0.07)
    .room(0.6),
  // deep lake swell
  note("d2 ~ ~ ~ a1 ~ ~ ~")
    .s("sine")
    .attack(0.6).release(3)
    .gain(0.1),
  // firefly sparkles
  note("~ a6 ~ ~ d6 ~ ~ ~ g6 ~ ~ e6 ~")
    .s("sine")
    .decay(0.08).release(1.2)
    .gain(0.04)
    .room(0.8).delay(0.35),
  // crackling undergrowth
  s("crackle*4")
    .density("<0.01 0.05 0.1 0.03>")
    .gain(0.18),
  // night wind over the lake
  s("brown")
    .attack(1).sustain(0.7).release(2)
    .lpf(260)
    .gain(0.02)
)
`
  },
  town: {
    name: 'Town',
    code: `
setcpm(15)
stack(
  // sub bass roaming the empty streets
  note("f1 ~ ~ ~ eb1 ~ ~ ~")
    .s("sine")
    .lpf(160)
    .attack(0.05).decay(0.8).sustain(0.5).release(1.2)
    .gain(0.13),
  // hazy pad: Fm drifting to Eb
  note("[f3 ab3 c4] ~ ~ [eb3 g3 bb3] ~ ~")
    .s("triangle")
    .attack(0.5).decay(0.5).sustain(0.5).release(2)
    .lpf(900)
    .gain(0.05)
    .room(0.5),
  // distant keys, FM-tinted and bathed in delay
  note("~ db4 f4 ~ ab4 ~ f4 ~")
    .s("sine")
    .fm(0.6).fmh(2)
    .decay(0.3).sustain(0.3).release(2)
    .lpf(1800)
    .gain(0.06)
    .room(0.75).delay(0.42),
  // a lone light still burning upstairs
  note("~ ~ ~ g6 ~ ~ ~ ~")
    .s("sine")
    .decay(0.05).release(1.5)
    .gain(0.025)
    .room(0.9),
  // city air
  s("pink")
    .attack(1).sustain(0.7).release(2)
    .lpf(380)
    .gain(0.015)
)
`
  },
  hills: {
    name: 'Hills',
    code: `
setcpm(72/4)
stack(
  // warm sawtooth pads: Am - F - C - G, one chord per beat
  note("[a3 c4 e4] [f3 a3 c4] [c4 e4 g4] [g3 b3 d4]")
    .s("sawtooth")
    .lpf(sine.range(450, 850).slow(4))
    .lpq(0.8)
    .attack(0.25).decay(0.4).sustain(0.55).release(1.5)
    .gain(0.09)
    .room(0.5),
  // soft triangle bass on the roots
  note("a2 f2 c2 g2")
    .s("triangle")
    .lpf(240)
    .attack(0.02).decay(0.5).sustain(0.4).release(0.6)
    .gain(0.16),
  // off-beat bells
  note("~ e5 ~ g5 ~ a5 ~ c6")
    .s("sine")
    .decay(0.12).release(1.6)
    .gain(0.055)
    .room(0.7).delay(0.28),
  // distant lights twinkling on the ridge
  note("e6 ~ ~ ~ a5 ~ ~ ~")
    .s("sine")
    .decay(0.1).release(2.2)
    .gain(0.03)
    .room(0.8).delay(0.4)
)
`
  },
  hillpath: {
    name: 'Ridgeway',
    code: `
setcpm(22)
stack(
  // airy pads wandering Dm - G - F - Em up the slope
  note("[d3 a3 d4] ~ [g3 b3 e4] ~ [f3 c4 f4] ~ [e3 b3 e4]")
    .s("triangle")
    .attack(0.5).decay(0.6).sustain(0.4).release(2.4)
    .lpf(sine.range(650, 1150).slow(9))
    .gain(0.07)
    .room(0.6),
  // slow sub under the hill
  note("d2 ~ ~ a1")
    .s("sine")
    .lpf(150)
    .attack(0.8).release(3)
    .gain(0.11),
  // sparse shimmer on the ridge, high and bathed in delay
  note("~ f6 ~ a5 ~ e6")
    .s("sine")
    .decay(0.1).release(2)
    .gain(0.04)
    .room(0.8).delay(0.37),
  // grass rustling along the path
  s("crackle*4")
    .density("<0.02 0.06 0.03 0.05>")
    .gain(0.16),
  // wind through the tree belt
  s("brown")
    .attack(1).sustain(0.7).release(2)
    .lpf(350)
    .gain(0.02)
)
`
  }
};

function loadStrudelScript() {
  return new Promise((resolve, reject) => {
    if (window.strudel) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = STRUDEL_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Strudel bundle from ' + STRUDEL_SRC));
    document.head.appendChild(script);
  });
}

// The bundle's prebake step installs the pattern functions (note, s, stack,
// evaluate, ...) onto the global scope via evalScope. Wait until they exist.
async function waitForStrudelGlobals(timeoutMs = 20000) {
  const startedAt = Date.now();
  while (typeof window.note !== 'function' || typeof window.evaluate !== 'function') {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error('Strudel prebake timed out');
    }
    await new Promise(resolve => setTimeout(resolve, 60));
  }
}

// @strudel/web does not install setcpm/setcps globally (only the Strudel REPL
// does). The scheduler instance created by initStrudel() is private, but it is
// a Cyclist and Pattern.play() calls Cyclist.prototype.setPattern on it — so we
// hook that to capture the instance and expose idiomatic setcpm/setcps that
// drive Cyclist.setCps, with the same semantics as the REPL:
//   setcps(x)  -> scheduler.setCps(x)        (x = cycles per second)
//   setcpm(x)  -> scheduler.setCps(x / 60)   (x = cycles per minute)
function installTempoShim() {
  const Cyclist = window.strudel && window.strudel.Cyclist;
  if (!Cyclist || !Cyclist.prototype || Cyclist.prototype.__nightfallTempoPatched) {
    return;
  }
  const originalSetPattern = Cyclist.prototype.setPattern;
  if (typeof originalSetPattern !== 'function') {
    console.warn('Tempo shim: Cyclist.setPattern not found, setcpm() will be a no-op');
    return;
  }

  Cyclist.prototype.setPattern = function (...args) {
    window.__nfScheduler = this;
    if (window.__nfPendingCps != null) {
      this.setCps(window.__nfPendingCps);
      window.__nfPendingCps = null;
    }
    return originalSetPattern.apply(this, args);
  };
  Cyclist.prototype.__nightfallTempoPatched = true;

  const applyCps = (cps) => {
    if (window.__nfScheduler) {
      window.__nfScheduler.setCps(cps);
    } else {
      // Pattern code runs before its first play(); apply on capture.
      window.__nfPendingCps = cps;
    }
  };

  if (typeof window.setcps !== 'function') {
    window.setcps = (cyclesPerSecond) => applyCps(cyclesPerSecond);
  }
  if (typeof window.setcpm !== 'function') {
    window.setcpm = (cyclesPerMinute) => applyCps(cyclesPerMinute / 60);
  }
}

class MusicEngine {
  constructor() {
    this.readyPromise = null;
    this.currentCode = null;
  }

  ensureReady() {
    if (!this.readyPromise) {
      this.readyPromise = (async () => {
        await loadStrudelScript();
        window.initStrudel();
        installTempoShim();
        // initStrudel() only schedules audio init on the *next* click; since
        // start() runs after an async script load, resume the context here.
        // The user's click on the start button provides the activation.
        if (window.strudel && typeof window.strudel.initAudio === 'function') {
          await window.strudel.initAudio();
        }
        await waitForStrudelGlobals();
      })();
      this.readyPromise.catch(() => {
        // Allow a retry on the next scene entry (e.g. transient network failure).
        this.readyPromise = null;
      });
    }
    return this.readyPromise;
  }

  async start() {
    try {
      await this.ensureReady();
    } catch (err) {
      console.warn('Strudel music unavailable:', err);
    }
  }

  async transitionTo(profile) {
    this.currentCode = profile && profile.code ? profile.code : null;
    try {
      await this.ensureReady();
    } catch (err) {
      console.warn('Strudel music unavailable:', err);
      return;
    }
    this.playCode(this.currentCode);
  }

  playCode(code) {
    try {
      window.hush();
      if (code) {
        const result = window.evaluate(code);
        if (result && typeof result.catch === 'function') {
          result.catch(err => console.warn('Strudel pattern error:', err));
        }
      }
    } catch (err) {
      console.warn('Strudel pattern error:', err);
    }
  }

  stop() {
    this.currentCode = null;
    try {
      if (typeof window.hush === 'function') {
        window.hush();
      } else if (window.strudel && typeof window.strudel.hush === 'function') {
        window.strudel.hush();
      }
    } catch (err) {
      // Not initialized yet — nothing to stop.
    }
  }
}

export const musicEngine = new MusicEngine();