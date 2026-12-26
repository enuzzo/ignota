# Quality study: what to improve next

2026-12-26, on version `20261226-0047` (commit 780f93a). A study only: nothing in `src/` was changed. The owner's
choice page is `review/qualita/index.html` (gitignored), with today and after side by side.

## What was looked at

Everything was judged by eye on pictures of the real engine (WebGPU, headless Chrome, Apple GPU), never from code alone.

| Set | Pictures |
|---|---|
| Sea families, whole, at 1440x900 | 120 |
| Land families, whole | 85 |
| Microscope families, whole | 62 |
| Close-ups of the doubtful ones | 36 |
| Tanks, all 36, computer | 36 |
| Tanks, all 36, phone 390x844 at pixel ratio 3 | 36 |
| Creatures on the phone, all four groups | 100 |
| Movement: 50 creatures, 6 frames each over 1.6 s, the last two after a touch | 300 |
| "Surprise me", a frame about every 0.1 s, twice from two starts | 54 |

No page of any set failed to open or wrote an error to the console. Framing was measured on 174 creatures on the
computer: 3 leave the window by less than 3% (sea angel 7013722, hat medusa 2146898, moon medusa 2535845).

## Ranking

Cost is for the frame, size is for the work. Only the costs in the table further down were measured, the others are
expectations from the code. "Prototype" means a working one exists as a patch (see the end).

### 1. Torn sheets at the foot of the colonies on rock

- Seeds: jewel anemone 1179517, sea squirt 1618329, tree worm 3134225.
- Fault: the skin that joins the animals of a colony to the stone breaks into blade-like shards, some taller than the
  animals. Counted on the geometry: 72 of 77 colonies have at least one torn sheet, 218 sheets of 376.
- Cause: `src/creature/plans/reef.ts`, `colony()`, the `if (o.crust)` part. The rim of the sheet is projected on the
  ground at a fixed distance, so where the stone steps down one point lands on the crest and the next at its foot.
- Fix in the prototype: the sheet creeps outwards from the foot in small steps and stops where the ground steps, falls
  or is not held; the margin dives into the stone. After it: 0 of 77 colonies, 0 of 376 sheets.
- Size: small. Cost: none that matters (12x36 instead of 9x30 vertices per sheet, built once).
- Left over: 3134225 keeps a few violet shards from another part. The foot of soft coral 1159571 (`grip.ts`) stands off
  its wall like torn paper: same family of fault, not in the prototype.

### 2. The water behind every swimmer is the same

