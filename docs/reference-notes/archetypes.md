# Reference notes: the archetypes of drschizzo/creatures

Study notes on how the reference builds its creatures, written on 2026-12-10 so that we can
rebuild the same kinds of body plan in our own code. Nothing here is code to copy: algorithms are
restated in prose and pseudo-formulas, with every number the reference uses, so that a
reimplementation can be checked against them. Read alongside `docs/REFERENCE-NOTES.md` (camera,
light, render) and `docs/FORM-NOTES.md`.

Files read line by line (reference checkout, outside our repo):

- `src/creature/types.ts`, `src/creature/kinds.ts`
- `src/creature/archetypes/`: pompom, lobes, urchin, helix, dendrite, chenille, arche, anemone,
  volants, medusa, straws, crest, trompe, hybride, ecailles
- What they lean on, read to make the notes exact: `builder.ts` (the Builder all archetypes use),
  `primitives.ts` (element geometry), `geometry.ts` (tube, lobes, sheet, frill, revolve),
  `shingles.ts` (scale clash test), `mix/catalog.ts`, `mix/coats.ts`, the body builders of
  `mix/forms.ts`, `index.ts` (archetype and palette choice), `palettes.ts`, `rng.ts`.
- Not read in full: `mix/frills.ts`, `mix/scales.ts`, the rest of `mix/forms.ts` (trunk add-ons,
  sheet body), `flesh.ts`, `waves.ts`, `physics.ts`, `fit.ts`. Where an archetype depends on them
  the dependency is named, not described.

Images looked at: `refforms/ref-*.png` (12 archetype portraits), `refforms/ours-*.png` (5 of
ours), `refshots/*` (anemone, "straws", "urchin", trompe at full, mid, close and macro framing).
Observations are in section 8.

Notation used below:

- `U(a, b)`: uniform draw in [a, b) from the creature's main stream. `I(a, b)`: integer draw,
  both ends included. `chance(p)`: true with probability p. `pick([..])`: uniform choice,
  repeated entries weight it.
- `T(neutral, min, max)`: a trait (section 1.2). `Ti(...)`: integer trait.
- `n3(p, f, o)`: simplex noise at `p * f` with offset `o`. `fbm(p, f, o)`: three octaves of it
  (weights 0.6, 0.28, 0.12 at frequencies f, 2.1 f, 4.3 f), roughly in [-1, 1].
- `lerp(a, b, t)`: colour mix with t clamped to [0, 1] (linear light unless stated).
- `vary(c, k)`: per-element pigment jitter (section 1.4).
- `ss(e0, e1, x)`: smoothstep.
- `s`: the archetype's base spacing between element roots, always `base / sqrt(density)`.
- p1, p2, p3, p4: the palette roles (section 2.3). `white` is (1, 1, 1).

---

## 1. The shared machinery

Every archetype is a function that receives a Builder and fills it with: body geometry pieces,
batches of instanced elements (one batch per element kind), a skeleton for the contraction wave,
and a few numbers (coat depth, anchor, fit). Everything that follows assumes this toolkit.

### 1.1 Random streams

- The main stream is a mulberry32 style generator seeded with the creature seed. Every
  archetype draws from it in a fixed order, so any added or removed draw changes every creature
  after it. The reference fights this constantly (comments like "drawn in any case, so the
  seed's other draws keep").
- Side streams with fixed salts keep some choices out of the main order: `seed ^ 0x2f6b9d31`
  (traits), `seed ^ 0x2c1b3c6d` (straws variant), `seed ^ 0x6a09e667` (hybrid parents),
  `seed ^ 0x5bd1e995` (archetype and palette), `seed ^ 0x3c6ef372` (hybrid or not),
  `seed ^ 0x1b873593` (stray palette), `seed ^ 0x68e31da4` (per-seed slider offsets).
- Two archetypes (helix, ecailles) pick their overall form from `seed mod 7`, not from a draw.
- `int(a, b)` is `floor(range(a, b + 1))`, both ends included. `gauss()` is Box-Muller.

### 1.2 Traits and the `variety` parameter

A trait is a build proportion (a count, a ratio, a part present or not) drawn from its own
stream and pulled towards a neutral value as `variety` goes to 0:

- `T(neutral, min, max) = lerp(neutral, min + (max - min) * r, clamp(variety, 0, 1))`, r from
  the trait stream. Always drawn, whatever the variety, so the order of trait draws never moves.
- `Ti` rounds a trait drawn on [min - 0.49, max + 0.49].
- `traitPick(neutral, options)`: one trait draw decides whether to pick (r < variety); a second
  picks the option; with no pick a dummy draw is still made.
- `traitChance(p)`: true when r < p * variety (never with variety 0).

So variety 0 builds the "film" creature of a seed, variety 1 lets each seed reshape counts and
proportions inside each trait's range. Our genome already does the equivalent by giving each
gene field its own hash; the lesson is the neutral-value idea: every proportion has a canonical
value and a range around it.

### 1.3 Per-seed slider offsets

With variety > 0, density, elementSize and lumpiness are multiplied per seed by
`lerp(1, U(min, max), variety)` with ranges density [0.8, 1.12], elementSize [0.72, 1.18],
lumpiness [0.45, 1.35], then clamped to [0.5, 1.8], [0.5, 1.8], [0, 2.5].

### 1.4 Colour helpers

- `vary(c, k)`: convert to HSL, add gaussian noise: hue + 0.15 k g1, saturation + k g2 (clamped),
  lightness + 0.6 k g3 (clamped). Typical k: 0.015 to 0.05. This is what keeps a coat from
  looking printed: neighbours differ by a hair in pigment.
- `lerpColor` clamps t. Ecailles redefines it to mix in sRGB space (convert both to sRGB, mix,
  back to linear) because a linear-light half mix of cream and charcoal still reads as cream.
- Every element carries three colours: `base` (root), `tip`, and `deep` (inside a cavity, or for
  fingers the inner subsurface tint). Without a deep colour, deep = 0.35 x base. Plus `thin`
  (translucency, typically 0.6 to 1) and `bend` (curl, a share of length).

### 1.5 Directions

- `anyPerpendicular(d)`: a gaussian random vector with its d component removed, normalised.
  Used as the element's x axis (its roll), so each element is spun randomly about its own axis.
- `jitterDir(d, a)`: tilt d towards a random perpendicular by `atan`-like amount
  `tan(U(0, 1) * a)`, then normalise. So `a` is the maximum tilt in radians, uniform in angle.

### 1.6 Placing an element (`add` and `addUniform`)

`add(kind, root, dir, xHint, width, length, base, tip, thin = 0.8, bend = 0, motion?, deep?)`

- Frame: y = dir, x = xHint with its y part removed (random if degenerate), z = x cross y.
- Instance matrix: columns x * width, y * length, z * width, translated to root. The unit
  primitive is therefore stretched to `width` across and `length` along its axis.
- `addUniform(kind, root, dir, xHint, size, ...)` calls add with width = length = size: for
  balls and anything that must keep proportions (beads, clubs, coins, drums, paddles, hair,
  fingers, scales).
- If the kind is flexible (table in 4.4) the element also becomes a physics capsule: root, rest
  vector `y * length * height + x * bend * length * height`, shaft and head radii from the
  kind's shape scaled by width, plus `|bend| * len * 0.25` (a curled element bulges off its
  axis by a quarter of its curl). Optional motion (swing vector, phase, current) for crest.
- If rigid it is recorded as a sphere (root, axis, width, height) for the fitting pass.
- While `still` is set, flexible elements are flagged not simulated.

### 1.7 Poisson-disk scatter (`scatter`) - the core of the "grown" look

`scatter(mesh, spacing(p, n), minSpacing, maxCount = 40000, tries = 12)` returns surface points
`{p, n, gap, nearest}`.

1. Area-weighted surface sampler over the body mesh (three's MeshSurfaceSampler, fed by the main
   stream).
2. Candidate count = `min(maxCount * 14, round(area / minSpacing^2 * tries))`.
3. Dart throwing with a dense uniform grid (cell = minSpacing, grown by 1.26 until the grid has
   at most 12 million cells; per-cell linked lists). For each candidate:
   reject if any accepted point is closer than minSpacing (cheap test first); then ask
   `spacing(p, n)`; reject if <= 0 (this is how zones are switched off); reject if any accepted
   point is closer than that spacing. Accept and store gap = nearest = spacing.
4. Relaxation, 6 rounds: each point is pushed by every neighbour closer than
   `R = 0.75 * (want_i + want_k)` with force `(R - dist) / dist * 0.22` along the separation,
   projected onto the tangent plane, capped at 0.3 x its wanted spacing per round. All moves
   applied at the end of the round (Jacobi). Points do not change grid cell.
5. Measured spacing: gap = mean distance to the 3 nearest neighbours (capped at 2 x wanted),
   nearest = distance to the closest (capped likewise).

Archetypes size round things to touch by using `gap * 1.1..1.25` and thin things to clear by
using `min(k * s, nearest * 0.9)`. The spacing function is where zones, patches and size
gradients live: a variable spacing makes variable element size possible without overlaps.

### 1.8 The understory (`understory`)

After the main coat, small rigid grains fill the bare skin between roots, so the body almost
never shows. Algorithm:

1. Prune crossing flexible elements first (fit.ts, not read).
2. Obstacles: every flexible element as a capsule with room to lean (LEAN = 0.45 of its length
   at its height), every rigid element as a sphere (centre and radius from the RIGID table),
   plus optional extra spheres (`avoid`). Hashed in a grid of cell `max(4 x spacing, 0.001)`.
3. Two passes, spacing x 1 then x 0.5 (skip the second with `fine: false`). Each pass scatters
   with 4 tries per area, accepting a candidate only where a ball of radius `0.6 * sp * size` at
   height `0.12 * sp * size` has free radius >= `0.27 * sp * size` (so the sampler spreads over
   the free skin only).
4. For each point: wanted radius `gap * 0.62 * size * (pass 1: U(0.85, 1.2))`, ball centre at
   `0.2 * want` above the skin; free radius r against obstacles (capsule: distance to segment
   minus capsule radius minus lean; main rigid ball: at most 0.6 of its radius so the main bead
   is never shrunk; grain: plain distance). Skip if r < 0.45 want.
5. Grain diameter `d = 2 r * 0.95`, placed at `p - n * 0.24 d`, axis jittered 0.15, colour from
   the archetype's callback, tip = base x 1.12 by default, thin 0.85. In pass 1 each grain is
   added as an obstacle of radius `min(d/2, gap/2)`.

The result is the film's layered coat: a carpet of graded papillae under the main elements.

### 1.9 Body geometry builders

- `tubeAlong(points, radius(t), colour, lump)`: registers the centreline as a skeleton branch,
  sweeps a tube (48 sides, parallel transport frames, 5-ring rounded caps at both ends), body
  colour = colour x 0.45 (the body reads as the shade between elements), translucency 0.03,
  radial bump `lumps(1.1, lump)`.
- `lumps(freq, amp)` returns `amp * lumpiness * fbm(q, freq, 3)`, used as a radial displacement
  factor (vertex scaled by 1 + bump).
- `buildTube`: rings at each centreline point, radius times (1 + bump at that vertex), CCW
  winding, optional caps (5 shrinking rings at angles k / 6 x 90 degrees plus a pole).
- Metaball bodies, `lobeField(lobes, x)`: `sum over lobes of (r^2 / d^2)^2`; the surface is the
  iso-level 1. `buildLobes` takes a 176 x 128 sphere, and for each vertex direction marches a ray
  inward from `1.25 x max(|c| + r)` in steps of `0.2 x smallest radius` until the field reaches
  1, then bisects 10 times. The surface is the outermost crossing of a ray from the origin, so one
  ball must contain the origin and hidden folds simply vanish. Then bump and colour. Vertex
  translucency 0.15.
- `buildBlob(radius, bump, colour)`: a 128 x 96 sphere displaced by bump.
- `buildSheet` (straws): a closed slab standing on edge, centreline in plan, rim height per
  point, wall thickness, rounded top and bottom lips (5 rows each) and rounded free ends
  (6 steps). Translucency 0.03.
- `buildFrill` (volants, trompe collar): see 6.3.
- `buildRevolve(rows, radial, origin, axis, vertex(i, angle))`: a surface of revolution whose
  profile may double back (out, over a lip, back down inside) and whose radius may vary with
  angle (ribs). Writes colour, translucency and a sky-occlusion attribute per vertex.

### 1.10 Growing lobes (`lobes.ts`)

`growLobes(core, buds, {size = [0.45, 0.7], chain = [1, 3], reach = 1, flat = 0})`:

- `reach' = reach * (0.55 + 0.26 * lumpiness)` (the relief slider stretches the arms).
- Lobe 0: the core ball at the origin, radius `core`.
- For each bud: a direction uniform in a cube (y scaled by 1 - flat), normalised, retried up to
  30 times until its dot with every previous bud direction is < 0.55 (buds at least 57 degrees
  apart). Start radius `r = core * U(size)`, start centre `d * core * 0.8`, chain length
  `n = I(chain)`. For each of n links: record ball (c, r); `d = jitterDir(d, 0.45)`;
  `c += d * r * 0.95 * reach'`; `r *= U(0.7, 0.85)`. The bud becomes a wandering arm of
  shrinking balls (knobs, arms, shoulders).
- Each bud's chain (origin then ball centres) is a skeleton branch.

`openness(lobes, p, n, h)`: evaluate the field at `p + n h` (where the tip of an element h long
would be); `open = 1 - clamp((f - 0.24) * 1.8, 0, 0.6)`, so 1 on open convex ground down to 0.4
in valleys between lobes. Elements there are made shorter and thinner so the two sides do not
cross.

### 1.11 Other Builder state

- `coatDepth`: typical coat thickness, for autofocus (focus on the coat surface, not the body).
- `anchor`, `fit` (relative framing scale; straws 0.8, hybrids with a trunk 0.88).
- `addSpine(points, amp)`: a skeleton branch for the contraction wave; the first point given is
  the wave source unless `spineSource` is set.
- `bell`: a trunk's bell (origin, axis, flare start, rim, radius) for the stroke animation.
- `ribbon`: parameters for a sheet folded by the vertex shader (straws).
- `statics`: extra spheres the physics keeps flexible elements off (frills, scales).

---

## 2. Data model (`types.ts`) and creature resolution

### 2.1 Archetypes

The list, in order: anemone, straws, helix, pompom, dendrite, medusa, urchin, chenille, arche,
volants, ecailles, trompe, hybride. Crest exists as a file but is retired (not in the list).

