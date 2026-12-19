// Music profile verification — every scene soundtrack is a self-contained Strudel snippet in
// PROFILES (js/audio/music.js). No dependencies, deterministic: this suite reads the module
// source and checks the shape of every profile plus the graveyard mix's contracts:
// all-synth (no streamed samples) and audible (the near-silent old mix read as "the graveyard
// has no music", so the gain floor is pinned, not free).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(repoRoot, 'js', 'audio', 'music.js'), 'utf8');

let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!ok) fails++; };

// --- extract each profile's code block (backtick template literal after `code:`) ---
const codes = [...src.matchAll(/code: `([\s\S]*?)`\n\s*\}/g)].map(m => m[1]);
const names = [...src.matchAll(/^  (\w+): \{$/gm)].map(m => m[1]);
check('profile-count', codes.length === 6 && codes.length === names.length,
  `6 profiles extracted (${names.join(', ')}) — one code block each`);

// strip line comments before counting brackets: prose comments contain parens of their own.
// Quote-aware: `//` inside a string (the sample URLs) is not a comment start.
const stripComments = (code) => {
  let out = '', quote = null;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (quote) {
      out += ch;
      if (ch === quote) quote = null;
    } else if (ch === "'" || ch === '"') {
      quote = ch; out += ch;
    } else if (ch === '/' && code[i + 1] === '/') {
      while (i < code.length && code[i] !== '\n') i++;
      out += '\n'; i--;
    } else out += ch;
  }
  return out;
};
const balanced = (code) => {
  const clean = stripComments(code);
  const pairs = { '(': ')', '[': ']', '{': '}', '<': '>' };
  const stack = [];
  for (const ch of clean) {
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (ch === ')' || ch === ']' || ch === '}' || ch === '>') {
      if (stack.pop() !== ch) return false;
    }
  }
  return stack.length === 0;
};

check('profiles-start-with-setcpm', codes.every(c => c.trimStart().startsWith('setcpm(')),
  'every profile opens with setcpm(...) — the tempo shim installs setcpm before any pattern plays');
check('profiles-brackets-balanced', codes.every(balanced),
  'every profile\'s brackets, braces and <alternations> balance — an unbalanced stack() is a pattern error at play time');
check('profiles-urls-single-quoted', codes.every(c =>
  [...c.matchAll(/https?:\/\//g)].every(m => c[m.index - 1] === "'")),
  'every streamed URL is single-quoted — double-quoted strings are rewritten into mini-notation and fail on /');

// --- the graveyard mix: creepy, all-synth, and audible ---
const gy = codes[names.indexOf('graveyard')];
check('graveyard-is-all-synth', !gy.includes('samples(') && !gy.includes('http'),
  'the graveyard profile streams no samples — waveforms, FM bells and noise only');
check('graveyard-dissonance', gy.includes('[d2,eb3]') && gy.includes('g#4') && gy.includes('d1 d1 ~ ~'),
  'the dread is in the harmony: D-Eb minor seconds, a tritone stack and a double-thump heartbeat');
const gains = [...gy.matchAll(/\.gain\(([\d.]+)\)/g)].map(m => +m[1]);
const gainSum = gains.reduce((a, b) => a + b, 0);
check('graveyard-mix-audible', gains.length >= 8 && gainSum >= 0.8,
  `${gains.length} layers sum to ${gainSum.toFixed(3)} gain — the old 0.46 mix measured as near-silence in-game`);

// --- the castle mix: the ruin's soundtrack stays all-synth and carries its motif ---
const ca = codes[names.indexOf('castle')];
check('castle-is-all-synth', !ca.includes('samples(') && !ca.includes('http'),
  'the castle profile streams no samples — drone, drums, horn and noise only');
check('castle-has-horn-call', ca.includes('~ a3 ~ ~ d4') && ca.includes('d1 ~ d1 ~ ~ f1 ~'),
  'the motif is pinned: the lone horn call (a3→d4) and the war-drum pulse (d1 d1 f1) must survive edits');

if (fails) { console.error(`\n${fails} check(s) failed — see tests/README.md`); process.exitCode = 1; }
else console.log('\nall music profile checks passed');