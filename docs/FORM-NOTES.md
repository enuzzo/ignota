# Form notes: why our creatures look simple, and the plan

Studied on 2026-12-10, after the owner said our creatures look simple-minded next to the
reference's. Study only: no reference code is copied.

## The diagnosis

The reference is not richer in numbers, it is richer in structure. One of its creatures is a
composition: several body parts, each region given its own kind of organ, 3 to 7 element
kinds, three size classes and a carpet of grains under everything. Ours is one swept tube
carrying one element kind, spread by a single rule. Our genome has about 45 numeric fields,
but every one of them tunes the same composition.

Reference, for scale: 12 archetypes plus a composer (13 bodies x 1 to 3 of 12 coats x 6
layouts), 21 element kinds from 15 primitives (open straws with a bore, cups, ruffled
trumpets, clubs, beads, coins, stacked drums, paddles, shingles, grains), 2 000 to 16 000
instances per creature, 4 to 5 levels of hierarchy. Its generation is slow (0.3 to 1.6 s with
relaxation and physics): we must reach the same richness analytically, under 50 ms.

## Ten reasons, ranked, with our design

Shared constraints: every new field is hash(seed, gene, field); placement is analytic
(phyllotaxis lattices on parametric parts, O(n)); one instanced mesh per organ primitive.

1. One body plan. Add a categorical plan locus (swimmer tube, bud cluster, radial star,
   branching coral, stalk and cup for anemones and ground plants, bell for jellyfish, sheet).
   Each plan emits a graph of parametric parts that answer surface(u, around), as the body
   does today; Hox segment identities can spawn child parts.
2. One element kind, no zones. An organ table: each Hox identity and each part role (core,
   arm, crown, underside) picks an organ kind and size class; dorsal, flank and belly split by
   the normal. A codominant pair of organ alleles gives a patchwork zone. 3 to 5 kinds each.
3. No hierarchy. Compound organs expanded at birth: rosette (bud with a cap of fingers),
   stalk then cup then fringe, whorls of spines at nodes; depth 1 to 3, shrinking 0.6 to 0.75
   per level; branching plans recurse 3 to 4 levels.
4. Sparse, uneven packing. Area-weighted phyllotaxis per part (invert the cumulative area in
   u), divergence angle as a locus (137.5 wild type, mutants near 99.5 or 151), count from
   area over spacing squared, element width from the lattice gap so neighbours touch.
5. Poor vocabulary. Our own lathe profiles: open tube with a bore, flared cup, ruffled
   trumpet, bead, coin, stacked drum, paddle, finger, spine, rod, shingle; a cavity attribute
   darkens and warms the inside.
6. No scale contrast. Carpet (0.2 to 0.35x), main, emergents (2 to 4x at 1 to 5 percent);
   stub, bulk and tall shares in the main coat; one focal feature per creature.
7. No carpet. A second lattice at 2 to 3x density, offset half a cell, grains sized to the
   gap left by the main organs.
8. One global sweep. Per-part flow field (towards the part's end, away from a crown pole,
   swirl with chirality); openness from bend curvature and nearby parts shortens and
   straightens elements where they would collide.
9. One colour field. Per-segment modulators from the small gene network, two slow noise
   fields for girth and tint, a palette role per organ kind, dark cavities, bands per part.
10. No counts or symmetry. Symmetry locus (bilateral, radial 4, 5, 6, 8, biradial, spiral);
    radial plans repeat parts with jitter; bilateral swimmers get paired appendages per
    segment; real segment constrictions instead of a sine rib.

Order with the most effect per effort: 4, then 2, then 6 and 7, then 1, then 3; the
vocabulary (5) alongside. 4, 2 and 7 alone turn "tube with a fringe" into a packed, zoned
coat. This merges with the genetics in BIOLOGY-NOTES.md: plans, organ tables and symmetry
are loci of the diploid genome.

## Second pass: why every creature reads as "only spikes", in numbers