The module comment states the whole design in one sentence: a hidden body coated with thousands
of identical, tightly packed elements placed by Poisson-disk sampling; colour from smooth fields
(zones, waving bands) plus a base to tip gradient per element.

### 2.2 Parameters (`CreatureParams`)

| field | range | meaning |
|---|---|---|
| seed | integer | everything derives from it |
| archetype | name or 'auto' | |
| palette | name or 'auto' | |
| density | 0.5 to 1.6 (clamped 0.5 to 1.8 after offsets) | elements per area; spacing scales as 1 / sqrt(density) |
| elementSize | 0.6 to 1.6 | element length |
| lumpiness | 0 to 2 | body relief; also stretches lobe chains |
| variety | 0 to 1 | how far traits reshape the seed (1.2) |
| body, elements | names | hybrid composition (up to 3 element kinds) |
| layout | name | how hybrid coats share the body |
| count | integer | buds, arms, balls... for hybrid bodies |
| trunk | 'solid' or 'hollow' | a trunk rising from a hybrid body |
| sizes | per element kind [lo, hi] | size range factors, clamped to [0.3, 2] |
| shares | per element kind factor | share of the body, clamped to [0.25, 4] |
| parents | two archetype names | for old hybrid links |

Default (owner's choice 2026-12-08): seed 972549910, hybrid, body spiral, elements fur + drums +
straws, palette corail, density 1.45, elementSize 1.5, lumpiness 1.75, variety 1.

### 2.3 The `Creature` result

group, physics, archetype, composition, palette name and palette, the body mesh alone (for
autofocus raycasts), per-kind counts (placed, kept, culled), detail meshes (full and light
geometry plus median element width, for LOD switching), coatDepth, anchor, skeleton (source and
branches), bell, reach, size, timings, dispose.

### 2.4 Archetype and palette choice (`index.ts`)

- With archetype 'auto': pick uniformly among the 12 non-hybrid archetypes from
  `seed ^ 0x5bd1e995`; with variety > 0, a quarter of seeds (own stream) become hybrids.
- Palette 'auto': pick from the archetype's preferred list (weights by repetition):
  anemone cobalt x2, lavande; straws orange x2, peche, cobalt; helix pastel x2, lavande;
  pompom cobalt x2, peche; dendrite corail x2, pastel; medusa lavande, pastel, peche, corail;
  urchin citron x2, corail, pastel, peche; chenille lagon x2, pastel, citron, orange;
  arche jade x2, lavande, citron; volants corolle x2, peche, lavande;
  ecailles nacre x2, peche, cobalt, calice, jade; trompe calice x2, peche, corolle.
  Hybrids use the union of their sources' lists. With variety, a 35 % x variety chance of any
  palette at all.

### 2.5 Palettes and colour roles

Four roles plus backdrop: p1 main light colour, p2 secondary (bands, zones), p3 saturated
accent or tips, p4 deep colour. Authored in sRGB. Twelve schemes (p1, p2, p3, p4):

| name | p1 | p2 | p3 | p4 | backdrop |
|---|---|---|---|---|---|
| lavande | #ebe9e6 | #dde8d8 | #b0add3 | #4a3352 | light |
| corail | #ff9e66 | #f2674f | #ffd6a6 | #2c3242 | dark |
| orange | #f18d36 | #5f9482 | #ffd49c | #2a2622 | light |
| pastel | #efeaf2 | #78c9a2 | #a487dd | #e3d76e | dark |
| cobalt | #f3efe9 | #b4d487 | #1d3fd8 | #0c1a5e | light |
| citron | #f2de6e | #c4ecd0 | #f6f0cf | #c98a2b | dark |
| lagon | #f1e8d2 | #6fcfc0 | #e7b955 | #b85a43 | dark |
| jade | #b9dba6 | #9ccf95 | #dcefcd | #5e9468 | dark |
| corolle | #f6dea4 | #f2837a | #a878cf | #c4303c | light |
| nacre | #f1e7d6 | #6f8c2c | #f0d9de | #2a2632 | light |
| calice | #f1e6d3 | #f3b4a8 | #8f68cc | #e2452a | light |
| peche | #f5ece2 | #f2b199 | #7458c6 | #c4523f | light |

The roles are not used consistently by every archetype (anemone's body is p3, dendrite's core
is p3), which is why the palettes are matched per archetype. The pattern that holds everywhere:
most of the visible coat is a pale main tone, one secondary tone shares it in zones, a saturated
accent appears small (tips, rims, fringes), and a dark tone sits in roots, bores and body.

---

## 3. Element kinds (`kinds.ts` and `primitives.ts`)

21 kinds. All are lathe or swept primitives in unit space: unless noted, 1 tall along +Y, 1 wide
(radius 0.5), root at the origin. Each vertex carries `grad` (0 root to 1 tip: drives the
base to tip colour and the sway), and `shade` (painted shade, depth inside a cavity in inner
radii for closed-form cavity occlusion, and a lip flag for the rim highlight).

### 3.1 Geometry of each kind

**straw** `straw(wall 0.2, depth 0.6, 14 sides, floor 0.22)`: an open hollow tube. Outer wall
radius 0.5 from y 0 to 0.97 (6 rings plus one extra ring at 0.93 so the pale lip stays a ring),
a rounded lip from r 0.5 over to the inner radius 0.3 (7 steps, height x 0.8), then the bore
down 0.6 (5 rings) with painted shade falling from 0.85 to the floor value along `t^0.6`, cavity
depth `t * depth / rIn`, and a floor disc. Light version: 10 sides, rings [6, 4, 3].

**cup** `cup(root 0.34, wall 0.13, depth 0.3, 14 sides, floor 0.55, flare 2.1)`: a short tube
flaring to its mouth: outer radius `0.5 * (root + (1 - root) * (y / 0.97)^flare)`, so the root
is a third of the mouth. Lip from 0.5 to 0.37, shallow bore 0.3 deep with a light floor (0.55,
the light reaches the bottom of a wide short cup). Rings [8, 6, 5]. Light: 12 sides, [7, 5, 3].
Used for trompe's heap.

**trumpet** `trumpet(30 sides, aspect 2.8)`: a conical stem curling up into a ruffled cup.
Radius profile along the spine parameter t: neck at t = 0.6, `0.17 + 0.1 t / 0.6` up to the
neck, then `0.27 + 0.23 ((t - 0.6) / 0.4)^1.7` (cup radius 0.5). The spine bends: tangent angle
from +Y towards -X `-lean + (0.8 + lean) * ss(0.45, 0.9, t)` (cup tips up by 0.8 rad); `lean`
is found by 30 bisection steps so the end of the spine comes back onto the Y axis (the straight
collision capsule then runs through stem and cup). Spine integrated in 200 steps, scaled so the
rim centre sits at 0.93 of the length. Rings: 8 on the stem, 10 on the bell, a 3-step rounded
lip of wall 0.14 (lifted 0.7 x wall), then 8 rings down the throat (36 % of the length) with
shade falling 0.9 to 0.45 and a closing point. The bell is gathered into 5 uneven lobes:
`w = 5 phi + 1.1 sin(2 phi + 1.3)`, radius x `(1 + f (0.11 sin w + 0.025 sin(11 phi + 0.6)))`,
and the rim waves along the axis by `f (0.07 cos w - 0.03 sin w)`, where
`f = ss(neck + 0.03, 1, t)^1.3`. The y coordinate is divided by aspect so the shape is designed
for length / width 2.8.

**club(height, stalk = 0.13, sides = 12)**: a thin stalk ending in a ball; height in ball
diameters; scale uniformly. Stalk radius tapers `stalk * (1.2 - 0.2 y / neckY)` over
`max(4, 2 height)` rings, then an 11-step ball of radius 0.5 centred at `height - 0.5`, joined
where the ball's radius equals the stalk. grad runs to 0.8 on the stalk, 0.85 to 1 on the ball.
Three kinds use it:
- clubLong `club(6.5, 0.12)`, clubShort `club(2.6, 0.16)`, hair `club(11, 0.16, 16 sides)`
  (long pins with a small head; 16 sides because the head is large in close shots of a tail).
- Light versions: 10 sides (hair 8).

**bead / pearl / grain** `bead(14 sides, 10 rings)`: a sphere of diameter 1 centred at y 0.32,
so it sits sunk 0.18 into the surface. grad from bottom to top. Pearl and grain are the same
shape at 12 x 8; light bead 10 sides, light grain 10 x 6 (6 showed as hexagons in close-up).

**coin** `coin(28)`: thickness 0.16, flat bottom to radius 0.44, a half-round rim of radius
0.06 (8 steps), a slightly dished top (centre 0.78 of thickness). Centred on its own middle to be
stuck halfway into the body, edge on. Not used by any archetype read here (paddle reuses it).

**bristle** `bristle(8)`: radius 0.5 tapering by 15 % to y 0.96, then a 4-step round tip. A
hair with a blunt end.

**finger(height, 22 sides)** in three proportions, height in widths: fingerS 2.3, finger 3.3,
fingerL 4.6 (so the tip stays round at any length: pick the proportion nearest the wanted ratio,
scale the rest). Radius `0.5 (0.55 + 0.45 ss(0, 0.9, t))` up to `height - 0.5`, then a
10-step hemispherical tip. Narrow root, full width three quarters up. Light: 14 sides.

**paddle(height 2.2, stalk 0.07, 28)**: a coin turned to face sideways (axis +Z) on a 6-ring
stalk tapering from 1.3 to 0.9 of stalk radius; the coin's top edge is the tip. The disc takes
the tip colour (grad 0.8 to 1). Scale uniformly.

**spine(10)**: tapering from radius 0.5 to 0.25 along `t^0.8`, then a 5-step round tip. Light 8.

**rod(12)**: radius `0.5 (0.74 + 0.26 ss(0.35, 0.95, t))` (thickens a little towards the end),
then a flat end with a soft rounded edge (4 steps from r 0.5 to 0.38, lip flag 0.5) and a nearly
flat cap. "A cut length of silicone cord". Light 9.

**drum(4 discs, 24)**: a stack of 4 thin discs, total height 0.6, radius 0.46: each disc a
groove (shade 0.55) then a half-round edge, a skirt from y -0.08, a slightly dished top.
Scale uniformly.

**scale, scaleP, scaleK** (`shingle`): a thick little plate along +X from root (x 0) to free end
(x 1), outer face +Y. Shape parameters (`ShingleShape`):

| kind | width | point | waist | thick | dome | curl | keel | look |
|---|---|---|---|---|---|---|---|---|
| scale | 0.74 | 0 | 0.56 | 0.06 | 0.05 | 0.05 | 0 | round fish scale, nacre |
| scaleP | 0.58 | 1 | 0.42 | 0.065 | 0.06 | 0.09 | 0.018 | pointed artichoke bract |
| scaleK | 0.8 | 0.45 | 0.5 | 0.07 | 0.07 | 0.04 | 0.035 | broad keeled pangolin scale |

- Half width at x: `0.5 width * rise * end`, rise = `sin(pi/2 min(1, x / waist))^0.55`, and past
  the waist end = `sqrt(1 - v^2) * (1 - v)^(0.5 point)` with `v = (x - waist) / (1 - waist)`.
- Mid surface at (x, s), s = z / half width: `dome (1 - s^2) rel + curl x^2`, where rel is the
  local half width over the maximum; half thickness
  `0.5 thick (1 - 0.55 x) min(1, sqrt(2.2 rel)) (1 - s^2)^0.25`.
- Top face adds a keel `keel * exp(-(s / 0.3)^2) * sin(pi x)`.
- Mesh: a root pole, 15 rings along x clustered at both ends (`0.5 - 0.5 cos`), 18 points
  round each ring, a tip pole. The underside is painted at 0.72 shade; a rim flag peaks at the
  edge towards the free end (`(1 - |up|)^2 * ss(0.35, 0.8, x)`). Light: 9 x 10.

### 3.2 Light (LOD) meshes

Kinds with a light mesh switch to it when the median element is under about 40 device pixels
across: halving the triangles of 4 400 straws took a quarter off the frame. Profiles are the
same, only the sides and rings drop. Kinds without one (few, large or glossy) always draw full:
trumpet, pearl, coin, bristle, paddle, drum.

### 3.3 Materials per kind

All use one physical flesh material with subsurface terms; listed values (roughness, clearcoat,
sheen, glow, sway, baseOcclusion, gradRange, cavity terms) are the reference's look decisions:

| kind | rough | coat | sheen | notes |
|---|---|---|---|---|
| body | 0.66 | 0.06 | 0.05 | speck 0.15, iridescence 1 |
| straw | 0.6 | 0.1 | 0.08 | cavity 1, deepInside 0.85, lip 0.6, baseOcc 0.3, sway 0.5, thin wall (singleMax 0.08) |
| cup | 0.6 | 0.1 | 0.08 | cavity 0.8, deepInside 0.4, lip 0.5, baseOcc 0.45 |
| trumpet | 0.55 | 0.15 | 0.12 | glow 5, cavity 0.9, deepInside 0.9, deepTip 0.8, lip 0.35, baseOcc 0.8, gradRange 0.3 to 0.8 |
| clubLong / clubShort | 0.52 | 0.18 | 0.1 | baseOcc 0.2 / 0.5 |
| hair | 0.6 | 0.1 | 0.1 | glow 2, baseOcc 0.3 |
| bead | 0.5 | 0.15 | 0.05 | sphere SSS, baseOcc 0.3 |
| pearl | 0.35 | 0.4 | 0.05 | iridescence 0.3, heap 0.8 |
| grain | 0.62 | 0.05 | 0.06 | baseOcc 0.6 (understory, in the shade) |
| coin, paddle | 0.48 | 0.15 | 0 | paddle sways (1) |
| bristle | 0.55 | 0.12 | 0.1 | glow 1.5, baseOcc 0.15 |
| spine | 0.72 | 0.04 | 0.1 | waxy, glow 1.7, inner 0.55, organic 1.1 |
| rod | 0.7 | 0.05 | 0.1 | glow 1.6, inner 0.5 |
| drum | 0.6 | 0.12 | 0.06 | baseOcc 0.7, no sway |
| finger S/M/L | 0.68 | 0.05 | 0.12 | glow 1.8, inner 0.7, speck 0.22, single scattering on, baseOcc 0.55 |
| scale P/K | 0.46 | 0.22 | 0.08 | flap 0.1 (lift about root), iridescence 0.5 / 0.25 / 0.2, mottle 0.45, lip 0.35 |

General lessons stated in comments: broad low highlights, almost no sheen (sheen washes colours
out), roots sunk in shadow (baseOcclusion), glossy kinds kept satin (clearcoat 0.15 to 0.4)
because high gloss read as plastic once subsurface light was physical.

### 3.4 Flexible kinds and their collision capsules (`DYNAMIC`)

Capsule radii are in widths, `height` is the geometry height in instance-scale units, the head
swells over [headStart, headEnd] of the length:

| kind | height | shaft | head | headStart | headEnd |
|---|---|---|---|---|---|
| straw | 1 | 0.5 | 0.5 | 0 | 1 |
| cup | 1 | 0.2 | 0.5 | 0.58 | 1 |
| trumpet | 1 | 0.14 | 0.4 | 0.62 | 0.98 |
| clubLong | 6.5 | 0.15 | 0.5 | 1 - 1/6.5 | 1 - 0.5/6.5 |
| clubShort | 2.6 | 0.15 | 0.5 | 1 - 1/2.6 | 1 - 0.5/2.6 |
| bristle | 1 | 0.5 | 0.45 | 0 | 1 |
| paddle | 2.2 | 0.1 | 0.5 | 0.5 | 0.75 |
| finger S/M/L | 2.3 / 3.3 / 4.6 | 0.29 | 0.5 | 0 | 0.9 (1 - 0.5 / h) |
| spine | 1 | 0.5 | 0.27 | 0 | 1 |
| rod | 1 | 0.38 | 0.5 | 0.35 | 0.95 |
| hair | 11 | 0.18 | 0.5 | 1 - 1/11 | 1 - 0.5/11 |

Rigid kinds as spheres (centre along the axis in heights, radius in widths): bead, pearl, grain
(0.32, 0.5), coin (0, 0.47, dominant), drum (0.3, 0.5, dominant). Scales are neither: placed
clear of each other by construction (section 5.13) and represented to the physics as statics.

Understory kinds: grain only.

---

## 4. Common shape of an archetype

Nearly every archetype follows the same recipe, and its look comes from the details of each step:

1. Draw the body plan (a few proportions, a form variant).
2. Build the body geometry (metaball lobes, a swept tube, a revolved bell, a sheet), registering
   skeleton branches; the body is painted dark (0.35 to 0.6 of a palette tone) because what shows
   between elements reads as shade.
3. Merge the body pieces and compute the base spacing `s = k / sqrt(density)` (k from 0.036 to
   0.11), sometimes from the body's area so the element count is about constant (3 000 to 4 500).
4. Define zone functions on the surface: latitude `n.y`, a crown direction, distance along a
   centreline, noise patches, "back" versus "inside".
5. Scatter with a zone-dependent spacing, then for each point pick a kind by zone (sometimes by
   chance), a length from a mixed distribution (stubs, bulk, a few long ones), a width that fits
   the measured gap, an axis that is the normal jittered a little, and colours from the zone with
   per-element `vary`.
6. Optionally a second and third scatter for differently sized elements (discs then beads then
   small beads), each avoiding the ones before.
7. Optionally the understory.
8. Set coatDepth.

The repeated numerical habits:
- Roots are sunk 0.1 to 0.3 s below the skin so no seam shows.
- Axis jitter 0.05 to 0.15 rad for packed coats, 0.2 to 0.4 for sparse twigs.
- Width = `min(k s, 0.9 nearest)`: packed but never crossing at the root.
- Round things: diameter = `gap * 1.1..1.25` so neighbours touch or overlap slightly.
- Length mixtures: about 20 % short, 70 % bulk, 10 % long, plus a low-frequency noise factor
  `(0.8 + 0.25 n3)` or `(0.9 + 0.2 n3)`.
- A random curl `bend` of a few percent.
- Base colour darker (x 0.7 to 0.92, or mixed towards p4), tip lighter (mixed 0.25 to 0.6 towards
  white or p1).

---

## 5. The archetypes

### 5.1 Pompom (furry lobes with blue discs and straw patches)

Look: a cluster of furry balls of white bristles, glossy blue discs standing on stalks in the
fur, and patches of green open straws (film's blue-disc shot).

Body plan
- Lobes: `growLobes(core = U(0.85, 1.05), buds = I(3, 5) + Ti(0, -3, 2), size [0.5, 0.8],
  chain [1, 3], reach 1.2)`. With variety, 0 to 7 buds (0 gives a single ball).
- Body: `buildLobes` with bump `lumps(1.2, 0.08)`, colour p1 x 0.6.

Numbers
- `s = 0.058 / sqrt(density)`; `size = elementSize * T(1, 0.75, 1.2)`;
  `discShare = T(0.75, 0.15, 1)`. coatDepth `8 s size`.
- Patch field `g = fbm(p, 0.95, 6)`; straw patches where g > 0.3.

Placement
- Main scatter: spacing 1.3 s in patches, s elsewhere (min s).
- For each point, `open = openness(lobes, p, n, 8 s size)`.
- Straw patch point: straw, axis jitter 0.08, width 1.08 s, length
  `s * U(1.6, 3.2) * open * (0.5 + 0.5 size)`, base `vary(p2, 0.04) x 0.8`, tip mixed 0.3 to p1,
  thin 0.8.
- Fur point: bristle. Length class by `r = U(0, 1)`: r < 0.2 undercoat `U(3.5, 5.5)`, r < 0.9
  bulk `U(5.5, 8.5)`, else guard hairs `U(9, 10.5)`; times
  `s * (0.8 + 0.25 n3(p, 1.4, 3)) * open * (0.4 + 0.6 size)`. Width
  `s * U(0.55, 0.7) * (0.6 + 0.4 open)`, axis jitter `0.07 open`, base `vary(p1, 0.02)` x 0.92,
  tip the same unshaded, thin 0.9, bend U(-0.05, 0.05). So bristles are 5 to 18 times longer
  than wide: fur, not stubble.
- Discs: a second, sparse scatter at spacing 7 s (at most 120 points). Each kept with
  probability discShare. Paddle of size `d = s * U(3.2, 5.2) * (0.5 + 0.5 open) * (0.7 + 0.3
  size)`, axis jitter `0.25 open`, base `vary(lerp(p3, p4, 0.4))`, tip `vary(p3)`, thin 0.5,
  bend U(-0.1, 0.1). Paddles are flexible: they sway with the fur and part it.

Why it looks this way: three length classes give fur depth (undercoat closes the body, guard
hairs break the silhouette); openness shortens fur in the creases so lobes read apart; the discs
are rare large glossy accents in the saturated colour on a near-white field.

### 5.2 Lobes helper

See 1.10. Used by pompom, urchin, anemone and the hybrid bud bodies.

### 5.3 Urchin (budding balls of fat spines)

Look (film 0:54): budding balls bristling with fat tapering spines; each bud has a crown (an
"eye") where spines are short and pale, ringed by the longest ones; colour drifts between two
tones; roots sink into a warm saturated shade.

Body plan
- `growLobes(core = U(0.8, 0.95), buds = I(2, 4) + Ti(0, -2, 3), size [0.74, 1.0],
  chain [1, 2], reach 2.1)`: few big balls far apart.
- Body colour `lerp(p1, p4, 0.55) x 0.6`, bump `lumps(1.2, 0.04)`.

Numbers
- Area estimate `4 pi 0.62 sum(r^2)`; `s = max(0.062, sqrt(area / 3900)) / sqrt(density)`:
  about 3 000 spines whatever the body size.
- `size = (0.55 + 0.45 elementSize) * T(1, 0.7, 1.45)`; `reach = 6 s size`;
  coatDepth `0.6 reach`.
- Crown pole per lobe: the core's is `jitterDir(normalize(0.2, 0.6, 0.75), 0.5)` (towards the
  camera side), each bud's `jitterDir(normalize(centre), 0.35)`.
- `crownAt(p)`: the dominant lobe (max r^2 / d^2), then `dot(normalize(p - c), pole)`, from 1
  at the crown to -1 at the back. Plus `0.08 n3(p, 1.6, 21)`.

Placement and element rule
- Scatter spacing `s (0.74 + 0.26 open)` (closer in valleys), min 0.72 s.
- `eye = ss(0.72, 0.95, crown)`, `ring = ss(0.25, 0.6, crown) * (1 - eye)`.
- Length `s (3.7 + 2.3 ring - 1.3 eye) U(0.88, 1.08) (0.3 + 0.7 open) size`: 2.4 s in the eye,
  3.7 s on the flanks, 6 s on the ring.
- Width `min(s (0.84 + 0.1 ring), 0.9 nearest) (0.62 + 0.38 open)`: fat (spine length to width
  only 4 to 7).
- Colour zone `ss(0.35, 0.7, 0.5 + 0.7 fbm(p, 0.5, 11) + 0.35 eye - 0.2 ring)`, tone
  `vary(lerp(p1, p2, zone), 0.02)`. Base `lerp(tone, p4, 0.22 - 0.14 zone)`, tip
  `lerp(tone, white, 0.34)`, deep (root shade) `lerp(p4, tone, 0.25 + 0.6 zone)`.
- Axis jitter `0.07 open`, bend `U(-0.03, 0.03) open`, root sunk 0.15 s, thin 1.
- An unused `deep = lerp(p4, p1, 0.15)` is computed (dead code).

Why: the crown pattern (short pale eye, long ring) gives each ball a face; the fat tapered spine
with a round tip reads as soft silicone; warm deep root colour makes the pack glow from inside.

### 5.4 Helix (bead-paved tube with ball-tipped tentacles)

Look: a spiralling tube paved with pastel beads in colour zones, its outer edge lined with
ball-tipped tentacles.

Body plan
- `turns = U(1.1, 1.7) T(1, 0.7, 1.4)`, `R = U(1.0, 1.35)`, `pitch = U(1.9, 2.6)`,
  `wob = U(0.06, 0.14) T(1, 0.3, 2.2)`, `phase = U(0, 6.28)`, `lean = U(-0.6, 0.6)`.
- Form from `seed mod 7`: 0 to 3 conch (4/7), 4 and 5 snake (2/7), 6 horseshoe (1/7).
- Tentacle share `T(0.42, 0.2, 0.7)`.
- Centreline, 141 points, t = i / 140:
  - conch: `a = 2 pi turns t`, `Rt = R (1.2 - 0.55 t)(1 + wob sin(9 t + phase))`;
    point `(Rt cos a + lean (t - 0.5), (t - 0.5) turns pitch, Rt sin a)`. The coil tightens
    towards the top and its axis wanders: a conch, not a spring.
  - snake: `x = (t - 0.5) 3.4 R turns`,
    `y = 0.38 pitch sin(2 pi 1.3 t + 1.7 phase) (0.4 + t)`,
    `z = 0.75 R sin(2 pi t (0.9 + 0.5 turns) + phase) + lean (t - 0.5)`.
  - horseshoe: `a = (t - 0.5) pi (1.35 + 0.25 turns)`,
    `Rt = 1.45 R (1 + wob sin(9 t + phase))`, point
    `(Rt sin a, 0.3 pitch cos(2 a + phase) + lean (t - 0.5), Rt cos a - 0.4 R)`.
- Girth: `0.5 (0.8 + 0.28 sin(17 t) + 0.12 sin(41 t + phase)) * (0.45 + 0.75
  sin(pi t^0.8)^0.6)`: swells in the middle, pinches now and then, tapers at both ends.
- `tubeAlong`, colour `lerp(p2, p4, 0.3)`, lump 0.08.

Numbers: `s = 0.06 / sqrt(density)`, size = elementSize, coatDepth `4 s size`.

Zones
- Edge function: conch `dot(n, horizontal radial direction of p)` (outside of the coil);
  snake and horseshoe `n.y` (their back). EDGE = 0.7.
- Colour zones: four tones in order [p2, p3, p4, p1]; `z = clamp(0.5 + 0.6 fbm(p, 0.7, 4), 0,
  0.999)`, `zi = 3 z`; colour `lerp(zone[floor zi], zone[next], ss(0.55, 1, frac zi))`: mostly
  flat zones with short transitions.

Placement
- Scatter spacing 0.85 s on the edge, s elsewhere.
- Edge and `chance(tentacles)`: a club, 30 % clubShort else clubLong, axis
  `jitterDir(normalize(n + UP U(-0.3, 0.3)), 0.15)`, x hint UP, size (ball diameter)
  `s U(0.8, 1.3) size` (a clubLong is 6.5 of those tall), base `vary(lerp(p4, p1, 0.5))`, tip
  `vary(lerp(p1, p3, 0.35))`, bend U(-0.25, 0.25) (tentacles curl a lot).
- Underside (`edge < -0.8`) with chance 0.4: a stubby clubShort, axis jitter 0.2, size
  `s U(1.0, 1.25) size`, zone colour, tip mixed 0.4 to p1.
- Otherwise a bead, root sunk 0.12 s, axis = normal, diameter `gap U(1.12, 1.25)`, base
  `vary(zone, 0.035)`, tip mixed 0.35 to p1, thin 0.9.

Why: a pavement of touching beads (diameter just over the gap) hides the body completely and
reads as a mosaic; noise zones in four pastel tones give the "grown" patches; tentacles on one
edge give a direction and a silhouette.

### 5.5 Dendrite (radial coral fan)

Look (dark shot): a radial dendritic fan of tapering branches, ball-tipped twigs at the ends and
along the branches, a glowing core fading to slate.

Colour by distance from the centre, `d = min(1, |p| / 3.2)`: 0 to 0.35 p3 to p1, 0.35 to 0.7
p1 to p2, 0.7 to 1 p2 to p4.

Branch growth `grow(start, dir, length, radius, depth)`
- 18 steps; at each step the direction drifts by `0.12 * (n3(p, 0.8, 1), n3(p, 0.8, 2),
  n3(p, 0.8, 3))` then normalises (noise-steered, so nearby branches bend alike); step length
  `length / 18`. Radii `radius (1 - 0.35 i / 18)`.
- The polyline is a skeleton branch and a tube (16 sides, colour per ring from the distance
  colour, translucency 0.15, end cap only, bump `lumps(3, 0.05)`).
- Stop when `depth >= 4` or the segment's radius < 0.04: record a tip (end point, direction from
  two samples back, end radius).
