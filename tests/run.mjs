// Repo test runner: syntax-checks every module, then runs the deterministic layout checks.
// Usage: npm test   (or: node tests/run.mjs)
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const node = process.execPath;

// Recursively collect every .js module under js/ (top level plus the
// scenes/, world/, audio/ and utils/ subfolders).
function collectModules(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectModules(p));
    else if (entry.name.endsWith('.js')) out.push(p);
  }
  return out;
}

let failed = 0;
console.log('== syntax check ==');
for (const abs of collectModules(join(root, 'js'))) {
  const rel = abs.slice(root.length + 1);
  const r = spawnSync(node, ['--check', abs], { cwd: root, stdio: 'pipe' });
  if (r.status === 0) console.log(`  ok   ${rel}`);
  else { failed++; console.error(`  FAIL ${rel}\n${r.stderr.toString().trim()}`); }
}

console.log('== scene layout checks ==');
// Every deterministic suite lives in tests/<scene>-layout.test.mjs and exits non-zero
// on failure (see tests/README.md).
const testDir = join(root, 'tests');
const testFiles = readdirSync(testDir).filter(f => f.endsWith('.test.mjs')).sort();
if (!testFiles.length) { failed++; console.error('  FAIL no *.test.mjs suites found in tests/'); }
for (const f of testFiles) {
  console.log(`-- ${f}`);
  const r = spawnSync(node, [join(testDir, f)], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) failed++;
}

console.log(failed ? `\n${failed} test step(s) failed` : '\nALL TESTS PASSED');
process.exitCode = failed ? 1 : 0;