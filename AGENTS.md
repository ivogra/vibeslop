# Project Architecture and Development Guide

## Overview
This project is a Three.js-based 3D game with modular architecture. The game features a rotating series of moonlit landscapes that transition automatically every 30 seconds, creating an endless, atmospheric journey. Each scene has its own generative ambient soundtrack written in the Strudel pattern language.

## AI Agent Instructions
- **Always** update this `AGENTS.md` file whenever a significant change is made to the project architecture, features, or development workflow.
- **Always** write an assertion or a test for the thing you are doing, if applicable — every change that can be checked should be accompanied by a corresponding check (e.g. add a case to `tests/hillpath-layout.test.mjs` or `npm test`, or a smoke assertion under `tests/smoke/`), so regressions are caught by the automated tests rather than by hand.
- **Never** write automated tests for the CI pipeline itself (`.github/workflows/*`) — the pipeline's job is to run the tests, not to be tested. When editing a workflow, a simple syntax check (e.g. parsing the YAML) is enough; do not add test cases, assertions or smoke checks that target the workflow file.
- **Never** treat the CI pipeline as a replacement for running the tests locally — `.github/workflows/cicd.yml` only runs *after* you push, so it is a safety net, not a feedback loop. Run `npm test` yourself before every push (plus the relevant `npm run smoke*` walkthrough when your change touches a scene they cover), and treat a green Actions run as confirmation of what you already verified locally — never as the first time the tests have run.
- **NEVER** Push anything to a remote repository before asking the user.

## Project Structure
```
/index.html          # Main entry point with import map (loads ./js/main.js)
/styles.css         # All UI styling (menu, HUD, overlays)
/js/
├── main.js          # Main game coordination module (entry point)
├── core.js          # Core game systems and state management
├── scenes/          # One scene per file + the shared base class
│   ├── base.js      # BaseScene class for extensibility
│   ├── forest.js    # Forest scene implementation
│   ├── town.js      # Town scene implementation
│   ├── hills.js     # Hills scene implementation
│   ├── hillpath.js  # Hillside path clearing scene implementation
│   ├── graveyard.js # Graveyard scene implementation (interactive digging with E)
│   └── castle.js    # BURG DIESSENBERG ruin scene implementation (lore dig-free, listen with E)
├── world/           # Shared 3D content builders used by the scenes
│   ├── environment.js  # Night sky rig: NIGHT_SKY colour, fog/background, starfield, moon+glow, moonlight lighting
│   ├── worldgen.js     # Static scenery builders: terrain, rocks, pines, shader fireflies
│   ├── buildings.js    # Prop builders shared by scenes (stone hut, bread oven — from hillpath)
│   ├── castleterrain.js # BURG DIESSENBERG height field + layout as a PURE module (no three.js) — see scene section
│   └── textures.js     # Canvas texture factory + glow sprites
├── audio/
│   └── music.js     # Strudel-powered music engine + per-scene pattern profiles
└── utils/
    ├── mathx.js     # Tiny math helpers (clamp01, smooth)
    ├── collide.js   # Runtime collision push-outs (circle + AABB)
    └── sitting.js   # Reusable sit/stand controller (E-key seating; scenes register seats)
/tests/
├── run.mjs                   # test runner → npm test (picks up every *.test.mjs automatically)
├── README.md                 # test-layer documentation
├── hillpath-layout.test.mjs  # deterministic THE RIDGEWAY geometry/walkability assertions
├── forest-layout.test.mjs    # deterministic THE OLD FOREST lake/tree-ring/spawn assertions
├── hills-layout.test.mjs     # deterministic THE STEEP HILL farmhouse/door/grove/skirt assertions
├── graveyard-layout.test.mjs # deterministic THE HOLLOW GRAVEYARD grid/collider/spawn assertions
├── town-layout.test.mjs      # deterministic THE QUIET TOWN grid/segment/lamp/plaza assertions
├── castle-layout.test.mjs    # deterministic BURG DIESSENBERG route/plateau/gate/spiral assertions
└── smoke/                    # headless-browser walkthroughs
    ├── ridgeway-smoke.mjs    # starts the game, walks to the ridge, pixel-checks frames → npm run smoke
    ├── town-smoke.mjs        # THE QUIET TOWN walkthrough + lamp-placement assertion → npm run smoke:town
    ├── castle-smoke.mjs      # BURG DIESSENBERG route walkthrough → npm run smoke:castle
    ├── castle-views.mjs      # posed-screenshot tool for visual iteration → npm run views:castle
    └── png-stats.mjs         # dependency-free screenshot decoder + frame stats
/.github/workflows/
└── cicd.yml                  # CI pipeline: npm test + smoke walkthroughs, then GitHub Pages deploy from main
/.nvmrc                       # pinned Node version — local `nvm use` and CI both read this
```

## Key Features

### Modular Architecture
- **Separation of Concerns**: Each module has a distinct responsibility
- **Extensibility**: Easy to add new scenes by creating new scene classes
- **Reusability**: Core systems are reusable across different scenes
- **Maintainability**: Code is organized for easier debugging and updates

### Dynamic Scene Rotation
- **Automatic Transitions**: The game cycles through all available scenes every 30 seconds.
- **Seamless Experience**: Transitions are handled via a fade effect to maintain immersion.
- **Manual Control**: Players can escape to the scene selection menu at any time to choose a specific location.