- Otherwise fork: 2 forks at depth 0, `I(2, 3)` after. A random perpendicular axis is spun about
  the end direction by `2 pi k / forks + U(-0.3, 0.3)`; the child direction is the end direction
  rotated about it by `U(22, 40)` degrees; then `y = 0.55 y + 0.08` and normalise (keeps the fan
  roughly planar and dome shaped). Child length `x U(0.62, 0.78)`, radius
  `end radius x U(0.7, 0.85)`.
- In practice the radius test ends growth at depth 3: radii 0.2, then about 0.1, 0.05, 0.026.
  Lengths about 1.15, 0.8, 0.56, 0.39: total reach about 2.9 (hence 3.2 for the colour ramp).
  Tips per arm 2 x (2..3) x (2..3) = 8 to 18.
- Arms: `max(3, I(7, 11) + Ti(0, -4, 3))`, at angles `2 pi i / arms + U(-0.15, 0.15)`, from
  (0, -0.2, 0), direction `normalize(cos a, 0.35, sin a)`, length `U(1.0, 1.3)`, radius 0.2.

Elements
- Each tip: clubShort along the tip direction, size `max(0.06, 2.2 r) size`, base
  `vary(colour)`, tip `vary(lerp(colour, p3, 0.25))`, thin 0.9.
