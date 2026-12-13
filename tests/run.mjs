// Repo test runner: syntax-checks every module, then runs the deterministic layout checks.
// Usage: npm test   (or: node tests/run.mjs)
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const node = process.execPath;

let failed = 0;
console.log('== syntax check ==');
for (const f of readdirSync(join(root, 'js')).filter(f => f.endsWith('.js'))) {
  const r = spawnSync(node, ['--check', join(root, 'js', f)], { cwd: root, stdio: 'pipe' });
  if (r.status === 0) console.log(`  ok   js/${f}`);
  else { failed++; console.error(`  FAIL js/${f}\n${r.stderr.toString().trim()}`); }
}

console.log('== hillpath layout checks ==');
const layout = spawnSync(node, [join(root, 'tests', 'hillpath-layout.test.mjs')], { cwd: root, stdio: 'inherit' });
if (layout.status !== 0) failed++;

console.log(failed ? `\n${failed} test step(s) failed` : '\nALL TESTS PASSED');
process.exitCode = failed ? 1 : 0;