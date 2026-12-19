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

// Clean electric guitar for the hills profile, streamed from Dirt-Samples on
// first use (see the license note in AGENTS.md). This repository ships without
// an explicit LICENSE file, so confirm the terms before public distribution.
const GUITAR_SAMPLE_URL = 'https://raw.githubusercontent.com/tidalcycles/dirt-samples/master/gtr/0001_cleanC.wav';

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
    name: 'Hills · Seventeen Seconds',
    // Cold, echo-drenched ambient in the style of The Cure's "Seventeen Seconds":
    // sparse Dm drones, a slow bass pulse like A Forest, a clean electric guitar
    // lost in delay, and ghostly motifs swallowed by reverb.
    code: `
setcpm(16)
// Register the clean guitar sample. The URL must be single-quoted: the
// transpiler rewrites double-quoted strings into mini-notation patterns.
samples({ gtr: 'https://raw.githubusercontent.com/tidalcycles/dirt-samples/master/gtr/0001_cleanC.wav' });
stack(
  // cold drone — Dm → Gm → Am → Bb, chords drifting slowly through a long hall
  note("[d3 f3 a3] ~ ~ ~ [g3 b3 d4] ~ ~ ~")
    .s("triangle")
    .fm(0.5).fmh(4)
    .attack(2).decay(1).sustain(0.6).release(4)
    .lpf(sine.range(480, 920).slow(6))
    .gain(0.05)
    .room(0.9),
  // walking bass pulse through the dark — A Forest's low engine
  note("d2 ~ d2 ~ g1 ~ d2")
    .s("triangle")
    .lpf(170)
    .attack(0.03).decay(0.6).sustain(0.5).release(0.8)
    .gain(0.14),
  // ghostly echo motif — a few notes, then silence, repeated into the delay
  note("~ f4 ~ e4 ~ d5")
    .s("triangle")
    .fm(0.3).fmh(1)
    .attack(0.02).decay(0.4).sustain(0.2).release(2)
    .lpf(3800)
    .gain(0.04)
    .room(0.85).delay(0.42),
  // deep open-fifth swells like distant sirens
  note("~ [d2 a2] ~ [g2 d3]")
    .s("sine")
    .fm(0.7).fmh(5)
    .attack(1.6).decay(0.8).sustain(0.4).release(3)
    .lpf(550)
    .gain(0.035)
    .room(0.9).delay(0.6),
  // crackle shimmer of distant lights on the ridge
  s("crackle*2")
    .density("<0.01 0.03 0.02 0.05>")
    .gain(0.08)
    .room(0.8).delay(0.4),
  // night wind over the hill
  s("brown")
    .attack(1).sustain(0.75).release(2.2)
    .lpf(sine.range(190, 420).slow(9))
    .gain(0.018),
  // clean electric guitar — sparse phrases tuned to the Dm drone, drowned in delay like ghost solos.
  // Rests/alternation live inside note(); s() takes a plain sound name only (no mini notation there).
  note("~ <d5 c5> ~ ~ a4 <g4 e4>")
    .s("gtr")
    .room(0.8).delay(0.42)
    .lpf(2800)
    .gain(0.16),
)
`
  },
  graveyard: {
    name: 'Hollow Graveyard',
    // Creepy and LOUD on purpose: the old mix (drone 0.05, wind 0.018, two
    // `s("user")` partial-piano layers) read as near-silence. Everything here
    // is built from proven primitives — waveforms, FM bells, noise — with the
    // gains ratcheted up so the dread is actually audible over the wind.
    code: `
setcpm(18)
stack(
  // cold drone sinking under the mounds — Dm drifting into Bb
  note("[d2 f3 a3] ~ [g2 bb2 d3]")
    .s("triangle")
    .fm(0.5).fmh(3.5)
    .attack(0.8).decay(1.2).sustain(0.7).release(4)
    .lpf(sine.range(360, 700).slow(6))
    .gain(0.1)
    .room(0.9),
  // sub bed under everything — felt before it is heard
  note("d1 ~ ~ ~")
    .s("sine")
    .attack(0.4).decay(0.5).sustain(0.8).release(3)
    .lpf(110)
    .gain(0.14),
  // heartbeat bass — the slow double-thump pulse beneath the fresh earth
  note("d1 d1 ~ ~ d1 ~ g1 ~")
    .s("triangle")
    .lpf(140)
    .attack(0.02).decay(0.6).sustain(0.45).release(0.7)
    .gain(0.18),
  // low struck-string clusters (FM bells): D-Eb and G-Bb minor seconds
  // rubbing against the drone, stretched over ~1.7 s so the decay breathes.
  note("[~ [d2,eb3] ~ [g1,bb1]]/2")
    .s("sine")
    .fm(2.2).fmh(1.4)
    .attack(0.006).decay("<0.9 1.2>/2").sustain(0).release(0.3)
    .lpf(900)
    .room(0.7).delay("0.25:0.18:.2")
    .gain(0.14),
  // high music-box dissonance: minor-second clusters and tritone stacks,
  // stretched out in time and drowned in delay like notes falling into open graves
  note("[~ [d4,eb4] ~ ~ [c4,eb4,g#4] ~ [b3,eb4]]/2")
    .s("sine")
    .fm(3.1).fmh(2.7)
    .attack(0.004).decay("<0.7 1.1>/2").sustain(0).release(0.3)
    .lpf(6500)
    .room(0.9).delay("0.4:0.37:.35")
    .gain(0.18),
  // a lone lullaby note that is not in the chord, far away in the dark
  note("~ ~ g#5 ~ ~ f6 ~ ~ ~ ~ ~ ~ eb5 ~")
    .s("sine")
    .attack(0.01).decay(0.3).release(1.8)
    .gain(0.045)
    .room(0.95).delay(0.45),
  // grave dirt and wind rattle at the fence line
  s("crackle*2")
    .density("<0.005 0.02 0.01 0.03>")
    .gain(0.09)
    .room(0.8),
  // night wind over the hollow ground — breath against the microphone
  s("brown")
    .attack(1).sustain(0.7).release(2.2)
    .lpf(sine.range(150, 330).slow(7))
    .gain(0.04),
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
  },
  castle: {
    name: 'Burg Diessenberg',
    // The ruin's soundtrack: a cold Dm drone sinking under the rock, a war-drum
    // pulse like a besieging army far below, and one lone horn call lost in the
    // reverb of the valley. All-synth, no samples.
    code: `
setcpm(17)
stack(
  // cold drone under the keep — Dm sinking into Bb
  note("[d2 f3 a3] ~ [bb1 d2 f2]")
    .s("triangle")
    .fm(0.4).fmh(3)
    .attack(1.4).decay(1).sustain(0.6).release(4)
    .lpf(sine.range(320, 640).slow(5))
    .gain(0.09)
    .room(0.9),
  // sub bed beneath the Nagelfluh rock
  note("d1 ~ ~ ~")
    .s("sine")
    .attack(0.5).decay(0.6).sustain(0.7).release(3)
    .lpf(100)
    .gain(0.13),
  // war drums — the slow pulse of a besieging army in the valley below
  note("d1 ~ d1 ~ ~ f1 ~")
    .s("triangle")
    .lpf(130)
    .attack(0.02).decay(0.7).sustain(0.4).release(0.9)
    .gain(0.16),
  // distant horn call — one note sounded across the valley, swallowed by reverb
  note("~ a3 ~ ~ d4 ~ ~ ~ c4 ~ ~ ~")
    .s("sine")
    .fm(0.2).fmh(1)
    .attack(0.8).decay(0.5).sustain(0.6).release(2.5)
    .lpf(1200)
    .gain(0.07)
    .room(0.95).delay(0.5),
  // ghost notes whistling through the tower's loopholes
  note("~ d6 ~ ~ a5 ~ ~ f6 ~ ~ ~ ~ d6 ~")
    .s("sine")
    .attack(0.01).decay(0.4).release(1.6)
    .gain(0.04)
    .room(0.9).delay(0.44),
  // torch crackle on the plateau
  s("crackle*2")
    .density("<0.01 0.04 0.02 0.05>")
    .gain(0.1),
  // night wind over the ridge
  s("brown")
    .attack(1).sustain(0.7).release(2.2)
    .lpf(sine.range(160, 360).slow(7))
    .gain(0.035),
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
        // Warm the clean-guitar sample once per session so a later switch to the
        // hills scene doesn't wait for the fetch mid-transition. The profile
        // re-registers it on entry, which is then a cache hit.
        if (typeof window.samples === 'function') {
          try {
            window.samples({ gtr: GUITAR_SAMPLE_URL }).catch(() => {});
          } catch (err) {
            // Best-effort prefetch; the hills profile retries on entry.
          }
        }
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