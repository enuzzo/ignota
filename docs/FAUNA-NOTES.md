# Fauna notes: real bodies and the maths that grows them

2026-12-10

Purpose: a working reference for building Ignota creatures from parameters. It collects the
anatomy of real anemones, coiled shells and tube worms, and a handful of other marine forms,
with the counts, ratios and sizes that make them read as real, then the generators (Raup
coiling, phyllotaxis, L-systems, the superformula, reaction-diffusion, space colonisation)
that can produce them deterministically. Every item ends with a "Procedural recipe" (how to
build it from genome fields) and "Alterations" (deterministic ways to bend it into something
impossible but plausible). It complements, and does not repeat, two earlier notes:
`docs/FORM-NOTES.md` (why our creatures look simple, the reference's catalogue, the build plan
and element primitives) and `docs/BIOLOGY-NOTES.md` (genome, Hox axis, Turing patterns, colour,
locomotion). Numbers come from the linked sources; where a number is a modelling heuristic and
not a measurement, it is marked "heuristic". Writing is our own: no text, figure or code was
copied from any source.

Conventions: lengths in mm or cm; "x" means times; angles in degrees unless said otherwise;
`h(seed, gene, field)` is the project's deterministic hash (AGENTS.md rule 7), and every random
choice below is meant to be drawn from it, never from a sequential stream.

