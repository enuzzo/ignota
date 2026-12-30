# Vita Ignota (ignota)

A real-time generator of impossible creatures, shot like macro photography: sharp subject,
background melting into bokeh, living translucent matter. Open source (MIT), by Netmilk Studio.
Every creature comes from a deterministic genome and has a shareable link.

## Commands

- `npm run dev`: dev server, also on the local network (`--host`), for phones.
- `npm run typecheck`: TypeScript strict, no emit.
- `npm run build`: typecheck, then production build to `dist/`.
- `npm run bench`: headless frame-time measurement per quality tier (needs
  `npx playwright-core install chromium` once). Writes `bench-out/`.
- `node tools/builds.mjs [aquatic|micro|terrestrial|all] [families]`: builds hundreds of seeds of each family without
  a browser and lists those that fail. `--save` before a change and `--against` after it prove that no seed changed.
- `node tools/joined.mjs [aquatic|micro|terrestrial|all] [families] --count=300`: everything is joined to everything. Lists every part that
  stands off the body, at rest, as the animal moves and after a touch; about 3 seconds of CPU per animal.
- `node tools/afloat.mjs [tanks]`: the same for the tanks. Lists stones, wood, corals and leaves that touch nothing.

## Map

- `node tools/standing.mjs [families]`: every anchored animal stands on its ground. Fails when most of one is under the sand or inside
  its rock. Run it after any change to `src/creature/holdfast.ts` or `src/render/reefShape.ts`.
- `src/genome/`: genes, seed hashing, crossing, link encoding. No three.js imports here.
- `src/creature/`: turns a genome into geometry, instances and materials.
  `holdfast.ts` says who lives anchored and to what, `grip.ts` is the foot; `src/render/anchorage.ts` stands them on their rock
  (`reefShape.ts` draws it in a worker, `reefRock.ts` lights it).
- `src/motion/`: wave field (one definition, compiled to TSL and CPU), gaits, behaviour. `rig.ts` gives real bones to the armoured
  swimmers (`crust.ts`, bodies in `creature/plans/crust.ts` and `spine.ts`); `den.ts` and `organ.ts` are what a touch closes or beats.
- `src/render/`: lens (physical camera), pipeline (passes), depth of field, grade, pacer. `understudy.ts` makes the next creature
  ready behind the one on the screen; what a build writes for all to read hangs in `creature/wardrobe.ts` (`tools/understudy.mjs`
  finds what does not). Work longer than a frame is a generator that yields (`slices.ts`).
  On land: `terrain.ts` is the ground, `distance.ts` the far world, `canopy.ts` and `shelter.ts` the light that reaches the floor.
- `src/aquarium/`: the live tanks. `swimVertex.ts`, `gaits.ts` and `nature/stream.ts` are how a fish moves, `fish.ts` how it looks.
  `feed.ts` is the food, `nature/appetite.ts` who goes for it (`docs/FEEDING.md`). `nature/bodies.ts` keeps fish out of one another,
  `nature/rites.ts` is what they do together and at night. Shrimps and snails walk in `grazers/` (`limbs.ts` plants the feet).
  `sunprint.ts` is the light: the scenery photographed from the lamp, read once per pixel. `darkroom.ts` is the print.
  Every fish has a plate in `specimens/`: `cast.ts` builds the body from it, `face.ts` its head from the mouth outwards, `pelt.ts` lights it.
  `scapes/madrepore.ts` grows the stony corals of the masters' reefs; `coral.ts` those of the first reef.
  `room.ts` is what stands round the glass (cabinet, wall, floor), traced in one plate. The Ignota tanks are planted by `scapes/habits.ts`
  (what grows), `carpet.ts` (how near it is drawn), `strings.ts`, `shell.ts`, `spores.ts` and `moment.ts` (their one slow event).
  `scapes/joints.ts` hides the seams of a layout: litter, pebbles and moss where stone, wood and ground meet.
- `src/flora/`: the land. `garden.ts` holds the first families (lantern, tuft, maw); `terra/` the woven ones: `weave.ts` draws a specimen
  as one mesh, `born.ts` grows one part out of another, `bough.ts` is the fallen wood that lichens and orchids live on, `living.ts` lights and moves it, `bones.ts` walks the animals, `places.ts` is where they live, `families/` one file each.
  Legs: `legs.ts` (joints and limits), `footing.ts` (what a foot can stand on), `families/crawlerGait.ts` (the wave of many legs),
  `gauge.ts` (what an animal tells the checks). `setting.ts` furnishes the place of each animal.
  `tools/land-look.mjs` photographs any seeds, near, far, touched or over time.
  `lane.ts` sinks what stands between the lens and an animal; `tools/land-round.mjs` photographs seeds from every side, two builds side by side.
