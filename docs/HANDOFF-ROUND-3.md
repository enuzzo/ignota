# Handoff: round 3 (2026-12-12)

For the model that takes over VITA IGNOTA next (GPT 6.3 Astra, through the Codex CLI). Read this
file whole, then AGENTS.md, before touching code. Everything you need is in this repo or on
this Mac. Nothing here is optional reading: the owner judges by eye, and most of the mistakes of
the last two rounds came from skipping a reference or a rule.

## 0. How to work this round

- **Use persistent thinking from start to finish.** Keep one running plan and one running list
  of what you saw, measured and decided across the whole round. Do not re-derive what is written
  here or in docs/. Revisit the plan after every verified step.
- **Look before you claim.** Every change is checked as a picture on the real GPU (tools below),
  on WebGPU and on `?webgl`, against the reference it answers to.
- **Describe the reference in 3D first.** For each subject: describe the reference minutely, piece
  by piece, as a 3D object. Give the parts and their count, proportions in body lengths, the
  cross-sections, how each part is attached, the material per part (opacity, scatter colour,
  gloss, glow), the light and the camera. Then check that description against the code and
  against the render, line by line. If the code cannot produce that description, **rebuild it
  from scratch**. The owner said it plainly: do not be afraid to start again.
- **Adversarial review before the owner sees anything.** Run a fresh, independent session (a new
  `codex exec` with no history) with the reference and the render side by side. Ask it to find
  everything still missing, with zero bias, ranked by visual weight, and no compliments. Fix,
  then review again. Only then show the owner.
- **Generate images whenever they help.** Use image_gen for specimen sheets of a reference
  (orthographic views, parts, cross-sections), for backdrop plates, and for concepts of new
  creatures. Earlier rounds did this with good results (review/specimen/, src/flora/plates).
- **Measure everything.** Run `npm run bench` before and after any render or motion change, with
  the numbers in the commit. The frame rate is 60 fps on integrated graphics and phones, and it
  is never traded away.
- **Commit small, push to main after each verified step.** Pages deploys main to
  https://enuzzo.github.io/ignota/. The owner allowed this without asking.

## 1. The owner

- He speaks Italian. Write to him in Italian, briefly. Code, comments, commits and docs are in
  English, with no em or en dashes anywhere (AGENTS.md rule 4).
- **He cannot choose what he cannot see.** Every visual question goes on a web page made for that
  one question, under `review/` (gitignored, local only). That page shows the options as large
  pictures side by side, gives a before/after as one frame with a draggable bar
  (`review/slider.js`), and gives each choice a comment box (`review/comments.js`). It shows the
  matching reference next to each item, and it is linked from `review/scegli.html`, headed
  "SCEGLI". Serve it from the repo root: `python3 -m http.server 5180 --bind 127.0.0.1`.
  Pattern to copy: `review/vota-2.html` (14 votes in 5 blocks, one page). He often votes from
  home, so batch the questions of a round into one page.
- He wants photographic credibility above all: real macro photography of animals that do not
  exist. "Cheap", "fake", "Photoshop circles", "Euclidean, drawn with a ruler" are the words he
  used to reject things. Organic, wet, lit through, irregular, lived-in is what he approved.
- Votes, round 2 (2026-12-12), all positive:

| Area | Items | Vote |
|---|---|---|
| Plants | lantern, tuft | ok |
| Grounds | desert, moss, lantern leaves | ok |
| Deep sea | veiled sp. 100405 (both zooms), angel 173850, smooth medusa 100049, pinker sp. 4 | meglio |
| Velifer | sp. 69, sp. 199 | tengo |
| Particles | motion, clear water | meglio |

  "Meglio" means better but still short of the reference: keep the direction and go further.

## 2. What exists (state at 9951f8d)

Read in this order: AGENTS.md, docs/DECISIONS.md (every choice, dated), docs/library/INDEX.md, then
the notes for your area.