- Side twigs: scatter at `s = 0.11 / sqrt(density)`, keep 60 %, clubShort with axis
  `jitterDir(normalize(n + 0.4 UP), 0.4)`, size `s U(0.5, 0.75) size`, bend U(-0.3, 0.3).
- Understory at spacing `0.034 size`, colour `vary(lerp(colour, p3, 0.1), 0.04)`: branches
  crusted with little polyps.
- coatDepth 0.15.

Why: noise-steered growth with shrinking forks gives a natural fractal; the radial colour ramp
with a hot core reads as bioluminescence on a black backdrop; the polyp crust stops the
branches from looking like plastic tubes.

### 5.6 Chenille (string of crowned balls)

Look (film 1:18): a string of balls, each crowned with thick pale rods, belted with thinner rods
of another colour, skirted with long drooping spines, ruffled cups hanging underneath.

Body plan
- `balls = max(2, I(4, 6) + Ti(0, -2, 3))`, `R = U(0.62, 0.72)`, `L = 1.72 balls R`.
- `sag = U(-0.5, 0.5) T(1, 0.3, 2)`, `bendZ = U(-0.9, 0.9) T(1, 0.3, 1.8)`, phase.
- Centreline, `N = 40 balls` steps: `x = (t - 0.5) L`,
  `y = sag cos(1.3 pi t + phase) + 0.25 (t - 0.5)`,
  `z = bendZ sin((t - 0.5) pi) + 0.15 sin(7 t + phase)`.
- Per-ball size `U(0.82, 1.08)`. Girth: `u = t balls`, `k = floor u`,
  `R size_k (0.3 + 0.7 sin(pi frac u)^0.5)`: round balls pinched to a waist of 0.3 R.
- Tube colour `lerp(p2, p4, 0.15) x 1.25` (the belt colour a shade down: what shows between the
  rods reads as their shade), lump 0.02.

Numbers: `s = 0.056 / sqrt(density)`, `size = (0.55 + 0.45 elementSize) T(1, 0.75, 1.35)`,
coatDepth `4 s size`.

Zones
- `along(p)`: nearest centreline sample (every second one), t in [0, 1]; `u = frac(t balls)`;
  `waist = ss(0.12, 0.55, sin(pi u))`; no element where waist < 0.05 (so balls read apart).
- Latitude `lat = n.y + 0.1 n3(p, 1.3, 4)` (a border that wanders a little).
- Scatter spacing: crown (lat > 0.25) 1.3 s, bottom (lat < -0.8) 3.2 s, else 0.96 s; min 0.9 s.

Element rules (root sunk 0.15 s)
| zone | kind | width | length | colours |
|---|---|---|---|---|
| crown lat > 0.25 | rod | min(1.2 s, 0.95 nearest) | s U(3.6, 4.6) (0.45 + 0.55 waist) size | tone vary(p1, 0.015); base lerp(tone, p2, 0.4); tip lerp(tone, white, 0.3); deep lerp(p2, p4, 0.2) |
| belt lat > -0.45 | rod | min(0.86 s, 0.94 nearest) | s U(2.6, 3.2) (0.45 + 0.55 waist) size | tone vary(p2, 0.02); base lerp(tone, p4, 0.06); tip lerp(tone, white, 0.55); deep lerp(p2, p4, 0.3) |
| skirt lat > -0.8 | spine | min(0.6 s, 0.9 nearest) | s U(4.5, 6.2) (0.4 + 0.6 waist) size | tone vary(p3, 0.025); base lerp(tone, p4, 0.3); tip lerp(tone, p1, 0.35); deep lerp(p4, p3, 0.3) |
| underneath, waist > 0.6, 80 % | trumpet | min(nearest, 3.4 s) U(1.25, 1.5) | width U(1.25, 1.7) | tone vary(p4, 0.03); base lerp(tone, p1, 0.25); tip tone; deep tone x 0.4 |

Axis jitter: crown 0.06, belt 0.05, skirt `jitterDir(normalize(n - 0.55 UP), 0.1)` (drooping
down and out), cups 0.2. Bends: rods U(-0.04, 0.04), skirt U(-0.1, 0.1), cups U(-0.08, 0.08).

Why: latitude bands make every ball a little costume (cap, belt, skirt, cups) and the repetition
along the string does the rest; the waist gap is what makes it a string of beads rather than a
caterpillar.

### 5.7 Arche (an arch paved with disc stacks)

Look (film 0:41): an arch in one colour family; its back paved with stacks of discs of all sizes
and beads between them, its flanks and feet a fringe of long pins.

Body plan
- `R = U(1.15, 1.4)`, `span = pi U(0.58, 0.72) T(1, 0.75, 1.3)`,
  `tall = U(0.85, 1.2) T(1, 0.8, 1.3)`, `twist = U(-0.5, 0.5) T(1, 0, 2.5)`, phase.
- Centreline, 121 points: `a = (t - 0.5) 2 span`, point
  `(R sin a, R tall cos a, twist sin a + 0.12 sin(9 t + phase))`, then rotated about X by
  LEAN = 0.7 rad (it leans towards the viewer, who sees its back from above as in the film).
- Girth `0.44 (0.9 + 0.1 sin(13 t + phase)) (0.72 + 0.28 sin(pi t))`.
- Tube colour `lerp(p2, p4, 0.5)`, lump 0.05.

Numbers: `s = 0.052 / sqrt(density)`, `size = (0.6 + 0.4 elementSize) T(1, 0.75, 1.5)`,
coatDepth 3 s.

Zones
- `across` = Z rotated by LEAN; centre `(0, 0.1 R, 0)` rotated.
- `back(p, n) = dot(n, normalize((p - centre) with its across component removed)) + 0.12
  n3(p, 1.1, 8)`: 1 on the outer back, -1 on the inside of the arch.
- Tone `vary(lerp(p1, p2, 0.5 + 0.5 fbm(p, 0.6, 5)), 0.02)`.

Three passes
1. Drums. `drumAt(p) = s (3.1 + 1.9 n3(p, 0.8, 12))` (1.2 s to 5 s, in smooth patches). Scatter
   with spacing drumAt where back > 0.25, none elsewhere (min 1.1 s). Keep 85 %. Diameter
   `min(drumAt, nearest) U(0.82, 1.06)`, sunk 0.04 d, axis jitter 0.22, base
   `lerp(tone, p4, 0.3)`, tip `lerp(tone, p3, 0.3)`, thin 0.9. Remember (p, 0.46 d).
2. Beads and pins. Scatter: back > 0.1 spacing `s (1.0 + 0.3 n3(p, 0.9, 30))`, else 1.1 s;
   min s.
   - back > 0.1: bead of diameter `gap U(1.1, 1.22)`, skipped if within `drum r + 0.38 d` of a
     drum; base `lerp(tone, p4, 0.25)`, tip `lerp(tone, p3, 0.5)`. Remember (p, 0.5 d).
   - else a hair pin: 30 % stubs `U(0.45, 0.6)`, else `U(0.62, 1.0)`; ball diameter
     `h = s * that * (0.85 - 0.5 max(back, -0.6)) * size` (longer the further inside, up to
     x 1.15), capped by `1.5 nearest`. A hair is 11 diameters tall. Axis jitter 0.12, base
     `lerp(tone, p4, 0.35)`, tip `lerp(tone, white, 0.35)`, bend U(-0.06, 0.06).
3. Small beads at half spacing `f = 0.5 s` where back > 0.1: diameter `min(gap, 1.6 f) 1.1`,
   skipped near drums (r + 0.3 d) or beads (r + 0.3 d). Base `lerp(tone, p4, 0.3)`, tip
   `lerp(tone, p3, 0.4)`.

Why: graded packing (big stacks, medium beads, small beads in the holes) is how real crusts
look; a single palette family with p4 roots and p3 tops gives relief without busy colour; the
pale fringe of pins on the flanks makes the silhouette soft.

### 5.8 Anemone (budding body of milky fingers)

Look (film 0:28): a cobalt body of budding lobes, every bud a rosette of fat milky fingers with
round tips (white, some washed lavender or pale green), here and there a patch of open
yellow-green tubes; the blue shows where the fingers part.

Body plan
- `growLobes(core = U(0.6, 0.68), buds = I(6, 8) + Ti(0, -3, 3), size [0.58, 0.78],
  chain [1, 2], reach 1.45)`: many small buds.
- Body colour p3 (the blue) x 0.55, bump `lumps(1.3, 0.05)`.

Numbers
- `s = 0.108 / sqrt(density)` (coarse: fingers are fat).
- `size = (0.7 + 0.2 elementSize) T(1, 0.75, 1.3)`: the slider acts at half strength, or the
  fingers turn into bristles.
- Patch `g = fbm(p, 0.8, 6)`; girth field `1 + 0.32 fbm(p, 0.6, 17)` (thin fingers here, fat
  there); `open = openness(lobes, p, n, 3.5 s size)`.
- Scatter spacing `s girth (0.55 + 0.45 open)`, min 0.37 s. coatDepth `4 s size`.
- Fixed colours: lavender #cdc4ea, yellow #d9d27a, inner flesh #f2b0c2, lilac #b9aee8, leaf
  #c4d890; green = `lerp(p2, white, 0.25)`; INNER_PALE 0.75.

Per point
- `local = s girth`; `w = 0.98 min(1.15 local (0.55 + 0.45 open), nearest)`.
- Relative length: 18 % `U(1.7, 2.3)`, 70 % `U(2.8, 3.8)`, 12 % `U(4.2, 5)`, times
  `(0.9 + 0.2 n3(p, 1.1, 9))`. `reach = local rel (0.6 + 0.4 open) size 1.55`.
- Splay correction: on a convex bud the tips stand further apart than the roots by about
  1 + length / radius of curvature, which for the metaball field is `f^-1/4` at the tip. So
  `splay = clamp(max(field(p + n reach), 0.02)^-0.25, 1, 1.85)` and the finger is thickened:
  `fat = 0.9 w min(splay, 1.32)`. The primitive is half as wide at its root, so the pack closes
  over the body without heads pressing on each other.
- Tints: `tintG = ss(0.15, 0.45, g) U(0.3, 0.9)`, `tintL = ss(0.1, 0.5, fbm(p, 0.9, 31))
  U(0.2, 0.7)`; `tone = vary(lerp(lerp(p1, lavender, 0.38 tintL), green, 0.38 tintG), 0.015)`.
- Open tube with chance 0.7 where g > 0.42, 0.1 elsewhere: straw of width w, length
  `w min(rel, 3.2) 0.75 (0.6 + 0.4 open) size`; colour in patches (g > 0.3)
  `lerp(p2, yellow, U(0.2, 0.7))`, else `lerp(tone, green, 0.5)`, varied 0.03; base x 0.75,
  tip `lerp(base, white, 0.25)`, bore base x 0.3.
- Otherwise a finger: `want = max(1.6, reach / fat)`; kind fingerS if want < 2.8, finger if
  < 3.95, else fingerL; `girth = fat U(0.92, 1)`; instance length scale `girth want / H(kind)`
  (so the drawn length is girth x want). Base and tip the same milky tone
  `lerp(tone, white, 0.15) x 0.84`. The inner (subsurface) colour carries the tint:
  `lerp(lerp(lerp(flesh, lilac, 1.3 tintL), leaf, 1.2 tintG), white, 0.75)`. Axis jitter
  `0.1 open`, bend `U(-0.09, 0.09) open`, root sunk 0.15 s.

Why: the fingers are white and the colour is in the light passing through them (rose, lilac,
leaf), which is the single strongest realism cue in the film; three proportions of finger keep
the tips round; splay compensation lets fat fingers pack without overlap on a curved bud.

### 5.9 Medusa (crowned head with curling arms)

Look: a round head crowned with ruffled cups and a ring of tapering arms curling away; arm backs
paved with beads in coloured bands, a fringe of fat fingers along both flanks, short open tubes
underneath.

Body plan
- `core = U(0.75, 0.95)`, `count = max(3, I(5, 8) + Ti(0, -2, 3))`, `droop = U(-0.55, 0.4)`,
  `curl = U(0.5, 1.5) * (+-1) * T(1, 0.2, 1.8)`, `reach = U(2.1, 3.0) T(1, 0.7, 1.3)`.
- Skeleton source at the origin; the wave runs out along the arms.
- Each arm: `a0 = 2 pi (k + U(-0.2, 0.2)) / count`, `d = normalize(cos a0, U(-0.15, 0.15),
  sin a0)`, start `d core 0.55` (inside the head), `L = reach U(0.75, 1.1)`, 41 points: at each
  step rotate d about UP by `curl (0.5 + t) / 40`, add `droop 1.6 / 40 (0.3 + t)` to d.y,
  normalise, advance `L / 40`. Arms spiral one way and rise into a cup or hang like an umbrella.
- Arm radius `r0 (1 - 0.7 t)(1 + 0.07 sin(14 t + phase))`, `r0 = core U(0.34, 0.42)`; tube
  colour `lerp(p2, p4, 0.3)` (flesh), lump 0.04.
- Head: one metaball lobe of radius core, `lumps(1.2, 0.05)`, colour flesh x 0.5.

Numbers: `s = 0.06 / sqrt(density)`, size = elementSize, coatDepth `4 s size`.

Which part a point belongs to: normalised distance to the head `|p| / core` and to each arm
`min_i |p - pts_i| / r(i)`; the part whose value is closest to 1 owns it (t = its index);
if any value < 0.86 the point is buried in another part and skipped (arms start inside the
head).