- Seeds: any swimmer. Best pairs: 1807816, 4450661, 2020128477.
- Fault: one soft gradient with the same diagonal beams behind every swimmer. It has no above and no below.
- Cause: `src/render/stage.ts`, `column()`.
- Fix in the prototype: the surface seen from below (slow swells, bright window overhead) and a deeper blue under the
  animal. This is the open suggestion of `nature-photography.md` ("Bells seen from a little below, with the window of
  light above them"). Hues stay inside the ones already decided, no particles added.
- Size: medium (night and noon versions to tune, tall windows need finer swells). Cost: a few sines on the backdrop.

### 3. Land plants have no place

- Seeds: orchid 1199463, crozier 1079787, seed head 4041768, ghost plant 1209436.
- Fault: animals live among logs, stones and mushrooms; nearly all plants stand on the same empty lawn.
- Cause: `src/flora/terra/specimen.ts` calls `furnish()` (`setting.ts`) for animals only.
- Fix in the prototype: `furnish()` for plants too, with a way of one point so that the furniture stays clear.
- Size: medium: which place suits which plant, and mushrooms must not compete with a small subject (1079787).
- Cost: one more mesh, the one the animals already carry within budget.

### 4. On the phone, long swimmers are small

- Seeds: 1807816, 1917519, 2020128477, 3672767.
- Fault: a horizontal animal in a window twice as tall as wide leaves two thirds of it empty.
- Cause: `src/main.ts`, `measureFraming()`, fits the width; the pose is the same on every window.
- Fix in the prototype: on a portrait window long swimmers climb at 0.62 rad (`behaviour.ts`), and fill more of it.
- Size: small. Cost: none. 1807816 and 1917519 gain clearly, 2020128477 and 3672767 change pose but not size: the rule
  must look at how long the body is. Walkers and slugs on land (2206736, 2037195) are as small and cannot climb.
- Tried and rejected: centring on the outline. One long arm of a medusa (1249328) drags the bell out of the window.

### 5. Under the microscope some subjects are too small

- Seeds: 2104159937, 2135818301, 2130835040, 2104355359, 2138261076, 2131128173, 2120282252.
- Fault: the body covers a small part of the window, and the detail that is already there is not seen.
- Cause: `src/micro/scope.ts`, `field(reach)`, uses one minimum width (2.64) unless a family gives its `reach`.
- Fix: give `reach` to each form, or let the minimum follow the body. The "after" pictures are simply today's build
  with the lens at 0.6.
- Size: small. Cost: none. Some are cut at the top instead and need more room: 2130151063, 2121454784, 2100349208.

### 6. Drops look like grey metal

- Seeds: sundew 2416169, 2555791, 1089760; crozier 7482453; lichen 1039895.
- Cause: `src/flora/terra/living.ts`, the emissive of beads, too dark and too even inside.
- Fix in the prototype: light gathered on the side away from the lamp, dark rim, small highlight, tint of the leaf.
  Better but still a little grey, and the drops of 2555791 crowd into bunches.
- Size: small. Cost: none.

### 7. Slime moulds are the weakest land family

- Seeds: 1668194, 1837735, 2805116, 3722632, 4191363.
- Fault: a flat film like torn paint, a straight thread across the air, stalks that seem laid on the stone.
- Cause: `src/flora/terra/families/plasmodium.ts`: the front fans over a fixed angle, and beyond the last vein its reach
  falls to nothing, which draws the thread; the film has no thickness.
- Fix in the prototype: the front follows the veins, the film is a wet cushion with a rolled lip, each stalk stands on
  its own small skin. Rough: 4191363 breaks up on the right, a trace of the thread is left in 1837735.
- Size: medium. Cost: none that matters.

### 8. Crystals look like frosted plastic

- Seeds: 5757124, 2166844, 9566810.
- Cause: the clear mineral branch of `living.ts` shows a tint of its own instead of what is behind it.
- Two prototypes sampled the backdrop behind each face. They came out paler, still like plastic: not shown as "after".
  It needs real thickness, inner faces and refraction that differs from face to face.
- Size: large. Cost: to be measured, the only one here that may be felt on a phone.

## Smaller faults, not on the page

Bracket 1339085 has square corners. Lichen 1039895 is overexposed. Orchid 2186790 has a ripped stem. Lantern 1987330
has gaps between petals. The arms of radiolarian 1797843 are boxy. The seeds of Caudata are one animal in new colours.
Pisces are as smooth as vinyl beside the fish of the tanks. The pinnules of crinoid 1678167 look like cut paper. The
tubes of sponge 2595683 meet like cut pipes. Glass sponge 5677340 ends in a cut base on the sand. White dashes lie on
dark moss (2805116, 4191363, 1987330, 2007276). Some rocks stand like cut stumps (1329112, 1349058, 1558491).
Passing from one creature to the next is a clean cut after a wait of up to about 2.5 s: correct, but dry.

## The first seconds

`tools/loading.mjs`, cold shaders, 1280x800 class window. Other programs were using the GPU, so these are upper bounds.

| Case | First picture | Ready | Longest stop |
|---|---|---|---|
| Home, WebGPU | 52 ms | 1.8 s | 33 ms |
| Home, WebGL2 | 117 ms | 2.4 s | 567 ms |
| Home, WebGPU, phone window 390x844, line at 20 Mbit/s | 21 ms | 2.0 s | 217 ms |
| A shared link (1239355), WebGPU | 74 ms | 3.0 s | 283 ms |
| A shared link (1239355), WebGL2 | 80 ms | 5.8 s | 2150 ms |

The loader is one of the best things of the whole site: the drawing becomes the animal in the same place. The only weak
point is a shared link of a land plant on WebGL2, where the drawing stands still for two seconds. One run, to be
repeated on a quiet machine before anybody works on it.

## What is strong: leave it alone

All 36 tanks, on the computer and on the phone. Medusae, sea angels, umbra, veiled and velifer, urchins, curlers.
Slugs, walkers and crawlers in their places. Diatoms, rods, mitosis, rotifers and stalked bells. Movement: in the 50
strips I saw no part come off a body and no leg go through one.

## Frame cost of the prototypes

Median gap between uncapped frames, tier high, 1280x800 at pixel ratio 1.5, today against after, taken in turns.

| Prototype | WebGPU today | WebGPU after | WebGL2 today | WebGL2 after |
|---|---|---|---|---|
| Water (1807816) | 4.0 | 4.2 | 5.2 | 4.3 |
| Places (1199463) | 11.9 | 10.7 | 19.6 | 20.0 |
| Feet (1179517) | 7.3 | 7.8 | not usable | not usable |

Milliseconds. The feet on WebGL2 gave a median under 1 ms on both sides (frames in bursts), so they are left out. All
three prototypes draw the same picture on both backends, with no console errors.

Other programs were using the GPU during these runs and the slowest frames were noisy on both sides, so this only says
that no prototype is clearly heavier. `npm run bench` on a quiet machine is still due for each one that is chosen.

## What could not be judged

- A real iPhone or iPad: the phone was a 390x844 window at pixel ratio 3 on a Mac GPU. Heat, Safari and its real
  resolution are unknown.
- Colours on the owner's screens.
- Movement longer than 1.6 s, and slow events of the tanks.
- The first seconds on a real phone: the phone case above ran on this Mac.

## The prototypes

They live in a patch, not in this branch: `quality-prototypes.patch` in the notes folder shared with the session that
asked for this study. It applies on 780f93a. Water, places, pose and glass sit behind `?p=water,place,pose,glass`; feet,
drops and slime moulds are always on. They are sketches: write them again properly, then run `tools/builds.mjs`,
`tools/joined.mjs`, `tools/standing.mjs` and `npm run bench`.
