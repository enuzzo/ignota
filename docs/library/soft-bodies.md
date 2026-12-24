# Soft bodies: polyps, tubes, bells in a chain, moon jellies

Started 2026-12-24. What the literature says about how soft sea animals withdraw, beat and trail, and where the code uses it.
Swimming of single bells is in [jellyfish-swimming.md](jellyfish-swimming.md), fins in [marine-locomotion.md](marine-locomotion.md),
the night arms in [../CEPHALOPOD-MOTION.md](../CEPHALOPOD-MOTION.md).

Marks: [V] the source was opened and asked for the number, [S] abstract or search summary only, [E] chosen by eye, no source.

## Numbers

| What | Number | Source |
|---|---|---|
| Pause between pulses of Aurelia | 0.50 of the cycle (SD 0.05, n = 20), contraction about 0.20 | Gemmell et al. 2013, PNAS, PMC3816424 [V] |
| Distance made after the bell has relaxed | 32% of each pulse; cost of transport 48% higher without it | same [V] |
| Jet and refill of a Nanomia nectophore | 0.122 s (58%) and 0.106 s (42%) | Sutherland et al., bioRxiv 465245 [V] |
| Order of a chain of nectophores | one after the other to cruise, all at once to escape; the first alone turns the colony | same [V] |
| Sense organs of Aurelia | 8 rhopalia, each in a notch between two lappets, with a statolith | R. Fox, Invertebrate Anatomy OnLine, Lander University [V] |
| Canals, gonads, arms of Aurelia | 16 radial canals and a ring canal; 4 horseshoe gonads with gastric filaments along the inner edge; 4 oral arms, two frilled ridges each | same [V] |
| Time a fan worm (Branchiomma) stays hidden | 18 to 299 s | search summary [S] |
| Share of hiding time explained by the individual (Spirobranchus) | 55.8% | Pezner et al. 2017 [S] |
| Tentacles of an anemone (Anthopleura) stretch out again | 2 to 3 minutes | search summary [S] |
| Undulating fins: wavelength against mean amplitude | about 20 to 1 | Bale et al. 2015, PLOS Biology 1002123 [S] |
| Hovering knifefish | two waves that meet; swimming forwards, one | Ruiz-Torres et al. 2013 [S] |
| Wing beat of a sea angel (Clione limacina), 3 to 7 mm long, wings 3.4 to 7.7 mm across | 1.1 to 3.2 Hz | Szymik and Satterlie 2011, quoted in Frontiers Mar. Sci. 2020, 10.3389/fmars.2020.556239 [V] |
| The same at up to 20 mm; and how fast it sinks when it stops | 1 to 3 Hz, up to about 100 mm/s; sinks 7 to 10 mm/s | Satterlie 1985, quoted there [V] |
| Clione antarctica, 7 to 22 mm | 0.8 to 1.6 Hz; short broad wings beaten up and down at a high angle of attack | same article [V] |
| What pushes | both strokes: the wing bends against its way and turns over at each reversal | Szymik and Satterlie 2011, Borrell et al. 2005 [S] |
| What one sees in it | clear body, orange-gold organs in the middle, the rear clear with some red; two feelers; three pairs of red buccal cones, folded away | Walla Walla University, invertebrates of the Salish Sea, Clione limacina [V] |
| How it hangs | head up, kept so by its statocysts and tail | Wikipedia, Clione limacina [V], same page above [V] |
| How a swimming bell of a siphonophore hangs | jelly round a muscular sac with one opening; it abuts the stem where its canal passes; the prayid kind is smooth and rounded with much jelly | Naturalis, Zooplankton of the South Atlantic, Siphonophora [V] |
| A feeding polyp | a stalk (peduncle), a swollen base, a middle, a mouth that opens like a trumpet; its tentacle is attached at its base | Nanomia: PMC5032985, PMC6064665 [S]; Naturalis, as above [V] |
| Where the bodies of a colony come from | they bud from the stem at growth zones: the youngest are nearest to it, the oldest furthest | same [S] |
| The living chamber of a nautilus | the last and outermost; the body fills it, takes its shape and is held to its wall by muscles and by a band of the mantle | KU Paleontological Contributions, [Klug and Lehmkuhl 2004](https://app.pan.pl/archive/published/app49/app49-243.pdf), Isaji 2002 in The Veliger [S] |
| Its arms | each cirrus slides out of a fleshy sheath; the sheaths are fused at their base into one mass; the hood is two of them folded together | [Wikipedia, Nautilus](https://en.wikipedia.org/wiki/Nautilus) [V] |
| Long spines of ammonites (Aspidoceras) | hollow, grown fast at the edge of the shell round a fold of the mantle | [Checa and Martin-Ramos 1989](https://www.palass.org/node/1960) [S] |
| Leaves over them (bracts) | leaf-like to helmet-shaped, one group of bodies under each cluster | Naturalis, as above [V] |

No measured lag of trailing tentacles was found for Chrysaora or Cyanea.

## What we use

| Finding | In the code | How it differs from life |
|---|---|---|
| A tube worm pulls its whole crown in at once, by its body, not by shrinking it | `motion/den.ts`, `denPoint`: 0.16 s in, 2.2 to 8.2 s hidden, 2.4 s to slide out as a closed brush, then it opens | hides for seconds, not minutes [E] |
| Shyness belongs to the individual | `nest()`: each animal draws its own stay from the place of its mouth | |
| An anemone pulls its disc down and closes the top of the column over it | `motion/den.ts`, `polypPoint`: closes in 0.45 to 0.8 s, opens over 5 to 8 s | twenty times faster to open [E] |
| Nectophores fire in turn, or together in fright | `motion/organ.ts`: the turn is written in `flex.w` | slowed for the eye [E] |
| Bells packed on a stem are flat where they touch | `plans/colonies.ts`, `bells()` | |
| Each bell is fed through the stem, and no two are alike | `bells()`: a stalk born from the stem runs through the jelly to the top of the sac; each bulges to a side of its own, its mouth is cut aslant | the stalk is thicker, to be seen on a phone [E] |
| Bodies bud from the stem, small and shut near the bells, open and coloured further on | `garlands()`, `FLASK`: one outline from the foot to the lip and back into the pouch, between shut and open | about one in fifteen is a stump [E] |
| An organ grows out of the skin it stands on | `plans/kit.ts`, `Place`, `born`, `grafted`: its first rings lie on the drawn skin of the host, leave along it and arrive along the neck; they take the host's pigment and movement and lose them on the way up | |
| The animal of an ammonite lines its last chamber, rolls over in a hem inside the lip and runs on into the head | `plans/ammonite.ts`, `mantled` | the hem and its folds from memory [M]; the soft body of ammonites is a guess in any case |
| A spine is the rib grown out | `plans/ammonite.ts`, one `thicket` on the shell | one in twelve broke off [E] |
| A salp of a chain holds its neighbours by pegs of its own tunic | `plans/knots.ts` | from memory [M], two pegs a side drawn |
| The bristles of a fireworm stand in lobes of the flank, gills behind them | `plans/knots.ts`, lobes before bristles | from memory [M] |
| The cork of a tube worm is a radiole of its crown that changed: it shares the collar and goes down with it | `plans/tubeworms.ts`, `stalked` | from memory [M] |
| The mucus threads of a worm snail start at the edge of its tube | `plans/tubeworms.ts` | from memory [M]; drawn thicker, to be seen on a phone [E] |
| The capsule of a radiolarian is slung in its lattice by strands of flesh, and beams run through knots, not pores | `plans/radiolaria.ts`, `slings`, `webs` | from memory [M] |
| Tentacles leave the margin of a medusa, mouth arms the corners of its throat | `plans/medusae.ts`, `lip`, `throat`, `moor` | pedalia and throat from memory [M] |
| Rhopalia, gastric filaments, two frills an arm | `plans/medusae.ts`, `moon()` | sense organs are drawn larger |
| A sea angel sculls: up and down, the back edge late, so the blade turns over and the tip writes an eight | `motion/wings.ts`, `wingPoint`; skin turned with it in `tissue.ts` and in the tanks' `flesh.ts` | about 0.4 to 0.8 beats a second cruising, up to 1.5 in haste [E] |
| No wing can enter the trunk | each point keeps its distance from a straight hinge along the flank and never swings past 58 degrees | |
| Its anatomy, seen through a clear skin | `plans/angels.ts`: cones, knots of the brain, gullet, gland, lobed gut, heart, red tail; organs first in the mesh, wings last | the heart is larger |
| A tube worm in a tank hides when it is touched, and now and then of its own accord | `motion/den.ts`, `WHIM`: every 80 to 160 s of its clock, each tube in its own time | |
| A closing crinoid folds its arms side by side | `motion/arms.ts`, end of `armPoint` | |

## How it is checked

`tools/soft-check.mjs` runs the page's own vertex stage in Node (`tools/tsl-cpu.mjs`) and counts the vertices of hanging organs that are
inside a bell or inside another organ, and what stays out of its tube after a touch. For sea angels it counts the points of a wing under the
skin of the trunk and those of an organ outside it (cones that are thrown out excepted). `--root=` measures another checkout.

`tools/joined.mjs` asks the other question: does anything float? It takes every shell of the meshes (a stem, a bell, a bead) and every organ
of the coat, at rest, at five moments of the movement and after a touch, and looks for one whole ring of it on or inside the skin of another
shell. What does not hang together with the largest skin is listed with its gap in the pixels of a phone. A shell drawn through another
(a needle through a bead) is not joined to it: it has to end in it.

## Apply next

1. The bodies under a man o' war crowd at the root: about 15% of their points are inside a neighbour. Pushing the free ends apart
   only took it to 13.7%, too little to see; the roots need a spacing of their own.
2. The glide of a rowing bell is 0.42 of the cycle at 3 cm and 0.19 at 50 cm (`gaitOf`); Gemmell et al. measured 0.50 in small Aurelia.
3. The pinnules of a closed crinoid pass through each other.
   Each pinnule would need its own axis in the vertex; there is no slot left for it.
4. A fish that brushes a tube worm in a tank does not make it hide: the reef knows its fish only through `gap()`. Setting `felt[i] = 0` in
   `aquarium/ignota/index.ts` when a fish passes would be enough.
