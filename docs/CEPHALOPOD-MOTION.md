# How the night arms move (Umbra)

One rig, `src/creature/umbra.ts`, writes every vertex once a frame. It poses five anatomies chosen by
genes nobody read before (`src/genome/cephalopod.ts`), so a seed keeps its genes and its family.

| Form | Source of the mechanism | Swims by |
| --- | --- | --- |
| spindle | squid | a wave along two skirt fins, jets, two long feelers |
| eared | dumbo octopus | two round fins that row, web as a parachute |
| cloak | vampire squid | small fins, a cloak opened and shut |
| glass | glass squid | paddles at the end of a balloon mantle, short arms held up |
| cape | blanket octopus | jets, a cape strung between the longer arms only |

## Rules of the motion

- **One phrase, one clock.** `src/motion/jet.ts` holds a phrase of 26 s with three strokes of unequal
  strength (at 3.2, 6.1 and 17.4 s), scaled by the animal's pace. Every organ reads it with its own delay: the collar before the
  mantle tip, the root of an arm before its tip (0.5 s), one arm before the next (up to 1.5 s).
  So a jet closes the arms almost together and they unfurl one after another.
- **Refill is slower than the stroke**: 1.1 s to fill, 0.45 s to close, 1.9 s to refill, then a coast.
- **Arms never stretch.** A pose gives directions, which are summed over a fixed length.
- **Fins**: 0.42 beats a second for a skirt, 0.30 to 0.44 for paddles, times (4 / size)^0.7. The margin
  follows the root by about a quarter of a beat. The clock hurries and lingers, so strokes come in groups.
  Live animals of 10 to 20 cm beat at about 1 Hz; ours are read as large and heavy, and beat slower.
- **Breathing** 0.21 Hz, between jets.
- **The head never moves in the body's frame**, because the eyes are rooted there.
- **Curiosity**: one arm at a time leaves the bunch to feel ahead. Eyes, then body, turn to the pointer.
- **Touch** starts an escape stroke at once (`fright`), and a ring of light runs out from the finger.

## Skin (`src/creature/umbraSkin.ts`)

Pigment sacs in rest coordinates open as two clouds of colour travel from mantle to arm tips. Light
organs swell half a wave behind them. Below about three pixels a sac becomes its mean colour, so
nothing crawls at a distance.

`node tools/umbra-motion.mjs` checks finite values, seams, arm length, the still head and frame jumps.

## Veils, silk and wings (`src/motion/veil.ts`)

The sheets of Velata, Velifera, Angelus and Caudata share one function, `veilFold`. Pleats travel
tailward and a long billow at half their pace lifts several of them. Both start at the root and reach
the margin about a fifth of a cycle later. Strokes come in groups, with a glide between (16 s cycle).

Mean beats a second of the sheets over 55 s, four seeds each, from `node tools/sheet-rates.mjs .`:

| Family | Before | Now | Note |
| --- | --- | --- | --- |
| Velata | 0.62 to 0.78 | 0.14 to 0.18 | the fan also gathers in turn round the body, one tour in 8.5 s |
| Velifera | 0.35 to 0.90 | 0.09 to 0.24 | trunk held almost still, trails part and twist |
| Angelus | another wing | 0.19 to 0.43 | one membrane rows about its root and keeps its length |
| Caudata | 0.10 to 0.16 | 0.11 to 0.18 | already slow, only the phrasing changed |

- Living animals are far smaller and faster. Clione, a few centimetres long, beats at about 1 to 2 Hz
  in slow swimming (J. Exp. Biol. 208:2939 and later reviews). Ours are read as large, so rates
  fall with size as (4 / size)^0.6. This is a choice for the eye, not a fitted law.
- Black ghost knifefish hold the trunk rigid while the ribbon fin works (Ruiz-Torres et al. 2013).
  Velifera now does the same.
- Aurelia pulses more slowly as it grows, from above 3 Hz in ephyrae to about 0.24 Hz in mature
  animals. Our bells were already at 0.19 to 0.69 Hz: only the largest slow down.
- `sway.rowing` is 1 for wings: no billow, and the sheet turns about its root instead of stretching.
- Known limit: in Velata with the broadest veils two sheets can cross and show a small bright sliver
  (seed 1035856).
