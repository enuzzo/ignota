# A fish under a macro lens: eye, lips, gill cover, scales, fins

2026-12-24. Study for the fish of the live tanks (`src/aquarium/cast.ts` and `pelt.ts`). Written in our own words from
the sources below. "Estimate" marks a number of ours that no source here gives. How a fish swims is in
`marine-locomotion.md`; this note is about what is seen when the animal fills the picture.

## Sources

| # | Reference | Read |
|---|---|---|
| C1 | Gur et al. 2015, guanine stacks in the stripe of the neon tetra (Angew. Chem.), https://weizmann.ac.il/molgen/gur/sites/molgen.gur/files/2024-10/Gur%20et%20al%202015B.pdf | paper |
| C2 | Neon tetra stripe as a Bragg reflector, https://arxiv.org/abs/2406.07819 | abstract and summary |
| C3 | Gur et al. 2018, layers of the zebrafish iris, https://pmc.ncbi.nlm.nih.gov/articles/PMC6097150/ | paper |
| C4 | Aphakic gap and forward field of a triplefin blenny, https://pmc.ncbi.nlm.nih.gov/articles/PMC5732991/ | paper |
| C5 | Timing of spontaneous saccades in larval zebrafish, https://doi.org/10.1038/s41467-021-24336-w | search summary |
| C6 | Yoked saccades in larval zebrafish, https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5050213/ | search summary |
| C7 | Counter-rotation of the eyes of tilted goldfish, https://doi.org/10.1007/BF00609573 | abstract |
| C8 | Hughes and Shelton, pressures in the mouth and gill chambers of three freshwater teleosts, J. Exp. Biol. | abstract |
| C9 | Denton and Nicol 1965, 1966, platelets in the scales of silvery fish, J. Mar. Biol. Ass. UK | abstracts |

## What is true, and what we do with it

**Eye.** The iris is a mirror: ordered crystals lie parallel to its surface (about 25 nm thick, 140 nm apart, a peak near
450 nm) over a disordered layer and a black one (C3). In many teleosts the pupil is longer than the lens in front, and light
enters through that gap (C4). Eyes hold a point, then jump; larval zebrafish jump 12 degrees in the median (C5), both eyes
together (C6). When the body pitches the eyes turn back, but not all the way (C7).
In `pelt.ts`: `pulsed.xy` is a held gaze with a jump every 2 to 3 seconds (estimate), up to 12 degrees off
the axis, the same way for both eyes. The disc also turns back by 0.6 of the pitch (estimate). The pupil is a tenth longer in front. The iris
is lit as a shallow funnel, so its far side is the bright one. The cornea is a strong dome whatever the mesh, and mirrors the two
tubes of the lamp (`tubes`).

**Lips.** The plate's outline ends in the cleft between the lips, so a loft of it ended in a thorn. `cast.ts` starts the flesh
where the outline has a third of the height it has a little further back, and closes it with a parabola. `mouth()` is the line
of the cleft: below it the jaw drops with the breath. Between the lips one sees the dark inside.

**Gill cover.** Breathing is a cycle of mouth and gill pumps slightly out of step (C8). `breath.ts` gives both to the mesh and
to the skin: the gill cover follows the mouth by 0.7 radians, a ninth of the cycle (our estimate: C8 gives no figure). The free edge is on the plate as `cover`, read by eye for 65 plates: u = aft + tilt h - bow h h, in body lengths.
Behind it a soft slit widens and darkens as the cover lifts. Eight plates show no edge and get no slit.

**Structural colour.** The blue of a neon tetra is a stack of crystals 22 nm thick in cytoplasm: 155 nm apart by day, 125 nm by
night (C1). First order: 2 (1.83 x 22 + 1.33 x 155) = 493 nm, and it falls with the angle, so green goes to blue and blue to
violet. `shorter` in `pelt.ts` turns the hue that way, scale by scale, and leaves the side view as it was approved.

**Scales.** Each lies in its pocket at an angle of its own. The relief of the plate gives those angles; the clownfish, whose
plate is smooth, gets a lattice (50 along the flank, estimate) and fades below about three pixels: the free
edge a little paler, the start of the next scale in its shade. No gloss: the mucus of a clownfish hides it.

**Fins and thin flesh.** Light that crosses a fin has met the pigment twice: deeper and warmer (`crossed`). The membrane between
rays lets a fifth more of the tank through. An open pectoral shades the flank, and fins are darker at the root.

## Not used

- Platelets that stay upright on a sloping flank (C9). It is how silver fish vanish, but it would change approved brightness.
- The night colour of the tetras (C1): the tanks have no slow dusk to show it.
- Breaths per minute for small tropical fish: no figure found. The 0.86 Hz in the code is an estimate.

## Apply next

- The pigment of a snout seen from the front is stretched, because the plate is a side view. A small front plate would mend it.
