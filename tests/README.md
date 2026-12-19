# Tests

Two layers, both runnable without a bundler or build step (the repo runs as native ES modules).

## `npm test` — deterministic checks (no dependencies)

Runs `tests/run.mjs`:

1. **syntax check** — `node --check` on every module under `js/` (recursively, including the
   `scenes/`, `world/`, `audio/` and `utils/` subfolders)
2. **scene layout checks** — one deterministic suite per scene, every `tests/<scene>-layout.test.mjs`
   file is picked up automatically by the runner:
   - `hillpath-layout.test.mjs` (THE RIDGEWAY): stairs are walkable (every rise ≤ the movement-snap
     step of `main.js`), tread surfaces match the terrain exactly, the flank forest fills its band
     only on the building/forest side, the clearing ring leaves an opening facing the stairs,
     fireflies/shrubs fit inside keep-outs, the main path meets the stair axis, the stone oven sits
     on the flat far end of the clearing.
   - `forest-layout.test.mjs` (THE OLD FOREST): the lake zone owns the height field — the bed is
     below the water surface, the water disc's rim (r = 15.75 m) is buried in terrain on every
     side (the old additive-dip bug let the disc float), a waterline exists inside the disc in all
     144 sampled directions and sits at ≈ the lake radius, the shore bank stands above the
     waterline, the ownership-mask and bowl lines are regex-pinned so the mirrored math can't
     drift from the scene body; the player push-out ring contains the whole water surface (the
     lake can't be waded), the 170-pine ring avoids the lake and the spawn clearing, log/stump/
     spawn stand on dry land inside the world clamp, the meadow and the shore ring are walkable.
   - `hills-layout.test.mjs` (THE STEEP HILL): the farmhouse foundation matches its sampled
     footprint, the door mesh sits on the collision-box face and the interact point is on the
     visible door, the door hint is reachable from the door face but hidden at spawn, the summit
     grove fills its 80-tree cap within the loop's try budget, the terrain is continuous across
     the hill radius (the skirt fade that removed the old cliff ring — the fade line itself is
     pinned by regex, since mirrored math can't see scene-body edits), and the steepest gradient
     across the whole mesh is a slope not a cliff.
   - `graveyard-layout.test.mjs` (THE HOLLOW GRAVEYARD): terrain inside the fence is gentle, all
     56 grave slots sit inside the fence with collider-safe spacing, rows scan south→north (E digs
     the nearest grave first), no static colliders overlap, the spawn is clear and inside the
     movement clamp, the gate gap is centred on the spawn, the shovel stands on the trodden-earth
     patch, fireflies stay inside the fence, the spawn yaw faces the shovel.
   - `town-layout.test.mjs` (THE QUIET TOWN): road-grid constants agree (`FRONT = ROAD_W/2 +
     SIDEWALK`), cross-street/sidewalk surfaces are segmented so nothing overlaps at intersections
     (the z-fight guard), lane dashes and streetlight poles follow the geometric rules (on a
     sidewalk strip, clear of crossings and the plaza disc — the fast twin of the smoke
     assertion), plaza benches/billboards sit between the fountain push-out and the rim, parked
     cars stay on carriageways, the park rejection rect covers the park ground.
   - `castle-layout.test.mjs` (BURG DIESSENBERG): imports `js/world/castleterrain.js` directly —
     the pure (three-free) module the scene mesh is built from, so there is no mirrored math to
     drift — and asserts the walkable spine (`routeSamples`) is climbable end to end (walking
     legs ≤ 45 % grade, the spiral cut-stair ≤ 150 %) and clear of every static collider, the
     yard pad and the triangular plateau shelf are flat (< 0.05 m deviation, skipping the ramp
     mouth and gate terrace that cut those rims on purpose), the Halsgraben notch is deep and
     stops at the rock head, the spiral ramp is flush at foot and head and climbs monotonically,
     the curtain-wall gate stays open and the wall never crosses the spiral corridor, the huts
     lie on the shelf clear of the ramp, the spawn sits on the track facing the gate, the
     trodden path stays a faint trace (`dirtWeight` capped at 0.4 — the old dirt ribbon read
     as a brown landmass absent from the map and photos), and the deterministic forest keeps
     the plateau, yard, huts, route corridor and the scree gully below the plateau tip clear
     of pines.

The suites mirror each scene's terrain/placement math and regex-extract the layout **constants**
from the scene source, so renaming or retyping one (e.g. `GRAVEL`, `STAIR_TREAD`, `ROAD_W`) fails
the test loudly. If you restructure the mirrored *functions* (`shelf`, `keepOut`, `groundH`…),
update the matching test file too — until then it can silently drift from the scene. As a
mitigation for exactly that drift, a few load-bearing scene lines are additionally pinned by
regex (e.g. the hills skirt-fade line), so deleting them fails the test instead of passing
against a stale mirror. The suites never import three-dependent scene modules; everything is
plain Node.

## `npm run smoke` — headless-browser walkthrough (optional, heavy)

Launches Chromium via Playwright, starts the game with a real click (so Strudel audio can initialise),
switches to THE RIDGEWAY with key `4`, and walks toward the stairs while capturing screenshots into
`tests/out/` (gitignored). Pass criteria:

- every frame renders (not blank/black)
- `enterScene()` applied the scene's authored spawn yaw to the camera (`spawn-facing-applied` —
  PointerLockControls owns `camera.rotation`, so without that sync every scene would spawn facing
  wherever the camera happened to point last)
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

## `npm run smoke:castle` — BURG DIESSENBERG route walkthrough

Same harness as the ridgeway smoke (key `6`, screenshots `castle-*.png` in `tests/out/`, result in
`tests/out/castle-smoke-result.json`). The walk follows the walkable spine exported by
`js/world/castleterrain.js`: valley track → switchbacks → curtain-wall gate → spiral ramp →
summit yard, then a scene-reuse check (leave to THE OLD FOREST and back). Two castle-specific
traits:

- **position-polled walk with steering** — the phases steer the camera toward each `routeSamples`
  waypoint and poll `gameState.player.pos` instead of holding W for a fixed number of seconds:
  headless SwiftShader renders at a few fps, so fixed-time holds under-walk by half, and blind W
  cannot follow the switchbacks. `route-walked-end-to-end` asserts the player actually reached
  the route end (the stump door); `plateau-crossed` and `climbed-to-pad` pin the gate and the
  spiral.
- **dark frames as the scenery guard** — the per-frame luma checks fail if anything lands on the
  walking line. The scene boulder scatter and forest reject samples near the route; this smoke is
  what catches a regression if that guard is ever removed.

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

`.github/workflows/cicd.yml` runs on every push as two jobs: `test` runs `npm test` as-is, and
`smoke` installs dependencies + Chromium via Playwright, serves the repo on port 8000 and runs all
three walkthroughs (`smoke`, `smoke:town`, `smoke:castle`). CI runners have no GPU, so when `CI` is
set the smoke scripts launch Chromium with
`--enable-unsafe-swiftshader` (software WebGL) — local runs are unaffected. Screenshots and JSON
results from a CI run are uploaded as an artifact when a walkthrough fails. The workflow itself has
no automated tests (see `AGENTS.md`); a YAML syntax check is enough when editing it.