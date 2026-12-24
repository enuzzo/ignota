# Seams: what holds a layout together where one thing meets another

Study note (2026-12-24) for the tanks of `src/aquarium/scapes/`. `docs/AQUASCAPING.md` already holds the rules
of composition (focal point, masses, stones, paths, colour). This note holds what was missing there: the joints
between stone, wood, sand and plants, the cover of rock under the sea, and how each of them follows water and light.

Marks: **[S]** read in a search summary or an abstract only, **[J]** our own judgement from looking at pictures.
No text, picture or code was taken from any source.

## 1. Sources

- [S] Hardscape for contests, Practical Fishkeeping: practicalfishkeeping.co.uk/features/a-guide-to-contest-aquascaping-hardscape-design ;
  "Get to grips with hardscape", same site ; 2hraquarist.com on iwagumi and on slopes ; buceplant.com, "5 guidelines for aquarium hardscaping" ;
  swelluk.com hardscape guide.
- [S] Igapo litter as habitat: Walker and others, streams of the Taruma-Mirim (INPA, SciELO) ; biotopeaquariumproject.com, igapo entry.
- [S] Breakdown of litter: Mehring et al. 2015, Functional Ecology (a blackwater stream, packs followed for 431 days) ; Boyero et al. 2015,
  Freshwater Science.
- [S] Cenotes: Wikipedia, "Cenote" ; Biogeosciences 16, 2285, 2019 (bell shaped speleothems of a flooded shaft in Yucatan).
- [S] Coralligenous cliffs: PMC11351126 (cover by group) ; the survey of Paramuricea forests of 2018 (cris.unibo.it).
- [S] Marine caves: MDPI JMSE 10, 5, 660 ; Scientific Reports, s41598-023-34706-7.
- [S] Flexible plants in a current: Luhar and Nepf 2011 (MIT DSpace) ; Zhang and Nepf (NSF PAR 10207817).

## 2. Numbers

| What | Number | Mark |
|---|---|---|
| Paramuricea clavata in a forest | 7.4 +- 3.0 colonies a square metre, 19 at most | S |
| Cover of a coralligenous cliff | about 23% crustose red algae, 12% Peyssonnelia, 17% green algae, the rest mostly sponges | S |
| Semi-dark zone of a marine cave | close to 100% covered: sponges, cup corals, bryozoans | S |
| Dark zone of the same caves | can be under 10%, the rock black with manganese and iron | S |
| Water of the Rio Negro | pH 3.7 to 5.5 | S |
| Leaching of a fallen leaf | a few days to a few weeks, then slow breakdown for months | S |
| Depth of a flooded forest edge in a biotope tank | about 0.5 m of water | S |

## 3. What a viewer sees, and what we do with it

1. **No joint is bare.** Contest layouts put small pieces of the same rock at the foot of the large ones, then gravel, then sand, so the size
   steps down instead of stopping. `kit.seam(reach)` measures how near a place of the floor is to the foot of anything solid;
   `rubble()` sows stones there, largest at the joint (`scapes/joints.ts`).
2. **The smallest plants grow in the joint too.** A rosette in the angle between stone and ground hides the seam and says how large the stone is.
   `sown()` with a short `seam` places them; `kit.lawn` lets the grass know where the stones came to stand.
3. **Dead leaves are three ages at once.** Dark crumbs below, brown whole leaves over them, a few of this season's ochre on top. They pile up against
   roots and thin out where the current keeps the sand clean (`kohaku.ts`, `drift` and `run`).
4. **Dead wood branches by halves.** Each side branch is about half as thick as what carries it, leaves it on alternate sides, and turns up at the tip
   towards the light it grew in. A bough without them reads as a plank (`spray()`). Roots come down from a flare, wander half sunk, and go under (`root()`).
5. **A roof is carried by its wall.** A ledge that rests on nothing reads as a prop. In the cenote one sheet of rock is wall, ceiling and lip (`izumi.ts`).
6. **Life in a cave follows the light.** Full cover on the lips by the door, half on the walls after them, bare black stone next to us: that gradient is the depth
   of the picture (`spelunca.ts`). Cup corals crowd under overhangs, where nothing settles on them.
7. **Fans are a population.** Old ones on the edge in the current, young ones below in their lee (`gorgonia.ts`).
8. **A river bed says which way the river runs.** Weed lies down along the current, runners go out over the sand with ever shorter plants,
   ripples lie across it, gravel and weed gather in the lee of a stone (`nagare.ts`).
9. **Light adds nothing to white.** [J] In pale water a slow event drawn as added light cannot be seen. The flesh has to take the colour instead:
   `Moment.flush` tints what the front passes, `Moment.day` sets how much of its light shows at noon.
10. **A path leads somewhere, and is seen to.** A way across the floor needs ground that climbs to the rear, low banks and no mound before it, or the eye sees only its
    mouth. It passes through the landmark and ends at the light (`urania.ts`).
11. **Where current meets stone, sand is thrown up and dug out.** A low drift against the rock, a shallow trough before it, then the open sand: the line between
    the two disappears (`rocks.ts`).
12. **A swimmer needs room between the subject and the glass.** [J] In conca a quarter of the front stood beyond z 1.6 and pressed its fish to the pane. Now it is 8%.

## 4. Cost

Everything here is built once, before the first frame. The distance field of `seam` is 241 by 101 cells and two sweeps. Pebbles and cushions join meshes that
the depth pass already draws. The event reads one value a vertex that was computed there before.

## 5. Next

- Detritus as a darkening of the sand itself, read from the same field: a texture lookup in the ground shader.
- Biofilm on submerged wood: a pale fur on the upper side, thickest on wood that is new to the water.
- Red algae whose shade follows depth and shadow on the rock itself instead of a tone for each stone.
