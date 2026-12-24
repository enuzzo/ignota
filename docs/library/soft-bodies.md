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

No measured lag of trailing tentacles was found for Chrysaora or Cyanea.

## What we use

| Finding | In the code | How it differs from life |
|---|---|---|
| A tube worm pulls its whole crown in at once, by its body, not by shrinking it | `motion/den.ts`, `denPoint`: 0.16 s in, 2.2 to 8.2 s hidden, 2.4 s to slide out as a closed brush, then it opens | hides for seconds, not minutes [E] |
| Shyness belongs to the individual | `nest()`: each animal draws its own stay from the place of its mouth | |
| An anemone pulls its disc down and closes the top of the column over it | `motion/den.ts`, `polypPoint`: closes in 0.45 to 0.8 s, opens over 5 to 8 s | twenty times faster to open [E] |
| Nectophores fire in turn, or together in fright | `motion/organ.ts`: the turn is written in `flex.w` | slowed for the eye [E] |
| Bells packed on a stem are flat where they touch | `plans/colonies.ts`, `bells()` | |
| Rhopalia, gastric filaments, two frills an arm | `plans/medusae.ts`, `moon()` | sense organs are drawn larger |
| A closing crinoid folds its arms side by side | `motion/arms.ts`, end of `armPoint` | |

## How it is checked

`tools/soft-check.mjs` runs the page's own vertex stage in Node (`tools/tsl-cpu.mjs`) and counts the vertices of hanging organs that are
inside a bell or inside another organ, and what stays out of its tube after a touch. `--root=` measures another checkout.

## Apply next

1. The bodies under a man o' war crowd at the root: about 15% of their points are inside a neighbour. Pushing the free ends apart
   only took it to 13.7%, too little to see; the roots need a spacing of their own.
2. The glide of a rowing bell is 0.42 of the cycle at 3 cm and 0.19 at 50 cm (`gaitOf`); Gemmell et al. measured 0.50 in small Aurelia.
3. The pinnules of a closed crinoid pass through each other.
4. In the tanks tube worms do not withdraw, and siphonophores sway where they should beat (`aquarium/ignota/flesh.ts` has its own
   copy of the organ swing).