- `src/entry.ts` opens one of three doors (creatures `main.ts`, tanks `aquarium/tank.ts`, gallery). A static import from one world into another puts it on everybody's first load: use `import()`.
- The loader is inline in `index.html`; `src/render/rehearse.ts` keeps the screen moving, `src/ui/etch.ts` makes its lines.
- `src/ui/`: hand-written HTML and CSS controls. lil-gui only behind `?debug`. The interface is one flat sheet with a window on the
  picture (`#pane`), printed in the two inks of the animal or the tank (`inks.ts`; `--page` and `--ink` are the only colours, and nothing
  else sets one). Everything stands on one margin, `--m`; sizes are the tokens at the head of `ui.css`. The big buttons live in `#acts`,
  the one of the panel (`panel.ts`) too: filled is what one comes for, outlined opens and closes. `doors.ts` is the menu at the top (its drawings:
  `tools/etch-kinds.mjs`), `strip.ts` the drawer: tanks are photographs, families are drawings that change (`forms.ts`, reliefs by
  `tools/forms.mjs`: run it for a family whose looks change), `wall.ts` everything at once. `guide.ts` is the welcome and the
  guide, `vignettes.ts` its small scenes, `tries.ts` what "try it now" does. `tongue.ts` alone decides the language:
  English for everybody, whatever the browser speaks, Italian only behind its button (`?lang=it`).
  `home.ts` is the picture of the launch from a home screen (the splash itself is in `index.html`; `tools/mark.mjs` makes the icons from
  its `mark()`), `touch.ts` keeps iOS from enlarging the page, `turn.ts` asks for a phone on its side.
- `how/` and `src/story/`: the page that tells how a creature is made. It runs the real engine in a frame (`?cutout`, `presenter()` in
  `main.ts`) and the real rules of the fish (`aquarium/gaits.ts`, `nature/regard.ts`): change those and the page tells the new truth.
  Every chapter is whole without the engine: its animals are stills in `public/story/` (`stills.ts`), and the living one takes over in the
  same pose (`engine.ts`). After a change to the look of those animals (their seeds are in `stills.json`), of the water or of the framing, take them again with
  `tools/story-stills.mjs`. `settle.ts` is the scrolling: run `tools/story-scroll.mjs` after touching it, in Chrome and in WebKit.
  `tools/story-load.mjs` measures the first whole chapter, `tools/story-look.mjs` photographs all of them. The way in is `made()` in `ui/doors.ts`.
- `src/micro/`: the microscope. `scope.ts` chooses the magnification: a form whose size varies tells its `reach` (`life.ts`), and
  `tools/micro-size.mjs` measures how much of the field each one fills. Run it after a change to a form's size.
- `tools/`: bench and other scripts. `docs/`: REFERENCE-NOTES.md, DECISIONS.md, `library/INDEX.md` (the studies behind each choice).
- Checks of movement, without a browser: `gait-check.mjs` (walker, crawler), `feeler-check.mjs`, `crust-check.mjs` (armoured swimmers, shrimps, barnacles),
  `soft-check.mjs` (bells, tentacles, arms), `aquarium-contact.mjs` and `aquarium-habits.mjs` (fish),
  `ride-check.mjs` (the view through the eyes of a fish: `glide.ts` carries the lens). Run the one of the animal you
  touch before and after: no leg, tentacle or fish may pass through another body.

## Constraints (not negotiable)

1. 60 fps: 16.6 ms per frame on integrated graphics and mid-range phones. If an effect does
   not fit, the effect degrades (quality tier, resolution), never the frame rate. Measure
   with `npm run bench` before and after any render change.
2. Code is always written from scratch. The reference (drschizzo/creatures, no licence) is
   studied and improved on, never copied or translated line by line. Keep it outside the repo.
3. Dependencies stay minimal: three, lil-gui (debug only). Each new package needs a one-line
   justification in its commit message.
4. Writing: English for code, comments, commits and docs. Never use em-dashes or en-dashes
   anywhere: hyphens, commas, colons, parentheses only. UI vocabulary comes from naturalists'
   labels: "Ignota sp. <seed>", "sp. nov.", "Ignota <seed> × <seed>".
5. No explanatory text over the picture. If a control needs explaining, redesign it. Words that explain live in two places only: the guide
   (`src/ui/guide.ts`) and the story (`how/`). A new control or feature gets its tip in the guide, in Italian and English, with its scene.
6. Touch and mouse are equals: every action must work with both.
7. Same seed, same creature, forever. A gene value is `hash(seed, gene, field)`: never draw
   from a shared sequential stream, never reorder or rename existing gene fields.

## Renderer notes an agent cannot guess

- WebGPURenderer with TSL. It falls back to WebGL2 by itself: test every render change with
  `?webgl` (forces the fallback) as well as the default.
- On the fallback: no MSAA on off-screen targets, no compute shaders, no depth readback.
  Autofocus therefore lives on the GPU (1x1 ping-pong target), never read back.
- Quality tiers are `high`, `medium`, `low` (`?tier=` forces one). The pacer moves resolution
  first, then the tier.
- `?debug` shows the frame counter and lil-gui. `?bench` exposes `window.__ignota.bench()`.

## Version

Every screen shows `YYYYMMDD-HHMM hash` at the bottom right (commit time, Europe/Rome), also served
as `version.txt`. New full-screen layers must keep it visible. After a push, check that the live
`version.txt` shows your commit.

## Before calling a change finished

1. `npm run typecheck` and `npm run build` pass.
2. You saw it run in a browser, on both backends (`?webgl`), with no console errors.
3. Render or motion change: `npm run bench` numbers are in the commit message or the PR.
4. A choice that someone could later ask "why?" about has a dated line in `docs/DECISIONS.md`.

## Commits

Small and descriptive, imperative mood, English: `lens: derive field of view from extension`.
Prefix with the area (`genome`, `creature`, `motion`, `lens`, `render`, `ui`, `tools`, `docs`).

## Do not

- Do not copy or translate reference code, and do not vendor it into the repo.
- Do not add a UI framework, a physics engine or a post-processing library.
- Do not lower the frame rate cap or add frame skipping to hide a slow effect.
- Do not clamp highlights before the depth of field: bright points must open into discs.
- Do not read pixels back from the GPU in the frame loop.
- Do not add text that explains the interface.