### Scene Management
- **BaseScene Class**: Provides common interface for all scenes
- **Interaction HUD**: `BaseScene.showInteractionText(msg, duration?)` shows a bottom-centre message available to every scene. `msg` is a string (use `\n` for line breaks) or an array of lines; each call replaces any pending message and restarts the auto-hide timer (default 3 s). Rendered by `#interaction-text` in `index.html` (multi-line, centered, pre-wrap).
- **E hint chip**: `BaseScene.setInteractHint(text | null)` toggles a small "E + action" chip (`#interact-hint`, styled as a keycap plus label) below the crosshair. Pass `null` to hide. It is deliberately cheap to call every frame (identical state no-ops), so it can be driven from per-frame ticks for proximity-gated interactions. `SceneManager.enterScene()` clears any stale chip before calling the new scene's `onEnter()`, and the menu also hides it, so scenes re-arm the chip themselves on entry or in their own logic (currently: THE HOLLOW GRAVEYARD sets "dig a grave" in `onEnter()`; THE STEEP HILL shows "check the door" only within 4 m of the farmhouse door). The current chip text is tracked in `_hintText` so the sitting mechanic can save and restore whatever hint a scene had set before taking over the chip.
- **Sitting mechanic**: any scene can offer seating by registering seats with `BaseScene.registerSeat({ x, z, seatY?, eye?, yaw?, radius? })` — the reusable `Sitting` controller in `js/utils/sitting.js` handles the rest, so scenes need no per-frame code. `main.js` routes every `E` keypress through the current scene's `sitting` **before** forwarding it to `onPress()` (sitting claims `E` first: sit down near a seat, stand up when seated; a scene only sees `E` when no seat was involved), calls `sitting.update(dt, moving)` every frame after physics (glides the camera down onto the seat over ~0.45 s, locks the player there, and glides back up over ~0.35 s when standing — `E`, movement or jump all trigger the stand-up), and resets sit state in `enterScene()` so a mid-seat scene switch (30 s auto-switcher or ESC) can't strand the player. Seat fields: `seatY` = seat surface height (default 0.5), `eye` = camera height above the seat (default 0.65, ≈1.15 m seated eye height), `yaw` = facing when seated, player-yaw convention (optional; keeps the current facing when absent), `radius` = interaction range (default 1.6). The "E + action" chip reads "sit" within range and "stand up" while seated. Currently registered: the four plaza benches in THE QUIET TOWN.
- **UI style**: deliberately minimal — low-glow typography, thin borders, no glassmorphism or emoji icons. Keep HUD text free of glow shadows and keep buttons/chips subtle.
- **Text sequences**: `BaseScene.playInteractionSequence([msg1, msg2, ...], { total })` plays messages back-to-back, each getting an equal share of `total` ms (default 20 s); use with the `onEnter()` hook for narration on scene entry. `stopInteraction()` hides the message and cancels any running sequence — called automatically by `SceneManager.enterScene()` when switching away from a scene.
- **Per-visit hook**: override `onEnter()` in a scene to run logic each time it becomes active (`SceneManager.enterScene()` calls `scene.onEnter?.()`). Scenes are long-lived singletons, so `initScene()` runs only once at boot; use `onEnter()` for anything that should repeat per visit.
- **Key-press hook**: override `onPress(code)` in a scene to react to individual key presses while in play (`SceneManager.setupEventListeners()` forwards every non-repeat `keydown` code to the active scene). Use this for one-shot interactions (e.g. the shovel-digging `E` in THE HOLLOW GRAVEYARD); scenes that poll held keys directly can still read `gameState.keys` in their ticks as before. Note: the sitting mechanic claims `KeyE` before it reaches `onPress()` — a scene only sees `E` when no seat was involved (see *Sitting mechanic* above).
- **Scene Factory Pattern**: Scene creation follows a consistent pattern
- **Dynamic Loading**: Scenes can be added/removed dynamically

### Scene Lifecycle
- All six scenes are constructed once in `SceneManager.init()` and stored in the persistent `scenes` Map. They are reused by the 30 s auto-switcher and by menu re-selection, so `enterScene()` never disposes the outgoing scene — `BaseScene` has no `dispose()`/`render()` hooks. Do not add disposal logic to scene switching or dispose a scene that will be shown again.
- **Spawn facing**: `enterScene()` applies the scene's authored `yaw` to the camera (`camera.rotation.set(0, scene.yaw, 0)`) as well as to `player.yaw`. This is load-bearing: `PointerLockControls` owns `camera.rotation` (it re-reads `camera.quaternion` on every mousemove) and the tick derives `player.yaw` from the camera, so without that sync every scene would spawn facing wherever the camera happened to point last — the authored facing (forest "face the lake", graveyard "face the shovel") would never reach the player. The ridgeway smoke asserts it (`spawn-facing-applied`).
- Shared scene scaffolding is split across focused modules in `js/world/`, `js/utils/` and `js/audio/`: `js/world/environment.js` — `NIGHT_SKY` (the shared deep-navy sky/fog colour every scene uses so horizons read consistently), `setupAtmosphere(scene, fogHex = NIGHT_SKY, density)`, `makeSky(scene)` starfield, `makeMoon(scene, dir)` disc + glow sprites, and `setupMoonlight(scene, opts)` (hemisphere fill + shadow-casting directional rig, returns the moon direction). `js/world/worldgen.js` — static-scenery builders: `makeTerrain(scene, groundH, opts)` (displaced PlaneGeometry with optional per-vertex colour callback), `makeRocks`, `makePines(scene, positions, groundH, opts)` (positions may be `[x, z]` pairs or `{x, z}` objects), and the shader fireflies `makeFireflies(scene, { count, fill, ... })` / `makeMeadowFireflies(scene, count)` — `fill(i, pos, phases, speeds)` returns `false` to reject a sample; geometry is sized to only placed points. Runtime collision push-outs live in `js/utils/collide.js`: `circleCollide(p, colliders, margin=0.35)` / `boxCollide(p, b)`. Tiny math helpers (`clamp01`, `smooth`) are in `js/utils/mathx.js`; canvas textures/glow sprites in `js/world/textures.js`. Prop builders for recurring structures live in `js/world/buildings.js`: `buildHut(scene, cfg)` (plank walls with door/window openings, shield sign, thatched roof) and `buildOven(scene, cfg)` (stone bread oven), currently used by THE RIDGEWAY.

