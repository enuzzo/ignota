# Tanks round: choose, stock, feed, listen

Owner's words, 2026-12-22, after trying the live tanks and showing them to other people:

- Choosing fish is poor: the picker must show the actual fish.
- The tanks have too few species. The freshwater ones show two or three: they must be rich in life and diversity.
- People expect sound, for example gentle aquarium water.
- Everybody wants to feed the fish: a feed button, and the fish visibly going to eat.
- A button that empties the whole tank, to stock it again to one's own taste.
- So the interface for managing fish must be minimal, simple, pleasant and very visual.

The same message says the last SCEGLI pages are "tutto molto bello" and names no exception. What the owner
leaves out counts as approved, so the second round of the creatures and the two new tanks stay as they are.
The explainer page (`CREATURES-ROUND.md`) comes after this round.

## What was found

`species.ts` holds 18 freshwater and 12 marine species, but a tank stocks its base tetra plus three of them
(the reef six). The picker is a text `<select>`: it gives the default mix or one single species, never a mix of
one's own. One slider sets the total. Picking a species reloads the page. Quality sits in the fish panel.

## Shared contract

`src/aquarium/population.ts` is the only definition of who is in a tank: `Population` is species id to count,
carried by `pop=danio:24,oto:6` in the link and saved with the tank. `pop=` is a tank emptied on purpose. Without
`pop`, `fish` and `species` keep their old meaning, so old links open as before. The base tetras (`cardinal`,
`rummy`, `ember`) are species like the others here.

- The school exposes `stock(population)`: live, no page reload, no visible hitch. New fish enter from above and
  join their group, removed ones leave without popping. Emptying ends with only plants, stone and water.
- The school exposes `feed(x?, z?)`: a pinch of food at the surface, at a point or where the tank decides.
- Every species has a portrait, `public/aquarium/portraits/<id>.webp`: the fish alone in profile, head to the
  right, transparent background, rendered by this engine from the same body that swims, 640 px wide.
- `sound.ts` exposes `listen(on)`, `plop()` for food at the surface and `nibble()` for a bite.

## Tracks and file ownership

| Track | Session | Owns |
|---|---|---|
| Interface: picker, empty, feed and sound buttons | `ignota-nav` | `controls.ts`, `controls.css`, `catalog.ts`, wiring in `tank.ts` |
| Species, communities, portraits | `ignota-fish-look` | `species.ts`, `specimens/`, `cast.ts`, `pelt.ts`, `plates.ts`, portraits |
| Live stocking and feeding | `ignota-fish-motion` | `nature/stream.ts`, `nature/manners.ts`, `gaits.ts`, `school.ts`, `population.ts`, new `feed.ts` |
| Sound | `ignota-loading` | new `sound.ts` |
| Camera of the tanks | `ignota-tank-light` | `view.ts`, `orbit.ts`, the tank's use of `render/lens.ts` |
| Feeding in the Ignota tanks | `ignota-tank-light` | `ignota/`, after the feeding track has pushed |

A change needed in somebody else's file is asked by message, or made as the smallest possible edit and announced.

## The camera, owner's words of 2026-12-22

Zooming with the wheel and stopping part of the way, the field is so shallow that almost nothing is in focus. Fish
in the background blur as at f/1.4 though they are a few centimetres apart. Wanted: a true macro when close, other
focal lengths on the way in a progressive and credible manner, and a depth of field set as a photographer would,
who chooses what to have in focus. A school seen from some distance needs its context. The macro is already
"molto bello e credibile" and can still improve.

What the code does today: blur is `2 + close * 180 + ...` in `view.ts` and `orbit.ts`, a function of zoom only. With
a cardinal of 0.36 units one unit is about 10 cm. Counting as sharp what blurs by less than one pixel radius in a
frame 800 px high, the sharp depth is 19 units for the whole tank, 2.6 as soon as the frame is 50 cm high, 0.7 at
30 cm, 0.4 at 20 cm, 0.2 at 13 cm. That is near a real full-frame f/8 held fixed: nobody stops down for a group.

## Rules

60 fps stays, on both backends, with the richest community on screen: bench before and after. No new dependency.
No text that explains the interface. Touch and mouse are equals. Small commits to main after each verified step.
One GPU job at a time, through `/tmp/ignota-bench.lock`. The owner judges on SCEGLI pages with pictures or video.

## Next: a collection of tanks

Owner, 2026-12-22: once the round above is done, look for other freshwater aquariums in the manner of Takashi Amano,
understand their rules of composition and recreate them. About ten freshwater tanks, four or five marine ones, and as
many Ignota tanks as we like, now that the invented species can live there. Today there are three, one and five.

State, 2026-12-23: the first eleven chosen tanks went live, eight freshwater and three marine.
Of the Ignota sketches the owner kept ten (Leuke, Antheia, Amalthea, Urania, Arachne, Euterpe, Hestia, Hyale, Themis, Gorgo) and
approved the first three as built. Six reefs follow masters the owner marked: Nemus, Conca, Copia, Turres, Aurea, Tapete
([reef-masters.md](library/reef-masters.md)). All sixteen are live since version `20261223-1653 b300a2e`: eleven freshwater
tanks, ten marine and fifteen Ignota. `ready` in `scapes/list.ts` says which are open to visitors.
How a tank is made: [AQUARIUM.md](AQUARIUM.md), "The collection".

Order: the round above, then this one, then the explainer page.

1. **Rules before tanks.** Study aquascaping from its sources and from many photographs, and write
   `docs/AQUASCAPING.md` with the links: where the focal point sits, concave, convex and triangular profiles, stone
   groups and their hierarchy, grain and direction of stone and wood, open sand and paths, planting in layers, leaf
   size and depth, empty space, how the choice of fish completes the picture. Each rule is one we can check on ours.
2. **Our own compositions.** The rules and the spirit are studied. No single published layout is copied stone by
   stone, and photographs found on the way never enter the repo.
3. **Different at thumbnail size.** Every tank has its own silhouette, light, material and mood, and its own community
   of fish. Two that read alike from afar become one.
4. **Marine tanks** follow real places in the sea in the same way: not four versions of one coral mound.
5. **Ignota tanks** need not be twins of natural ones. They start from the approved animals and from
   [who anchors and who floats](CREATURES-ROUND.md), with a composition as strict as the natural ones.
6. **Sketch, choose, build.** Quick views of more tanks than needed go on a SCEGLI page. Only the chosen ones are finished.
7. One tank loads at a time: 60 fps for each, and the first load must not grow with the number of tanks.
