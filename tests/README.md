# Tests

Two layers, both runnable without a bundler or build step (the repo runs as native ES modules).

## `npm test` — deterministic checks (no dependencies)

Runs `tests/run.mjs`:

1. **syntax check** — `node --check` on every module under `js/` (recursively, including the
   `scenes/`, `world/`, `audio/` and `utils/` subfolders)
2. **THE RIDGEWAY layout checks** (`hillpath-layout.test.mjs`) — seeded, reproducible assertions:
   - stairs are walkable (every rise ≤ the movement-snap step of `main.js`), tread surfaces match the terrain exactly
   - flank forest fills its band only on the building/forest side of the path, never crowds the hut, starts above the hill's rise threshold
   - clearing ring leaves an opening facing the stairs; fireflies and shrub patch fit inside keep-outs
   - the main path meets the stair axis cleanly with a walkable gradient

`hillpath-layout.test.mjs` mirrors the scene's terrain/shelf/tree math. Layout **constants** are
regex-extracted from `js/scenes/hillpath.js`, so renaming or retyping one (e.g. `GRAVEL`, `STAIR_TREAD`)
fails the test loudly. If you restructure the mirrored *functions* (`shelf`, `keepOut`, `sideOfPath`…),
update this file too — until then it can silently drift from the scene.

## `npm run smoke` — headless-browser walkthrough (optional, heavy)

Launches Chromium via Playwright, starts the game with a real click (so Strudel audio can initialise),
switches to THE RIDGEWAY with key `4`, and walks toward the stairs while capturing screenshots into
`tests/out/` (gitignored). Pass criteria:

- every frame renders (not blank/black)
- the camera actually moved during the walk (peak frame-to-frame luma delta > 2)
- the render loop is still alive at the end (idle animation keeps frames changing, delta > 0.02)
- no page/console errors

A JSON summary lands in `tests/out/smoke-result.json`. Holding W blindly can stall against a tree or
map edge — that's normal gameplay, not a failure; a real player steers around obstacles with the mouse.

## `npm run smoke:town` — THE QUIET TOWN walkthrough + placement assertion

Same harness as the ridgeway smoke (key `2`, wander the plaza and avenues, screenshots `town-*.png`
in `tests/out/`, result in `tests/out/town-smoke-result.json`), plus three town-specific checks:

- **scene reuse** — leaves to THE OLD FOREST and back, so a disposed/rebuilt scene would show up
  as a blank frame on the return
- **lamps-on-sidewalks** — builds a fresh `TownScene` in-page (real `import` of `js/scenes/town.js`),
  traverses every streetlight pole mesh and asserts each stands on a sidewalk strip, never in a
  carriageway. This guards the intersection bug where avenue lamps placed at `z = 0` landed
  mid-road, because the avenue sidewalk is interrupted where cross streets meet.
- **sitting** — same in-page `TownScene`: the four plaza benches are registered seats (radius 5.9 m
  from the fountain), and driving `sitting.press()`/`update()` against the real `gameState` sits the
  player down (eye at `seatY + eye` ≈ 1.155 m) and stands them back up on a second press — both as
  glides, asserted by sampling a frame mid-stand-up strictly between the two heights and landing
  exactly at standing height. The fountain centre must not read as a seat. Player state is restored
  afterwards so the live game is unaffected.

The placement assertion runs in the browser layer rather than `npm test` on purpose: the
dependency-free layer never imports three-dependent scene modules (see above), and running
`town.js` under Node would need `three` plus canvas stubs as test-only dependencies.

Requirements:
- a local server serving the repo on port 8000 — `npm run dev` (pass `--port=NNN` to override)
- Playwright is already a devDependency here (`npm i` if missing); make sure its Chromium is installed:
  ```bash
  npx playwright install --with-deps chromium   # --with-deps installs the system libs too
  ```

Internet is required by both layers at runtime (three.js and Strudel come from CDNs); if Strudel's CDN
is unreachable the smoke test still passes but logs a music-fallback warning.

## Output

Screenshots, `smoke-result.json` and anything else generated live in `tests/out/`, which is gitignored.

## Continuous integration

`.github/workflows/tests.yml` runs on every push as two jobs: `test` runs `npm test` as-is, and
`smoke` installs dependencies + Chromium via Playwright, serves the repo on port 8000 and runs both
walkthroughs. CI runners have no GPU, so when `CI` is set the smoke scripts launch Chromium with
`--enable-unsafe-swiftshader` (software WebGL) — local runs are unaffected. Screenshots and JSON
results from a CI run are uploaded as an artifact when a walkthrough fails. The workflow itself has
no automated tests (see `AGENTS.md`); a YAML syntax check is enough when editing it.