Studied on 2026-12-10, after the owner said every creature we make has the same form, only
spikes, while each of the reference's is different (an anemone of hollow tubes, an urchin, a
trumpet with a frilled skirt, straws). Sources: ours `src/genome/genome.ts`,
`src/creature/creature.ts, elements.ts, shape.ts`; the reference's `creature/kinds.ts,
primitives.ts, builder.ts, archetypes/*, mix/*`, and the captures in refforms and refshots
(ours-77 and ours-4821 against ref-trompe, ref-anemone, ref-medusa). Techniques in our own
words; no reference code copied.

### What we build today

| | Ours | Reference |
|---|---|---|
| Body | one tube swept along a curved spine (shape.ts:23-89), radius 0.07 to 0.2 of its length (genome.ts:121): always a worm 2.5 to 7 times longer than wide | 13 bodies in 7 families: budding lobes, a smooth mass, a chain of balls, coils (shell, snake, arch), a star of arms, forked coral, a stalk with a head, a trunk with a neck and a bell, a folded sheet |
| Element kinds per creature | 1, plus optional buds (creature.ts:120-151) | 3 to 7 (archetypes), 1 to 3 coats of 12 on a composed one |
| Element shapes | tentacle 40 percent of seeds, club 20, cilia 20, frond 20 (genome.ts:134). The tentacle's radius falls to 0.37 at 90 percent of its height and to a point over the last 7 percent (elements.ts:19): a cone. Cilia fall to a point. Fronds end in a point. 80 percent of seeds carry pointed elements | 21 kinds from 15 shapes: open tube with a bore and a rounded lip, flared cup, ruffled trumpet, fat finger with a round tip (three proportions), spine that tapers only to half and ends round, rod with a flat soft end, ball on a stalk (two proportions), bead, coin, stack of discs, paddle, pin, scale, grain |
| Proportions | length 6 to 16 widths for tentacles (slender 0.018 to 0.05 x 1.7, creature.ts:129-130) | fingers 2.3 to 4.6 widths, tubes 1.5 to 3.6, spines 3 to 7, cups 2 to 3: two to four times stouter |
| Directions | every element on the surface normal plus one shared sweep towards the tail (creature.ts:67) | per zone: along the normal, splayed over a rim, drooping, curled, combed down a part, lying along the skin (scales, frill stems) |
| Sizes | one class; length varies uniformly by `ragged` and shrinks to 0.45 at the ends (creature.ts:119, :125) | three classes in one coat (anemone fingers: 18 percent stubs at 1.7 to 2.3 widths, 70 percent bulk at 2.8 to 3.8, 12 percent long at 4.2 to 5), emergents, a carpet of grains under everything |
| Zones | none: one golden-angle lattice over the whole tube (creature.ts:56-75) | every point asks which part it is on, how far along, whether it faces the part's crown or its underside, how much room there is; a layout (crowns, patches, bands, sides, ends, parts) cuts the body into one zone per coat with soft borders where elements shorten |
| Counts | 500 to 1 500 elements, 2 200 to 3 600 for cilia, plus 0 to 2 600 buds | 2 000 to 16 000, about 3 800 for a composed creature |

So the "only spikes" verdict is literal: four fifths of our seeds wear pointed cones or hairs, all
standing straight out of the same worm, at one size, in one direction. The reference's variety
does not come from more numbers in the genome but from different body plans with different organ
shapes in different zones.

### The reference's catalogue (what to learn from, not to copy)

Archetypes, each a hand-written plan:
- Anemone: a core with 6 to 8 budding lobes; every bud a rosette of fat milky fingers in three
  length classes; open tubes mixed in, 70 percent of the roots inside noise patches and 10
  percent outside; in the valleys between buds the fingers stand closer, thinner and shorter.
- Urchin: 2 to 4 blended balls, about 3 000 spines; each ball has a crown pole: short pale spines
  in its eye, the longest on a ring round it, medium on the flanks; colour drifts between two
  tones by noise.
- Straws: either a tall sheet folded on itself like a ribbon of pasta, tubes out of both faces and
  splayed over the rim, in zigzag colour bands; or a lumpy mass covered in banded tubes.
- Trompe (trumpet): a heap of 4 to 6 buds packed with short flared cups; a ribbed neck (38 to 46
  ribs) flaring into a wide bell whose throat runs down into the body; ripples inside, one to
  three rows of rods round the rim, small clubs on its back; up to three ruffled collars behind;
  a tail of thin filaments ending in beads.
- Medusa: a round head with 5 to 8 arms that curl one way and droop or rise; ruffled cups on the
  crown of the head; beads in coloured bands on the arms' backs; fat fingers along their flanks;
  open tubes underneath; a carpet of small beads between everything.
- Helix (shell coil paved with beads, ball-tipped tentacles on its outer edge), pompom (furry
  balls of bristles with glossy coins stuck in and tube patches), dendrite (forked fan with
  ball-tipped twigs), chenille (a chain of balls, each crowned with thick rods, belted with thin
  ones, skirted with drooping spines, cups hanging below), arche (an arch paved with stacked
  discs of all sizes, its feet a fringe of pins), volants (a snaking tube in short spines with
  two nested ruffled frills along it), ecailles (cones, clubs and croziers clad in overlapping
  scales on a phyllotaxis lattice), crest (a tube quilted with cushions of pearls, cups meshing
  in ridges between them).
- The composer: one of 13 bodies, one to three of 12 coats, a layout drawn among those that
  suit the body's family, a solid or hollow trunk rising from it.

How one is assembled, in order: body geometry from parts (metaball lobes, tubes along curves,
surfaces of revolution with an inner wall, folded sheets); a Poisson scatter over the body with
a spacing that is a field (closer in valleys, wider on crowns); for each root a probe (part,
along, crown, bend, room); the zone from the layout; within the zone the kind, the size class
and the direction; the colours per zone; a carpet of grains in the gaps; frills and scales laid
after, apart from the scatter. Generation takes 0.3 to 1.6 s with relaxation and physics: we must
reach the same structure analytically, in under 50 ms.

## Build plan

### Principles

- A creature is a plan (its parts and their roles) dressed by an organ table (one organ kind
  and size class per zone). Plans and organ tables are independent genes, so a cross can take
  the plan of one parent and the organs of the other.
- Every part answers `surface(u, around)` with point, normal, centre and tangent, as the body
  does today, plus `area(u)` and a role. Placement stays analytic: area-weighted phyllotaxis per
  part, O(n), one instanced mesh per organ shape.
- No organ ends in a point by default. Points are allowed for one organ (spine) on one plan
  family (globes), and even there they end round at half their root width.
- Aspect of every non-hair organ between 1.5 and 7 widths. Several mesh proportions per shape
  (fingers at 2.3, 3.3, 4.6 widths) so round tips stay round when an instance is stretched.

### Element primitives to add first (src/creature/elements.ts)

Generalise `Profile` from `radius(t)` to a polyline of points (radius, height, outward normal in
unit-aspect form, cavity depth 0..1, lip flag), so a profile can fold back over a rim and down a
bore. Keep the normal convention of today (the y part as a slope in unit radii per unit length,
scaled in the shader by radius over length); inner walls carry negative radial normals. An
optional `ruffle(t, around)` modulates radius and height near the rim for non-round mouths. Add a
`cav` vertex attribute.

1. Tube: wall at radius 1 with a 4 percent swell at mid height, a half-round lip as thick as a
   fifth of the radius, a bore down to 55 percent of the height, a floor. Cavity 0 outside, rising
   to 1 at the floor. 12 sides, 6 rings up the wall, 5 over the lip, 4 down the bore.
2. Finger: root at 0.6 of the widest, widest at three quarters of the height, hemispherical tip.
   Three meshes at 2.3, 3.3 and 4.6 widths; placement picks the nearest and scales the rest.
3. Spine: root 1, tip 0.5, hemispherical tip. 3 to 7 widths.
4. Knob (ball on a stalk): stalk 0.14 of the ball's width, ball at the top. Two meshes, 2.6 and
   6.5 ball widths tall.
5. Cup: root at a third of the mouth's width, flaring with an exponent near 2, thin wall, a
   shallow bore (0.3 of the height) whose floor stays light.
6. Ruffled trumpet: a stem curving away from the body into a cup whose rim is gathered into 5
   uneven lobes that rise and fall (the `ruffle` hook).
7. Rod: thickens 10 percent to a flat end with a soft rounded edge.
8. Bead and grain: a sphere sunk by 30 percent; grains at 6 to 10 sides for the carpet.
Later: stacked discs, paddle, scale (needs its own lay-out pass).

Material (material.ts): darken and warm the inside from `cav` with `look.inner` (computed today
and never used, REALISM-PLAN.md 2.5), lighter at a shallow floor; the lip slightly paler.

### Non-instanced pieces (new src/creature/frill.ts)

A frill is a strip of sheet attached along a line (a ring round a neck, a bell's margin, a line
along a tube): width w, thickness 0.04 w, built flat; its free edge meanders sideways with a
sine of the distance run (9 to 15 folds per ring), the attached edge nearly straight, the swing
growing as the square of the distance from the attachment. Store the fold phase and the swing
per vertex so the vertex shader can make the folds travel (MOTION-PLAN M6). One to three layers
nested, each a little narrower and another colour.

### Body plans (new src/creature/parts.ts and src/creature/plans.ts)

Part builders: `tubePart` (today's shape.ts, generalised to any spine polyline and radius
function), `lathePart` (a profile revolved round an axis, with an optional inner wall for hollow
throats and bells), `ballPart` (a sphere with lumps; parts that overlap cull roots buried in a
neighbour), `discPart` (a flat or domed disc). Each part has a role (core, column, disc, rim,
bell, under, stalk, arm, foot, bud) and a `pin` weight (0 where it is fixed to the ground,
smoothstep up to 1 at the far end) for the motion.

The plans, first five in order of build, then the two we already half have:

1. Column anemone with hollow tubes (rooted). Parts: a foot disc 1.15 x the column's radius; a
   column of height 0.6 to 0.9 x `body.length`, radius from `body.girth`, slight waist,
   longitudinal ribs from `body.ribs` (0 to 22) and `body.ribDepth`; an oral disc on top 1.1 to
   1.4 x the column, domed by `body.bulb`. Zones: mouth (inner 0 to 0.3 of the disc) bare, dark,
   ringed by small cups; disc (0.3 to 0.85) open tubes, 1.5 to 3 widths, open ends up, 300 to 900
   of them on a 137.5 degree lattice; margin (0.85 to 1) 2 to 3 whorls of fingers 4 to 8 x the
   tubes' length, 16 to 48 per whorl (`cover.whorls` and the symmetry locus), splayed outwards
   and drooping, whorls offset half a step; column: carpet of grains with warts (beads) in 8 to
   16 vertical rows or bands. Emergents: 2 percent of the tubes twice as long.
2. Bell (jellyfish, free swimming). Parts: an umbrella (lathe, dome height 0.5 to 0.9 of its
   radius, a thin margin) with an inner wall (the subumbrella, dark cavity); lappets scalloping
   the margin, count from `body.lobes` (4 to 16 when present); a manubrium (short tube) hanging
   from the centre. Zones: top of the umbrella: sparse warts or beads in radial lines (4, 6 or 8
   from symmetry) or bands; margin: 16 to 64 long hanging fingers or hairs, 1.5 to 4 bell
   diameters, rooted pointing down; under: 4 oral arms as frills or as clusters of short
   fingers; inside: four horseshoe bands in the pattern colour (pattern only, no geometry).
3. Trumpet with frilled skirt (rooted or free). Parts: a bud of 2 to 5 blended balls; a neck (lathe)
   flaring into a bell, radius rNeck + (rRim - rNeck) x s^2.1 along the flare, rim radius 1.25 to
   1.45 x the bud; a throat down the inside to 1 to 1.5 bud radii (inner wall, cavity); 30 to 48
   longitudinal ribs on the outside. Zones: bud: flared cups packed close; bell's rim: 1 to 3 rows
   of short rods or hairs splayed outwards; bell's back: sparse small knobs; skirt: 1 to 3
   frills round the join of neck and bud, 9 to 15 folds; optional tail of thin filaments ending
   in beads.
4. Globes, the urchin with bulbs (free, ciliary). Parts: 1 to 4 balls (count from `body.lobes`
   or its own field), radii 0.74 to 1.0 of the main ball, each with a crown pole turned away from
   the centre with some jitter. Zones by the crown value c of the root's own ball: eye (c above
   0.72) short pale spines; ring (0.25 to 0.6) the longest; flanks medium; back short. Spines
   3 to 7 widths, about 2 500 to 3 500. Emergent bulbs: knobs on 2 to 5 percent of the roots,
   1.3 to 1.8 x the spines' length, ball 2.5 x a spine's width. Carpet of grains.
5. Frond plant (rooted). Parts: a holdfast (flattened ball) on a small pebble (a grey matte lumpy
   ball, a part with no organs); one to three stems (tube parts curling by `body.curl` and
   `body.twist`); branching 2 to 3 levels, branch angle 25 to 50 degrees, child length 0.6 to
   0.75 of the parent, branches spiral (137.5) for a bush or opposite in one plane (180) for a
   sea fan. Zones: along stems leaves (today's frond shape, or paddles), largest mid-stem; stem
   tips end in a knob or a cup; stems carry a fine fuzz of short hairs or grains.
6. Cluster (budding lobes, free, ciliary). A core and 4 to 9 buds as short chains of shrinking
   balls; each bud a rosette of fingers in three length classes (stubs 18 percent, bulk 70,
   long 12); open tubes in noise patches; in valleys between buds elements closer, thinner and
   shorter (room from the distance to the neighbouring bud along the normal).
7. Swimmer: today's tube, kept for the seeds that draw it, but dressed with zones (back, flank,
   belly by the normal; a head crown) and the new organs, so it stops being a uniform pelt.

### Placement (new src/creature/placement.ts)

- Per part, a cumulative area table along u (64 samples); root i of n goes to the u where the
  cumulative area reaches (i + offset) / n, round the part by i times the divergence angle
  (137.5 by default, a locus for mutants near 99.5 or 151). n from the part's area over the
  zone's spacing squared. The order stays low-discrepancy so the tiers can thin the coat from
  the end of the list without holes, as today.
- Zone from the part's role, u and the normal (crown, rim, under, flank), with a soft border:
  elements within one spacing of a border shrink to 0.55 so tall organs of one zone do not reach
  over the next.
- Size classes inside the main coat: stubs, bulk and tall shares from the organ gene; emergents
  of another kind at 1 to 5 percent; a carpet of grains on a second lattice at 2 to 3 x the
  density, offset half a cell, sized to the gaps.
- Room: where a root faces another part closer than an element's length (valleys between balls,
  the join of column and disc, inside a throat), length and width scale by the room (0.4 to 1).
- Directions per zone: along the normal; splayed (normal plus outward); drooping (normal plus
  gravity, times height); combed (towards the part's far end); groomed (a slow field over the
  body, see MOTION-PLAN M1).

### How the genome selects them (src/genome/genome.ts)

No existing field is renamed, reordered or given a new meaning for the swimmer. Two new genes,
drawn from new names so nothing already drawn moves:
- `plan` from `drawFor(seed, 'plan')`: `kind` from `d.unit('kind')` against fixed cumulative
  thresholds (swimmer 0.20, column 0.36, bell 0.50, trumpet 0.62, globes 0.76, frond 0.88,
  cluster 1.0), then fields per plan (`parts`, `height`, `flare`, `branchAngle`, `branchRatio`,
  `levels`, `symmetry`, `rooted`). Do not use `pick` with a list for anything that may grow:
  `pick` indexes by list length, so appending an option changes old seeds. To add a plan later,
  add a new field (for example `kind2` with a chance) instead of editing the thresholds.
- `organs` from `drawFor(seed, 'organs')`: per zone role (crown, disc, rim, flank, back, under,
  tip, stem, emergent) a unit that indexes the plan's frozen list of organs allowed in that zone,
  plus sizes, shares of stubs and tall ones, emergent share, carpet density. Zone roles are
  generic names so any organ gene can dress any plan (that is what makes crosses interesting).
- Existing fields keep their meaning on the swimmer and are reused as inputs on the other plans:
  `body.length` overall size; `body.girth` part radius; `body.curl`, `body.twist` stalk and arm
  curl; `body.ribs`, `body.ribDepth` longitudinal ribs on columns and necks; `body.lobes` bell
  lappets or ball count; `body.bulb` the swelling of an oral disc or a bud; `body.taper` the
  flare of a foot; `cover.kind` the family of the flank organ (tentacle to finger, club to knob,
  cilia to hair, frond to leaf); `cover.count` a density factor; `cover.length`, `slender`,
  `ragged` size, width and variety of the main organ; `cover.whorls` the whorls of a margin;
  `cover.down` the carpet; `cover.crown` the share of organs on the crown zone.
- `cross()`: `inherit('plan', ...)` and `inherit('organs', ...)` like the other genes, rounding
  integer fields; a cross can take the plan of one parent and the organs of the other.
- Existing seeds change look but not genes, as with the earlier realism passes: a seed that
  draws `swimmer` keeps a creature close to today's. Record this in DECISIONS.md.

### File by file

1. `src/creature/elements.ts`: polyline profiles, `cav` attribute, the eight primitives above,
   two to three side counts per shape for the tiers. Keep the four old kinds.
2. `src/creature/material.ts`: cavity colour and darkening from `cav` and `look.inner`; lip.
3. `src/creature/parts.ts` (new): `Part` interface and the four part builders; `shape.ts`
   becomes `tubePart` plus today's body gene mapping.
4. `src/creature/placement.ts` (new): area tables, lattice, zones with soft borders, size classes,
   carpet, room, directions. Returns, per organ shape, the instance arrays `coat()` builds today.
5. `src/creature/plans.ts` (new): one function per plan returning parts, zones with their
   allowed organs, the pulse source, the gait hint and the anchor (pin) for the motion.
6. `src/creature/frill.ts` (new): frill strips for trumpet skirts, bell arms, later swimmer fins.
7. `src/creature/creature.ts`: build parts, merge their meshes into one body geometry with a
   `part` and `pin` attribute, one instanced mesh per organ shape (at most 6 to 7 a creature),
   occlusion from all capsules as today, `reach` from all parts.
8. `src/genome/genome.ts`: `PlanGene`, `OrganGene`, their draws, `fromSeed` and `cross`.
9. `src/motion/sway.ts` and `behaviour.ts`: the `pin` weight and the gait per plan (MOTION-PLAN
   M6), a sessile behaviour for rooted plans (no travel, startle becomes retraction).
10. `tools/contact-sheet.mjs` (new): 24 seeds rendered headless in a grid, plan and organs written
    under each tile on the review page only (never in the app), for the owner to look at.

### Order

1. Quick win on today's swimmer: elements 1 to 5 of the list, cavity shading, zones by normal
   (back, flank, belly, head crown), three size classes and the carpet. Spikes stop at once.
2. Parts and placement, the swimmer moved onto them with no visible change.
3. Globes and cluster (balls only), then the column anemone (lathe and disc).
4. Bell and trumpet with their inner walls, then frills.
5. Frond plant (branching).
6. Gaits per plan from MOTION-PLAN.md.
Each plan is first shown to the owner as stills on a choice page before it is wired into the
genome's thresholds.

### Budgets and checks

- Birth under 50 ms on the CPU, occlusion spread over frames as today (it scales with the
  capsules: expect 2 to 3 x today's 50 to 200 ms of total work, still at 4 ms a frame).
- Coat triangles at the high tier under about 1.5 million (today about 0.9: 1 500 x 448 plus
  2 600 x 100), medium 0.8, low 0.4; instances at most about 6 000 high, 3 500 medium, 2 000 low,
  carpet included. Organs smaller than about 40 pixels across on screen switch to a mesh with
  fewer sides (the profile is unchanged, so the shading is too).
- `npm run bench` on both backends after each plan, numbers in the commit.
- Contact sheet of seeds 1 to 24: at least 6 different plans, each creature 3 to 5 organ
  shapes, at most a fifth of the organs pointed, longest organ at least 6 x the shortest
  (carpet included).
