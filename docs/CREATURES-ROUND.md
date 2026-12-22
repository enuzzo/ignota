# Creatures round, then the explainer page

Owner's brief, 2026-12-22, with full creative freedom ("carta bianca totale su tutto"). First every Ignota
specimen gets the treatment the aquarium fish got. When that is approved, a page explains how Vita Ignota
is made.

## What was seen on 2026-12-22

Two specimens of each of the 33 families were photographed (`review/creature-prima/`, local, not in git).

- **Variety.** Most sea animals are one recipe: a body covered in fingers, bulbs and beads (`coat.ts`).
  Ammonita, Natantia, Echinus, Nodus, Serpula and Frondes read as the same animal in other poses.
  Two siblings of one family are often the same animal recoloured (Angelus, Caudata, Serpula).
- **Land.** Four families only, and two siblings are the same picture (Luciflora, Plumosa, Unciniloba).
  No land animal exists: `LAND_FORMS` [0.2, 0.5) is still reserved for them.
- **Movement.** The owner finds wings, fins and waves too fast and not harmonious. Cephalopods feel
  static and not magical, and Umbra is dark and leaves the top of the frame.
- **Microscope.** The owner finds it static, boring and fake, above all the forms with cells inside:
  Corona, Lancea and Lobata share one filling, a central oval and loose dots. Two Silica are the same disc.
- **Matter.** Skin reads as moulded plastic or clay: even colour, beads of equal size, hard joints.

## Tracks

| Track | Goal | Owns |
| --- | --- | --- |
| `sea-form` | Sea animals that differ in architecture, not in coat, with believable living matter | `src/creature/` except the files below, `src/render/{water,motes}.ts` |
| `sea-motion` | Slow, harmonious swimming; cephalopods and veiled animals that feel magical | `src/motion/`, `src/creature/{umbra,frill,curlerFins,pisces}.ts`, and the builders of Umbra, Velata, Velifera, Caudata, Angelus |
| `land` | Many more land families, true siblings, the first land animals | `src/flora/`, the Sporifera builder, new land builders, `src/render/{land,landStage,ground,terrain,soil,moss,understory}.ts`, `landNotes.ts` |
| `micro` | Living microscopy: cells that work, move and divide | `src/micro/`, `microNotes.ts` |

`src/creature/plans.ts` is shared by three tracks. The first commit of `sea-form` splits it, by pure moves,
into one file per group of families, and is pushed before anything else. The others touch their builders
only after it. `src/genome/`, `src/main.ts` and the shared `src/render/` files are common ground:
small commits, rebase first, tell the other tracks when a shared behaviour changes.

## Rules

1. The rules of [AQUARIUM-ROUND-2](AQUARIUM-ROUND-2.md#rules-for-every-track) hold: own worktree, small
   commits, rebase, `git push origin HEAD:main`, never force, live `version.txt`, one bench at a time.
2. A seed keeps its genes and its family forever. Its look may improve. New variety comes from appended
   gene fields, from fields not read yet, or from splitting a reserved slice, never from reordering.
3. Judge siblings: photograph at least eight seeds of a family side by side. If two could be swapped
   unnoticed, the family is not finished. Judge movement on film strips and in real time, not on stills.
4. Start from real biology and cite it in the notes. Impossible animals, possible mechanisms.
5. 60 fps on both renderers. The aquarium fish approved at `b0c408b` do not change.
6. One SCEGLI page per track, before and after with the slider, clips where the subject is movement.

## Owner's choices on the sea forms, 2026-12-22

Approved as they are: Ammonita, Siphonophora, Radiolaria, Echinus, Frondes (the last two by silence, as the owner asked).

| Family | Choice | Work | Track |
| --- | --- | --- | --- |
| Natantia | good, but some forms are odd, "the third, the green one" first | rebuild the weak forms | `sea-form` |
| Nodus | the knotted ones are very beautiful; seahorses feel forced in Ignota | retire the seahorse, those seeds grow another knotted animal | `sea-form` |
| Serpula, Corbis, Tuba | approved, but they cannot float | anchored colonies on a rock, ledge or bank, upright or hanging | `sea-form` |
| Actinia | "stupendous", anchored or floating left to us | anchored in groups; one form may let go and swim, as *Boloceroides* does | `sea-form`, `sea-motion` |
| Crinoidea | approved, but never anchored | free, carried by the current, arms rowing in turns as feather stars do | `sea-form` (body), `sea-motion` (movement) |
| Medusae | "stupendous", the movement matters most | bell kinematics from the published laws, as was done for fish | `sea-motion` |

All of this material also goes into the Ignota aquariums, mixed, "magic and crazy": track `tank-light`.
New tanks are added; the tanks and fish already approved stay as they are.

## Owner's choices on the sea motion, 2026-12-22

Approved: Umbra, Velata, Velifera, Angelus, Pisces, Medusae, Siphonophora. Caudata: only the decorated livery
stays (1000530, mottled, with antennae); the plain one (1000802) goes. Whether to retire the family is still open.

## Owner's choices on the land, 2026-12-22

All 17 families approved at `6bbb405`. Only the joint between snail and shell is still being corrected.
The mottled Caudata (1000530) is confirmed as the one to keep.

## Owner's choices on the microscope, 2026-12-22

Approved: Corona, Lancea, Bacilli, phages, viruses, spindle viruses, amoebae, bells, trumpets.

| Family | Choice | Work |
| --- | --- | --- |
| Diatoms | keep, but the movement is geometric and mechanical, the raft of the main example above all | natural gliding |
| Lobata | "stupendous" | slightly slower cilia and inner bodies |
| Spirilla | "crazy cool", a little too fast | slower |
| Mitosis | promising, a bit fake | photorealistic or not at all |
| Dividing tissue, gland | unsure; the gland has little appeal | gland retired; tissue stays only if the new mitosis carries it |
| Rotifers | very beautiful, too much computer graphics | more realistic, the trap crown too |
| Chains, globes | dull | retired for now |

Retired means never drawn again by chance or offered in the interface. An old link still opens its specimen.

## Afterwards: the explainer page

Do not start before the owner has approved the creatures. The model is the "engine" page of Inaudita
(`~/Documents/Mitnick/inaudita/web/engine.html`): it runs the project's real code live, chapter by chapter,
with the numbers the code really uses. Here:

- **One number, one animal.** A seed opens into genes, genes into a body, live, with a slider for each gene.
- **The biological rules.** Raup's shell coils, phyllotaxis, body plans, liveries as reaction and diffusion,
  each with its formula, its real animal and its Ignota.
- **How a fish swims.** The travelling wave on a wireframe body: spine, amplitude envelope, fins, wake.
  Drag the frequency and the wavelength and see the stroke change.
- **How a school decides.** Neighbours, distances and headings drawn over the living school.
- **Jets, veils and cilia.** Mantle pressure, metachronal waves, flagella.
- **Light and lens.** Scatter, water, focus, taken apart layer by layer.

It is a page of its own with its own words, so the rule against explanatory text on the instrument still
holds. Italian and English. It must be built from the shipped modules, never from a copy that can drift.
