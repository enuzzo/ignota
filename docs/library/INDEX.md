# Study library: index

A referenced library on how real water, particles, terrain and small animals look and move, kept
to be studied and applied, one measured change at a time. Started 2026-12-11.

Each file has the same parts: sources (author, year, URL, how far each was checked), the key math
in plain notation, numeric tables usable in code, how it maps to our code today (file:line), cost
on integrated GPUs and phones, and a ranked "apply next" list.

Source marks differ slightly per file ([V] verified against the source, [S] search or abstract
only, [M] or "unverified" from memory). Anything marked unverified must be checked before a
number from it lands in code.

## Files

| File | Topic | Owner of the code it touches |
|---|---|---|
| [reef-masters.md](reef-masters.md) | Ten celebrated marine aquariums: layout, light, fish with numbers, corals, what we already have | aquarium tanks and species (reference) |
| [procedural-motion.md](procedural-motion.md) | Planted feet, travelling gusts and free swimmers in a seekable 20 second test | tools/motion-lab |
| [incidental-life.md](incidental-life.md) | Surface wear, attached grains, gusts and occasional visitors (proposal) | flora/materials.ts, creature/micro.ts, main.ts |
| [micro-motion.md](micro-motion.md) | SEM valve and low Reynolds number motion for live preparations | micro/sem.ts, micro/valve.ts |
| [jellyfish-swimming.md](jellyfish-swimming.md) | Bell pulsation, rowing vs jetting, vortex rings, tentacle drag | motion (Fable fauna session) |
| [soft-bodies.md](soft-bodies.md) | How polyps and tube worms withdraw, how chained bells beat, anatomy of the moon jelly, wings and organs of the sea angel | motion/den.ts, motion/organ.ts, motion/wings.ts, colonies.ts, medusae.ts, angels.ts |
| [marine-locomotion.md](marine-locomotion.md) | Body waves (anguilliform to thunniform), ribbon fins, flatworm margins, ctenophore comb rows, secondary motion | motion, plans.ts, frill.ts |
| [fish-behaviour.md](fish-behaviour.md) | Contact between bodies, night, cleaning, air breathing, territories, about-turns, the fountain | aquarium/nature (stream, manners, rites, bodies) |
| [fish-close-up.md](fish-close-up.md) | Eye, lips, gill cover, structural colour, scales and fins of a fish that fills the picture | aquarium/cast.ts, aquarium/pelt.ts |
| [terrestrial-gaits.md](terrestrial-gaits.md) | Hexapod gaits, Cruse's rules, IK, myriapods, caterpillars, snails, worms, antennae | motion, plans.ts (new legs.ts) |
| [underwater-look.md](underwater-look.md) | Image formation (Akkaynak and Treibitz), absorption by wavelength, strobes, backscatter, rays, caustics, the abyssal look | water.ts, stage.ts, pipeline.ts |
| [background-water.md](background-water.md) | The water behind the subject: gradient, haze, analytic scattering, why not froxels, slow motion | stage.ts, pipeline.ts |
| [suspended-particles.md](suspended-particles.md) | Marine snow: sizes, sinking, divergence-free drift, displacement by the animal, defocused discs | render/motes.ts (this library's session) |
| [small-terrain.md](small-terrain.md) | Pebbles that are not primitives, sand glints, ripples, macro moss, litter, wetness | ground.ts, soil.ts, moss.ts, land.ts, carpet.ts |
| [nature-photography.md](nature-photography.md) | How macro, jellyfish, insect and aquarium photographers place camera, light and focus, and print; what was wrong in ours | main.ts (camera), stage.ts, pipeline.ts |
| [sea-rock.md](sea-rock.md) | What sea rock looks like under a macro lens, what grows on which side of it, how each anchored animal holds on | render/reefShape.ts, render/reefRock.ts, creature/holdfast.ts, creature/grip.ts |
| [layout-seams.md](layout-seams.md) | The joints of a layout: rubble and small plants at every foot, litter in three ages, dead wood that branches, cover of a cliff and of a cave, an event that shows in pale water | aquarium/scapes (joints.ts, moment.ts, tanks) |
| [quality-study.md](quality-study.md) | Every family and tank looked at on 2026-12-26: faults ranked with seeds, causes and sizes, what is strong | all worlds (study, no code) |

## Highest-value findings (2026-12-11)

1. Motes on a pale backdrop could never darken the picture: the cover blend acted on a target
   cleared to black and was then added (suspended-particles.md 6.1). Fixed 2026-12-11.
2. Motes had three unrelated drift terms and a hole fixed at the world origin; replaced with one
   divergence-free stir, size-based sinking and a volume-preserving displacement around the
   animal (suspended-particles.md 6.2, 6.3). Applied 2026-12-11.
3. Bells travel sideways: heading is creature +X, not the bell axis, so tentacles drag across
   (jellyfish-swimming.md J1). Proposal sent to the motion owner.
4. Swimmer veils only breathe in place; a phase term makes them travelling ribbon-fin waves
   (marine-locomotion.md A1). Proposal sent.
5. Travel speed ignores stroke frequency and wavelength: slip and Strouhal are far below real
   swimmers, the animal reads as wagging on a treadmill (marine-locomotion.md A2).
6. No land animal moves; a CPU leg rig with Cruse-style step triggers gives all hexapod gaits
   from speed alone (terrestrial-gaits.md 1 and proposal 1).
7. Water never veils the subject: a two-coefficient veil (betaD for the signal, betaB for
   backscatter) before the depth of field, nearly free (underwater-look.md).
8. Dark water still lights the subject like a photo studio (soft box, warm floor bounce)
   (underwater-look.md, background-water.md).
9. carpet.ts reads `stoneSize > 1` as "desert", so large animals and the forest fringe get
   desert rock (small-terrain.md). Sent to the flora and ground owners.
10. Sand has no glints and its ripple sine is invisible (normal tilt about 0.005 rad)
    (small-terrain.md).

## How to use it

- Pick an item from an "apply next" list, check who owns the files (above), bench before and
  after (`npm run bench`), test `?webgl`, and add a dated line to `docs/DECISIONS.md`.
- When an item lands, mark it here with the date and the commit.
- When new evidence contradicts a number, fix the file and say so in its sources.