Placement
- Scatter spacing 2.3 s on the head's crown (n.y > 0.05 and |p| < 1.2 core), s elsewhere.
- Head crown: trumpet, width `min(nearest, 2.6 s) U(1.15, 1.4)`, length
  `width U(1.9, 3.1) (0.6 + 0.4 size)`, base `vary(lerp(p2, white, 0.5), 0.02)`, tip
  `vary(lerp(p3, p4, U(0, 0.35)), 0.03)`, inside `(0.45 p4.r, 0.6 p4.g, 0.6 p4.b)`, axis jitter
  0.14, root sunk 0.1 s, bend U(-0.08, 0.08).
- Head underside: bead, diameter `gap U(1.12, 1.25)`, base `vary(lerp(p2, p1, 0.3), 0.03)`.
- Arms, with `taper = 1 - 0.45 t`:
  - flank (|n.y| < 0.38) with chance 0.55: finger fringe, girth
    `min(nearest, 1.5 s) U(1.25, 1.5) taper`, wanted ratio `U(2.4, 4.4) (0.6 + 0.4 size)`,
    kind by ratio, milky `vary(lerp(p1, white, 0.3), 0.015) x 0.86`, axis
    `jitterDir(normalize(n - 0.25 UP), 0.12)` (sideways, drooping), inner colour
    `vary(lerp(p3, p2, 0.4), 0.04)`.
  - underneath (n.y < -0.38), 60 %: straw, width `min(0.95 nearest, gap) taper`, length
    `s U(1.6, 3) taper (0.5 + 0.5 size)`, colour `vary(lerp(p2, p3, 0.5), 0.04)`, bore x 0.3.
  - otherwise (back, and flank points that lost the 55 % draw): bead in bands across the arm,
    band index `floor(9 t + 0.37 arm + 0.6 fbm(p, 0.9, 5) + 8) mod 4` into [p2, p3, p1, p4].
- Understory at 0.5 s, colour `vary(lerp(flesh, p1, 0.35), 0.04)`.

Why: a part-aware coat (head crown, head belly, arm back, arm flanks, arm belly) gives a readable
anatomy; tapering everything with the arm keeps proportions; banded beads on the back read like
a nudibranch's pattern.

### 5.10 Straws (pasta ribbon or banded blob of open straws)

Two variants, chosen by a side stream: `rng(seed ^ 0x2c1b3c6d)() < 0.7` gives the ribbon (70 %).

Ribbon variant (film 0:55): one large sheet standing on its edge, folded back and forth like a
ribbon of pasta, open at the top; straws grow straight out of both faces and splay over the
thick rounded rim.
- `bottom = -1.15`, `wall = 0.22`, `s = 0.064 / sqrt(density)`,
  `bandPeriod = U(0.58, 0.66) T(1, 0.6, 1.8)`, bandPhase. Anchor at (0, bottom, 0), fit 0.8,
  coatDepth `3 s size`.
- Sheet colour (what shows between straws, never black) `(0.22 p1.r, 0.1 p1.g, 0.04 p1.b)`.
- The sheet is built flat along x and folded by the vertex shader into travelling meanders:
  placement, pruning and physics happen on the flat sheet and are carried rigidly onto the folds.
  `FOLDS = Ti(4, 3, 5)`, meander angle `U(1.4, 1.48)` rad,
  `kappa = 2 pi J0(angle) / 2.2` (J0 the Bessel function: the mean advance of a meander of that
  angle; two folds per wave, 1.1 apart once folded), flat length `S = FOLDS pi / kappa`.
- Rim height along u in [0, 1]: `topY + 0.22 sin(9.5 u + ph) + 0.1 sin(23 u + ph2)
  - 0.35 exp(-(min(u, 1 - u) / 0.06)^2) - 0.5 exp(-((u - notch) / 0.035)^2)`, with
  `topY = U(0.62, 0.74) T(1, 0.75, 1.35)`, `notch = U(0.3, 0.7)`: uneven, sagging to the free
  ends, one deep notch. Sheet: 261 centreline points, 40 rows.
- Free room between two facing walls: `1.1 sin(angle) - wall`.
- Per straw (scatter at s):
  - `u = x / S + 0.5`, `below = rim(u) - y`, `rim = ss(rimY - 0.12, rimY + 0.04, y)`,
    `low = 1 - ss(bottom - 0.05, bottom + 0.3, y)`.
  - Axis `normalize(n + UP lerp(0.4 + 0.4 rim, -0.45, low))`: tilted up so a camera looking down
    sees their open ends as rings; over the rim the normal turns through vertical and splays the
    fringe; near the bottom edge they turn down.
  - Bands: triangle wave `zig = |(u FOLDS 3.2 + ph) mod 2 - 1|`;
    `v = (y - topY) / bandPeriod 2 pi + bandPhase + 2.2 zig + 0.5 fbm(p, 0.8, 2)`;
    teal where `ss(0.4, 0.6, sin v) > 0.5` and below > 0.3 (narrow teal rings zigzagging along
    the sheet on orange; the rim stays orange). zone = `vary(teal ? p2 : p1, 0.05)`.
  - `cream = 1 - ss(0, 0.6, below)`; base `lerp(zone, p3, 0.3 cream)`; tip teal
    `lerp(zone, (0.8, 0.93, 0.9), 0.3)` else `lerp(zone, p3, 0.27 + 0.3 cream)`; bore teal
    `zone x 0.22` else `(0.32 r, 0.13 g, 0.08 b)` of zone (deep red-brown); a soft-box falloff
    `sky = 1 - 0.5 ss(0.2, 2.2, below)` multiplies base and tip.
  - Length mix: 16 % stubs `U(0.55, 0.75)`, 10 % long `U(1.2, 1.4)` on the rim only, else 1.
    `len = min(max(0.9 s, 0.29 free), s (U(1.5, 2.0) + 0.9 rim) mix size) min(1, mix)`.
  - Width `min(0.93 nearest, 0.9 gap) max(0.6, dot(dir, n)) U(0.95, 1)` (tilted straws stand
    closer than their roots, so thin them by the cosine), root sunk 0.25 s, axis jitter 0.1,
    thin 1, bend U(-0.05, 0.05).
- Ribbon record for the shader: kappa, angle, length 1.05 x longest non-rim straw, half wall,
  top, shade 0.3.

Blob variant (orange/teal shot): a lumpy blob of open straws in waving colour bands.
- `buildBlob(1.6, lumps(0.6, 0.25), p4)`, scaled `(T(1, 0.8, 1.35), U(0.8, 1.2), U(0.8, 1.1))`.
- `s = 0.085 / sqrt(density)`, `bandFreq = U(1.6, 2.6) T(1, 0.5, 1.6)`, coatDepth
  `3.5 s size`.
- Local curvature per root: mean over neighbours within 3 s of
  `((n_o - n) . (p_o - p)) / |p_o - p|^2`; negative in hollows.
- Bands: `0.5 + 0.5 sin(y bandFreq + phase + 2.4 fbm(p, 0.45, 2))`, `k = ss(0.42, 0.58, band)`,
  zone `vary(lerp(p2, p1, k), 0.05)`; base zone x 0.7 x 0.85; tip `lerp(zone, p3, 0.12)`.
- In a hollow the straws converge: `len = min(s U(2.6, 3.6)(0.85 + 0.3 n3(p, 1.1, 9)) size,
  0.28 / -k0)`, width scaled by `close = 1 + k0 len`. Width `min(0.88 nearest, 0.86 gap) close
  U(0.96, 1) - 0.5 |bend| len`, bend U(-0.06, 0.06), root sunk 0.3 s, jitter 0.06.

Why: open ends (bores with a dark floor and a pale lip) are what macro shots of these creatures
show most; banding on a regular field reads as grown pattern; tilting towards the camera shows
the rings.

### 5.11 Volants (snaking tube with ruffled frills)

Look (film 0:12): a snaking tube in a fur of short spines, with ruffled frills running along it: a
wide pale one and a narrower dark one nested against it, sometimes a third pale violet one.

Body plan
- `R = U(0.46, 0.56)`, `L = U(5.2, 6.4) T(1, 0.7, 1.2)`, `bendY = U(0.7, 1.15)`,
  `bendZ = U(0.5, 1.0)`, phase, `turns = U(0.85, 1.25)`.
- Centreline 641 points: `(x, y, z) = ((t - 0.5) L, bendY sin(2 pi turns t + ph),
  bendZ cos(2 pi 0.8 turns t + 1.3 ph))`.
- Radius `R (0.8 + 0.2 sin(pi t))(0.93 + 0.07 sin(23 t + ph))`. Tube 48 sides, colour
  `lerp(p2, p4, 0.3) x 0.6`, translucency 0.03, lumps(1.1, 0.02).

Frills
- Root lines wind slowly round the tube: `twist = U(1.2, 2.6) * (+-1) * T(1, 0.3, 1.6)` rad over
  the length. At mid-length the wide frill faces `normalize(U(-0.3, 0.3), 1, U(0.25, 0.6))` (up
  across the view and towards the viewer, so its face shows): `a0 = atan2(facing . B_mid,
  facing . N_mid) - twist / 2`, root angle `a0 + da + twist t`.
- Fade at both ends `ss(0.02, 0.14, min(t, 1 - t))`.
- Rows (in tube radii R; proportions read off the film):

| row | da (rad) | width | swing | pleat | curl | thick | edge | root | sheen |
|---|---|---|---|---|---|---|---|---|---|
| wide pale | 0 | R U(1.4, 1.7) | 0.25 | U(0.4, 0.44) | 1.17 | 0.1 | lerp(p1, white, 0.25) | lerp(p4, p2, 0.35) | p1 |
| narrow dark | U(0.44, 0.52) | R U(0.68, 0.8) | 0.3 | U(0.48, 0.52) | 1.17 | 0.12 | lerp(p3, black, 0.72) | lerp(lerp(p3, p4, 0.4), black, 0.86) | lerp(p3, black, 0.45) |
| violet, 60 % | -U(0.46, 0.55) | R U(1.5, 1.8) | 0.14 | U(0.22, 0.25) | 1.17 | 0.08 | lerp(p3, white, 0.55) | lerp(p4, p2, 0.3) | lerp(p3, white, 0.3) |

- Folds per frill `round(1.15 L / (width pleat))`: a fold about a fifth as long as the frill is
  wide (a ruffle, not a wave). Swing 0.6 of a fold and curl 1.17 give loops that just overhang.
- Frill colour at (t along, v across): root to edge by `ss(0.1, 0.8, v)`, then towards the
  sheen colour by `0.22 v (0.5 + 0.5 sin(t folds 2.1 + 3 v))` (a pearly drift along the folds).
  Translucency 0.9. Thickness R x thick. Phase `ph + 2 da`.

The frill strip (`buildFrill`), what the geometry carries
- Strip rooted at radius 0.85 r along the direction `out = N cos a + B sin a`, 15 points across
  (v 0 to 1), both faces as separate sheets with opposite normals.
- Fold phase per unit length `k = folds 2 pi / arclength`; each fold's length wanders:
  `f = 1 + 0.3 sin(0.37 q + seed) + 0.2 sin(0.83 q + 1.7 seed + 2)`; depth
  `deep = f^-0.8 (1 + 0.16 sin(0.59 q + 2.3 seed + 4))` (long folds deeper, short shallow:
  evenly spaced and equal they looked machined).
- On the inside of a bend everything is squeezed along it by `1 - curvature x distance`; the
  frill is narrowed to `min(width, 0.75 / bend - 0.85 r)` and folds are squeezed (floor 0.25).
- Swing amplitude `swing w v^1.5 deep squeeze` sideways (nearly flat at the root, deep folds
  already half way out), a lap-back term (meander, grows with the square of the swing), a
  thickness `0.5 thickness (1 - 0.5 v + 0.35 ss(0.6, 0.85, v))` rounded to 0 at the very edge
  and faded at both ends. These go into attributes and the vertex shader folds the strip, so the
  sheet never self-intersects (each point moves across the strip only).

Fur
- About 4 500 short spines: area `2 pi R 0.9 L 1.15`, `s = max(0.05, sqrt(area / 7800)) /
  sqrt(density)`, `size = 0.55 + 0.45 elementSize`, length `h = 0.27 R size` (a quarter of a
  radius), coatDepth 0.6 h.
- Each root's tube coordinate (t, angle round the tube, distance) from the nearest centreline
  sample. Rejected if within `(1.1 h swing + 0.9 s + 0.06 R) fade(t)` of any frill root line
  (arc distance round the tube), or between the frills where fade > 0.5.
- Spine: tone `vary(lerp(p2, p4, 0.02 + 0.2 zone), 0.02)` with
  `zone = 0.5 + 0.5 fbm(p, 0.45, 9)`; width `min(0.82 s, 0.9 nearest)`, length `h U(0.8, 1.1)`,
  base `lerp(tone, p4, 0.12)`, tip `lerp(tone, white, 0.6)` (pale tips), deep
  `lerp(p4, tone, 0.6)`, jitter 0.08, bend U(-0.04, 0.04), sunk 0.15 s.

Why: frills are the opposite of the coat (continuous sheets instead of thousands of elements),
and nesting a pale translucent one against a dark glossy one gives depth; the fur's pale tips on
a darker body make a velvet.

### 5.12 Crest (retired)

Not in the archetype list ("too many open problems"), kept for reference. A thick tube quilted
with oblong cushions of milky pearls laid like bricks; from under the edge of each cushion a fan
of conical stems lies along the body and curls up into ruffled purple cups (trumpets), long on one
side, short on the other, so two rows face each other between cushions and mesh into a ruffled
ridge: a purple net round white cells (opening shot of the film). The rows lift and settle in a
wave travelling along the tube.

Body
- Axis: `L = 7`, `R = 0.58`, 221 samples, `x = (i / 220 - 0.5) L`,
  `y = 0.3 x + 0.2 sin(0.45 x + ph)`, `z = -0.35 x + 0.2 sin(0.35 x + ph2)`. Own frames:
  N = UP projected off the tangent (the axis never nears vertical), so an angle round the tube
  means the same thing for mesh and placement.
- `coords(p)`: arclength a and angle th of a point (nearest sample searched within 28 of the
  index guessed from x).