Update 2026-12-11: some real bodies described below are no longer built as species. The
spiral plan's crown slot is now a **knot** (a beaded tube along a torus knot, organs on its
outer side), the frond plan's sea pen slot is a **basket** (a basket star's dichotomous arms
ending in curled tendrils, 3.6), and the nudibranch plan (3.1, 3.2) is now the **drifter** plan
of three pelagic families: **radiolarian** (after Haeckel: a Goldberg cage of glass bars with
hexagonal pores round a glowing capsule, twenty spines by Muller's law, five rings of four),
**siphonophore** (3.3: a float, two rows of swimming bells beating in turn, a stem of groups
with bracts, feeding polyps and fishing tentacles ending in lures) and **sea angel** (a
gymnosome with two flapping wings). The ctenophore and salp were tried the same day and
dropped by the owner. Sections 3.1, 3.2 and 3.7 stay as references only.

Update 2026-12-22: thirteen sea families were rebuilt, each with five to nine body plans. Part 7
lists them with their models; where it differs from an older part, part 7 describes the code.

---

## Part 1. Sea anemones (Actiniaria and allies)

### 1.1 General anatomy, bottom to top

- **Pedal disc.** A flat adhesive foot. Burrowing anemones lack it and end instead in a rounded
  bulb (the physa). Diameter usually equal to or a little wider than the column base.
- **Column.** A cylinder, usually taller than wide when open and a squat dome when shut. In many
  species it has two regions: the **scapus** (the main, often tougher, lower wall, which may carry
  warts) and the **capitulum** (a thin, smooth band just under the tentacles). Where the two meet
  there may be a fold, the **parapet**, with a groove inside it, the **fosse** (fossa). In
  *Metridium* the parapet is a distinct collar that overhangs a deep fosse.
- **Column ornaments.** **Verrucae**: adhesive warts, often in vertical rows, that grip gravel and
  shell grit (classic in *Urticina*). **Acrorhagi**: inflatable, stinging marginal spheres sitting
  in or just below the fosse, used to fight neighbours (the blue beads of *Actinia*). **Cinclides**:
  small pores low on the column through which **acontia** (white stinging threads) are shot out
  (*Metridium*, *Aiptasia*).
- **Oral disc.** A flat or concave disc. In the centre a mouth that is a slit, not a circle; at one
  or both ends of the slit a ciliated groove, the **siphonoglyph**. Usually two siphonoglyphs, so
  the animal is biradial (two mirror planes); with one it becomes bilateral. *Metridium* can have
  one, two or three.
- **Tentacles.** Simple, hollow, unbranched, in concentric **cycles** (whorls). Each tentacle sits
  over a space between internal partitions (mesenteries), so tentacle counts follow mesentery
  counts: mesenteries come in pairs, typically 6 primary pairs then further cycles.

Sources: [Sea anemone (Wikipedia)](https://en.wikipedia.org/wiki/Sea_anemone);
[Invertebrate Anatomy OnLine: Aiptasia and Metridium (R. Fox, Lander University)](https://lanwebs.lander.edu/faculty/rsfox/invertebrates/aiptasia.html);
[Grebelnyi 1982, Symmetry of actinians](https://www.zin.ru/labs/marine/papers/Grebelnyi-1982-Symmetry-of-actinians.doc).

### 1.2 The hexamerous tentacle schedule

The textbook arrangement is "hexamerous, alternating cycles". In counts per cycle:

| cycle | new tentacles | running total |
|------:|--------------:|--------------:|
| 1 | 6 | 6 |
| 2 | 6 | 12 |
| 3 | 12 | 24 |
| 4 | 24 | 48 |
| 5 | 48 | 96 |
| 6 | 96 | 192 |

So cycle k (k >= 2) adds `6 x 2^(k-2)` tentacles and the total after c cycles is
`6 x 2^(c-1)`. This matches *Actinia equina*: up to 192 tentacles in six circles. Each new cycle
is inserted midway between the members of the older ones (angularly it halves the gap), and sits
a little further out on the disc. Older, inner cycles are generally the longer ones; the newest,
outermost cycle is shortest and thinnest.

Deviations worth keeping as genes: *Urticina felina* counts in tens (up to 160 tentacles "in
groups of ten", i.e. decamerous: 10 + 10 + 20 + 40 + 80); irregular mesentery development
produces 5-fold or 7-fold anemones (Grebelnyi 1982); ceriantharians do not use cycles at all
(they add tentacles at one growth zone, see 1.9).

Length ratios (heuristic, from photographs and the "newer cycle shorter" rule): each cycle about
0.70 to 0.85 of the length of the cycle inside it; base radius shrinks by about the same factor
or slightly less. With 0.8 and five cycles, the outermost tentacles are 0.8^4 = 0.41 of the
innermost. *Metridium* is the extreme case: the marginal ones are short and crowded, the inner
ones long and spaced.

Sources: [Sea anemone (Wikipedia)](https://en.wikipedia.org/wiki/Sea_anemone);
[Actinia equina (Wikipedia)](https://en.wikipedia.org/wiki/Actinia_equina);
[Urticina felina (Wikipedia)](https://en.wikipedia.org/wiki/Urticina_felina);
[Tree of Life: Endocoelantheae](https://tolweb.org/Endocoelantheae);
[Metridium senile (Wikipedia)](https://en.wikipedia.org/wiki/Metridium_senile).

**Procedural recipe (shared anemone base).** Genes: `symmetry` (6 default, rarely 5, 7, 8, 10),
`cycles` (3 to 7), `cycleShrink` (0.65 to 0.9), `discRadius`, `columnHeight / discRadius`
(0.4 squat to 3 tall), `capitulumFrac` (0 to 0.2), `parapet` (0 to 1), `siphonoglyphs` (1 to 3).
Build the column as a surface of revolution from a profile curve (pedal flare, scapus, parapet
bump, fosse dip, capitulum, disc rim). For cycle k, place `n_k` tentacles at angles offset by
half the previous gap, at disc radius `rDisc x (1 - 0.12 x (cycles - k))` (inner cycles nearer the
mouth), length `L0 x cycleShrink^(k-1)`. Make the mouth an ellipse with aspect 2 to 4 and put
small lip grooves at its ends. Per-tentacle jitter: length x (1 +/- 0.08), angle +/- 2 degrees,
both from `h(seed, "tent", i)`.

**Alterations.** (1) Swap the base of the schedule: a symmetry of 7 or 9 gives a believable but
non-existent anemone. (2) Invert the length rule: outer cycles longest, giving a cup of short
inner fingers inside a long fringe. (3) Give each cycle its own colour band from a palette walked
by cycle index. (4) Let the parapet carry a seventh "cycle" of tentacle-like acrorhagi.

### 1.3 Actinia (beadlet anemone, *A. equina*)

Small: about 5 cm across. Column smooth, no warts. Up to 192 tentacles in six cycles, moderately
long and tapering, fully retractable: shut, the animal is a glossy jelly dome. A ring of bright
blue acrorhagi sits at the top of the column, just under the tentacles (typically a few dozen,
heuristic 24 to 48, matching the number of outer mesenteric spaces). Colour forms: red, brown,
green, orange; the column is often edged with a thin blue line at the base.

Sources: [Actinia equina (Wikipedia)](https://en.wikipedia.org/wiki/Actinia_equina).

**Procedural recipe.** Squat column (`height / radius` 0.6 to 1.0), glossy smooth material, six
hexamerous cycles, `cycleShrink` about 0.82. Acrorhagi: one bead per gap between outer
tentacles, sphere radius about 0.08 x disc radius, saturated blue, slightly emissive rim.

**Alterations.** (1) Two stacked rings of acrorhagi, the upper smaller. (2) Acrorhagi in the
complementary colour of the column, chosen by hue rotation from the genome. (3) A closed state
that is the default pose, with tentacles visible only through a translucent dome.

### 1.4 Anemonia (snakelocks, *A. viridis*)

About 8 cm disc, up to roughly 200 long, sinuous tentacles that the animal cannot fully withdraw,
so it never closes into a dome. Tentacles green (with symbiotic algae and green fluorescent
protein), tips purple or magenta; a dull grey form occurs when the algae decline. The column is
short and smooth and usually hidden by the tentacles.

Sources: [Anemonia viridis (Wikipedia)](https://en.wikipedia.org/wiki/Anemonia_viridis).

**Procedural recipe.** Short column (`height / radius` 0.3 to 0.6), tentacle length 1.2 to 2 x disc
diameter, thin (tip radius 0.2 x base radius), driven by the wave field as soft rods. Tip colour:
lerp to purple over the last 10 to 15 percent of length. Low `cycleShrink` contrast (0.9), so
tentacles look nearly equal.

**Alterations.** (1) Tips that glow (bioluminescent) instead of purple. (2) Tentacles that fork
once near the tip (Y shape). (3) A helical curl that grows with distance along the tentacle,
like a pig's tail.

### 1.5 Urticina (dahlia anemone, *U. felina*)

Base up to about 12 cm; column usually shorter than its width. Up to 160 short, stout tentacles in
tens, often with pale bands, and thin red lines radiating on the disc between them. The column is
covered with verrucae in vertical rows, densest near the parapet, each holding gravel and shell
bits: closed, the animal is a mound of grit.

Sources: [Urticina felina (Wikipedia)](https://en.wikipedia.org/wiki/Urticina_felina).

**Procedural recipe.** Decamerous schedule (10, 10, 20, 40, 80). Tentacles thick: length about
3 to 5 x base diameter, blunt tips, 2 to 4 pale bands from a sine of arc length. Verrucae:
instanced half-spheres on the column in `rows = symmetry x 2` vertical lines, spacing growing
toward the pedal disc; on each, 0 to 3 grains (small irregular rocks, from the FORM-NOTES grain
primitive) chosen by `h(seed, "grit", i)`.

**Alterations.** (1) Verrucae that hold glossy beads instead of gravel. (2) Verrucae that sprout
tiny secondary tentacles. (3) Bands that spiral around each tentacle instead of ringing it.

### 1.6 Metridium (plumose anemone)

Tall: the large form of *M. senile* reaches about 30 cm high on a 15 cm base, the giant
*M. farcimen* about 1 m. Column long, smooth, slimy, no warts, topped by a parapet collar over a
deep fosse. Oral disc broad and deeply lobed into several curving lobes that overhang the
column. Tentacles: well over 1000 in large animals, fewer than 200 in the dwarf form, slender and
short, crowded at the margin, longer and sparser inwards. Usually one uniform colour (white,
cream, orange, olive), orange lip round the mouth, tentacles translucent.

Sources: [Metridium senile (Wikipedia)](https://en.wikipedia.org/wiki/Metridium_senile);
[Metridium farcimen (Wikipedia)](https://en.wikipedia.org/wiki/Metridium_farcimen);
[Fox, Invertebrate Anatomy OnLine](https://lanwebs.lander.edu/faculty/rsfox/invertebrates/aiptasia.html).

**Procedural recipe.** Column `height / radius` 2 to 4, slight waist. Disc: a lobed shell, not a
flat disc: radius `R(phi) = R0 x (1 + a x cos(m x phi))` with m = 3 to 6 lobes (or a superformula,
Part 4.4), each lobe folded upward and outward by lifting z with `b x cos(m x phi)`. Tentacles:
too many for a hexamerous cycle list, so scatter them on the lobed disc with Vogel phyllotaxis
(Part 4.1), length increasing toward the centre (`L = Lmin + (Lmax - Lmin) x (1 - r/R)^0.7`),
600 to 1500 instances, thin. This is the "plume".

**Alterations.** (1) Lobes that spiral like a ruffled collar of a mushroom (phase of the lobe
lift rotates with radius). (2) Two discs stacked on one column. (3) A disc that is a full
superformula star with m = 5, giving a pentagonal plume.

### 1.7 Heteractis (magnificent anemone, *H. magnifica*)

Oral disc 20 to 50 cm, rarely 1 m. Tentacles numerous (in multiples of six, concentric), long
(over 8 cm), finger-like with blunt tips, covering the whole disc almost to the mouth. Column
saturated (blue, green, red, purple), disc and tentacle bases pale beige to white.

Sources: [Heteractis magnifica (Wikipedia)](https://en.wikipedia.org/wiki/Heteractis_magnifica).

**Procedural recipe.** Wide shallow disc, short column (`height / radius` 0.3 to 0.6) with a
saturated colour; 6 to 7 cycles but with tentacles covering 90 percent of the disc radius, so
use phyllotaxis on the disc with a mild length gradient (`cycleShrink` 0.9). Tentacle length
0.15 to 0.25 x disc diameter, uniform radius with a rounded tip.

**Alterations.** (1) Column colour leaking up the tentacles as a gradient. (2) Tentacles whose
length is a reaction-diffusion field over the disc (Part 4.5), giving bald patches and tufts.

### 1.8 Entacmaea quadricolor (bubble-tip anemone)

Up to about 30 cm. Young animals have about 20 tentacles; the count rises with age, and large
adults have long, stringy tentacles. The famous bulb: a swelling just below the tip, so the
tentacle ends in a small nipple over a balloon. Bulbs are not constant: they depend on light,
flow and whether anemonefish live in it; young animals in bright shallow water show them most.

Sources: [Entacmaea quadricolor (Wikipedia)](https://en.wikipedia.org/wiki/Entacmaea_quadricolor).

**Procedural recipe.** Tentacle radius profile along normalised length s:
`r(s) = r0 x (1 - 0.3 s) + bulb x exp(-((s - 0.82) / 0.08)^2) x r0`, then a short tip of radius
0.4 x r0 for s > 0.92. Gene `bulb` in 0 to 1.2 x r0; a per-tentacle fraction of bulbed tentacles
(`bulbFrac`) so a creature can be partly bulbed. Colour: tip ring of a contrasting hue.

**Alterations.** (1) Two bulbs per tentacle (a string of pearls). (2) Bulb transparency rising
with size, so large bulbs look like water-filled glass. (3) Bulb size driven by a slow
oscillator so the creature "breathes".

### 1.9 Cerianthus and the Ceriantharia (tube anemones)

Not true anemones, but they look like them. They live in a felt tube buried in sediment, made of
mucus and threads of **ptychocysts** (a special non-stinging cnida used only for building); the
tube can be 40 cm or more long. No pedal disc: the lower end is pointed and the base of the tube is
open. Two whorls of very different tentacles: the outer **marginal** tentacles long, slender,
tapering, held outward and often drooping; the inner **labial** tentacles short, upright, folded
toward the mouth. *Cerianthus membranaceus* has about 200 tentacles in all, often banded, and the
inner whorl often contrasts in colour. Mesenteries (and tentacles) are added at one end, in a
single growth zone, so the body is bilateral, not hexamerous.

Sources: [Ceriantharia (Wikipedia)](https://en.wikipedia.org/wiki/Ceriantharia);
[Cerianthus membranaceus (Wikipedia)](https://en.wikipedia.org/wiki/Cerianthus_membranaceus).

**Procedural recipe.** Tube: a swept cylinder, dull fibrous material with noise, open top lip
slightly flared. Crown: marginal whorl of `Nm` (60 to 120) tentacles of length 1.5 to 3 x crown
radius, drooping under a gravity bend that increases toward the tip; labial whorl of
`Nl ~ 0.6 Nm` tentacles of length 0.2 to 0.35 x marginal length, curled inward. Bilateral
addition: index tentacles by angle from a "growth zone" direction and shorten the newest ones
there (length x 0.6 to 1 across the last 20 percent of indices), breaking the perfect circle.

**Alterations.** (1) Three whorls instead of two, the middle one bead-tipped. (2) A tube that
spirals as it grows (log spiral in the sediment, visible on the surface). (3) Labial tentacles
glowing, marginal ones dark, a lamp in a fringe.

### 1.10 Corynactis (jewel anemone, a corallimorph)

Tiny: base about 1 cm. Smooth column, slightly waisted. Tentacles short to medium, in two (to
three) whorls, outer ones longer, inner ones more numerous, each ending in a round knob (an
acrosphere packed with stinging cells). Forms dense clonal carpets by longitudinal fission, so
neighbours share a colour; colours are vivid and contrasting (emerald column, brown tentacles,
crimson knobs, crimson ring round the disc).

Sources: [Corynactis viridis (Wikipedia)](https://en.wikipedia.org/wiki/Corynactis_viridis).

**Procedural recipe.** A colony of 20 to 200 polyps on a surface, each a short cylinder; per
polyp 40 to 100 tentacles in two whorls, length 0.5 to 1 x polyp diameter, ending in a sphere of
radius 1.6 to 2.2 x the tentacle tip radius (a club primitive from FORM-NOTES). Colour per clone:
neighbours within a clone radius share palette indices; a few clones meet along borders.

**Alterations.** (1) Knobs that are hollow cups instead of spheres. (2) A fission line visible
on some polyps (two discs sharing one column). (3) Knob size gradient across the colony.

### 1.11 Zoanthids

Colonial polyps joined by stolons or by a fleshy mat (coenenchyme). Tentacles are all marginal,
in about two close rows round the disc rim, short and numerous (often a few dozen). Most genera
(*Palythoa*, *Parazoanthus*) build sand and spicule grains into the column wall, which then looks
gritty; Zoanthidae (*Zoanthus*) are the exception with clean, glossy columns. Colours are many and
change with the symbiotic algae.

Sources: [Zoanthid (Wikipedia)](https://en.wikipedia.org/wiki/Zoanthid).

**Procedural recipe.** Poisson-disc points on a base surface (spacing 1.2 to 1.6 x polyp
diameter) or along curved stolon lines; each point a short column (height 1 to 3 x diameter)
with a disc and two marginal rows of 15 to 30 tentacles each, offset by half a step; tentacle
length 0.3 to 0.6 x disc diameter. Grit: displace the column with fine noise and tint lighter.

**Alterations.** (1) Disc patterned with a radial ring texture (concentric colour bands) that
differs per polyp by hash. (2) Polyps on a branching stolon generated by space colonisation
(Part 4.6). (3) Two-tone colonies where polyp size follows a reaction-diffusion field.

---

## Part 2. Spirals and coils

### 2.1 Raup's coiling model (1966)

Raup described most shells with one rule: a **generating curve** (the outline of the aperture)
that turns around a fixed **coiling axis**, grows geometrically, drifts away from the axis and
slides along it. Four numbers:

- **W, whorl expansion rate**: the factor by which the generating curve's linear size grows per
  full turn.
- **D, distance from the axis**: the ratio of the inner edge's distance from the axis to the outer
  edge's distance (0 = inner edge on the axis, 1 = a curve of zero width far away).
- **T, translation rate**: how far the curve moves along the axis per unit of radial movement
  (0 = planispiral, a flat coil).
- **S, shape**: the shape of the generating curve (an ellipse's aspect ratio, in the simplest form).

Our notation. Let theta be the turning angle (radians, from 0 to `2 pi x turns`), and
`g(theta) = W^(theta / (2 pi))` the growth factor. Put the generating curve, at theta = 0, in the
x-z half-plane: an ellipse with radial semi-axis `a = (1 - D) / 2` and axial semi-axis `a x S`,
centred at radial distance `c = (1 + D) / 2`. Its outer edge is then at radius 1 and its inner edge
at D, exactly the definition above. With phi the angle round the generating curve:

```
rho(phi)   = c + a cos(phi)            radial coordinate of the curve point
zeta(phi)  = T c + a S sin(phi)        axial coordinate (T lifts the centre)
P(theta, phi) = g(theta) x ( rho cos(theta), rho sin(theta), zeta )
```

Because every coordinate is multiplied by the same g, the whole shell is self-similar: a log
helicospiral. The sign of T (or of theta) picks dextral or sinistral. The surface is a smooth
(u, v) patch, ready for a tube mesh, with u = theta and v = phi.

Useful consequences:
- Whorls touch when the inner edge after one turn meets the outer edge before it: `D x W = 1`.
  `D < 1/W`: whorls overlap (involute when much smaller). `D > 1/W`: open coil, the whorls do not
  touch (gyrocone, *Spirula*).
- With D = 0 and T = 0 the curve touches the axis: a closed umbilicus.
- Huge W (100 and more) means the shell barely turns before getting very large: a cap or a valve.
- Ornament rides on (theta, phi): ribs are functions of theta, spiral cords functions of phi.

Typical values (measured or quoted, approximate):
- *Nautilus*: W about 3.4, D about 0.04, T = 0 (strongly involute: D far below 1/W = 0.29).
- Ammonoids: W mostly 1.5 to 3.5 (Palaeozoic modal forms near 1.75), D from about 0.1 (involute)
  to 0.5 (evolute, many whorls visible), T = 0.
- Loosely coiled (whorls not touching): *Crioceras* about W 2.5, D 0.5; gyroconic *Spiroceras*
  about W 4.5, D 0.7.
- *Spirula*: an open planispiral, whorls separated (D above 1/W), T near 0.
- Gastropods: T from near 0 (flat planorbids, low globose shells) to 4 or more (needle towers such
  as *Turritella*), W from about 1.2 (many-whorled spires) to 10 and more (ear shells, limpets).
- Bivalves and brachiopods: W in the hundreds to thousands or more (each valve less than a
  quarter turn), D near 0, T small (brachiopod functional limits quoted as dorsal log W about 3,
  ventral log W about 2; D about 0.01 dorsal and 0.1 ventral).

Raup's morphospace is the cube W x D x T (W on a log axis): ammonoids sit in a small region at
T = 0, low W; gastropods spread through the T > 0 region at modest W; bivalves and brachiopods
occupy high W near D = 0, T = 0. Most of the cube is empty: geometrically possible shells that no
animal built (for example high W with high T and high D). Raup and later work explain part of
the emptiness by function (overlapping valves cannot articulate, very open coils swim badly,
whorls that do not touch are weak), part by history.

Sources: Raup, D. M. 1966, "Geometric analysis of shell coiling: general problems", Journal of
Paleontology 40: 1178 to 1190 ([JSTOR](https://www.jstor.org/stable/1301992));
Raup 1967, "Geometric analysis of shell coiling: coiling in ammonoids", J. Paleontology 41;
[Tyszka/Raup functional morphospace study (PMC4633855)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4633855);
[Computer simulation of a four-parameter model of growth (Memorial Univ.)](https://mun.ca/biology/scarr/Raup_model.html);
[Tony Phillips, AMS: shells column](https://math.stonybrook.edu/~tony/whatsnew/column/shells-0201/shell6.html);
[Going round the twist: helicospiral gastropods (Paleobiology 2021)](https://www.cambridge.org/core/journals/paleobiology/article/going-round-the-twistan-empirical-analysis-of-shell-coiling-in-helicospiral-gastropods/80AA82C37D55194B07FCB109DF7D866C).
For more on gastropod coiling see also Okamoto's differential-geometry model for heteromorphs:
[Analysis of heteromorph ammonoids by differential geometry](https://archive.org/download/biostor-165790/biostor-165790.pdf).

### 2.2 Logarithmic spirals and W

A planar log spiral is `r = a e^(b theta)`. One turn multiplies r by `e^(2 pi b)`, so the Raup
link is `W = e^(2 pi b)` and `b = ln(W) / (2 pi)`. The constant angle between the tangent and the
radius is `alpha = atan(1 / b)`. For *Nautilus*, W = 3.4 gives b = 0.195 and alpha about 79
degrees; ammonoids at W = 1.75 give b = 0.089, alpha about 85 degrees (tighter, more turns); a
bivalve at W = 1000 gives b = 1.10, alpha about 42 degrees (barely a spiral). The "golden spiral"
(W = phi^4 = 6.85) is not what nautilus does: its W is about half that.

Sources: [Logarithmic spiral (Wikipedia)](https://en.wikipedia.org/wiki/Logarithmic_spiral);
[Nautilus (Wikipedia)](https://en.wikipedia.org/wiki/Nautilus).

### 2.3 Ammonites

Planispiral (T = 0) shells, from about 1 cm (*Maximites*) to about 2 m (*Parapuzosia
seppenradensis*); most Jurassic forms under 23 cm. **Involute**: the last whorl hides the earlier
ones, small umbilicus. **Evolute**: little overlap, wide umbilicus showing many whorls
(*Dactylioceras*). Whorl section varies from round to a thin blade (oxycone) with a sharp ventral
**keel**. Ornament: growth lines, **ribs** (radial, often forking in two or three toward the venter,
bending forward), **nodes** and **spines** on rib crossings, spiral ridges. **Sutures** (where the
internal walls meet the shell, visible on fossils as a line): goniatitic (simple zigzag of lobes
and saddles), ceratitic (saddles round, lobes saw-toothed), ammonitic (both subdivided again and
again, a fractal frond). **Heteromorphs** break the rule: straight (*Baculites*), helical
(*Turrilites*), hooked (*Australiceras*), knotted (*Nipponites*).

Sources: [Ammonoidea (Wikipedia)](https://en.wikipedia.org/wiki/Ammonoidea);
[Analysis of heteromorph ammonoids by differential geometry](https://archive.org/download/biostor-165790/biostor-165790.pdf).

**Procedural recipe.** Raup surface with T = 0, W from 1.6 to 3.5, D from 0.05 to 0.55, S from
0.6 (compressed) to 1.4 (depressed), 3 to 7 turns. Ribs: displace along the normal by
`amp x max(0, cos(N_r x theta + f(phi)))^p` with N_r = 20 to 60 ribs per turn, p = 4 to 10 for
sharp crests, `f(phi)` a forward sweep near the venter; rib forking: above a phi threshold double
the frequency. Keel: add a ridge at phi = 0 (venter) of width 0.05 rad. Nodes: spheres at rib
crossings of chosen phi lines. Sutures: a line on the surface at theta_k = 2 pi k / Nsep (10 to 15
septa per turn), shaped by a recursive midpoint subdivision (depth 0 goniatitic, 2 ceratitic, 4
to 5 ammonitic); draw as a thin emissive or darker texture line.

**Alterations.** (1) A heteromorph that switches parameters mid-growth (T jumps from 0 to 2 after
three turns: a flat coil with a spire on top). (2) Suture lines that glow, as if the chambers were
lit. (3) Ribs that are real tentacles rising from the shell surface. (4) D increasing with theta
so the shell unrolls as it grows.

### 2.4 Nautilus

Shell 10 to 25 cm, planispiral, involute, log spiral (W about 3.4). Chambers rise from about 4 at
hatching to 30 or more; a central siphuncle pierces every septum. Colour: matte white with
irregular dark orange stripes on the upper (older) part of the last whorl, fading to white on
the lower side (countershading). The animal has 50 to 90+ grooved tentacles without suckers and
a leathery hood.

Sources: [Nautilus (Wikipedia)](https://en.wikipedia.org/wiki/Nautilus);
[PMC4633855](https://pmc.ncbi.nlm.nih.gov/articles/PMC4633855).

**Procedural recipe.** Raup W = 3.2 to 3.6, D = 0.02 to 0.08, S = 1.1, 2.5 to 3 visible turns.
Stripes: a field `stripe(theta, phi) = step(noise1(theta x 6 + 0.5 sin(phi x 2)))` limited to the
dorsal half and to theta below the last 0.3 turns. Aperture: a ring of 40 to 90 short tentacles
from the open end (reuse the anemone tentacle builder with one cycle).

**Alterations.** (1) Stripes that are a Gray-Scott pattern on (theta, phi). (2) A translucent shell
with the chambers visible inside, each lit a different tint. (3) Two apertures from one coil
(a branching shell).

### 2.5 Spirula

A small deep-sea squid (body 35 to 45 mm) with an **internal** chambered shell coiled as an open
planispiral (whorls not touching), the siphuncle on the inner side of the coil. It hangs head up
with a green photophore at the tail end of the mantle, between two small fins.

Sources: [Spirula (Wikipedia)](https://en.wikipedia.org/wiki/Spirula).

**Procedural recipe.** Raup T = 0, W about 2, D = 0.55 to 0.7 (well above 1/W), 2 turns, circular
section; septa as discs every 20 to 30 degrees. Embed it inside a translucent body so it shows
through.

**Alterations.** (1) T slightly positive so the open coil becomes a loose corkscrew. (2) Each
chamber holding a glowing bead. (3) A body with several shells in a chain.

### 2.6 Serpulid and spirorbid tube worms

**Spirorbis** (Spirorbinae): tiny worms (2 to 5 mm) in a white calcareous tube coiled flat on
seaweed or stone, about 3 to 4 mm across. *Spirorbis spirorbis* coils sinistrally (clockwise seen
from above) with a small flange along the outer edge; other genera (for example *Janua*) coil
dextrally, which is a key identification character. The crown is a small fan of a few radioles;
one radiole carries the operculum, a lid that also serves as a brood chamber in many spirorbins.

**Serpula** (*S. vermicularis*): a calcareous tube of round section, often curving and twisting,
up to about 10 cm; a red or pink, banded radiolar crown of two half-circles; a funnel-shaped
operculum with a crenulated rim on a long stalk.

**Spirobranchus giganteus** (Christmas-tree worm): body about 3.8 cm in a calcareous tube up to
20 cm sunk in living coral. Two spiral crowns (modified palps), each a cone of 2 to 8 whorls
of feathery radioles (up to about 200 per crown); an operculum with two antler-like branched
spines. Every colour.

Sources: [Spirorbis (Wikipedia)](https://en.wikipedia.org/wiki/Spirorbis);
[MarLIN: Spirorbis spirorbis](https://www.marlin.ac.uk/species/detail/2250);
[Spirorbis spirorbis, Naturalis polychaete key](https://ns-polychaeta.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=78562);
[Spirobranchus giganteus (Wikipedia)](https://en.wikipedia.org/wiki/Spirobranchus_giganteus);
[Plazi treatment of S. giganteus](https://tb.plazi.org/GgServer/html/025CD000880E9C66FC2744CAFA1CFD7E);
[Serpula vermicularis (Wikipedia)](https://en.wikipedia.org/wiki/Serpula_vermicularis).

**Procedural recipe.** Spirorbid tube: Raup with T = 0, W = 2 to 4, D = 0.1 to 0.3, round section,
1.5 to 3 turns, a ridge along phi = outer edge (the flange), handedness gene `chirality` in {L, R}.
Serpulid tube: a swept tube along a curve whose curvature and torsion are slow noise, radius
growing linearly; growth rings as small ridges every 2 to 5 percent of length. Christmas-tree
crown: a conical helix `r(t) = r0 x (1 - t)`, `z = H x t`, `theta = 2 pi x whorls x t`, with radioles
placed every Delta theta (about 12 to 20 per whorl) pointing outward and slightly up, each a
feather (rachis plus two rows of pinnules, Part 2.7). Two crowns mirrored about the body axis.

**Alterations.** (1) Christmas-tree crowns with opposite handedness (one left, one right) or with
three crowns. (2) A spirorbid carpet where handedness follows a reaction-diffusion field, so
domains of left and right coils meet along lines. (3) Operculum spines grown by an L-system to
four forks.

### 2.7 Sabellidae (fan worms) and Protula

Fan worms live in tubes of mucus and sediment (leathery, flexible). The head carries a **radiolar
crown** (branchial crown) of two lobes; each **radiole** is a stiff rod with two rows of ciliated
**pinnules** on its inner side, so in cross-section the crown is a funnel of feathers.
*Sabella spallanzanii* (formerly *Spirographis*): worm 9 to 40 (up to 50) cm; crown 10 to 15 cm
across; the two lobes differ: one is a distinct spiral of several turns, the other a circle or a
half-circle. Radioles plain white or banded orange, purple and white. *Bispira* has both lobes
spiralled; *Branchiomma* has swollen radiole tips and eyes on the radioles. *Protula*
(Serpulidae) has a calcareous tube, no operculum, and two spiralled crown lobes, usually red or
white.

Sources: [Sabella spallanzanii (Wikipedia)](https://en.wikipedia.org/wiki/Sabella_spallanzanii);
[NIMPIS: Sabella spallanzanii](https://nimpis.marinepests.gov.au/species/species/70);
[Canalipalpata, radioles (Wikipedia)](https://en.wikipedia.org/wiki/Radiole);
[Sabellid taxonomy reference (Zoological Studies 42(1), 2003)](https://zoolstud.sinica.edu.tw/Journals/42.1/106.pdf).

**Procedural recipe.** Lobe base curve: for a semicircular lobe, an arc of 180 degrees; for a
spiral lobe, an Archimedean or log spiral in the horizontal plane with 2 to 5 turns rising by a
small pitch (so it is a shallow helical staircase). Place radioles along the base curve at
arc-length spacing 0.6 to 1 radiole diameter; each radiole a tapered rod of length 0.4 to 0.7 x
crown diameter, leaning out from the crown axis by 20 to 45 degrees; pinnules every 1.5 rod
diameters in two rows, length 8 to 15 rod diameters at the base, shrinking to 0 at the tip.
Bands: `sin(k x s)` on the rod's arc length with 3 to 8 bands. Instance count: 40 radioles x 2 x
60 pinnules = 4 800 thin instances; use a ribbon or card primitive for pinnules at low tier.

**Alterations.** (1) Three lobes, each spiralled with a different number of turns. (2) Pinnules
that are themselves feathered (a second level). (3) A crown on a long stalk instead of a tube,
so the fan rises from a stem like a flower.

---

## Part 3. Other forms

### 3.1 Nudibranchs

About 3 000 species, 4 mm to 60 cm. Two body plans:

- **Aeolids** (Cladobranchia): no mantle; the back carries **cerata**, finger-like outgrowths in
  rows or clusters along each side. A branch of the digestive gland runs inside each ceras, so
  its core is coloured by the diet; at the tip a **cnidosac** stores stinging cells stolen from
  prey, usually showing as a white or opaque tip. Cerata can be shed as decoys. Head: two
  rhinophores (smooth, ringed or papillate) and long oral tentacles.
- **Dorids**: a mantle (notum) covers the back, its margin often wavy and edged in a contrasting
  colour. Two **rhinophores** at the front, usually lamellate (a stack of leaf-like plates) and
  retractable into sheaths; the number of lamellae grows with size (in *Acanthodoris pilosa*
  about 10 at 4.4 mm to 24 at 30 mm). At the rear, a **circlet of gill plumes round the anus**,
  typically 5 to 9 plumes, uni-, bi- or tripinnate (branched once, twice, three times),
  retractable in many species.

Sources: [Nudibranch (Wikipedia)](https://en.wikipedia.org/wiki/Nudibranch);
[Cerata (Wikipedia)](https://en.wikipedia.org/wiki/Cerata);
[Stanford SeaNet: Opisthobranchs](https://seanet.stanford.edu/Opisthobranchs);
[Acanthodoris pilosa description, Ifremer archive](https://archimer.ifremer.fr/doc/00466/57807/60085.pdf).
BIOLOGY-NOTES section 7 already notes the cerata colour scheme (gut colour in a clear sheath, white
tips).

**Procedural recipe.** Body: an elongated slug, a swept ellipse section (width 2 to 3 x height)
along a gently undulating spine, tapering to a tail. Aeolid: cerata in `rows` (4 to 12 transverse
rows per side) of 3 to 8 cerata each, length 0.3 to 0.6 x body width, shorter toward the midline
and the tail; inner core colour (diet) under a translucent sheath, white tip over the last 10
percent. Dorid: notum as a wider flat ellipse with a ruffled margin (vertical displacement
`a x sin(k x s)` along the rim, k = 20 to 60 for frills); rhinophores as stacks of 8 to 24 thin
discs on a tapered rod; gill circlet: 5 to 9 plumes on a ring at 75 to 85 percent of body length,
each a two- or three-level branching tree (Part 4.2).

**Alterations.** (1) Cerata arranged on a phyllotaxis lattice instead of rows. (2) A dorid with two
gill circlets. (3) Rhinophores that are tiny spirals (Raup with high T). (4) Cnidosacs that
glow.

### 3.2 Pseudoceros (polyclad flatworm), briefly

A flat, thin leaf-shaped worm (a few mm thick at most, commonly 2 to 8 cm long) with a ruffled
margin; the front edge folds up into two ear-like pseudotentacles. It swims by passing waves
along its margins. Colour is the main identification character: bold margins, stripes, spots.

Sources: [Pseudoceros (Wikipedia)](https://en.wikipedia.org/wiki/Pseudoceros);
[Polycladida (Wikipedia)](https://en.wikipedia.org/wiki/Polycladida).

**Procedural recipe.** A flat superellipse sheet (Part 4.4 with m = 2, n around 2.5) of thickness
0.02 x length; margin ruffle as in the dorid notum; two pseudotentacles as folds at the front
(lift and pinch the rim at +/- 15 degrees from the head direction). Swim: a travelling wave on
the rim, phase `k x s - omega t`.

**Alterations.** (1) Three margins stacked (a layered flatworm). (2) Margin colour bands made by
Gray-Scott stripes running round the rim.

### 3.3 Siphonophores

Colonies of specialised zooids budded along one **stem**. From the top: a gas float
(**pneumatophore**, absent in calycophorans); a **nectosome** of swimming bells (**nectophores**,
often in two alternating rows; calycophorans have just two); then the long **siphosome**, where
groups of zooids, the **cormidia**, repeat at regular intervals. A cormidium holds a feeding
**gastrozooid** with one long tentacle carrying side branches (**tentilla**, each ending in a
coiled stinging battery), protective leaf-like **bracts**, **palpons** (circulation) and
**gonophores**. Tentacles commonly 30 to 50 cm in mid-water species; some colonies are huge (a
giant *Apolemia* observed in 2020 as a ring about 47 m long). *Physalia* (Portuguese man o' war)
is a floating cystonect: a float typically 15 to 30 cm long, up to 15 cm tall, acting as a sail
(left- or right-handed), with fishing tentacles about 10 m long, over 30 m when stretched; seven
zooid types are described.

Sources: [Siphonophorae (Wikipedia)](https://en.wikipedia.org/wiki/Siphonophorae);
[Portuguese man o' war (Wikipedia)](https://en.wikipedia.org/wiki/Portuguese_man_o%27_war).

**Procedural recipe.** Stem: a curve (helix or gentle S) of length L. Float: ellipsoid at s = 0,
radius 0.02 to 0.05 L. Nectophores: 2 x Nn bells (Nn = 2 to 15) alternating left and right along
the first 10 to 20 percent of the stem, each a cup primitive, sizes shrinking toward the float
(budding zone at the top). Siphosome: cormidia every `Delta s` (L / 20 to L / 80), each the same
small assembly (gastrozooid cylinder, 1 to 2 bracts as translucent leaves, a tentacle as a
long thin curve with tentilla every few mm, each tentillum a tiny coiled spring). Use one
cormidium template instanced along the stem with a scale `0.6 + 0.4 x (s / L)` (older ones
further down are bigger). Physalia: float as a stretched ellipsoid with a crest ridge, tentacles
hanging as wave-field strands.

**Alterations.** (1) A branched stem (two siphosomes from one nectosome). (2) Cormidia that
alternate between two templates (ABAB), like a heteromorph colony. (3) A float that is a tiny
Raup shell.

### 3.4 Ctenophores (comb jellies)

From 1 mm to 1.5 m. Usually **eight comb rows** running from the aboral pole toward the mouth;
each row a line of **comb plates** (ctenes), each plate a fused band of thousands of cilia up to
2 mm long. Plates beat in **metachronal waves** that travel along the row: in *Pleurobrachia*
beat frequencies span about 2 to 20 Hz, wave speed about 20 to 80 mm/s, and the delay between
adjacent plates is as small as about 5 ms. The plates diffract light, so rows shimmer in
rainbow bands (structural colour, not bioluminescence). Cydippids such as *Pleurobrachia* (a 1
to 2 cm sphere) have two long tentacles fringed with side branches (**tentilla**), each
retractable into a **tentacle sheath** (pouch) opening on opposite sides of the body. Lobates
(*Mnemiopsis*, *Bolinopsis*) have two large oral lobes and four ear-like auricles, with four long
and four short comb rows. *Beroe* has no tentacles at all and a huge mouth. *Cestum* is a ribbon.

Sources: [Ctenophora (Wikipedia)](https://en.wikipedia.org/wiki/Ctenophora);
[Sleigh 1968, Metachronal co-ordination of the comb plates of Pleurobrachia](https://scilit.net/publications/dd0e75327472fc09c9f45852af52d00f);
[Water propulsion speeds and power output by comb plates, J. Exp. Biol. 183](https://cob.silverchair.com/jeb/article/183/1/149/6601/WATER-PROPULSION-SPEEDS-AND-POWER-OUTPUT-BY-COMB).
BIOLOGY-NOTES (section 4 and priority 3) already plans the comb-row rainbow shading.

**Procedural recipe.** Body: an ovoid (aspect 1.1 to 1.6), or for lobates a superformula section
with m = 2 swept along the axis. Eight meridian curves at 45 degrees; along each, `Np` plates
(heuristic 15 to 40) from 10 to 90 percent of the pole-to-mouth length; each plate a small card
whose tilt is `beta(t) = A x f(omega t - k x i)` with f an asymmetric stroke (fast power, slow
recovery), omega for 2 to 20 Hz and k so a wave spans 5 to 10 plates. Iridescence from plate tilt
and view angle. Two tentacles from sheath openings at +/- 90 degrees, length 5 to 20 x body,
tentilla every 1 to 2 percent of length.

**Alterations.** (1) 16 comb rows (a doubled ctenophore; Cambrian forms had 24 to 80). (2) Comb
rows that spiral around the body (rows follow a helix of pitch p). (3) Tentilla that end in beads
of light.

### 3.5 Crinoids (sea lilies and feather stars)

Body: a small cup (**calyx**) with the mouth facing up, five arms at its rim. Arms are
pentaradial and branch **dichotomously**: most living forms split each arm once at the second
brachial ossicle, giving 10 arms; many feather stars branch further, up to about 200 arms.
Every arm is a chain of ossicles (**brachials**), each bearing one **pinnule** on alternate sides,
so pinnules alternate left, right, left; a ciliated food groove runs along the upper side of arms
and pinnules. Stalked sea lilies have a stem of disc-like **columnals**, up to about 1 m today
(fossils 20 m), with **cirri** (jointed, rootlike, clawed) in whorls at intervals; feather stars
lose the stem and keep a ring of cirri under the cup. Scale: *Metacrinus rotundus* has 56 arms
each 24 cm long, about 80 m of food-trapping length with pinnules.

Sources: [Crinoid (Wikipedia)](https://en.wikipedia.org/wiki/Crinoid);
[Feather star (Wikipedia)](https://en.wikipedia.org/wiki/Comatulida).

**Procedural recipe.** See the L-system in Part 4.2. Parameters: `branchGens` (1 to 4, arms =
5 x 2^gens up to 80, or irregular forking for 100 to 200), `brachialsPerArm` (60 to 150),
segment length shrinking by 0.99 per brachial, pinnule length 0.05 to 0.12 x arm length,
pinnule angle 30 to 50 degrees off the arm, alternate side by brachial parity. Stem: stack of
columnal cylinders (pentagonal section via superformula m = 5), cirri whorls of 5 every 8 to 15
columnals, each cirrus a short curled chain of 10 to 30 segments.

**Alterations.** (1) A sixfold crinoid (6 arms then 12). (2) Pinnules that carry tiny anemone
heads. (3) A stem that is a Raup coil (crinoid on a spiral). (4) Branching that is asymmetric:
only the outer branch forks again (a "pendant" scorpioid crinoid).

### 3.6 Brittle stars and basket stars (Ophiuroidea)

A distinct round or pentagonal **central disc** (3 mm to 15 cm) and five thin, jointed arms,
usually many times the disc diameter (up to 60 cm in the largest). Each arm is a chain of
"vertebral" ossicles, each wrapped by four plates (one dorsal, one ventral, two lateral);
spines stick out from the lateral plates in rows along the arm edges. Some species have six
arms (those that split by fission) or ten. **Basket stars** (Euryalida) fork their arms
repeatedly into a tangle of fine coiling tips.

Sources: [Brittle star (Wikipedia)](https://en.wikipedia.org/wiki/Brittle_star);
[Basket star (Wikipedia)](https://en.wikipedia.org/wiki/Basket_star).

**Procedural recipe.** Disc: superformula m = 5, n1 = 3 to 8, slight dome. Arms: chains of
segments (heuristic 50 to 150 per arm) with geometric length decay 0.98 to 0.995 per segment and
radius taper to 0.1 at the tip; each segment one short cylinder plus 2 to 6 lateral spines.
Arm length 3 to 8 x disc diameter. Motion: arms as wave-field chains with large lateral
amplitude (they row in the horizontal plane). Basket star: the L-system of 4.2 with 6 to 9
dichotomous generations and tips that curl (curvature rising toward the tip).

**Alterations.** (1) Arms with alternating long and short segments (beaded). (2) Seven arms with
a rotating disc pattern. (3) Spines that are tiny ctenophore combs.

### 3.7 Sea pens (Pennatulacea)

Colonial octocorals. One giant primary polyp loses its tentacles and becomes the axis: a
**peduncle** (a muscular bulb buried in sand or mud, able to deflate and pull the colony down)
and the **rachis** above it, stiffened by an axial rod and calcite spicules. Secondary polyps
grow off the rachis: **autozooids** (feeding, each with eight feathery tentacles) and small
**siphonozooids** (pump water). In feather-like genera (*Pennatula*, *Ptilosarcus*) the
autozooids sit along the edges of **leaves**, paired opposite each other on the rachis; in
others (*Funiculina*, up to 2 m) the polyps sit directly on a whip-like rachis. Many glow green
when touched.

Sources: [Sea pen (Wikipedia)](https://en.wikipedia.org/wiki/Sea_pen);
[Ptilosarcus gurneyi (Wikipedia)](https://en.wikipedia.org/wiki/Ptilosarcus_gurneyi).

**Procedural recipe.** Peduncle: swollen cylinder (40 to 50 percent of total length, buried or
half-buried). Rachis: tapered rod. Leaves: `Nl` opposite pairs (heuristic 15 to 40) at equal
spacing, each a thin crescent sheet leaning up by 30 to 60 degrees, length largest in the middle
of the rachis (a sine envelope); along each leaf's outer edge 8 to 30 polyps (tiny anemones with
one cycle of 8 tentacles, each tentacle with a pair of pinnule rows). Siphonozooids: dots on the
rachis between leaves. Glow: per-polyp emissive pulse passing up the rachis as a wave.

**Alterations.** (1) Leaves arranged in a spiral (phyllotaxis) instead of opposite pairs: a
"bottlebrush" pen. (2) Leaves that are themselves sea pens (one recursion). (3) A peduncle that
walks.

### 3.8 Bryozoans (moss animals)

Colonies of tiny zooids, typically about 0.5 mm, each in a box-like or tubular case. A feeding
zooid extends a **lophophore**: a circular crown of ciliated tentacles round the mouth (marine
forms; freshwater forms look horseshoe-shaped because of a deep dent in the rim), usually 8 to a
few dozen tentacles (for example 15 to 16 in one cheilostome). It pops out by fluid pressure and
retracts in as little as 60 ms. Specialised zooids: **avicularia** (snapping beaks),
**vibracula** (bristles). Colony forms: encrusting sheets (the most common; up to about 2
million zooids over 50 cm), erect bushes and fans, lettuce-like folded sheets, lace (*Reteporella*,
a perforated folded net), coral-like masses, freshwater jelly masses up to 1 m. Most colonies are
under 10 cm.

Sources: [Bryozoa (Wikipedia)](https://en.wikipedia.org/wiki/Bryozoa);
[PMC4633855 (helical bryozoan morphospace)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4633855).
BIOLOGY-NOTES section 7 lists "bryozoan lace" as a feature to borrow.

**Procedural recipe.** Zooid lattice: on a surface, a hex or quincunx grid (rows offset by half a
cell), cell aspect 1.5 to 2.5 (longer than wide), each cell a shallow box with an oval
opening (superformula m = 2 to 4). For a lace colony, use a sheet folded by a low-frequency
displacement and cut by a regular hole pattern (every third cell removed). Lophophores: on a
fraction of cells, a funnel of 8 to 24 tentacles (length 1 to 2 x cell width) that pops in and out
with a phase per zooid hashed from the cell index, so the colony shimmers.

**Alterations.** (1) Zooid cells on a phyllotaxis lattice over a dome (a bryozoan "sunflower").
(2) Avicularia as tiny beaks that open in a wave across the colony. (3) A helical colony (an
Archimedean screw, like the fossil *Archimedes*).

---

## Part 4. Mathematical generators

### 4.1 Phyllotaxis (Vogel's model)

Vogel (1979) placed seed n of a sunflower at `theta_n = n x 137.508 degrees` (the golden angle,
`360 x (1 - 1/phi)`) and `r_n = c x sqrt(n)`. The square root makes every seed occupy the same
area (a Fermat spiral). The eye picks out two families of spirals, the **parastichies**, whose
counts are consecutive Fibonacci numbers (8/13, 13/21, 21/34, 34/55, 55/89 ...). Which pair is
visible depends on radius: it grows roughly as sqrt(n), so a 1 000-point disc shows about 21/34
to 34/55 near its rim. A divergence angle off by even 0.1 degree from 137.508 breaks the pattern
into visible straight spokes, a useful "alteration" knob.

Variants for us:
- **Disc** (oral disc, crown, cap): Vogel as above, then map r to length gradients.
- **Cylinder** (column, rachis, stem, tentacle surface): `theta_n = n x 137.508`, `z_n = n x dz`.
- **Sphere or dome**: `theta_n` as above, `z_n = 1 - 2 (n + 0.5) / N` (equal area), r from z.
- **Any surface**: use the same index and pick (u, v) with equal-area mapping, then lift.
- Sizes: let organ size grow with n (younger organs are inner on a disc, upper on a shoot) so
  spacing stays packed: Douady and Couder showed the golden angle emerges from that packing.

Sources: Vogel, H. 1979, "A better way to construct the sunflower head", Mathematical
Biosciences 44: 179 to 189 ([doi:10.1016/0025-5564(79)90080-4](https://doi.org/10.1016/0025-5564(79)90080-4));
[Fermat's spiral (Wikipedia)](https://en.wikipedia.org/wiki/Fermat%27s_spiral);
[Phyllotaxis (Wikipedia)](https://en.wikipedia.org/wiki/Phyllotaxis);
Douady and Couder 1996 (cited in BIOLOGY-NOTES). Phyllotaxis placement is already BIOLOGY-NOTES
priority 4 and the FORM-NOTES placement plan; this section only adds the formulas.

**Alterations.** (1) Divergence angle from the noble-number family (`360 / (k + 1/phi)`, k = 2
golden, k = 3 about 99.5 degrees) gives other believable spiral counts (Lucas numbers 4/7, 7/11
...). (2) Two interleaved phyllotaxis sets with different organ kinds. (3) A slowly drifting
angle along the shoot, giving a twisted lattice.

### 4.2 L-systems for branching

An L-system rewrites a string of symbols in parallel; a turtle then reads it as drawing commands.
**Bracketed** L-systems use `[` and `]` to push and pop the turtle state, which makes branches.
**Parametric** L-systems attach numbers to symbols (`A(l, g)`) and allow conditions, so lengths
and generation counts are computed, not repeated. Standard turtle symbols: `F(l)` move and draw,
`+(a)` / `-(a)` yaw, `&(a)` / `^(a)` pitch, `/(a)` / `\(a)` roll, `!(w)` set width.
Deterministic and context-free versions are cheap enough to expand on the CPU at creature birth.

Crinoid grammar (our own, parametric; G = branch generations, P = brachials per segment):

```
axiom:  S(Ls) C  /(0)[A(La,0)] /(72)[A(La,0)] /(72)[A(La,0)] /(72)[A(La,0)] /(72)[A(La,0)]
S(l)        -> stem: repeat K times { F(l/K) ; every k-th: W }     W = whorl of 5 cirri
C           -> calyx cup
A(l,g) : g < G  -> B(l, P, 0) [ +(a) A(l*q, g+1) ] [ -(a) A(l*q, g+1) ]
A(l,g) : g = G  -> B(l, P2, 0)
B(l,n,i) : i < n -> F(l/n) [ ((-1)^i) x 90 roll, &(b) Pin(l*p) ] B(l,n,i+1)
```

Typical: G = 1 (10 arms) to 3 (40 arms); a = 20 to 35 degrees; q = 0.7 to 0.9; p = 0.08 (pinnule
length ratio); b = 40 degrees. The `(-1)^i` roll alternates pinnules left and right, as in the
real arm.

Sea pen grammar (opposite leaves, polyps on the leaf rim):

```
axiom:  Ped R(N)
R(n) : n > 0  ->  F(d) [ +(90) &(e) Leaf(w(n)) ] [ -(90) &(e) Leaf(w(n)) ] R(n-1)
Leaf(w)       ->  sheet of length w with k(w) polyps along its outer edge
```

with `w(n)` a sine envelope over n and e the leaf lift angle. Swapping `+(90)/-(90)` for
`/(137.5)` turns it into a spiral bottlebrush.

Sources: Prusinkiewicz and Lindenmayer 1990, *The Algorithmic Beauty of Plants*
([free PDF, algorithmicbotany.org](http://algorithmicbotany.org/papers/abop/abop.pdf));
[L-system (Wikipedia)](https://en.wikipedia.org/wiki/L-system).

**Alterations.** (1) Stochastic rules whose choice is `h(seed, "rule", pathHash)`, so the tree is
random but fixed per seed. (2) Context-sensitive rules that stop branching where neighbours
crowd. (3) Swap the branch module for a whole anemone at the tips.

### 4.3 Raup as a generator

Part 2.1 gives the surface. As a generator it is a mesh: u along theta with `turns x 48 to 96`
segments, v round phi with 16 to 32 segments, the vertex at (u, v) from the formula, normals from
analytic derivatives (or finite differences). Three practical notes. First, W, D, T, S, turns and
handedness are six genome fields and cover planispirals, snails, cones, tusks, open coils and
valves in one code path. Second, the generating curve need not be an ellipse: feed it a
superformula section (4.4) and the shell gets keels, flat flanks or spines. Third, let the
parameters drift with theta (heteromorphs), for instance `T(theta)` stepping from 0 to 2, or a
`D(theta)` that grows: the result is still smooth and still deterministic. Tube worms, Spirula,
nudibranch rhinophores and spiral crown bases are all instances.

Sources: as in 2.1, plus
[Fowler, Meinhardt and Prusinkiewicz 1992, Modeling seashells (SIGGRAPH)](http://algorithmicbotany.org/papers/shells.sig92.pdf).

### 4.4 Gielis superformula

Gielis (2003) generalised the superellipse into one polar formula:

```
r(phi) = ( |cos(m phi / 4) / a|^n2 + |sin(m phi / 4) / b|^n3 )^(-1 / n1)
```

- m: rotational symmetry (number of lobes or corners when a = b); m = 0 gives a circle.
- a, b: scale the two terms; a != b breaks the lobes into alternating pairs.
- n1: overall "inflation"; small n1 (below 1) pinches the shape into a star, large n1 rounds it
  toward a circle.
- n2, n3: shape the flanks between corners; n2 = n3 = 2 with n1 = 2 gives a circle-like
  polygon; large equal values give flat sides and sharp corners; below 1 gives concave sides.
- Non-integer m (m = p/q) needs phi over `2 pi q` to close.

Behaviour cheat sheet (check visually before trusting): m = 4, n1 = n2 = n3 = 2: circle-ish
square; m = 5, n1 = 2, n2 = n3 = 7: rounded pentagon; m = 5, n1 = n2 = n3 = 0.3: pinched starfish;
m = 6, n1 = 1, n2 = n3 = 1: soft hexagon; m = 8, n1 = 10, n2 = n3 = 8: an eight-ribbed ctenophore
section. In 3D, the spherical product `x = r1(theta) cos theta x r2(phi) cos phi`,
`y = r1(theta) sin theta x r2(phi) cos phi`, `z = r2(phi) sin phi` gives superformula solids.

Uses for us: cross-sections of tentacles (ridged or star-shaped), columns (lobed *Metridium*),
discs and calyces (pentagonal crinoid cups, brittle-star discs), zooid openings, the Raup
generating curve, the body section of a ctenophore. Cheap enough to evaluate per vertex in TSL.

Sources: Gielis, J. 2003, "A generic geometric transformation that unifies a wide range of
natural and abstract shapes", American Journal of Botany 90(3): 333 to 338
([doi:10.3732/ajb.90.3.333](https://doi.org/10.3732/ajb.90.3.333));
[Superformula (Wikipedia)](https://en.wikipedia.org/wiki/Superformula).

**Alterations.** (1) Let m change along a tentacle (round base, star tip). (2) Animate n1 slowly so
a disc "breathes" between flower and star. (3) a != b on an anemone disc: alternate long and short
lobes.

### 4.5 Reaction-diffusion (Gray-Scott)

Two chemicals U and V on a grid: `dU/dt = Du lap(U) - U V^2 + F (1 - U)` and
`dV/dt = Dv lap(V) + U V^2 - (F + k) V`. F feeds U in, k removes V. With Du = 2 Dv the system
settles into very different patterns depending on (F, k). Pearson (1993) classified them; Munafo
extended the map. Reliable sample points (Pearson's units, Du = 2e-5, Dv = 1e-5; or the common
image-space version Du = 1.0, Dv = 0.5, dt = 1, 3x3 Laplacian with centre -1, edges 0.2,
corners 0.05):

| look | F | k | class |
|------|---|---|-------|
| spots that divide (mitosis) | 0.0367 | 0.0649 | (Sims example) |
| stable hexagonal spots | 0.026 to 0.034 | 0.061 to 0.065 | lambda |
| spots and worms mixed | 0.034 | 0.063 | eta |
| worms, parallel stripes | 0.046 to 0.058 | 0.065 | mu |
| branching stripes, mazes, corals | 0.050 to 0.058 (Sims coral 0.0545) | 0.062 to 0.063 | kappa |
| holes (negative spots) | 0.030 to 0.046 | 0.055 to 0.0594 | delta, iota |
| moving spirals and waves | 0.010 to 0.014 | 0.041 to 0.047 | xi, alpha |
| soap bubbles | 0.090 | 0.059 | rho |

How to use it on our creatures, cheapest first:
1. **Bake once per creature** on a texture grid at birth (for example 128 x 128, 2 000 to 5 000
   steps, seeded from the hash). This is a GPU compute pass on WebGPU; on the WebGL2 fallback, use
   a ping-pong render target (no compute) or a smaller grid on the CPU. Never read back in the
   frame loop.
2. **Parameterise the grid to the surface**: on a tube or column use (arc length, angle) and scale
   the angular diffusion by `1 / radius` so spots stay round where the body narrows (BIOLOGY-NOTES
   section 3 calls this circumference-correct diffusion). On a Raup shell use (theta, phi) with the
   same correction for the growing radius.
3. **Use the field**, not only as colour: as a mask for where warts, verrucae or tubes sprout; as a
   length multiplier for tentacles on a disc; as a ruffle amplitude on a margin. A spot field
   (lambda) gives evenly spaced organs that look grown, not scattered.
4. Let (F, k) vary slowly across the body (a gradient from head to tail): spots grade into
   stripes, the classic animal-coat transition.

Sources: Pearson, J. E. 1993, "Complex patterns in a simple system", Science 261: 189 to 192
([doi:10.1126/science.261.5118.189](https://doi.org/10.1126/science.261.5118.189));
[Munafo, Xmorphia](http://www.mrob.com/pub/comp/xmorphia/);
[Munafo, Pearson's classification with sample F, k](http://www.mrob.com/pub/comp/xmorphia/pearson-classes.html);
[Karl Sims, Reaction-Diffusion Tutorial](https://www.karlsims.com/rd.html).
Turing's mechanism and its biology are in BIOLOGY-NOTES section 3; this section adds parameters.

**Alterations.** (1) Two coupled Gray-Scott systems (one for colour, one for organ placement) that
disagree. (2) A pattern that keeps running slowly at runtime on a tiny grid, so the coat drifts
over minutes. (3) Anisotropic diffusion along the body axis for streaks.

### 4.6 Space colonisation (Runions et al.)

A branching structure grows toward a cloud of **attraction points** that stand for "space still
to fill". Each iteration: every attraction point finds the nearest tree node within the
**radius of influence** `di`; every node that was chosen by at least one point grows a new node a
fixed **segment length** `D` along the normalised mean of the directions to its points; then
every attraction point closer than the **kill distance** `dk` to any node is removed. Repeat
until no points remain or nothing grows. The envelope of the point cloud sets the crown shape,
the point density sets how bushy it is, and `dk` relative to `D` sets how close twigs may come
(common implementation choices: `dk` about 2 to 4 D, `di` about 5 to 20 D or unlimited). Branch
thickness comes from the pipe model applied leaf to root: `r_parent^n = sum(r_child^n)` with n
between 2 (da Vinci's rule) and 3 (Murray's law). Runions et al. used the same idea first for leaf
venation (2005) and then for 3D trees (2007); tropism is a constant vector added to the growth
direction.

For Ignota: basket-star arms (points in a hemisphere), gorgonian or bryozoan fans (points in a
thin disc: the result is a planar fan), stolons of zoanthids (points on the substrate), branching
siphonophore stems, the internal "gut" of a nudibranch showing through its body. It is
deterministic if the points come from the hash and ties are broken by index. Cost is O(points x
nodes) per step without a grid; with a uniform grid of cell `di` it is fine for a few thousand
points at birth.

Sources: Runions, Lane and Prusinkiewicz 2007, "Modeling trees with a space colonization
algorithm", Eurographics Workshop on Natural Phenomena
([algorithmicbotany.org](http://algorithmicbotany.org/papers/colonization.egwnp2007.html),
[doi:10.2312/NPH/NPH07/063-070](https://doi.org/10.2312/NPH/NPH07/063-070));
Runions et al. 2005, "Modeling and visualization of leaf venation patterns", SIGGRAPH
([algorithmicbotany.org papers](http://algorithmicbotany.org/papers/));
Murray, C. D. 1926, "The physiological principle of minimum work", PNAS 12: 207
([doi:10.1073/pnas.12.3.207](https://doi.org/10.1073/pnas.12.3.207)).

**Alterations.** (1) Two competing trees in one cloud (a creature that is two colonies grown into
each other). (2) Attraction points that are themselves a reaction-diffusion spot field. (3) A
negative tropism (growth away from the light) for a cave creature.

---

## Part 5. Quick picker: which generator for which organ

| organ | base generator | placement | pattern |
|-------|----------------|-----------|---------|
| anemone tentacle crown | hexamerous cycles (1.2) | cycles or Vogel disc (4.1) | bands by cycle |
| lobed plumose disc | superformula (4.4) | Vogel disc | length gradient |
| shell, tube, rhinophore | Raup (2.1, 4.3) | along (theta, phi) | ribs, Gray-Scott on (theta, phi) |
| fan worm crown | spiral base curve (2.7) | arc-length spacing | bands on radioles |
| crinoid, sea pen | parametric L-system (4.2) | alternating pinnules | cirri whorls |
| basket star, gorgonian fan | space colonisation (4.6) | point cloud envelope | pipe-model widths |
| warts, verrucae, zooids | Poisson or Gray-Scott spots (4.5) | surface (u, v) | grit, beads |
| ctenophore | ovoid or superformula section | 8 meridians | metachronal comb wave |
| siphonophore | stem curve | repeated cormidium template | scale with age |

Every row is a handful of numbers drawn by `h(seed, gene, field)`: the counts above (6 x 2^k
tentacles, 20 to 60 ribs per turn, 5 x 2^G arms, 2 to 8 whorls, Fibonacci parastichies) are the
"real" anchors, and the Alterations are the places where a seed may step off them.

## 2026-12-12. Umbra, veils and the smooth bell

Umbra is an optional drifter preview in family [0.88, 0.9), enabled with `?umbra#1685`.
Normal links still resolve to the veiled family. The [Smithsonian account of
Grimpoteuthis](https://ocean.si.edu/ocean-life/invertebrates/grimpoteuthis-dumbo-octopus)
distinguishes locomotion by fins, arm web and funnel. This imaginary relative enlarges
the paired fins into pleated mantles, each up to 2.4 hood radii across. Eight tapered
arms start inside the hood and follow separate curves. It currently drifts. The head
junction still needs a softer transition and the arms need a common web.

In the veiled drifter, a parameter on the sampled centreline is an arc fraction, whereas
the old root positions came from point indices. The compressed posterior trunk made the
two disagree enough to leave visible gaps. Sample each root from the very same tube as
the body. Carry one fibre coordinate along the rib by accumulating distances between
neighbours. This stays continuous on a bend, unlike the projection onto the current
tangent. [Alben, Madden and Lauder](https://pmc.ncbi.nlm.nih.gov/articles/PMC2359861/)
describe paired supports and an intervening membrane in ray-finned fishes. This is an
analogy for bending and fibre direction, not a mechanical simulation.

The smooth bell uses a separate transparent material writing depth for autofocus.
Radial distance is a poor estimate of closeness to a bell margin as a large strip can
share essentially one radius. Transmission now varies with facing, local density and
the pulse. The bright cyan belt is gone, but transmitted oral organs still look rigid.
The iris sits on a recessed globe, with a dark pupil, two spatial frequencies of radial
fibres and a clear corneal highlight from the actual light rig. Its fine texture fades
with pixel footprint. The close-up review still found the pigment around the orbit coarse.

## Part 7. The sea animals rebuilt (2026-12-22)

Before this round most families were one recipe: a body covered with fingers, bulbs and beads. Now
each family draws a **form** from its creature key (`FORMS` in each builder), and each form is a
body plan of its own, with its own dyes. Proportions, counts and livery come from the genome. The
real animals below are the models; the anatomy is theirs, the combinations are ours.

### 7.1 The matter

One geometry per animal (`plans/kit.ts`: limbs, turned walls, thickets, blooms, ruffles, trails) and
one material (`tissue.ts`). What keeps it from reading as plastic:

- **Pigment follows anatomy.** Every part paints what it is: ridge, groove, seam, tip, organ. Tints
  mix in OKLCH from five dyes per animal, never one colour over the whole.
- **Thin edges pass light.** Each point states how thin it is. Bells, lips, webs and leaves clear
  where the eye looks straight through, and thicken to the rim. Organs are drawn first, so they show.
- **Two skins on one body.** Hard (nacre, carapace, stereom) and soft (mantle, leather, sponge,
  jelly), chosen per point, with relief of irregular scale from macro skins.
- **Everything has an inside.** A mouth has a throat, a tube a well, a shell a chamber.

### 7.2 Families, forms and models

| Family | Form | Model | What was taken |
| --- | --- | --- | --- |
| Ammonita | ribbed, disc, spiny, hook, tower, open | *Dactylioceras*, *Oxynoticeras*, *Kosmoceras*, *Ancyloceras*, *Turrilites*, *Crioceratites* | Raup coils (part 2), ribs and growth lines spaced by tube width, septal sutures |
| | nautilus | *Nautilus* | Last whorl hides the rest, leathery hood, sheathed cirri |
| Natantia | scaleworm | *Eunoe*, *Iphione* | Pairs of overlapping scales, bristle feet |
| | glassworm | *Tomopteris* | Forked paddles on both sides, in a travelling wave |
| | radiodont | *Anomalocaris*, *Peytoia* | Swimming lobes with gill blades, stalked eyes, ringed appendages |
| | slug | *Hexabranchus*, *Glaucus* | Swimming sea slugs: a mantle that ruffles and bends, six gills; three pairs of arms fanned into cerata |
| | comb | *Bolinopsis*, *Beroe* | Eight rows of plates that split the light |
| | isopod | *Bathynomus*, trilobites | Arched plates, each hind edge over the next |
| | cucumber | *Enypniastes* | Webbed veil, looped gut seen through the wall |
| Echinus | pencil, needle, fire, flower | *Eucidaris*, *Diadema*, *Asthenosoma*, *Toxopneustes* | Spine shapes, milled rings, open jaws like flowers |
| | dollar, heart, shingle | *Rotula*, *Lovenia*, *Colobocentrotus* | Petals, lunules, spines worn to tiles |
| Nodus | ribbon, hag, serpent | *Tubulanus*, *Eptatretus*, *Astrobrachion* | A real knot, slime pores, arms wound on a sea whip |
| | salp, manytail | *Salpa*, *Ramisyllis* | Chains of barrels, one head and a forked body |
| | fireworm, krait, plait | *Hermodice*, *Laticauda*, *Hydrophis*, *Gorgasia* | Glass bristles and red gills on every ring; tiled skin, hoops and an oar tail (sea snakes do knot themselves to shed); three eels in a true plait |
| Serpula | tree, fan, twist | *Spirobranchus*, *Sabellastarte*, *Sabella spallanzanii* | Two spiral crowns, banded funnel, one climbing lobe |
| | stopper, snail, lace | *Serpula vermicularis*, vermetids, *Filograna* | The cork, the uncoiled shell, threads of lime |
| Frondes | pen, soft, fan | *Ptilosarcus*, *Dendronephthya*, gorgonians | Leaves of polyps, clear trunks, a fan grown towards food |
| | plume, wire, harp | hydroids, black coral, *Chondrocladia lyra* | Feather branching, whip coils, strings with a ball on each |
| Corbis | gorgon, glass, net | *Gorgonocephalus*, *Euplectella*, *Clathrina* | Forked arms, the square lattice with its diagonals, fused tubes |
| | barnacle, squirt | *Lepas*, *Pollicipes*, *Clavelina* | Five plates and a hand of cirri, clear bottles with a woven throat |
| Crinoidea | lily, feather, cup, bud, fist | *Metacrinus*, comatulids, camerates, *Pentremites*, *Holopus* | Pinnules, cirri, plated cups, five petals, arms like fingers |
| Tuba | goblet, trap, gourd | *Haliclystus*, *Megalodicopia*, *Polycarpa* | Eight arms with pompoms, two lips that shut, veins that run to the spouts |
| | vase, pipes, hydroid, horn | *Callyspongia*, *Aplysina*, *Ectopleura*, rugose corals | Pleats, wells, two rings of tentacles with buds between, septa and growth rings |
| Actinia | plumose, bubble, felt, dahlia | *Metridium*, *Entacmaea*, *Cerianthus*, *Urticina* | Parts 1.5 to 1.9, now as one skin from foot to throat |
| | carpet, flytrap, jewel, pompom | *Stichodactyla*, *Actinoscyphia*, *Corynactis*, *Boloceroides* | Folded sheet, hinged disc with a double fringe, beads on stalks, a ball of tentacles that swims |
| Medusae | crown, nettle, box | *Atolla*, *Periphylla*, *Chrysaora*, cubozoans | Coronal groove, chevrons, square bell with bladed corners and eyes |
| | crystal, moon, egg | *Aequorea*, *Aurelia*, *Cotylorhiza*, *Cephea* | Ribs and lit margin, horseshoe gonads and forked canals, cauliflower arms |
| | plate, hat, upside | *Solmissus*, *Olindias*, *Cassiopea* | Tentacles held forward, pinstripes and bright tips, a bell on its back |
| Siphonophora | war, skirt, rocket | *Physalia*, *Physophora*, *Marrus* | Crested float, skirt of palpons, two files of bells |
| | cone, twin, spiral | *Forskalia*, *Praya*, *Apolemia* | Bells in a spiral cone, two great bells, the feeding coil, flat or drawn out into a screw |
| | sailor, button | *Velella*, *Porpita* | Not siphonophores but hydroids of the surface: the slanting sail, the ribbed coin with knobbed rays |
| Radiolaria | nest, tower, star | *Hexacontium*, Nassellaria, Acantharia | Balls held apart by beams, chambers under a horn, twenty spicules by Mueller's law |
| | geodesic, arms, ring, shrub | *Aulosphaera*, *Euchitonia*, *Saturnalis*, *Coelodendrum* | Haeckel's plates (1887) of the Challenger report |

Haeckel's *Aulosphaera* and *Coelodendrum* are now placed in the Phaeodaria (Cercozoa), and the
Acantharia build with strontium sulphate, not silica. They stay together here, as on his plates.

### 7.3 Rules of construction worth keeping

- **Mueller's law** (star): five circles of latitude, four spicules on each, at 0, 30 and 60 degrees
  north and south, every other circle turned by 45 degrees.
- **Cages** (nest, geodesic, ring, shrub): the dual of an icosahedron split n times has
  `20 * 4^n` knots, all of three bars, with twelve pentagons among the hexagons.
- **Spiral cone** (cone, crowded crowns): seats turn by the golden angle, 2.39996 radians (part 4.1).
- **A hollow clear shell must not shade its contents.** Its shade field is switched off (`part.sd`),
  otherwise the organs of a glass animal turn black.
