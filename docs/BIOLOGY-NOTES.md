# Biology notes: real mechanisms for Vita Ignota

Studied on 2026-12-10. The rule: every mechanism must be biologically real, visible on
screen, and cheap (birth under about 50 ms on the CPU, per-frame work in shaders or O(1)).
Claims marked (unverified) were stated from memory by the research pass and need a source
before they go into anything public.

## 1. Heredity: a real genome, not a list of numbers

Biology. Diploid organisms carry two alleles per locus. Dominance says how the two combine
(complete, incomplete, codominant). Epistasis lets one locus mask another (albino `cc` hides
every pigment gene: the 9:3:4 ratio). Pleiotropy: one gene, several traits. Polygenic traits
(size) are sums of many small effects. In meiosis each chromosome pair crosses over 1 to 3
times (at least once); loci close together travel together (linkage), with recombination
fraction r = 0.5 (1 - e^(-2d)) for map distance d in Morgans (Haldane).

For Ignota.
- 8 chromosome pairs, 8 to 14 loci each (about 100), each locus at a position on its
  chromosome. Group loci by function so linkage makes believable packages: axis and Hox,
  size, pattern (2), pigment, covering, locomotion, habitat and regulation.
- Allele: an additive effect plus a dominance coefficient h (value = a1 + h (a2 - a1)), or a
  ranked category for discrete traits (codominant pairs make patchworks).
- A small epistasis table after the loci: albino, pigment-pathway gate, transparency.
- Deterministic meiosis: per chromosome, crossovers drawn from hash(seed, chromosome), at
  least one, walk the loci switching strand at each crossover. Mutation per locus per gamete
  about 1 percent (point, null, duplication with capped dose, deletion, inversion that
  suppresses crossing over inside it).
- Wild seeds are mostly homozygous "lines" with about 15 percent hidden recessives. Then a
  cross of two lines gives a uniform F1, F1 x F1 segregates 3:1 and 9:3:3:1, and a hidden
  trait comes back in a grandchild. Mendel, for free, and shareable by link.
- Pitfall: purely additive loci blend every cross to grey. A third of the visible loci must
  be strongly dominant or categorical.

## 2. Body plans: Hox genes and serial homology

Biology. Hox genes sit on the chromosome in the order of the body regions they specify
(collinearity); where domains overlap the posterior one wins. Lose Ultrabithorax and a fly's
halteres become a second pair of wings. Bodies are repeated modules (segments) whose identity
is set by a few regulatory genes, so one mutation changes a whole coordinated structure.
Morphogen gradients feed small gene networks that turn smooth gradients into sharp domains.

For Ignota.
- Six Hox loci set sorted anterior boundaries along the body axis; a segment's identity is
  the last boundary before it; identity indexes an appendage table (none, tentacle, fin,
  frond, cerata, comb row, leg-like). A homozygous null gives a homeotic transformation.
- Symmetry is a categorical gene: bilateral, radial 4, 5, 6 or 8, biradial, spiral (with a
  chirality locus).
- A 4 to 6 gene regulatory network integrated once at birth along 64 axis samples
  (under 1 ms) modulates width, appendage length and pattern scale per segment.

## 3. Patterns: Turing, with the body deciding stripes or spots

Biology. An activator with a faster-diffusing inhibitor makes a pattern of one
characteristic wavelength. Murray: the domain decides the result. A thin tail can only hold
rings, a wide trunk holds spots: spotted cats have ringed tails, never the reverse. Zebrafish
stripes come from pigment cells repelling at short range and sustaining at long range.

For Ignota.
- Run Gray-Scott in the body's (u, around) space at birth, on the GPU, 256 x 128 texels,
  about 2000 steps spread over the first 20 to 30 frames: the pattern visibly develops on the
  newborn. Diffusion around the body is scaled by the real circumference, so thin parts ring
  and wide parts spot by themselves: Murray's rule, not a rule we wrote.
- Pattern class is a categorical locus (spots, stripes, labyrinth, dividing spots) with small
  quantitative offsets, so crosses never land in a dead, uniform region.
- Before that, an analytic version: plane waves at one wavenumber (one wave: stripes; three
  at 120 degrees: spots; threshold shifts to nets). Zero cost.

## 4. Colour: pigments, structure, light at depth

Biology. Melanins (black, rufous), carotenoids (yellow to red, from the diet), pterins.
Blue in animals is almost always structural (thin films, multilayers). Ctenophore rainbows
are light diffracted by their beating comb plates, not their own light. Water absorbs red
first: a red animal at depth looks black. Marine bioluminescence is mostly blue; fireflies
glow near 560 nm; glowing fungi green. Gelatinous animals are clear because their tissue
nearly matches the refractive index of water; guts are often pigmented.