- Cell lattice: AROUND = 3 cushions round the tube (the comment says five), SHEAR 1,
  cell length `D = U(2.0, 2.15)`, offset `U(0, D)`, `th0 = U(0, 2 pi) + dTh / 2`. Row j is
  offset along by `j D / 3` (bricks). Cell half sizes `Au = 0.41 D`, `Av = 0.46`. A cushion is a
  superellipse of exponent 3.4: `e = (|u / Au|^3.4 + |v / Av|^3.4)^(1 / 3.4)` with u, v the
  offsets from the cell centre (v in arc length `R dth`). No cells within 0.9 of the ends.
- Radius taper `min(1, 6 sin(pi a / total))`. Swell `0.6 dome(e) + lumps(1.1, 0.02)` with
  `dome = 1` for e <= 0.3, then a cosine to 0 at FOOT = 1.3 (flat-topped, steep edge).
  Tube 112 sides, colour `lerp(p2, white, 0.78) x 0.95` (nearly as pale as the pearls).
- CAP 0.68 (pearl cap), SKIRT 1.08 (cups reach), FOOT 1.3.

Fans of trumpets
- Pitch `0.092 / sqrt(density)`; contour arclength of the superellipse tabulated over 240 steps;
  `count = 2 round(arclength CAP / pitch / 2)` stems per cell, equally spaced by arc length from a
  random start.
- For stem i: contour point `(u, v) = (Au sq(cos phi), Av sq(sin phi))`, `sq(c) = sign(c)
  |c|^(2 / 3.4)`; tier = i mod 2; root on the cap rim (e = 0.68), reach
  `(tier ? 0.93 : 1) 1.08 U(0.97, 1.03)`; chord from root to reach point on the surface gives
  outDir and length; elevation `0.16 + 0.22 tier` rad above the flank; width
  `0.22 (tier ? 0.94 : 1) U(0.96, 1.04) size`.
- Colours: base `vary(lerp(p2, white, 0.55), 0.012)`, tip (lavender rim)
  `vary(lerp(p3, p4, 0.4 U(0, 0.3)), 0.03)`, inside (dark aubergine)
  `(0.45 p4.r, 0.65 p4.g, 0.6 p4.b)`.
- Motion: swing vector `0.36 len (nrm cos el - outDir sin el)`, phase
  `2 pi a_ridge / (1.7 D) + 2 th_ridge`, current 0.2: a scripted wave lifting the stems about
  their roots. The x hint is outDir so the trumpet's built-in curl points away from the cushion.

Fillers
- White ball-tipped stalks (clubShort) where no cup hangs: spacing `0.062 / sqrt(density)`
  where `e >= SKIRT + 0.25` and away from the ends; size `min(0.9 gap, 0.84 nearest, 1.2 fs)
  U(0.92, 1)`; base `0.82 vary(lerp(p2, white, 0.5))`, tip `lerp(p1, white, 0.6)`.
- Pearls: spacing unit `sp = 0.036 / sqrt(density)`, grain field `0.5 + 0.5 fbm(p, 3.1, 9)`.
  On the caps (e <= 0.72) spacing `sp (0.78 + 0.75 grain)`; on the low ground
  (e >= SKIRT + 0.13) a looser layer `sp (1 + 0.5 grain)`. Cap pearls diameter
  `gap U(1.22, 1.34)`; 45 % get a second pearl offset half a diameter sideways and raised half a
  diameter, size x U(0.6, 0.95); 30 % of those a third raised 0.95 diameter at 0.8 of that size:
  a heap, not a pavement. Colours near white with a touch of p1 and p2.

Why retired: too many interacting parts (scripted cups, heaps, fillers) to keep clean; still the
best documentation of "cells and ridges" layouts.

### 5.13 Ecailles (scaled cones, clubs, croziers, bunches)

Look (film 0:58): one or more shoots (tubes of varying girth round a curved axis) clad in
overlapping scales laid like a pine cone, an artichoke or a pangolin's tail.

Form from `seed mod 7`: cone (0, 1), club (2, 3), crozier (4, 5), bunch (6).

Global numbers
- Scale length unit `L0 = 0.36 / sqrt(density) (0.7 + 0.3 elementSize) T(1, 0.75, 1.3)`.
- Lift off the skin `lift0 = U(0.34, 0.46) T(1, 0.8, 1.35)` rad (20 to 26 degrees).
- Relief only as slow swellings: `wob = 0.035 lumpiness` (a fast ripple makes hollows no scale
  can lie in).
- Colours (mixed in sRGB): `deep = lerp(p2, p4, U(0.2, 0.55))` at the foot, `main =
  lerp(p1, p3, U(0, 0.35))` on the bellies, `accent = lerp(p3, p1, U(0, 0.3))` at the tips.
  Tone along a shoot: deep to main by `ss(from, to, t)`, then towards accent by
  `0.55 ss(0.82, 1, t)`.
- Shoot profiles: `egg(u, a, full) = sin(pi u^a)^full` (0 at both ends, widest at
  `u = 0.5^(1 / a)`, pointed at u = 1). `smax(a, b, k) = 0.5 (a + b + sqrt((a - b)^2 + k^2))`
  blends stem and head.
- Each shoot: 261 points, frames, arclength, `dr/ds` (clamped to +-25), bounding sphere.

Forms
- Cone / club: height `H = (club ? U(5, 5.8) : U(4.2, 4.8)) T(1, 0.8, 1.2)`, head radius
  `R = (club ? U(0.85, 1) : U(1.05, 1.25)) T(1, 0.8, 1.25)`, head start
  `t1 = club ? U(0.4, 0.5) : U(0.08, 0.16)`, stem radius `R (club ? U(0.28, 0.34) :
  U(0.2, 0.26))`, egg exponents `a = U(0.52, 0.8)`, `full = U(0.6, 0.85)`, lean `U(-0.5, 0.5)`,
  sway `club ? U(0.3, 0.6) : U(0.1, 0.25)`. Axis
  `(lean t^2 + sway sin(3.4 t + ph)(1 - 0.6 t), (t - 0.5) H, 0.6 sway cos(2.7 t + ph))`.
  Radius `smax(stem, head, 0.12 R)` with `stem = rs sqrt(min(1, t / 0.025))(1 - 0.15 t)` and
  `head = R egg((t - t1) / (1 - t1), a, full)(1 + wob sin(6 t + ph))`.
  Head scale kind: club `pick(scale, scale, scaleK)`, cone `pick(scale, scaleP, scaleK)`; the
  stem (t < t1 + 0.04) always scaleP (slender bracts).
  Size along t: `0.28 + 0.72 (r / R)^0.8` (small on stems and tips, large on the bellies).
  Lift: `lift0 (1 + 0.5 (1 - ss(0, 0.08, t)) + 0.7 ss(0.9, 1, t))` (flared like a skirt at the
  foot, flat on the belly, gathered at the tip). Tone ramp from `t1 - 0.1` to `t1 + 0.25`.
- Crozier (fern fiddlehead): `R1 = U(0.5, 0.6) T(1, 0.85, 1.2)`, stem length
  `U(1.6, 2.6) T(1, 0.6, 1.4)`, `q = U(0.24, 0.29)`, `taper = U(0.05, 0.065)`, sideways drift
  `U(0.1, 0.22) (+-1)`, lean `U(-0.35, 0.35)`, tip radius 0.09. Integrated in steps of 0.01:
  girth `max(0.09, R1 (1 - 0.06 min(s, stem) / stem) - taper coil)` with coil = arclength past
  the stem; curvature `k = q ss(stem - 0.5, stem + 0.9, s) / girth` (curvature times girth is
  constant q, so the coil is a logarithmic spiral whose turns clear each other with their
  scales); heading += k ds; z drifts by `drift k ds R1`; stop at the tip radius or after 4.2 pi
  of turning. The last 0.35 of length is rounded off (`sqrt((i + 0.5) / n)`); resampled to 261
  points and centred. Kind `pick(scaleK, scaleK, scaleP, scale)`. Size
  `0.25 + 0.75 (r / R1)^0.85`, lift `lift0 (0.85 + 0.5 (1 - ss(0, 0.06, t)))`, tone ramp
  0.05 to 0.4 with the accent `0.6 ss(0.6, 1, t)`.
- Bunch: `count = I(3, 5) + Ti(0, -1, 1)` cones from a knot at (0, -1.3, 0). First upright
  (polar `U(0, 0.2)`), others at polar `U(1.0, 1.35)` spread in azimuth
  `az0 + 2 pi k / (count - 1) + U(-0.3, 0.3)`. Each: `H = (first ? U(3.2, 3.8) : U(2.2, 3.1))
  T(1, 0.8, 1.2)`, `R = H U(0.21, 0.26)`, egg `a = U(0.55, 0.8)`, `full = U(0.6, 0.85)`; axis
  starts 0.25 out of the knot and bends up `0.22 H t^2 (1 - d.y)` (a bunch held in a hand);
  radius `R egg(0.94 t + 0.06) (1 + wob sin(5 t + ph))`; kind picked per shoot; size
  `0.3 + 0.7 (r / R)^0.8`; lift `lift0 (1 + 0.6 ss(0.88, 1, t))`.
- Bodies: tubes of 48 sides, colour `0.35 lerp(deep, p4, 0.6)` (only seen in the gaps as shadow).

Skin test: height of a point over its own shoot (searched within 40 samples of its lattice
index) or any other shoot whose bounding sphere is near: find where the point's projection on the
axis changes sign between consecutive samples, interpolate the ring, distance to the ring's
circle corrected for slope `/ sqrt(1 + dr^2)`; beyond the ends, distance to the end points.

Pearls at the tips (set first, the scales keep clear): radius starts at
`0.4 L0 max(size(1), 0.4)`; 3 iterations place it at `0.55 rad` back from the tip and grow it to
`max(rad, 1.15 r there)` capped at 0.6 L0. Drawn as a pearl of diameter 2 rad, colours
`lerp(accent, main, 0.4)` to `lerp(accent, white, 0.3)`.

The lattice (phyllotaxis)
- Cumulative share of the lattice along the shoot: for each segment, lateral area
  `ds 2 pi r_mean sqrt(1 + dr^2)` over `space^2`, `space = L0 size(t) / OVERLAP` with
  OVERLAP = 1.85 (scale length over lattice spacing). `count = floor(total)`.
- Node i sits where the cumulative share reaches `i + 0.5` (equal area per scale, weighted by
  the size field), at angle `theta0 + i * golden angle` (golden = `pi (3 - sqrt 5)`), on the
  ring radius, with normal `radial - T dr` and flow direction (towards the free end, opening or
  closing with the girth) `T + radial dr`.
- Parastichy family for the pattern: among F in {3, 5, 8, 13, 21, 34}, the one whose node pairs
  (i, i + F) are closest on average within 30 nodes of the belly: the visible spirals.
- Each scale: skip nodes with r < 0.01; lift `lift(t) + U(-0.03, 0.03)`; frame x = flow tilted
  up by the lift, y = normal tilted back, z = x cross y; root sunk 0.04 of the scale length.
- Fit test, trying sizes x 1, 0.88, 0.76, 0.64, 0.52: every underside sample of the scale must be
  at least `0.002 + 0.012 len` above the skin; in its rest and fully lifted poses it must clear
  every tip pearl by 0.008; it must not clash with any scale already laid near
  (`2.2 full + 0.1`). First size that passes wins; otherwise the scale is dropped.
- Clash test (`shingles.ts`): each scale nods about its root up to `LIFT_MAX = 2 x 0.1` rad,
  neighbours slightly out of step (the lift is a slow wave, gradient `2.5 x 0.1` per unit).
  Quick reject by root distance and mid-point distance. Then for seven pose pairs (both at 0,
  one lagging by `d = min(LIFT_MAX, 2.5 x 0.1 x gap)`, both fully lifted, lagging at the top,
  both half lifted) test whether any surface sample of B lies inside A's slab (between its
  bottom and top surfaces, within its outline, margin 0.012 plus 0.003 / len) or on both sides
  of it, and vice versa. Samples: 7 stations along x (0.1 to 0.92), 5 across, top and bottom, plus
  rim points and the tip.
- Order matters: scales are laid from the foot to the tip, so each covers the roots of the ones
  ahead (laid later, they must clear it, and they are under it).

Patterns, `pick(spiral, spiral, dipped, rings, patches, rims)`; stripe colour = the palette tone
(p4, p2, p3, accent) with the largest luminance difference from main (70 %) or the second
largest; `dipAt = U(0.3, 0.55)`, `ringFreq = U(3, 5.5)`; bands per spiral `pick(2, 3, 3, 4)`.
- spiral: node i is a stripe scale when `(i mod F) mod bands == 0`, at strength
  `0.85 ss(0.45, 0.75, full / L0)` (faded where scales are small and the spiral family changes).
- dipped: dark below a ragged line, `ss(-0.03, 0.05, dipAt - t + 0.12 fbm(p, 0.7, 5))`.
- rings: `ss(0.2, 0.7, sin(s ringFreq + theta0))` along arclength.
- patches: `ss(0.05, 0.3, fbm(p, 0.55, 5))`.
- rims: every scale dark (stripe at 0.85) with a bright edge (`lerp(tone, white, 0.4)`).
- Per scale: base `lerp(tone, p4, 0.5)` (darker root), tip (free edge) `lerp(tone, white, 0.2)`
  or 0.25, thin 0.6. Scale tone varied by 0.03.
- coatDepth `max(max(len (sin lift + 0.15)), 0.2 L0)`.

Why: phyllotaxis with area-equalised spacing produces the crossing Fibonacci spirals of grown
things; scales sized by girth make small bracts on stems and big plates on bellies; laying
root-first with a clash test produces true overlap without simulation; contrast stripes along
a parastichy family make the spirals readable.

### 5.14 Trompe (heap, ribbed neck, bell, collar, tail)

Look (film 0:14): a lumpy body packed with short open cups, a ribbed neck flaring into a wide
bell (ripples inside, a fringe of rods round the rim, small clubs on its back), a thick ruffled
collar behind the body and a tail of long thin filaments ending in a bead.

Axis and traits
- Axis `A = normalize(-1, U(0, 0.2) + T(0, -0.15, 0.45), U(0.75, 1.05))`: from tail to bell,
  opening to the left and towards the viewer. `U = A x up`, `V = A x U`.
