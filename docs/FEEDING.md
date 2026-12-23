# Feeding

2026-12-22. `feed(x?, z?)` in `src/aquarium/tank.ts` drops a pinch of flakes. [`feed.ts`](../src/aquarium/feed.ts) is the food: it knows nothing about who eats it. [`nature/appetite.ts`](../src/aquarium/nature/appetite.ts) is the hunger, [`nature/stream.ts`](../src/aquarium/nature/stream.ts) turns it into swimming.

## What living fish do

How each source was read is stated, because several papers sit behind a robot check that was not bypassed.

| Finding | Source | Read as |
|---|---|---|
| Groups of zebrafish eating flakes: a fish that finds one speeds up, turns sharply when it eats, and its neighbours go there. Flakes are noticed within about 15 body lengths, neighbours from about four times as far | [Harpaz and Schneidman 2020](https://elifesciences.org/articles/56196) | paper |
| Golden shiners join others that feed (local enhancement) | Ethology, 1997 | extract |
| Zebrafish approach prey well below their top speed. Suction lasts a few milliseconds and reaches about one mouth width | [PMC2607438](https://pmc.ncbi.nlm.nih.gov/articles/PMC2607438/), [PMC3675323](https://pmc.ncbi.nlm.nih.gov/articles/PMC3675323/) | extracts |
| Damselfish pick single prey, with strikes of about 380 ms over 2 to 6 cm, facing the current | [Frontiers in Marine Science 2024](https://doi.org/10.3389/fmars.2024.1330477) | paper |
| Hatchetfish take food at the surface and seldom more than a few inches down | aquarium handbooks (TFH, Seriously Fish) | extracts |
| Corydoras search the sand with their barbels and bury the snout | Practical Fishkeeping | extract |
| Carp sort food by spitting, sea bream eject and take back pellets | feeding studies | extracts |

No measurement of sinking flakes was found (salmon pellets settle at 5.6 to 13.9 cm/s). Here flakes sink at 1.3 to 2.8 cm/s and crumbs at 5.5 to 8, chosen by eye.

## What happens in the tank

1. The pinch falls, spreads on the film and drifts with the flow. One flake in four is soaked within two seconds, the others float for up to thirteen. About a fifth are heavy crumbs, on the bed in seconds: without them nothing reaches the catfish.
2. The nearest fish notice first. The distance at which food is noticed grows with time, up to 15 lengths. A fish that sees a neighbour feed follows after a delay of its own, so the news travels.
3. Each fish chooses a flake that is near, ahead and not already taken by two others. Large fish ignore that queue.
4. It swims there, slows for the last length, tilts, and lunges for 0.36 s. 14 in 100 strikes miss. 13 in 100 mouthfuls are spat out and can be eaten again.
5. It hangs back to swallow. After 13 to 25 seconds, or when full, it mills about and returns to its usual life.

| Who | Where it eats |
|---|---|
| surface (hatchetfish, killifish) | the film and just below it |
| open water, hovering | what floats or falls, but not the last 8 cm above the bed |
| clownfish, fire goby, gramma | the same, within 32 to 35 cm of home |
| bottom (cory, loaches, dwarf cichlid, yellow goby, ornate wrasse, threadfin snapper) | only what has settled, nose down. For it they go in among the stones, over gentle slopes with room for the body, and come out again slowly |
| grazers, mandarin | three in ten bother |

At most 140 flakes exist. A new pinch replaces the oldest leftovers, and settled flakes fade after 16 to 21 seconds. The simulated clock of the food stops when there is none, and a tank nobody feeds moves exactly as before.

Not done: the six large crossed fish of the reef, the shrimp and the snails ignore the food. Shrimp walk a fixed ring around their stone, so leftovers would need a second way of walking.

## Thalassa and Galene

The same food, eaten another way (`src/aquarium/ignota/supper.ts`). Nobody strikes. These are choices made by eye, not measurements.

1. The scent spreads at 0.8 seconds a decimetre, plus a pause of its own for each animal.
2. Whoever swims or drifts changes where it wants to be, never how it moves: the same stroke, the same turning rate, the same top speed. It leaves to the others the flake they are after, and gives them more room than usual.
3. What touches soft tissue sticks. The net is up to 520 points of the animal's own mesh: the crown of a colony, the arms of a crinoid, what hangs below a bell, never a shell or the top of a bell.
4. The flake rests where it was caught, then travels to the root of the very tentacle that holds it, in 1.6 to 7.3 seconds. The specimen says where that is: every vertex carries the root of its organ.
5. Tissue near a flake leans to it and closes round it, and the animal glows a little as it swallows. A colony cannot go to its food, so more of it bends: the crown closes over the catch, an anemone also draws in its tentacles by half, and both open again.

Thalassa does all this in slow motion (owner, 2026-12-23: calmer, softer, floating). Its animals live on a clock of their own, at 0.6 of real time by day and 0.38 at night, while flakes and lamp keep real time. Leaning, closing and holding follow a spring that never overshoots, so they start and end slowly; the far tentacles of an anemone follow the near ones; the arms of a crinoid beat one behind the other, tip behind root. To still meet the food, they set out for it in half the time. The two sea slugs (`way: 'slug'`) glide over sand and stone, catch only with the front, and now and then swim. Galene keeps the first version.

Food has a light of its own there, faint by day and clearer when the lamp goes down. With no food in the water nothing of this runs.

## Reuse

`feeder(seed, floor, flow, { land, bite })` returns `{ mesh, flakes, pinch, take, spit, update }`. Add `mesh` to the scene, call `update(dt)` before the animals move, and let them read `flakes` and `take()` one. `land(x, z)` and `bite(x, y, z)` are where the sound hangs.

## Checks

`node tools/aquarium-feeding.mjs` simulates four tanks at their default and full population: two pinches, 78 seconds. It fails on contacts, on fish outside the water and on food nobody eats. In that run half of the fish that respond do so within 1.8 to 3.7 seconds, and the last bite falls 16 to 35 seconds after the pinch. `CONTROL=1` runs the same minute without food: against it the median speed of the whole tank changes by -3 to +25 per cent. The excitement is in where the fish go, not in hurry.
`node tools/aquarium-stock.mjs` also feeds a full tank in the browser, `npm run bench -- --feed` measures it, and `tools/aquarium-film.mjs --feed 1` films it.