| Area | Code | Notes |
|---|---|---|
| Genome (seed to genes, frozen) | src/genome/genome.ts, hash.ts | DECISIONS.md |
| Body plans (10 kinds: swimmer, tube, bell, trumpet, urchin, frond, spiral, flora, drifter, sporangia; plus the velifer and the curler inside slices) | src/creature/plans.ts (2400 lines), parts.ts, elements.ts, coat.ts, frill.ts, shape.ts | FORM-NOTES.md, FAUNA-NOTES.md, BIOLOGY-NOTES.md |
| Skin, colour, liveries, photophores | material.ts, palette.ts, livery.ts, photophores.ts, micro.ts, flesh.ts | LIVERIES.md, REALISM-PLAN.md |
| Flora (lantern, tuft, trumpet anemone; jaws unreachable) | src/flora/garden.ts, shapes.ts, materials.ts, carpet.ts, plates/ | ALIEN-FLORA.md, FLORA-REBUILD.md, docs/flora-specs/ |
| Land stage, soils, moss | src/render/land.ts, landStage.ts, ground.ts, soil.ts, moss.ts, terrain.ts | library/small-terrain.md |
| Water, studio, light | src/render/stage.ts, water.ts, softShadow.ts | SHALLOW-LIGHT.md, library/underwater-look.md, background-water.md |
| Camera, depth of field, post | src/render/lens.ts, pipeline.ts, pacer.ts, fringe.ts | reference-notes/rendering.md |
| Marine snow | src/render/motes.ts | library/suspended-particles.md |
| Motion | src/motion/field.ts, sway.ts, behaviour.ts | MOTION-PLAN.md, MOTION-MATH.md, library/jellyfish-swimming.md, marine-locomotion.md, terrestrial-gaits.md |
| UI and plate export | src/ui/ui.ts, plate.ts | AGENTS.md rules 5 and 6 |

The genome rule that breaks things when it is ignored: **same seed, same creature, forever.**
- Genes are `hash(seed, gene, field)`. Fields are only ever appended.
- `PLAN_FORMS` bounds never move: a new plan takes a slice by splitting an existing one.
- `AQUATIC_SEEDS = 999999` and `LAND_SHARE = 0.4` are frozen. Seeds up to 999999 are aquatic
  forever. Of the seven-digit seeds above that, 40 percent live on land.
- Flora are land seeds whose plan unit falls in the flora slice. Known good seeds: 1000071
  lantern, 1000018 tuft, 1000010 maw slot (now the trumpet anemone).

Review switches still in the code, now voted and safe to remove (with the code paths they keep
alive): `?veli=prima`, `?velifer=prima` (plans.ts), `?fauna2=prima` (palette.ts), `?pelle=prima`
(micro.ts), `?acqua=prima` (stage.ts). Keep `?luce`, `?terra`, `?suolo`, `?tier`, `?webgl`,
`?debug`, `?bench`. Untracked scratch files in tools/ (`.diag-scratch.mjs`, `.petals-tw.mjs`,
`.shots-scratch.mjs`) belong to the last round: read them, then delete them.

## 3. References (private, never commit them)