- Traits (neutral builds the film creature): buds `Ti(0, -2, 3)`, bud size `T(1, 0.8, 1.25)`,
  neck `T(1, 0.8, 1.9)`, bell length `T(1, 0.7, 1.4)`, rim `T(1, 0.75, 1.3)`, throat
  `T(1, 0.85, 1.15)`, collars `Ti(2, 0, 3)`, collar width `T(1, 0.7, 1.4)`, tube length
  `T(1, 0.8, 1.25)`, tail share `T(0.25, 0.04, 0.45)`, tail length `T(1, 0.7, 1.3)`, fringe rows
  `Ti(2, 1, 3)`, rod length `T(1, 0.6, 1.7)`, clubs `T(1, 0.3, 1)`, ribs `T(1, 0.6, 1.4)`,
  rib twist `T(1, 0, 2.5)`, fringe colour `traitPick(p3, [p3, p3, p4, p2, p1])`.
- `size = 0.55 + 0.45 elementSize`.

The heap (cauliflower of blended balls)
- `R = U(1.0, 1.12)`; core ball r 0.7 R; `drawn = I(4, 6)`, `buds = max(2, drawn + tBuds)`
  (extra buds draw from the trait stream so main-stream draws keep).
- Bud k: angle `2 pi (k + U(-0.3, 0.3)) / buds`, along `x = U(-0.25, 0.5)`; centre
  `A x R + U cos(a) 0.72 R + V sin(a) 0.72 R + up 0.12 R`; radius `R U(0.52, 0.66) tBud 1.05`.
- Colour `0.72 lerp(p1, p2, 0.35)`.
- Neck and bell numbers: `x0 = 0.45 R`, `xNeck = x0 + 0.75 R tNeck`,
  `xRim = xNeck + R U(0.8, 1.0) tBell`, `rNeck = R U(0.56, 0.64) tThroat`,
  `rRim = R U(1.25, 1.42) tRim`, wall 0.07 R, `xFloor = xNeck - 0.3 (xNeck - x0)`,
  throat depth 0.4 R.
