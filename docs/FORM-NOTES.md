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
