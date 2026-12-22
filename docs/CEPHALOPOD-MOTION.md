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