For Ignota.
- Pigment layers multiply as absorptions (albedo = product of exp(-c sigma)); pigment genes
  set concentrations; epistasis gates pathways.
- Iridescence (three's thin-film model, 100 to 450 nm) driven by a gene and the pattern.
- Habitat light: per channel exp(-K (depth + distance)), so depth changes colour on its own.
- Countershading: pigment density follows the body's up direction, gene-scaled.
- Bioluminescence palettes by habitat, as flashes or slow glow.

## 5. Movement: size decides physics

Biology. Reynolds number Re = U L / nu. Cilia (Re about 0.001) stop the instant they stop
beating and need asymmetric strokes (scallop theorem). Ctenophore comb rows beat in a
metachronal wave running against the power stroke. Jellyfish contract, then recapture energy
from the vortex under the bell (about 30 percent further per cycle). Efficient swimmers settle
at a Strouhal number St = f A / U of 0.2 to 0.4. Eels move the whole body (wavelength about
0.65 L), carangiform fish mostly the tail. Rhythms come from chains of coupled oscillators.
Larger animals beat more slowly.

For Ignota.
- One size gene drives allometric proportions (support thickens faster than it lengthens,
  eyes and frequency shrink with size) and the drag regime: small creatures stop dead,
  large ones coast.
- Speed from St = 0.3. Body waves with the measured amplitude envelopes per style.
- A chain of 10 to 20 phase oscillators drives body, fins, comb rows and bell alike; turning
  is an amplitude bias.
- Comb rows: plates at phase (omega t - i delta), fast power stroke, slow recovery; each
  plate's angle feeds the iridescence, so rainbow bands run down the rows.
- Plants: cantilever sway with damping 0.05 to 0.2, wind from low-frequency noise, touch
  snaps (0.1 to 2 s), circumnutation in a time-lapse mode.

## 6. Evolution and names

Biology. Stabilising selection w = exp(-(z - theta)^2 / 2 omega^2); response R = h^2 S.
Drift in small populations. Hybrids between diverged lineages fail through
Dobzhansky-Muller incompatibilities. Bergmann, Allen and island rules; cave and deep-sea
regression (unverified details).

For Ignota.
- "Release to a habitat": 30 to 100 genomes, 10 to 50 generations of selection, drift and
  mutation in a worker (about 0.5 s), shown as a time-lapse. Creatures converge: clear and
  red-black at depth, small on islands.
- A few incompatible gene pairs: past a distance a hybrid is born sterile (a "mule").
- Lineage as a graph, not a tree (hybrids reconnect branches).
- Names follow the real codes. Flora and fungi: botanical (x for hybrids, var., f.,
  subsp., cultivar in single quotes). Animals: zoological (Author, Year; no var.).
  Labels in herbarium form: name, locality, habitat, leg., det., accession number.

## 7. Real features to borrow

Siphonophore colonies of specialised zooids; ctenophore comb-row rainbows; nudibranch
cerata (gut colour inside a clear sheath, white tips); crinoid feather arms (pentaradial,
dichotomous branching); Venus's flower basket (silica lattice, glowing fibre tufts);
radiolarian skeletons (hexagons with exactly 12 pentagons); slime-mould networks (tubes
thicken with flow); dandelion pappus; sundew tentacles with mucilage drops; bryozoan lace;
leafy sea dragon; glass frog; sea angel; glowing Mycena gills.

## Priority for Ignota (most real and beautiful per unit of effort)

1. (Owner, 2026-12-10: first.) Diploid chromosomes, meiosis, dominance, epistasis (M): Mendel and hidden traits.
2. Habitat light and pigment layers, countershading, bioluminescence (S).
3. Structural colour and metachronal comb-row rainbows (S).
4. Phyllotaxis placement for every repeated organ (S).
5. Turing patterns with circumference-correct diffusion (S analytic, then M on the GPU).
6. Hox axis with serial homology and homeotic mutants (M).
7. Size-driven allometry and physically scaled locomotion, coupled oscillators (M).
8. Real nomenclature, specimen labels, lineage graph, sterile hybrids (S to M).

Sources are listed in the research report kept with the session; the key ones: Murray,
"How the leopard got its spots" (Sci. Am. 1988); Nakamasu et al. 2009 (zebrafish);
Douady and Couder 1996 (phyllotaxis); Purcell 1977 (low Reynolds number); Gemmell et al.
2013 (jellyfish recapture); Taylor et al. 2003 (Strouhal); Tero et al. 2010 (slime mould);
Aizenberg et al. 2004 (sponge optics); ICN Art. H.3 (hybrid names).