### THE RIDGEWAY (`hillpath`) Scene Layout
A winding path climbs from the meadow to stone stairs that rise beside a hill hut, ending in a gravel clearing ringed by forest.
- **Terrain is one continuous height field** (`groundH` = natural base + undulation + detail noise + building pad + a walkable "shelf"): stepped stair treads and the clearing plateau are embedded directly into the mesh, so no floating stairs or props — every rise ≤ 0.216 m is auto-climbed by the movement snap in `main.js`.
- **Stair axis** (`ry = -0.6435`, direction vector `d`): aligned with the hill's natural grade; the hut sits on the right-hand (`nr`) side at offset 10 m, the gravel clearing centre along the axis beyond the stair head.
- **Sides matter**: signed lateral offset from the main path — positive = open meadow (left), negative = building/forest side. The flank forest rectangle and shrub patch live only on the negative side; the left slope stays grassy with fireflies.
- **Stone Oven**: an outdoor bread oven built entirely of stone sits at the far end of the gravel clearing, on the side facing the moon (opposite the stairs). Centre is `G + d*(rEdge - OV_OFF)` along the stair axis (`OV_OFF` a lockable constant in `js/scenes/hillpath.js`), arched mouth opening back toward the plaza, tapering stone chimney on its nr flank, glowing ember bed inside — and it is added to the scene's solid colliders so players can't walk through it.
- **Lockable constants** in `initScene()`: tread 0.45 m × 16 steps, clearing ellipse 9 × 6.5 m, hut footprint 8 × 5 m — keep-outs (`keepOut`) protect path/stair corridor, clearing interior and building pad from trees and shrubs.
- **Gravel disc and dirt border** are terrain-conforming fans sampled from `groundH` (never float over the ramp at the clearing rim); gravel texture uses planar UVs so it tiles across the whole footprint.

### THE OLD FOREST (`forest`) Scene Layout
A dark pine forest around a spawn clearing with a lake to the north (`lakeC = (0, 44)`, `lakeR = 13`, player push-out ring 16.5 m) — the lake is the scene's landmark.
- **The lake zone owns the height field**: inside dL ≤ 16 m the terrain is purely the lake profile (bed → bank); it blends back to the natural undulation by 28 m (`const m = 1 - sm(dL, 16, 28); const bowlH = THREE.MathUtils.lerp(LAKE_BED, LAKE_BANK, sm(dL, 9, 16)); return THREE.MathUtils.lerp(u, bowlH, m);`). Constants: `WATER_Y = -0.4`, `LAKE_BED = -2.2`, `LAKE_BANK = 0.5`.
- **Why the ownership mask is load-bearing** (the floating-water regression): the old `groundH` *added* a fixed dip (`-2.6 * (1 - sm(dL, 9, 18))`) on top of ±2.8 m undulation — near the shore the undulation cancelled the dip, so the flat water disc (r = 15.75 m) had its rim above terrain on the low sides and visibly floated. The mirrored test math can't see scene-body edits, so `tests/forest-layout.test.mjs` regex-pins the ownership-mask line and the bowl line: deleting or retyping either fails the suite loudly.
- **Bank height is tuned, not maximal**: `LAKE_BANK = 0.5` is high enough to read as a shoreline from the walkable ring but low enough that the water stays visible from the mid-ground undulation rise at z ≈ 16–18 (the vantage in the bug-report screenshot; a 0.9 m bank blocked it completely). From any point on the ring the lake is visible in every direction regardless.
- **Test pins**: rim of the disc buried everywhere (lowest rim point ≥ waterline), a waterline inside the disc in all 144 sampled directions (`waterline-inside-disc`), the visible waterline ≈ `lakeR` (`waterline-at-lake-radius`), bank above water, meadow/bank gradient < 0.6. The old `water-covers-basin` check (≥80% of samples "submerged") was the blind spot — it counted floating directions as submerged — and was replaced.
- **Spawn facing**: the scene author's `yaw` faces the lake; `enterScene()` applies it to the camera (see *Scene Lifecycle*), so the first thing players see is the water.