- `refs/midjourney/`: the owner's own Midjourney archive (gitignored).
  - `refs/midjourney/scelti/` holds the 65 images he picked; their list is in
    `refs/midjourney/scelti.txt`. About 40 are underwater: deep-sea hybrids, cobalt with a coral
    flush, layered veils, photophores.
  - Alien plants are grouped into eight families on `refs/midjourney/famiglie.html`, and
    docs/ALIEN-FLORA.md describes them by id (#15 and so on).
- `review/abisso/ref*.jpg`: the deep-sea set used in round 2. Ref36 is the veiled, leopard-spotted
  animal, ref38 the smooth medusa.
- `review/fauna2/ref/veli-*.jpg`: the veiled swimmers (the velifer answers these).
- `review/fauna5/ref-crest-*.jpg`, `review/flora/ref-*.jpg`, `review/specimen/` (Codex specimen
  sheets), `review/suoli3/mj-*.jpg` (soils).
- The original inspiration, drschizzo/creatures (no licence): study only. It is never copied or
  translated (AGENTS.md rule 2). Our notes on it are in docs/reference-notes/.

## 4. The round: what is missing

In priority order. Items 1 and 2 are new features. Items 3 to 7 raise everything that exists. Be
ambitious: the owner wants to see what you can do.

### 4.1 Biome switch (new UI)

A control to choose which world new species come from: **aquatic, terrestrial, micro, both
(aquatic and terrestrial), random (all)**.

- **Never change what a seed is.** The switch filters which seeds the sp. nov. button draws:
  `newSeed()` redraws until the seed's habitat is in the chosen set. A shared link still opens
  its own creature, whatever the switch says.
- The choice persists, in localStorage and in a URL parameter.
- No explanatory text (AGENTS.md rule 5). Use naturalists' words that match the existing label
  (`hab. aquatica`, `hab. terrestris`), for example `aquatica`, `terrestris`, `microscopica`,
  `utraque`, `omnis`, or a small set of glyphs. Mouse and touch are equals (rule 6).
- Test on a phone-sized viewport too.
- Make it a SCEGLI page with two or three designs of the control for the owner to pick from.

### 4.2 A new biome: micro (viruses, bacteria, microscopic creatures)

The third habitat, as seen through instruments: mainly the **colourised scanning electron
micrograph**, and possibly also light microscopy (darkfield, DIC, phase contrast) as a second
look.

- **Subjects.** Model them on real biology, then make them impossible:
  - virions: icosahedral capsids, bacteriophages with head, tail and legs, spiky enveloped
    spheres, filaments;
  - bacteria: rods, cocci in chains and clusters, spirilla with flagella, biofilm;
  - diatoms and radiolarians: silica lattices;
  - ciliates, rotifers, tardigrades and amoebae.
- **Genome.**
  - Add a habitat kind `micro` without moving any existing seed. One way: the micro biome lives
    in a new seed range above `SEED_MAX` (eight digits), and `newSeed` draws from it when micro
    is allowed. Write the rule as a frozen constant with a DECISIONS line, as for land.
  - Give micro its own plan table, or slices of new plan kinds, and its own frozen surface and
    instrument lists.
- **Look (the SEM camera).**
  - Brightness comes from surface slope and edges (secondary electrons), not from lamps: edges
    and ridges glow, flat faces facing the detector are darker, and cavities go black.
  - A detector shadow falls on one side.
  - Depth of field is enormous, unlike the macro lens.
  - Add fine scan noise and faint horizontal scan lines.
  - False colour is applied per part, as micrograph colourists do: saturated but flat, with one
    or two hues per organism.
  - The backdrop is substrate: a filter membrane with pores, a cell surface, tissue, mucus.
  - The instrument line in the corner reads like an SEM data bar: magnification, kV, a scale bar
    in µm. It replaces the 100 mm f/8 line for this biome. This is instrument chrome, not
    explanatory text.
  - Get the owner's approval of the look on a SCEGLI page before building many organisms.
- **Motion at low Reynolds number** (no inertia, Purcell's scallop theorem):
  - helical flagella that rotate;
  - cilia beating in metachronal waves;
  - run-and-tumble steering;
  - Brownian jitter for the smallest things;
  - amoeboid crawling;
  - a tardigrade's slow, clumsy stepping.
  Add a library file for it (docs/library/micro-motion.md) with sources, as the other library
  files do.
- Bench it like everything else: SEM shading is cheap, so the budget goes to geometry detail.

### 4.3 Match the DNA to the references, then go beyond them

- For each reference (deep-sea set, veils, the plant families, crests), find or build the genome
  region that reproduces it. Write a table, docs/REFERENCE-MATCH.md, with one row per reference:
  reference file, best seed, plan and slice, what still differs, and a score. The score comes
  from the adversarial review, plus cheap image measures: silhouette overlap after alignment,
  colour histogram distance, and the share of glow points.
- When a reference cannot be reached by any seed, the plan or the material is missing something:
  build it.
- Then go beyond the references: new body plans and hybrids that are surprising and still
  biologically credible. Every new plan takes a slice by splitting (never moving bounds), gets a
  name in FAUNA-NOTES.md, and a SCEGLI page.

### 4.4 Cameras

- Physical lens and framing (src/render/lens.ts). The references fill 1.3 to 1.6 times more of the
  frame (docs/reference-notes/app.md).
- Focus behaviour: autofocus pulls, breathing, a slow handheld drift that never feels like an
  orbit control.
- Close-up detail holds up at zoom 0.5 (see sp. 100405 at z0.5).
- Each biome gets its own instrument: macro lens on land and in water, SEM for micro.

### 4.5 Photorealism

- Open items in docs/REALISM-PLAN.md section 3: the spot key with falloff (3), wide penumbrae (8),
  contact shadows (11), and subsurface blur inside elements (12, high tier).
- The "apply next" lists of every docs/library file.
- The anemone (flora) still reads as not organic: rebuild it by the method in section 0.
- Medusae: livery and transparency, not surface bumps (owner's words).

### 4.6 Motion of every animal

Apply what is still open in MOTION-PLAN.md (M1 to M11) and the library:
- jellyfish rowing versus jetting, with the bell's travel along its axis already in;
- body waves per plan;
- ribbon fins, with the travelling wave on the veils already in;
- terrestrial gaits by Cruse's rules: a new legs.ts, if no land walker exists yet;
- secondary motion and follow-through;
- the animal displacing the marine snow, already in.

Measure motion against video of real animals, using frame tiles of our clip next to the real one.

### 4.7 Everything else raised

Every area may be rebuilt if that is what it takes. The ground, flora, deep sea, velifer and
particles all got "better", not "done".

## 5. Tools

- `npm run dev` (port 5173, also on the network), `npm run typecheck`, `npm run build`,
  `npm run bench` (needs `npx playwright-core install chromium` once).
- `node tools/stills.mjs <base-url> <out-dir> <seed> ... [--webgl] [--size=WxH] [--wait=9]` takes
  stills on the real GPU. `tools/ab-stills.mjs` takes before/after stills, and
  `tools/contact-sheet.mjs` makes contact sheets.
- `window.__ignota` (with `?bench` or `?debug`) exposes the benchmark and freeze hooks for review
  pages.
- Any script that starts Chrome by hand must:
  - pass `--use-mock-keychain`;
  - close Chrome with CDP `Browser.close`, and kill it only if it does not exit;
  - delete its temporary profile.
- Image generation: image_gen inside Codex. Keep the outputs in review/ (local) or, when they ship
  (backdrop plates), in src/ with a DECISIONS line.

## 6. Definition of done for a step

1. `npm run typecheck` and `npm run build` pass.
2. It is seen running on WebGPU and `?webgl`, with no console errors.
3. Bench numbers are in the commit, and every tier holds 60 fps.
4. Adversarial review is done and its points are answered.
5. A dated line in docs/DECISIONS.md.
6. If it is a visual choice: a SCEGLI page is ready for the owner, linked from review/scegli.html.

## 7. Notes from the outgoing sessions

Each outgoing session wrote a longer handover note. Copies are in `review/session-notes/` (local,
gitignored). Their reports, condensed:

### Ground (soils, moss)

- Last review scores: Claude 5, 5, 4.5; Codex 4, 5, 4. The work is on main (a43832f).
- Desert pebbles still read a little smooth and bean-like. They need sharper fractures and flat
  shards. Clods should cluster on the rims of the hollows, with crumbs around them.
- The tuft's moss is flat felt. It needs clumps and gaps, and contact occlusion where stems meet
  the ground.
- The lantern's moss should be darker at night.
- Possible gains: bake the bed's fine detail (occlusion, wetness) into a texture, and add mineral
  grain glints.
- Read first: the "Soils, round 3" entry in DECISIONS.md, then src/render/terrain.ts, ground.ts,
  soil.ts and src/flora/carpet.ts. Note: review/session-notes/ground-polish-2026-12-11.md.

### Flora

- The anemone (maw slot) is not rebuilt yet. Its spec is ready in docs/flora-specs/maw.txt: 16
  hooked lobes, a ribbed throat to -0.56D, a clump of 4, a felted rosette.
- Lantern: broader, overlapping petals, dew grain, a crisper cyan rim, paler leaves.
  Constraint: the petals must keep 0 crossings. tools/petals.mjs checks this during
  `npm run build`, and petal width and TWIST are coupled.
- Tuft: deeper cups, capped tips, a core glow from #FFF1F8 to #FF77B5, translucent stalks, small
  buds.
- Re-bench the lantern on WebGL high on a quiet machine. The last run was noisy (load about 9).
- Read first: docs/FLORA-REBUILD.md, then docs/flora-specs/*.txt, then src/flora/garden.ts.

### Carnivorous flora, plant grammar

- Owner's choices of 2026-12-10: keep the four built plants. Drop the carnivorous jaws and the
  neon gel orchids as families.
- His verdict was that the drafts are far from the references. He wants a **grammar of parts**:
  stems, branching, leaves, veins, patterns. The brief is
  review/session-notes/flora-language-brief.md. Its addenda carry wishes worth doing this
  round:
  - day and night biomes;
  - a shallow coral reef;
  - time of day and sea-place controls;
  - a share link that keeps zoom and camera;
  - a botanical card and an atlas;
  - a better loader;
  - tests on an iPhone.
- Not on main: the garden moss colours (`mossColours()`, commit 0c2dd59). The desert sand
  decision is still open.
- The source archive of references (/Volumes/Archivio Lavoro/...) is read-only. Work from
  refs/midjourney/ (`med/` holds resized copies).

### Fauna shapes and motion

- Curler (sp. 14, 17, 19, `curler()` in plans.ts, review/scegli-abisso-5.html): the owner has not
  voted, and both critics still say no:
  - no volume in the jaw;
  - the eye is not sunk in a socket;
  - the crest lobes are not raked or overlapping;
  - the flank fins read as cut paper;
  - the tail wants more turns and a finer taper.
  The last tweaks were never reviewed again.
- Not touched yet:
  - the other spirals: ammonite, knot, serpulid (sp. 5, 12, 16);
  - urchins, trumpets, fronds, tubes, radiolarian and siphonophore;
  - the ref24 petal-fin swimmer;
  - the cobalt gradient backdrop (stage.ts).
- Motion (7b779f7, behaviour.ts) was checked on stills and bench only. Nobody has watched it
  move: record clips.
- Still to take from the library: J2 (tentacles answer each pulse), J4 (a deeper squeeze for
  oblate bells), land gaits. main.ts:244 still moves the motes at a quarter of the travel
  (`waterDrift * 0.25`).
- Switches to remove: `?veli=prima` and `?velifer=prima` now. `?curler=prima` only after his
  vote.
- Read first: review/fauna-split.md (who owned which file), then review/prompt-fable-fauna.md (the
  brief).

### Research library

Top items not in code yet (full list in review/session-notes/research-library-proposals-2026-12-11.md):
1. Swim speed derived from the body wave's amplitude times its frequency. Check what 7b779f7
   already covers.
2. No land walker moves yet. Write legs.ts: a tripod or metachronal gait, planted feet, duty
   factor about 0.6.
3. Motes lit by caustic columns, with forward scatter (Henyey-Greenstein g 0.55), flake glints
   and power-law sizes (suspended-particles.md 6.4 and 6.5).
4. Water: a depth-graded volume backdrop with a faint falloff of light shafts, and no extra pass.
5. Mote discs matched to the lens (6.6): needs a SCEGLI first.

### Deep-sea colours and materials

- Last work: 1fcf434 (the travelling wave on the veils), on main.
- Open: the umbrella-octopus animal of reference 38 as a species of its own. For the veiled
  species: a more rippled veil with finer striations, milkier veil roots, and a pupil in the eye.
  The spirals and the other body plans still need the same treatment.
- Code: src/creature/plans.ts (`veiled()`, `bell()`, `seaAngel()`), material.ts, livery.ts,
  palette.ts. Review switches `?fauna2=prima` and `?fauna=prima`: both voted, remove them.
- Read first: the 2026-12-11 lines of DECISIONS.md, then review/fauna-split.md.

### Terrestrial creatures

- Land plan A is on main (b27fa05): stalked sporangia on one bright moss, under light B.
- No land animal walks yet. The curler (9951f8d) and the soils came later.
- Open:
  - the owner allows a desert only with truly HD sand, written in our own TSL. No MIT or CC0
    library is fine enough at macro scale.
  - The dew drops read as opaque pale beads, not clear water.
  - On a loaded Mac, WebGL2 at the high tier ran at 30 fps on seed 1000014, and the pacer
    dropped to a lower tier. Profile it.
- Read first: the 2026-12-11 land lines of DECISIONS.md, `sporangia()` in plans.ts and
  `LAND_FORMS` in genome.ts, then src/render/moss.ts (`growMoss`, `mossColours`) and
  landStage.ts (`layMoss`).

### Aperture and depth of field

- The aperture ring is in src/render/lens.ts. Blur is 1.0 px at f/8 per 1000 px of frame,
  times (8/N)^2.25. It scales with the animal's radius, as CoC = blur*(d-s)/d (`cocRadius` in
  pipeline.ts). Autofocus is a GPU patch at 30% of the frame height. ab896c5 made close-ups a real
  macro lens.
- The owner never answered the close-up SCEGLI (f/2.8, f/8, f/22). He liked the ring.
- DECISIONS.md has two versions of the land session's "land creatures" line: merge them.