- The heap is dented under the neck so the throat has room: with `xDent = xFloor - depth -
  0.08 R`, a heap vertex q (after lumps, `k = 1 + lumps(1.3, 0.035)`) whose axial coordinate
  exceeds xDent and lies within the neck's radius (`under = 1 - ss(rNeck - 0.5 wall,
  rNeck + 0.1 R, radial distance)`) is pulled back so its axial coordinate becomes xDent.
- Skeleton: 41 points on the axis from the rim to `-1.6 R`; amplitude
  `lerp(0.55, 1, ss(0.3 tb, 1.2 tb, t))` where tb is the bell's share: the contraction starts at
  the mouth (the bell closes a little, then neck and body draw in, last the tail). The bell
  record says the wave closes it itself.

Neck and bell, one revolved profile (304 rows x 360 sides)
- `flare(x) = rNeck + (rRim - rNeck) clamp((x - xNeck) / (xRim - xNeck))^2.1`;
  `outer(x) = flare(x) + 0.32 R (1 - ss(x0, xNeck, x))^1.5` (a swollen foot).
- Foot kept inside the heap: for x < xNeck, find the heap's surface along that direction
  (`heapAt`, same ray march), and clamp the neck radius to `max(inside, rNeck + 0.5 wall)`,
  blended back to the full radius by `ss(x0 + 0.25 (xNeck - x0), xNeck, x)`. (Owner's fix
  2026-12-08: a swollen foot stood proud of a sparse heap as a ring.)
- Outside, 110 rows, x0 to xRim: ribs swirl round the neck, white on their crests, dying out on
  the flare. `f = ss(0.95 xNeck, xRim, x)`, `ribs = round(I(38, 46) tRibs)`,
  `twist = U(0.7, 1.3) (90 % +1) tTwist`, `wave = a ribs + 5 twist x / R +
  1.3 sin(2.3 x + rph) + 0.6 sin(3 a + 1.7 x)`, `ridge = (0.5 + 0.5 cos wave)^1.6`.
  Colour pink `lerp(p2, white, 0.25)` towards milk `lerp(p1, white, 0.55)` by
  `0.9 ridge (1 - 0.6 f) + 0.45 (1 - f)`, towards p2 by `0.35 f (1 - ridge)`, times
  `0.62 + 0.38 ridge (1 - 0.5 f) + 0.2 f`. Radius `outer(x) + R (0.085 - 0.065 f)(ridge - 0.5)`
  (foot-clamped); translucency `0.55 + 0.35 f`.
- Lip, 8 rows: a half circle of the wall, colour `lerp(pink, p3, 0.35)`, translucency 0.7.
- Inside, 160 rows from the rim down the flare to xFloor at `flare(x) - wall`, then 26 rows of
  a quarter circle closing the floor `depth` deeper: a deep well, not a dish. Ripples
  `wave = s ripples stretch + 1.6 sin(2 a + rph) + 0.9 sin(5 a - 6 s + 2 rph) +
  0.5 sin(9 a + 11 s)`, `ripples = U(44, 54)`, `stretch = (xRim - xFloor) / (0.5 (xRim -
  xNeck))`, `ridge = 0.5 + 0.5 sin wave`. Colour: deep `lerp(p4, p2, 0.3)` (rose red; the
  physical light turns it red-orange) towards `lerp(p4, p1, 0.55)` on ridges, towards pink near
  the lip (`1 - ss(0.02, 0.5, s stretch)`), times `0.8 + 0.25 ridge`. Radius minus
  `0.06 R (ridge - 0.5)`. Translucency 0.95. Sky occlusion `h / sqrt(h^2 + 4)` with
  `h = 0.6 (xRim - x) / max(flare - wall, 0.2 R)` (closed form of a bore).

Collars (thick cream ruffles round the back, leaning backwards)
- Up to three, at `x = -R U(0.42, 0.5)` (width `R U(0.7, 0.85)`, lean 0.35 rad, pleat 0.62),
  `-R U(0.66, 0.74)` (width `R U(0.5, 0.62)`, lean 0.75, pleat 0.7), and a third from the trait
  stream `-R U(0.2, 0.28)` (width `R U(0.36, 0.46)`, lean 0.15, pleat 0.78). Widths times
  tCollarW. Neutral: two collars.
- Each: ring radius `0.82 x` the heap's mean radius at x (24 directions, 22 bisections), a
  421-point circle with the seam underneath, frill rooted on it (radius 0) facing
  `radial cos(lean) - A sin(lean)`, folds `round(2 pi (rc + 0.5 w) / (w pleat))`, swing 0.3,
  curl 1.0, thickness 0.075 R, colour cream `lerp(p1, white, 0.35)` with p2 at the root
  (`0.3 (1 - ss(0, 0.6, v))`), times `0.72 + 0.28 v + 0.04 sin(70 t + ph)`. Phases for the first
  two are drawn even when not built.

Coat of the heap
- `s = 0.092 R / sqrt(density)` (owner tuned from 0.042 to 0.075 to 0.092: about 25 cups across
  the heap), coatDepth `1.9 s size`, scatter spacing `s (1 + 0.42 fbm(p, 1.5, 21))`, min 0.58 s.
- Where the coat stops: `xBack = collar2.x - 0.12 R`; `tailFrom = (1 collar ?
  collar1.x - 0.1 R : xBack)`; `coatTo = 3 collars ? collar3.x + 0.06 R : >= 1 ?
  collar1.x + 0.06 R : tailFrom`.
- In front of coatTo (skipping points under the neck foot, within 0.7 s): a cup of width
  `min(0.97 nearest, 0.95 gap)` (mouths nearly touch), length `w U(1.25, 1.7) size tTube`,
  tone `vary(lerp(lerp(p1, p2, 0.38), white, 0.1 + 0.2 fbm(p, 0.8, 4)), 0.015)` (warm cream
  with a blush), base x 0.92, tip `lerp(tone, white, 0.35)`, bore `0.8 lerp(p1, p4, 0.22)`
  (light inside), sunk 0.3 w, jitter 0.07, bend U(-0.06, 0.06).
- Behind tailFrom, with chance tTail (0.25): tail filament, a hair (ball diameter
  `R U(0.1, 0.17) size tTailLen`, so 1.1 to 1.9 R long), axis
  `normalize(n - 1.4 A - 0.35 up)` jittered 0.1 (trailing and drooping), bend U(-0.22, 0.22),
  tone `vary(lerp(p1, p2, 0.25))`.
- Between them (under the collars): nothing.

Fringe of rods round the rim
- Rim slope `2.1 (rRim - rNeck) / (xRim - xNeck)` (the flare's slope at the rim),
  rod width `0.052 R / sqrt(density)`, per row `floor(2 pi rRim / (1.08 width))` rods (about
  190), rows tRows (2), odd rows shifted half a step.
- Root of row r: on the axis at `xRim - wall (0.2 + 0.9 r)`, radius
  `rRim - 0.15 wall - 0.9 r wall / slope`. Direction `normalize(rad slope + A)` lerped towards
  the radial by `0.25 + 0.2 r` (following the flare, splaying outward). Length
  `R U(0.26, 0.36)(1 - 0.25 min(r, 1.6)) size tRod`. Colour violet: base
  `0.7 lerp(tone, p4, 0.15)`, tip `lerp(tone, white, 0.35)`.

Clubs on the back of the flare
- A temporary revolved band (40 x 96) over the outer half of the flare next to the rim,
  scattered at `0.052 R / sqrt(density)`; with `t` from 0 at the rim to 1 half way to the neck,
  keep with chance `(1 - t^3) tClubs`; clubShort, axis `normalize(n + 0.5 A)` jittered 0.2,
  size `cs U(0.6, 0.85) size`, tone `vary(lerp(violet, p2, 0.5 t))`.

Why: the trompe is a composition of parts with different materials (packed cups, a smooth
ribbed shell, a dark rippled well, a ruffled sheet, fine filaments): contrast of scale and
texture between parts is what makes it read as an organism, not a texture.

### 5.15 Hybride (composed creatures)

A cross: the body of one specimen coated with the elements of one to three, in zones.

Inheritance (`GENES`): each archetype hands down one body and one signature coat, never shared
(a shared coat made crosses collapse into one parent):

| archetype | body | coat |
|---|---|---|
| anemone | cluster | fingers |
| straws | pebble | straws |
| helix | spiral | beads |
| pompom | lobed | fur |
| dendrite | coral | knobs |
| medusa | star | cups |
| urchin | globes | spines |
| chenille | chain | rods |
| arche | arch | drums |
| volants | serpent | frills |
| ecailles | club | scales |
| trompe | trunk | heap |

Composition: explicit body + elements (deduplicated, max 3), else parents (two distinct
archetypes, explicit or drawn from `seed ^ 0x6a09e667`): mother's body, mother's coat then
father's coat.

Bodies (`mix/catalog.ts`, built in `mix/forms.ts`), with family and countable part:
cluster (buds, 3 to 10 buds), lobed (buds, 1 to 7 arms), globes (buds, 1 to 6 balls), pebble
(blob, 1 to 5 swellings), chain (string, 2 to 7 balls), serpent (coil, 1 to 5 bends), spiral
(coil, 1 to 3 turns), arch (coil), star (star, 3 to 10 arms), coral (star, 2 to 7 branches),
club (stalk), trunk (stalk), sheet (sheet, 3 to 8 lobes). Each body re-implements its
archetype's shape with its own numbers (for instance the hybrid chain uses `I(3, 5)` balls and
`L = 1.75 balls R`, the hybrid coil a conch of `Rt = 1.25 (1.2 - 0.55 t)`, the medusa star
`droop U(-0.75, -0.35)`, the coral star forks every arm in two at 40 to 55 % of its length, the
trunk is one tube whose radius is a smooth max of body, neck and flare). A body answers, for
any surface point, a Probe: part index, `along` (0 at the root of the body to 1 at its far end),
`crown` (1 where the surface faces the way its part points), and on tubes `bend` (1 on the
outside of the bend); plus `open(p, n, h)`, `buried(p)`, `skin(p)`, `flow(p, n)` (the way scales
should point), its axes and lobes. Optional trunk (solid neck coated like the rest, or the
trompe's hollow bell bare) on any body except trunk and club.

Layouts: crowns, patches, bands, sides, ends, parts. Drawn per body family when not asked:
buds [crowns, crowns, patches, parts], blob [crowns, patches, bands], string [sides, parts,
bands], coil [bands, sides, patches], star [ends, sides, patches], stalk [ends, bands, patches],
sheet [sides, ends, parts]. With frills, patches and sides are removed from the draw (frills are
ribbons). Rejected combinations fall back to bands: parts on a coil, crowns on a sheet, parts on
a club with 3 coats, patches with frills, bands with frills on coral or sheet, sides with frills
on a club. For crowns, sides and ends the coats are sorted tallest first (tall coats where the
eye goes).

Colours: coat k gets `main = [p1, p2, p3][k mod 3]`, `second` the next, `accent` the one after,
`deep = p4`. Body flesh `0.55 lerp(p4, p2, 0.3)`.

Spacing unit: `u = clamp(sqrt(area mean(1 / spacing_c^2) / 3800), 0.04, 0.1) sqrt(1.45 /
density)`: about 3 800 elements whatever the body. `size = (0.55 + 0.45 elementSize)
T(1, 0.75, 1.3)`. Size ranges per kind pick a value from a smooth field
`clamp(0.5 + 0.85 fbm(p, 0.9, 41 + 5k) + 0.45 (grain(p) - 0.5))` so neighbours stay alike;
`grain(p)` is a sine hash.

Zones
- Draws: `freq = U(2.2, 3.6)`, `cut = U(-0.15, 0.25)`, `cut2 = U(-0.6, -0.35)`,
  `endAt = U(0.3, 0.55)`, a Fisher-Yates shuffle of the coats for parts.
- Zone field per layout (`wob = 0.12 n3(p, 1.3, 31)`): crowns `crown` (or `bend` on winding
  tubes) + wob; patches `fbm(p, 0.55, 7)`; ends `1 - along` (or the span-normalised version for
  3 coats) + 0.5 wob; sides `n.y` (on the sheet, height in its box) + wob; bands
  `along freq + 0.6 fbm(p, 0.5, 13) + 10` (for 3 coats, span-normalised times
  `max(k + 0.6, freq span)`).
- Cuts: crowns [0.35] (3 coats [0.55, 0]); patches [0.08] (3 coats: the 1/3 and 2/3 quantiles
  of the field over the mesh); ends [1 - endAt] (3 coats [0.68, 0.36]); sides [cut]
  (3 coats [0.3, cut2]). Coat index = first cut the field exceeds. `inside` (1 deep in a zone, 0
  at a border) = distance to the nearest cut over a cut width (crowns 0.25 or 0.2, patches 0.15,
  ends 0.12 or 0.1, else 0.2). Bands: `t = f mod k`, coat by band edges, inside = distance to
  an edge over 0.18.
- "Ballish" bodies (buds, blob, sheet with ends) use a lengthwise coordinate along their longest
  horizontal axis (power iteration on the x-z covariance of vertex samples, 2 % and 98 %
  quantiles), because their own `along` runs out from the middle where the eye cannot see it.
- Shares asked for: the skin is sampled by triangle centres (up to 6 000, buried ones skipped),
  each with its area and field value; for parts, parts are assigned biggest first to the coat
  furthest short of its share; for bands, band widths are set to the shares; otherwise the cuts
  are moved down the sorted field until each coat's area reaches its share. Every coat keeps at
  least 3 % before factors.

Placement
- One scatter for all coats: spacing `COATS[coat of zone].spacing x u`, min the smallest.
- Frills (if a coat) are laid first along the body in their zone (`mix/frills.ts`: a wide pale
  and a narrow dark frill winding round each tube; on budding bodies a collar under each crown),
  they register statics and a `clear` test; every other root inside their swing is dropped.
- Each root (not buried, frill-clear): coat place function (below) with its site, u, size and
  tones; the scale coat's sites are kept and laid last as one tiling (`mix/scales.ts`, the
  ecailles algorithm on any body with OVERLAP 1.7, following `Form.flow`, clear of every other
  element's capsule and ball).
- Understory at `0.55 u`, colour `vary(1.4 lerp(flesh, p1, 0.3))`, avoiding scales and frills.

Coats (`mix/coats.ts`), spacing and height in u, all shortening near a zone border by
`edge = 0.55 + 0.45 inside`:

| coat | spacing | height | flexible | element rule (condensed) |
|---|---|---|---|---|
| scales | 2.3 | 0.8 | no | laid apart (5.13) |
| frills | 0.8 | 1.6 | yes | between frills: spines, length 1.9 s, pale tips |
| fingers | 1.75 | 5 | yes | anemone rule with open, length classes 18/70/12 %, ratio clamped [1.6, 4.6], inner `lerp(accent, white, 0.6)` |
| spines | 1.05 | 5 | yes | urchin rule (3.5 + 2.2 ring - 1.2 eye) s, crown from the probe |
| fur | 1 | 8 | yes | pompom bristles; 2.2 % of open, inside roots become paddles |
| straws | 1.35 | 4 | yes | straw length s U(2.4, 3.4), a colour band `sin(2.1 y + 2.4 fbm)` |
| beads | 1 | 1.5 | yes | beads; tentacle clubs with chance `(0.1 + 0.25 ss(-0.2, 0.7, crown)) ss(0.15, 0.5, inside)` |
| rods | 1.1 | 4.5 | yes | chenille crown rods, length s U(3.2, 4.4) |
| cups | 2.3 | 5 | yes | medusa trumpets, length w U(1.9, 3) |
| heap | 1.5 | 2.5 | yes | trompe cups, length w U(1.1, 1.7) |
| knobs | 1.8 | 2 | yes | dendrite twigs, colour along the body |
| drums | 1.3 | 1.2 | no | 45 % drums (gap U(1.05, 1.6)), else beads |

Why: decoupling "body" from "coat" from "layout" multiplies variety (13 bodies x 12 coats choose
up to 3 x 6 layouts) while each part keeps the tuning it had in its own archetype.

---

## 6. Recurring techniques worth naming

### 6.1 Zone fields

Every archetype defines one to three scalar fields on the surface and thresholds them with
smoothsteps: latitude `n.y`, distance from a pole (`dot(normalize(p - c), pole)`), position
along a centreline, "back" (normal against the direction from a centre), noise patches
`fbm(p, 0.5..1)`, and the hybrid zone cuts. A thin noise term (`0.08 to 0.12 n3`) on the field
makes the borders wander. Both kind choice and colour come from the same fields, so colour
follows anatomy.

### 6.2 Length mixtures and size fields

Three classes (stubs, bulk, a few long ones) with fixed proportions, times a low-frequency noise
factor, times openness, times a zone factor (waist, taper, ring). Never a single uniform length.

### 6.3 Sheets instead of elements

Frills (volants, trompe collars) and the straws ribbon are continuous sheets whose large folds
are applied in the vertex shader from per-vertex attributes; the CPU builds an unfolded strip.
This keeps them free of self-intersection and animatable.

### 6.4 Spacing that sets the element count

Several archetypes set `s` from the body's area so the coat has a fixed budget (urchin 3 000,
volants 4 500, hybrids 3 800, ecailles by lattice). This is what keeps the frame cost bounded
whatever the body size.

### 6.5 Fitting widths to neighbours

`width = min(k s, 0.9 nearest)`, round things `gap x 1.1..1.25`, splay compensation on convex
surfaces (anemone), curvature compensation in hollows (straws blob), cosine compensation for
tilted elements (straws ribbon). Plus a pruning pass (fit.ts) removing elements that still cross.

---

## 7. Gaps between the comments and the code (to avoid copying a mistake)

- crest: comment says five cushions around, code has 3.
- urchin: computes a `deep` colour it never uses; comment says spines lean away from the eye,
  code only jitters about the normal.
- straws: computes `flip` from the seed parity and never uses it.
- arche: "longer towards the feet" is implemented as longer where `back` is more negative
  (the inside of the arch), not by position along it.
- dendrite: depth limit 4 is never reached; the radius limit stops growth at depth 3.
- medusa: flank points that lose the 55 % finger draw become back beads.

---

## 8. What the images show

`refforms/ref-*` (portraits of each archetype at its default):
- anemone: a dome of grey-white fingers, round tips, a few open tubes, deep blue shows in the
  partings. Pale grey backdrop.
- arche: a crescent seen from above, its back paved with brown-red disc stacks and beads in
  graded sizes, a fringe of pale pins along the flanks and feet.
- chenille: seven teal balls in a row on black, cream rod crowns, yellow skirts below, clear
  waists between balls.
- dendrite: an orange coral fan on black, dense knobbed twigs, hot core.
- ecailles: a grey cone of tiny overlapping scales in visible spirals, a dark pearl at the tip.
- helix: lavender beads with white ball-tipped tentacles in tufts, yellow-green zones, black
  backdrop.
- hyb-coral, hyb-sheet, hyb-star: crosses; the sheet one is a green five-lobed sheet of straws
  with a yellow frill along its rim; the star mixes purple cups, orange beads and violet fingers.
- medusa: a dark speckled body with green fingers on the arms and white cups (a different
  palette from its description).
- trompe: cream heap of cups, pink-white ribbed neck, violet fringe on the bell rim, cream
  ruffled collar, very close to its description.
- volants: a pink-brown furry snake with cream frills along its top.

`refshots/`: the "straws" and "urchin" captures show the anemone body (white fingers; straws2
has a green patch of open straws), so those captures did not take the intended archetype; they
are still useful as anemone references at four framings. trompe-full matches the portrait.
Macro framings (anemone-macro, straws-macro) are crowds of open straw mouths with crescent lip
highlights and almost no depth of field; trompe-macro and urchin-close are black (failed
captures).

`refforms/ours-*`: our creatures are a single tapered tube body with one kind of slender element
(spiky tufts, fronds, frills of hair) on saturated dark backdrops. Compared with the reference:
no packed coat closing the body, one element kind per creature, no zones, no hollow or round
elements, and the body plan is always one tube.

---

## 9. What we must build

Our current model (`src/genome/genome.ts`, `src/creature/*.ts`):
- Body: one tube swept along a spine with curl and twist, radius from length, girth, belly,
  taper, bulb, ribs and lengthwise lobes (`shape.ts`). No metaballs, no branching, no multiple
  parts, no sheets, no revolved shells.
- Coat: one cover kind out of tentacle, club, cilia, frond, plus an optional "down" understory
  of buds (`elements.ts`). Profiles are unit lathe shapes with radius functions; no hollow
  elements, no balls, no lips, no cavities, no per-vertex shade or grad attribute.
- Placement: a golden-ratio low-discrepancy sequence along u and the golden angle around
  (`creature.ts`), so density is uniform per (u, angle) rather than per area, there is no
  spacing control, no measured gap, no relaxation, and widths do not fit neighbours.
- Colour: a palette of skin, mark, tip, inner from OKLCH (`palette.ts`); per-instance colour is
  not stored (pattern is computed in the shader from u).
- Determinism: every gene field is `hash(seed, gene, field)` (constraint 7). The reference uses a
  sequential stream; our rewrite must name every draw.

### 9.1 Cross-cutting infrastructure (needed by almost every archetype)

1. Element library with the reference's vocabulary, as our own primitives: open straw with bore
   and lip, flared cup, ruffled trumpet, club (three proportions), bead, drum stack, bristle,
   tapered spine, rod with a cut end, finger (three proportions), paddle, shingle (three shapes).
   Each needs `grad` (root to tip) and a cavity/lip attribute for the shader, and a light LOD
   variant. Our four profiles cover only spine-like and club-like shapes.
2. Per-instance colours: base, tip, deep (bore or inner subsurface tint), plus thin and bend.
   This is what lets zones, bands and per-element `vary` exist. Our material must read them.
3. Area-uniform surface sampling with variable spacing: dart throwing with a spatial grid, a
   tangent-plane relaxation, and measured gap and nearest per point. It must stay deterministic
   under our hashing rule: candidate i should be drawn from `hash(seed, 'scatter:<pass>', i)`,
   and the order of passes fixed, so a change in one zone does not reshuffle the rest. Note that
   dart throwing is order dependent by nature: any change to a spacing function changes the
   coat of every seed. Decide (DECISIONS.md) whether builder versions are frozen or whether
   "same seed, same creature" holds at the genome level only.
   Alternative to consider for the 60 fps budget: our low-discrepancy sequence on an
   area-parameterised surface plus a rejection by spacing, which keeps the "any prefix covers the
   body" property our quality tiers rely on (`setDensity`).
4. Zone fields on the body: latitude, pole distance, along-axis position, back/inside, noise
   patches, with wandering borders; kind and colour chosen per zone.
5. Openness (room for an element of length h) for lobed and folded bodies, and the fitting
   rules (width from nearest, round things from gap, splay and hollow compensation).
6. Body builders beyond the single tube: metaball lobes with ray-marched surface
   (`growLobes` style buds and chains), multi-part bodies (head plus arms, branching trees,
   several shoots), a sheet standing on edge, revolved shells with doubled-back profiles (bells,
   throats). Each needs a probe (part, along, crown) for zoning.
7. Understory: a second pass of graded grains in the free skin, avoiding the coat's capsules.
   Our "down" coat is uniform and ignores the main coat.
8. Several kinds per creature (2 to 5 batches), each its own instanced mesh and material.
9. Sheets folded in the vertex shader (frills, ribbons) as body geometry with fold attributes.
10. Skeleton branches for the contraction wave (we have one spine; multi-part bodies need a
    tree), and a coat depth for autofocus.
11. Budget: the reference aims at 3 000 to 4 500 coat elements plus understory, with LOD meshes
    and physics. We have no physics (sway is in the shader), which is the right call for 60 fps;
    collisions must be avoided by construction (spacing, fitting, pruning) instead.

### 9.2 Archetype by archetype

| reference | what it needs that we lack |
|---|---|
| pompom | metaball lobe body with buds and chains; bristle kind with three length classes; openness; noise patches switching kind (straw patches); a sparse second scatter of paddles (disc on stalk). |
| urchin | lobe body; fat tapered spine with round tip; per-bud crown poles and crown/eye/ring length field; area-derived spacing; deep root colour per instance. |
| helix | tube along conch, snake or horseshoe centrelines (we have curl and twist, not a coil that tightens); bead paving sized to gap; club tentacles on one edge; four-tone noise zones. |
| dendrite | branching tree body (noise-steered growth, forks, tapering tubes); tip clubs; side twigs; distance colour ramp; polyp understory. |
| chenille | tube with periodic waists (string of balls); latitude zones per ball; rod kind with cut end; drooping spine skirt; trumpets underneath; waist exclusion. |
| arche | arched tube leaning to the viewer; back/inside field; drum stack kind; three graded passes (drums, beads, small beads) with mutual avoidance; long pin (hair) kind. |
| anemone | lobe body with many buds; finger kind in three proportions; splay compensation; colour carried by the inner subsurface tint per instance; patches of open straws. |
| medusa | multi-part body (head ball plus curling arm tubes) with part ownership and burial test; trumpet crown; banded bead backs; finger fringes on flanks; straws beneath; per-part taper. |
| straws | sheet body folded in the shader (ribbon) or a blob; open straw kind with bore and lip; zigzag band field; tilt towards the camera; curvature-aware length in hollows. |
| volants | long snaking tube; frill sheets rooted on winding lines with folds in the shader; short spine fur that avoids the frills. Our frond and frills of hair are not this. |
| crest | (retired) superellipse cell lattice on a tube, scripted trumpet fans, pearl heaps. Low priority. |
| ecailles | shoots (cone, club, crozier as a log spiral, bunch); Fibonacci lattice with area equalisation; shingle kind; root-first laying with a clash test in lifted poses; tip pearls; parastichy and other patterns. |
| trompe | metaball heap with a dent; revolved neck and bell with ribs, lip and rippled throat (and sky occlusion); collars as frills on rings; cup coat; rod fringe on the rim; clubs on the flare; trailing filaments. |
| hybride | separation of body, coat and layout; probe interface on every body; layout zone cuts with shares; per-coat tone roles; one shared scatter with per-zone spacing. Our `cross` blends numeric genes, which cannot produce a cross that shows both parents' elements. |

### 9.3 Suggested order

1. Per-instance colours and the element library (straw, bead, spine, finger, club, rod first).
2. Area-uniform scatter with spacing, gap and nearest, deterministic by hashing.
3. Metaball lobe bodies and openness: unlocks anemone, urchin, pompom (the film's most
   recognisable look, and the refshots we have).
4. Zone fields and multiple kinds per creature; understory.
5. Coiled and arched tube centrelines, waists: helix, chenille, arche.
6. Branching and multi-part bodies: dendrite, medusa.
7. Sheets and frills in the shader: volants, straws ribbon, trompe collars.
8. Revolved shells and the trompe.
9. Phyllotaxis shingles: ecailles.
10. Body / coat / layout decoupling for crosses, replacing numeric blending in `cross`.

Each step must be measured with `npm run bench` against the 16.6 ms budget; the reference's own
answer to cost was a fixed element budget per creature and light meshes for small elements, both
of which fit our tiers.