### THE STEEP HILL (`hills`) Scene Layout
One steep conical hill rises from a flat plain: a farmhouse on the crest, a pine grove at the top, distant city lights and hills on the horizon.
- **Terrain is one closed-form height field** (`groundH`): a cone (`30 − 0.3·r`) plus two undulation waves that **fade to zero via a smoothstep over the outer `SKIRT_FADE` (25 m) metres of the hill radius** — the hill blends seamlessly into the plain with no discontinuity ring at `HILL_R` (an earlier version switched the waves off abruptly at the radius, leaving a ~2 m cliff ring at r = 100; `tests/hills-layout.test.mjs` asserts continuity across the radius and pins the fade line, since mirrored test math can't see scene-body edits).
- **Summit grove**: 80 pines placed by rejection sampling around the crest (`height > 25 ∧ r > 30`, radius band 30–80 m). The qualifying region is sparse (~4% of samples), so the loop is allowed 4000 tries to fill the cap — with 500 it only managed ~20 trees.
- **Farmhouse** sits on the crest with a foundation sampled from the terrain at its footprint corners; the door mesh and the `doorPos` interaction point both sit on the collision-box face, and the "check the door" hint shows only within 4 m of the door.

### THE HOLLOW GRAVEYARD (`graveyard`) Scene
A fenced burial ground under a full moon: weathered headstones, flat mounds and dead trees stand in rows behind an iron fence with a south gate; the player spawns at the gate facing a shovel stuck in trodden earth.
- **Digging**: `E` (via the `onPress(code)` hook) swings the shovel into the next free grave slot — a 7 × 8 grid (`X_COLS`, rows from `z = -4` south to `z = -32`) scanned nearest-to-first. Each dig bursts thrown-up dirt clods (`burstClods`), grows a fresh mound and drives a simple wooden cross (post + crossbeam; the old stake-with-cloth-flag read as neither a cross nor a grave, and `tests/graveyard-layout.test.mjs` pins the cross), then shows narration (`showInteractionText`). Cooldown ≈ 0.7 s between graves; once all slots are used the scene reports it's full. The clods are a pooled `Points` buffer living on `this._dirt` (30 slots, `pPos`/`pVel`/`pAlive`): a clod that touches ground is parked below the terrain the same frame, and `onEnter()` parks the whole buffer — scenes are persistent singletons, so thrown dirt must never litter the grounds or survive a visit (`tests/graveyard-layout.test.mjs` pins all three: idle park, land park, enter park).
- **Ground cover**: dead-grass tufts are clumps of six thin instanced blades (`ConeGeometry(0.035, 0.5, 3)`, splayed by random Euler tilt), plus a few field stones. Single smooth cones — at any scale — read as toys planted in the ground (tall: black shards, stubby: grey pyramids), which is the regression this shape replaces.
- **Per-visit reset**: `onEnter()` removes freshly dug graves (they don't linger across visits) and frees their slots/colliders; the weathered headstones and mounds placed at boot are permanent. Old vs. fresh slots are distinguished by `type` being `null` for diggable ones.
- **Props**: fence pickets/rails split around the gate gap, flickering lantern post near the gate, four dead trees inside (plus two unreachable outside silhouettes), wisp fireflies over the grounds. The terrain is a gentle undulating height field with a terrain-conforming dirt patch at the gate; collision clamps to the fence plus circle push-outs for headstones/trees/shovel/lantern.
- **Music**: `PROFILES.graveyard` in `js/audio/music.js` — deliberately loud (the old mix, with two `s("user")` partial-piano layers at low gains, read as near-silence in-game). Cold Dm→Bb drone (triangle + FM), a sub-sine bed, a double-thump heartbeat bass, low and high FM bell clusters (D-Eb and G-Bb minor seconds, tritone stacks) stretched with `/2` and drowned in delay like notes falling into open graves, a lone off-key lullaby note, plus crackle and wind. All-synth, no samples; `tests/music.test.mjs` pins the gain floor so the mix can't regress to silence.

### THE QUIET TOWN (`town`) Scene
A moonlit neon grid — the town's contrast piece against the natural landscapes: three north–south avenues (x = -56, 0, +56) crossed by three east–west streets (z = -96, 0, +96), a central plaza with the fountain, and a fenced park in the south-west corner.
- **Deterministic layout**: `mulberry32`-seeded RNG (`initScene()` top) so the town looks identical on every visit. Buildings come from row walkers (`rowNS`, `rowEW`, `rowEdge`) that drop boxes every few metres and run them through `rectFree()` (overlap rejection with a 2.2 m alley margin + world bounds) and `inPark()` (the park block stays clear). Roads/sidewalks are segmented (`segmentsExcluding()`) so no two coplanar surfaces overlap at intersections (z-fighting).
- **Neon system**: every placed building gets dressed by `decorate()` — storefront planes, neon strips over the door, vertical blade signs (`bladeTexture()`: canvas text stacked in a glowing tube border, `ry + π/2` so the face looks along the street), roofline and corner tubes. `NEON` is the shared 8-colour palette; `SIGN_WORDS` the sign vocabulary. Two plaza billboards (`addBillboard()`, canvas `billboardTexture()`) face the fountain from opposite corners. The square is framed by a cyan rim ring (torus) and cyan/magenta curb-light lines on the main avenue and cross street.
- **Flicker**: `flickers[]` registry — entries (sign materials, glow sprites, their point lights) dim/brown-out on layered sine cycles in the scene tick; capped at 26 entries.
- **Plaza benches**: the four benches around the fountain are registered seats (`registerSeat`) — `E` near one sits the player down facing the fountain; `E` again or any movement stands them up (see the sitting mechanic under Scene Management). The two park benches are deliberately not seats yet.
- **Light budget**: warm sodium streetlights with real `PointLight`s only on the main avenue; side avenues reuse the same lamp look with emissive heads + glow sprites (no lights). Lamp loops skip the plaza and any cross-street intersection (`EW_ROADS.some(...)` guard) so a pole never stands in a carriageway — the avenue sidewalk is interrupted at intersections, so a lamp placed at `z = 0` would land mid-road. Facade window textures double as `emissiveMap`s so lit rooms glow without extra lights. Sign point lights are capped (`signLights`).
- **Collision**: building + fence AABBs in one list (`boxCollide`), billboard legs as circle colliders (`circleCollide`), fountain push-out, plus world-bounds clamps.
- **Music**: `PROFILES.town` in `js/audio/music.js`, unchanged.

### BURG DIESSENBERG (`castle`) Scene
A twelfth-century hill-castle ruin on its Nagelfluh ridge, reconstructed from the dillum.ch survey material (layout/topography only) and Wikipedia's history (Felsenburg/Höhenburg, Halsgraben + Burghügel remain, burnt by Bern in 1331, never rebuilt); the dressing follows the survey photos of the site today: a forested ridge, pale Nagelfluh boulders at the summit, and the walls preserved as low rubble traces. The layout: a north–south ridge with the summit cone (Nagelfluhkopf) at its south end, a **triangular plateau west of and below the summit** tapering to a point over a ~20 m scree drop with a lightly curved ditch at its foot, a curtain wall around that plateau with its gate on the south-west edge, the **Halsgraben as a notch cut from the east** (no bridge — the original access climbs the south edge in switchbacks), a spiral ramp cut up the west face from plateau to summit, and the one or two small buildings leaning at the rock head's west foot.
- **Pure terrain module contract**: every load-bearing number and function lives in `js/world/castleterrain.js` — `groundH`, `tint`, `staticColliders`, `routeSamples`, `spiralNearest`, `spiralCenterline`, `inPlateau`, `southPathNearest` plus the layout constants (`CREST`, `PAD`, `PLATEAU`, `GRABEN`, `SPUR`, `DITCH`, `SPIRAL`, `WALL`, `GATE`, `TOWER`, `HUTS`, `SOUTH_PATH`, `PATH`, `SPAWN`). The module imports **no three.js**, so `tests/castle-layout.test.mjs` imports the exact functions the mesh uses (no mirrored-math drift) and `tests/castle-layout.test.mjs` is the only place the terrain math is asserted. `castle.js` must keep importing from it (`scene-uses-pure-terrain-module` pin); scene-only props (torches) register extra colliders in the scene, and those must stay clear of `routeSamples`.
- **One closed-form height field**: the ridge (`CREST` keyframes), triangular plateau shelf, eastern spur, yard pad, graben notch, spiral carve and south path are all `groundH` zones blended by smoothstep. The yard pad (`PAD.y = 31.9`, r < 7.5, fade 4) is the rock head's flat summit and the keep stump's floor; the graben mask is multiplied by `(1 - padM)` so the notch can never eat the yard; the plateau triangle's east edge stops at x = −13 so the spiral corridor fits in the gap between shelf and pad without overlapping either.
- **Flatness pins**: `yard-pad-flat` and `plateau-flat` sample the pad disc and the shelf interior (skipping the ramp mouth and gate terrace, which cut those rims on purpose) and require < 0.05 m deviation — a regressed blend shows up as a tilted yard or shelf.
- **Routes**: `routeSamples()` is the single walkable spine (valley track → switchbacks → curtain-wall gate → spiral foot → spiral → ring gate → yard), used by the tests (walking legs ≤ 45 %, the spiral is a cut stair allowed ≤ 150 %, clear of colliders) and by the scene's scatter/forest exclusions and by `castle-smoke.mjs`, which walks it end to end. Boulder scatter rejects samples within ~3.2 m of the route.
- **Curtain wall as rubble trace**: `WALL` anchors trace the plateau rim (north return, NW front, SW edge) and the scene dresses them as low Nagelfluh stones — "only weak traces remain" in the survey; `GATE = { seg, t, half }` is the opening on segment 2 where the south path arrives, and `gate-open` / `wall-clears-spiral` pin that the gap stays open and the ramp never crosses the wall.
- **Dressing rules from the photos**: boulders and kerb stones are placed as irregular clusters with gaps — a single-file chain or an even sprinkle reads as poured gravel / a boulder stream, not as fallen Nagelfluh; the access path is only a faint trodden trace (`dirtWeight()` caps the dirt blend at 0.4, the old 0.85 ribbon read as a brown landmass that is in neither the map nor the photos); the scree gully below the plateau tip stays open of pines (`inScreeGully()`); forest placement is deterministic (`forestPositions()`, seeded) so the test suite can pin that pines respect the openings.
- **Interaction**: no digging here — `E` at the stump door ("listen to the tower") plays a lore line via `onPress('KeyE')`; `onEnter()` narrates four lines over 24 s. Spawn is on the valley track at the head of the south switchbacks (`SPAWN`, yaw −0.35) facing the gate.
- **Music**: `PROFILES.castle` in `js/audio/music.js` — all-synth (no samples): Dm→Bb drone, sub bed, war-drum pulse (`d1 d1 f1`), a lone horn call (`a3→d4`), loophole ghost notes, torch crackle and wind; `tests/music.test.mjs` pins the all-synth and horn-call/drum motif so the profile can't regress to silence or lose its identity.

### Three.js Integration
- All modules properly import Three.js
- Consistent use of Three.js modules and components
- Performance optimized rendering pipeline

### Generative Music (Strudel)
- **Strudel Engine**: Scene music is generated live in the browser with [Strudel](https://strudel.cc) (`@strudel/web`), a JavaScript implementation of the Tidal Cycles pattern language.
- **Pattern Profiles**: Each scene provides a music profile `{ name, code }` via `getMusicProfile()`. The `code` string is idiomatic Strudel (mini-notation patterns, effects, signals) and is played with `evaluate()`.
- **All Synths, No Samples**: Patterns use only Strudel's built-in synths (waveforms, FM, noise, `crackle`) — no external sample downloads.
- **Lazy Loading**: The Strudel bundle (~400 KB) is injected from a CDN on the first `musicEngine.start()` call (the "Begin the walk" click), satisfying the browser autoplay policy.
- **Graceful Degradation**: If the CDN fails, music is silently disabled (warning in console) and the game keeps working; the next scene entry retries.
- **License Note**: Strudel is AGPL-3.0. Public distribution of this game requires an AGPL-compatible license for the whole application.

## How to Add New Scenes

1. Create a new scene file in `js/scenes/` with a class that extends `BaseScene` (from `js/scenes/base.js`)
2. Implement the required methods:
   - `initScene()` - Initialize scene-specific components
   - `getMusicProfile()` - Return a `{ name, code }` Strudel profile (see `PROFILES` in `js/audio/music.js`)
3. Add the scene to the scene manager in `main.js`
4. Add scene selection event listeners (if applicable for the menu)

## Key Technical Details

### Core Systems
- `gameState` - Central game state management
- `initRenderer()` - Initializes WebGL renderer
- `initCamera()` - Sets up perspective camera
- `initControls()` - Configures pointer lock controls

### Scene Structure
- All scenes extend `BaseScene` class
- Each scene provides `initScene()` method
- Scene data includes: name, key, sub, spawn position, groundY function, collide function, and ticks

### Game Loop Components
- Animation frame handling
- Input processing
- Scene rendering
- Physics simulation

### Music System (`js/audio/music.js`)
- **`PROFILES`**: Map of scene key → `{ name, code }`. Each `code` string is a complete Strudel snippet starting with `setcpm(...)` and containing a `stack(...)` of pattern layers.
- **`musicEngine` singleton** (exported): same API as before — `start()`, `transitionTo(profile)`, `stop()`. `main.js` calls these on scene entry/exit; no changes were needed there.
- `BaseScene.getMusicProfile()` defaults to `PROFILES[this.key] || null`; a scene only overrides it when its key doesn't match the profile or it needs tuning.
- **Initialization sequence** (`ensureReady()`): inject CDN script → `window.initStrudel()` → install tempo shim → `window.strudel.initAudio()` (resumes the AudioContext; the start-button click provides user activation) → wait for the bundle's prebake to install pattern globals (`note`, `s`, `evaluate`, ...).
- **Tempo shim** (`installTempoShim()`): `@strudel/web` does NOT install `setcpm`/`setcps` globally (only the REPL does), and the scheduler instance is private. The shim hooks `Cyclist.prototype.setPattern` (called by every `Pattern.play()`) to capture the scheduler, then exposes `setcpm`/`setcps` that call `scheduler.setCps()` with the same semantics as the REPL (`setcpm(x)` → `setCps(x/60)`). If a pattern calls `setcpm` before its first play, the value is stored as `window.__nfPendingCps` and applied when the scheduler is captured.
- **Transitions**: `transitionTo()` calls `hush()` then `evaluate(code)` — an instant swap. Scene switches every 30 s therefore restart the soundtrack from the top of its cycle.
- **Style note**: the `hills` profile emulates the cold, echo-drenched ambient of The Cure's *Seventeen Seconds* (slow Dm drones, bass pulse, delay-swallowed motifs, heavy reverb).
- **Stop**: `stop()` (ESC → menu) calls `hush()`.
- **Samples**: `@strudel/web` 1.0.3 ships no default sample maps (`registerSoundfonts()` is disabled in its prebake), so samples are streamed at play time. The hills profile registers a clean electric guitar from Dirt-Samples via `samples({ gtr: '<url>' })`; the transpiler wraps that call in `await`, and `ensureReady()` warms the URL once per session so scene switches don't stall on the fetch (subsequent registrations are cache hits). Gotchas: sample URLs must be **single-quoted** inside profile code — double quotes are rewritten to mini-notation parsing and fail on `/`. The `s()` argument is a plain sound name only (`/speed` suffixes work): put rests, alternations and chords inside `note("...")` and combine with `.s("gtr")`, which tunes the sample per note. Samples need network access at play time. Dirt-Samples has no explicit LICENSE file; verify terms before public distribution.
- **Editing patterns**: patterns can be tweaked directly in the `PROFILES` code strings. Useful Strudel controls used here: `.s()` (waveform/noise source), `.attack()/.decay()/.sustain()/.release()` (envelope), `.lpf()/.lpq()` (filter), `.gain()`, `.room()` (reverb), `.delay()`, `.fm()/.fmh()` (FM synthesis), `sine.range(...).slow(n)` / per-pattern LFO signals, and Tidal mini-notation (`~` rest, `[]` chords, `<>` alternation, `*` speed-up). Full docs: https://strudel.cc/workshop/getting-started/

## Best Practices

1. **Module Imports**: Always import Three.js and other dependencies at the top of modules
2. **Consistent APIs**: Follow the scene interface pattern for all new scenes
3. **Performance**: Minimize object creation in animation loops
4. **Error Handling**: Wrap async operations in try/catch blocks where appropriate
5. **State Management**: Use `gameState` for global state that needs to be shared
6. **Music Patterns**: Keep Strudel profiles in `PROFILES` (js/audio/music.js), referenced from each scene's `getMusicProfile()` — scenes never build patterns themselves

## External Dependencies (CDN, no build step)

| Dependency | Source | Loaded | License |
|---|---|---|---|
| three.js 0.160.0 | unpkg.com (importmap in index.html) | Page load | MIT |
| @strudel/web 1.0.3 | unpkg.com (injected by js/audio/music.js) | First "Begin the walk" click | AGPL-3.0 |
| Dirt-Samples `gtr/0001_cleanC.wav` | raw.githubusercontent.com (tidalcycles/dirt-samples) | Hills profile, first use | No LICENSE file — verify before distributing |

- The project has **no bundler/build step** — everything runs as native ES modules.
- An **internet connection is required** at runtime.
- Strudel's version is **pinned** in `js/audio/music.js` (`STRUDEL_SRC`) because the game relies on internal details (private scheduler, `Cyclist` prototype) via the tempo shim. If upgrading the Strudel version, re-verify `installTempoShim()` and the `evaluate()` behavior.
- **AGPL-3.0 obligation**: distributing this game publicly requires releasing the whole application under an AGPL-compatible license (Strudel's terms).

## Running the Project

1. Start HTTP server (from the project root):
   ```bash
   npx http-server -p 8000
   ```

2. Access at http://localhost:8000 (requires internet for the three.js and Strudel CDNs)

3. Music verification checklist:
   - Click "Begin the walk" → ambient soundtrack starts within a couple of seconds
   - Press `1`–`6` or wait 30 s → soundtrack swaps instantly per scene
   - Press `ESC` → music stops; picking a scene restarts it
   - Console shows no `Strudel pattern error` or `Strudel music unavailable` warnings

## Automated Tests

**Run after any change that touches `js/` — at minimum `npm test`:**

```bash
npm test    # syntax-check every module + deterministic per-scene layout checks (no dependencies)
npm run smoke       # optional, heavy: headless Chromium walks the ridgeway scene and pixel-checks frames
npm run smoke:town  # optional, heavy: THE QUIET TOWN walkthrough + in-page lamp-placement assertion
npm run smoke:castle # optional, heavy: BURG DIESSENBERG walkthrough — walks the route spine end to end
npm run views:castle # dev-only: 12 posed screenshots of the castle scene for visual iteration
```

- `npm test` is fast, dependency-free and reproducible. It runs one deterministic suite per scene
  (`tests/<scene>-layout.test.mjs`, picked up automatically by `tests/run.mjs`): THE RIDGEWAY
  walkability (stair rises ≤ the movement snap, terrain-consistent, forest/fireflies/shrubs inside
  their side rules), THE OLD FOREST (lake zone owns the height field — water-disc rim buried in
  terrain on every side, a waterline inside the disc in all 144 directions, bank above water,
  push-out ring contains the water surface, tree ring avoids lake and clearing, props on dry
  land), THE STEEP HILL (farmhouse foundation,
  door mesh on the collision face + interact point on the visible door, hint reachability, summit
  grove fills its tree cap, terrain continuous across the hill radius — no skirt cliff, playable
  slope), THE HOLLOW GRAVEYARD (grave grid inside the fence with safe spacing, south→north dig
  order, disjoint colliders, clear spawn, shovel on the dirt patch, fireflies inside
  the fence, spawn faces the shovel), THE QUIET TOWN (grid constants, segmented road surfaces so
  nothing z-fights at intersections, geometric lamp/dash rules, plaza furniture radii, cars on
  carriageways, park rejection rect) and BURG DIESSENBERG (the route spine walkable end to end —
  walking legs ≤ 45 % and the spiral stair ≤ 150 %, clear of colliders — yard pad and plateau
  shelf flat, graben deep and stopping at the rock head, spiral flush at foot and head, curtain
  wall gate open and clearing the ramp, huts on the shelf, spawn on the track facing the gate,
  Falkenfluh backdrop south).
  Layout constants are regex-extracted from the scene sources — except the castle suite, which
  imports `js/world/castleterrain.js` directly, so its math cannot drift from the mesh — so
  retyping one fails the test loudly; if you restructure a scene's mirrored math (`shelf`,
  `keepOut`, `groundH`…), update the matching test file too. See `tests/README.md` for the full
  list of checks per scene.
- `npm run smoke` needs a running server (`npm run dev`) plus Playwright (already a devDependency)
  with Chromium installed (`npx playwright install --with-deps chromium`). Screenshots and the result
  JSON land in gitignored `tests/out/`. It fails on any page/console error, blank frames, a camera
  that never moved during the walk, or a frozen render loop at the end. Holding W blindly can stall
  against a tree — normal gameplay; the test asserts movement happened and the scene stays alive.
- `npm run smoke:town` is the same harness for THE QUIET TOWN, plus placement assertions: it builds
  a fresh `TownScene` in-page and checks every streetlight pole stands on a sidewalk strip, never in
  a carriageway (the intersection-lamp regression), and drives the sitting controller against the
  real `gameState` — the four plaza benches are registered seats and a sit/stand round-trip drops
  the camera to seat height (`seatY + eye`) and back.
- `npm run smoke:castle` is the same harness for BURG DIESSENBERG (key `6`): it follows the
  route spine exported by the terrain module — valley track, plateau gate, spiral ramp, summit
  yard — steering between waypoints with **position-polled** phases (headless SwiftShader renders
  at a few fps, so fixed-time W holds under-walk badly), asserts the player ended at the route
  end (`route-walked-end-to-end`), crossed the plateau shelf and climbed to the pad, keeps the
  frame checks and the scene-reuse check (leave to THE OLD FOREST and back), and fails on dark
  frames — the regression guard for scenery placed on the walking line.
- Details: `tests/README.md`.

**Continuous Integration** — `.github/workflows/cicd.yml` runs on every push (plus on demand via the Actions tab) as two test jobs plus a deploy job gated on both. `test` runs `npm test` with no install step (every test import is a Node built-in). `smoke` runs the Playwright walkthroughs end to end: `npm ci`, `npx playwright install --with-deps chromium`, a temporary `http-server` on port 8000 (the walkthroughs' default), then `npm run smoke` + `npm run smoke:town` + `npm run smoke:castle`, uploading `tests/out/` (screenshots + JSON results) as an artifact on failure. Workflow-level concurrency (a newer push cancels an in-progress run) and per-job timeouts apply to every job; the read-only default token is overridden only by `deploy`, which additionally needs `pages: write` + `id-token: write`. Both jobs install Node via `node-version-file: .nvmrc`, so CI runs exactly the version pinned in `/.nvmrc` — the same file `nvm use` reads locally. When upgrading Node, bump `.nvmrc`; it is the single source of truth for the CI/local version match. Because CI runners have no GPU, the smoke scripts launch Chromium with `--enable-unsafe-swiftshader` (software WebGL) whenever `CI` is set — GitHub Actions sets that automatically; local runs are unaffected. To extend: a new smoke walkthrough is one `npm run smoke:<scene>` line in the smoke job; a new deterministic check belongs in a `tests/<scene>-layout.test.mjs` suite (`tests/run.mjs` picks up every `*.test.mjs` automatically, so no workflow change is needed); a new test category is a new job. Per the agent instructions above, the workflow has no automated tests of its own; a YAML syntax check is sufficient when editing it.

## Deployment

The game is a static site with no build step, published for free on **GitHub Pages** at `https://ivogra.github.io/vibeslop/`. Deployment lives in `.github/workflows/cicd.yml` as the `deploy` job: `needs: [test, smoke]` skips it unless the full pipeline is green, and `if: github.ref == 'refs/heads/main'` means only `main` ever ships. It stages just `index.html`, `styles.css` and `js/` into `_site/` (tests, configs and docs stay unpublished) and publishes with `actions/upload-pages-artifact` + `actions/deploy-pages` — keep both on the **same major version** (v5 today): mixing majors breaks artifact lookup. No `.nojekyll` is needed — artifact-based Pages deployments are served as-is, Jekyll never runs. **One-time repo setup**: Settings → Pages → Source → **GitHub Actions**; until it's set, the deploy job fails with a clear error. Manual redeploy without a push: Actions tab → Tests → *Run workflow* (on `main`).

## Extending the Project

### Adding New Scenes
1. Create a new scene file following the existing pattern
2. Extend `BaseScene` class
3. Implement scene-specific logic
4. Register the scene in `main.js`

### Adding New Features
1. For rendering features: Add to scene-specific modules
2. For game logic: Add to `core.js` or `main.js`
3. For input handling: Add to event listeners in `main.js`

## Performance Considerations

1. Reuse objects when possible
2. Minimize DOM operations
3. Optimize shader materials
4. Use instanced rendering for repeated objects

## File Organization Rules

1. All Three.js imports must use the standard importmap
2. Scene classes live in `js/scenes/` — one file per scene, extending `BaseScene` from `js/scenes/base.js`
3. Shared content builders live in `js/world/`, the music engine in `js/audio/`, small helpers in `js/utils/`; core and entry modules stay at the top of `js/`
4. Main coordination logic in `js/main.js`
5. All modules should export their functionality clearly
