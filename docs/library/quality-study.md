# Quality study: what to improve next

2026-12-26, on version `20261226-0047` (commit 780f93a). A study only: nothing in `src/` was changed. The owner's
choice page is `review/qualita/index.html` (gitignored), with today and after side by side. All fifty families, twelve random
seeds each, are in order on `review/qualita/famiglie.html`, the seeds with a fault in a red frame.

**What came of it, the same day.** Loose parts and hard forms (the random round) and the feet of colonies (1): done in the
round on joined and rounder forms. A place for land plants (3), the diagonal on the phone (4), a nearer field under the
microscope (5): done, see `docs/DECISIONS.md` of 2026-12-26. The water (2) and the drops (6): the owner chose on
the page the surface with its beams, and the clear small drops; both are in `src/` now. The slime moulds were redone in the same round; the crystals
(8) got their salt redone, their glass is as it was. The pictures of `famiglie.html` are from before all this.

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

## Random round: twelve seeds of each family

Asked by the owner on 2026-12-26: "verifica tutte le forme che capitano cercando vari random .. e poi valuta se sono
realistiche in natura". Twelve seeds of each of the 50 families, 600 in all, drawn by `draw()` in
`src/genome/collection.ts`, the function behind "Surprise me", and none of them among the seeds of the first round. Each one was
photographed whole, again 0.9 s later, and close up after a touch. The doubtful ones were photographed again from three
sides. Contact sheets: `review/qualita/fogli/` (gitignored).

How to read the tables: families run from the least to the most believable inside each world. "Breaks the belief" lists only
what was seen on a picture, with the seeds that show it. **F** is a part that hangs in nothing or ends in a cut, **A** is a
straight edge, a facet or a trapezoid, **C** is identical copies, **P** is a proportion or a joint that could not work.

### Sea (19 families, 228 seeds)

| # | Family | Close to, in nature | Verdict | Breaks the belief |
|---|---|---|---|---|
| 1 | knot | salp chain, hagfish, sea snake, ribbon worm, fireworm, brittle star | Half and half: hagfish, snake and fireworm could live, the salp chain is a stack of plastic cups | **A C** salps: every animal is the same truncated cone with a flat open mouth, 8743096 is a fan of trapezoids, 5624138 and 3142234 are the same barrel about twenty times. **P** 5110759: smooth red sticks come straight out of a plated body, with no joint |
| 2 | siphon | Physophora, Velella, Porpita, Apolemia, Marrus | The colonies are right, the parts are made of glassware | **C A** swimming bells are one wine glass repeated in two flat rows on a rod: 8444261, 496228, 4587655, 936150, 2528424, 4088421. **A** the sail is a flat pane with ruled straight lines, set on the disc without a root: 2931309, 543632. The spiral 7006204 and the button 2511472 are good |
| 3 | frond | Chondrocladia (harp), whip coral, sea pen, soft coral | Soft corals, whips and pens are good, the harp is a comb | **A C** straight base, parallel straight rods at one distance, one ball on each: 5957694, 302030, 1609665. **A** 8635969: the side branches of the plume are ruled lines that cross like a grid |
| 4 | basket | Clathrina, Clavelina, Euplectella | Sea squirts are among the best things in the sea, the net is a wire model | **A** straight struts with a corner at every knot, where Clathrina has round tubes that melt together: 8662632, 9583071, 4946998. **A** 4574740: pointed torn sheets at the feet |
| 5 | tube | anemones: carpet, dahlia, flytrap, jewel | Heads are strong, folds and feet are not | **F** 1866254: adrift in open water with a black sheared stump instead of a foot. **A** discs folded into flat triangles: 1724734, 3501080, 924807. **A F** broken flakes around the foot, seen after a touch: 924807, 1724734, 4752750 |
| 6 | bell | Aequorea, box jelly, moon jelly, Periphylla, Narcomedusae | Moon, nettle and box could live, the two with arms on the bell are toys | **F** arms are open pipes that end in a cut, angular collar on the glass: 1545312, 3245812, 2203997. In 2203997 two of them end in a flat cut inside the bell. **F** the stomach is a coin that hangs alone in the bell, tied to nothing: 1545312, 3245812 |
| 7 | angel | Clione | The body is convincing, the wings are glued on | **F A** the wing starts from a straight cut edge with a sharp corner that lies on the skin; nothing swells or thickens at the root: 3451334, 4256096, 6851894, 8289300, the same in all twelve |
| 8 | serpulid | Protula, Spirobranchus, Filograna | Tubes and tree worms are good, the lace crown is a net | **A C** crown of straight rays crossed by perfect rings, equal all the way round: 9105888, 5489304, 7403849, 9204642, 772787, 3221367. **F** flat yellow rings scattered on the stone, joined to no worm: 4199856 |
| 9 | radiolarian | Saturnalis, Spumellaria, Acantharia | Real ones are this geometric: it holds | **F** 1215969: beads hang around the core and the thin needles begin in mid-air with a blunt end. **A** 2522988: a cube on the tip of each arm |
| 10 | umbra | vampire squid, Dumbo octopus, glass squid | Lives. One look in twelve is broken | **A** 2005358409: the web ends in one straight cut, a purple trapezoid. **F** the web leaves the head with a hard step seen after a touch, same seed |
| 11 | swimmer | Anomalocaris, giant isopod, Tomopteris, Beroe, Enypniastes | Lives. The armoured ones are excellent | **A** the comb jelly 7891128 has a mouth cut flat, with two sharp corners |
| 12 | crinoid | feather stars, stalked crinoids, blastoids | Lives | **A** cup like a cut stone with hard corners: 9409258, 3605885. **F** stalked ones drift upright with the stalk leaving the picture, on no ground: 7919271, 391741 |
| 13 | velifer | blanket octopus | Lives, though the face has no mouth and tiny eyes | **A** steps like torn paper where the veils overlap near the neck: 1346453, 4587623. The twelve have the same pose |
| 14 | trumpet | Haliclystus, Tubularia, Megalodicopia, tube sponges, horn corals | Lives | **P** 8252153: the orange gut stands loose in the hood |
| 15 | veiled | a squid with many fins, no close animal | Could live, by its own rules | **P** a beak like a bird's with no mouth. The twelve have the same pose and the same body |
| 16 | pisces | wrasse, surgeonfish, dragonet | Lives | **A** the tall ones have a forehead and a chin made of three straight lines: 2028712648, 2021292934 |
| 17 | curler | leafy sea dragon with the horns of a sea slug | Lives, very good skin | **C** only the colours change: same pose, crest and tail in all twelve |
| 18 | ammonite | Nautilus, Ancyloceras, Turrilites | Lives, among the best | Nothing found |
| 19 | urchin | pencil, flower, shingle and heart urchins | Lives, the best family of the sea | Nothing found |

What to rebuild first in the sea, by how often it is met and how much it hurts:

1. One joint for everything that leaves a body: a root that swells, blends its colour and closes. Today bell arms, angel wings,
   squid web and stomach coins all end in an open cut.
2. The swimming bells of the siphonophores and the salps: a round, soft mouth, and no two alike.
3. The harp, the net and the lace crown: bend the rods, round the knots, vary the distances.
4. The torn sheets at the feet, already number 1 of the first ranking.

### Land (17 families, 204 seeds)

| # | Family | Close to, in nature | Verdict | Breaks the belief |
|---|---|---|---|---|
| 1 | crystal | halite, quartz, selenite, on a plant | Prisms, blades and feathers hold; the cubes are an object, not a being | **A C** one cube with the same square maze on every face, five or six times, threaded on a rod: 9045627, 5352006, 3296842. **A** ruled horizontal bands on blunt slabs: 2071087, 1769658 |
| 2 | plasmodium | Physarum, Stemonitis, Trichia | The film and the net are right, their ends are not | **F** veins stop in an open cut pipe, with the hole in sight: 7032972. **F** the stalks of the fruit bodies show their feet in front of the bark, not on it: 7032972, 6926136. **P** thick fingers that stop dead on a trunk: 6926136 |
| 3 | bracket | Trametes, Fomes, Stereum | Thick ones are very good, thin ones are torn paper | **A** corners and points where a shelf should be a round lobe: 3972672, 7563689, 8343904, 9681807, 2206383. **P** 3972672 has no thickness where it meets the trunk. The hoof-like ones 6440165 and 9564062 are excellent |
| 4 | walker | stick insect, leaf insect, harvestman | Bodies, joints and feet are excellent, the leaf on the back is a table | **A P** the leaf rests on a hard trapezoid stool, so it stays above the back like a table: 4658800, 1546653, 9570003. **P** 4830859: coloured discs stuck upright along the back, like stickers |
| 5 | succulent | Lithops, Haworthia, Fenestraria, Kalanchoe | Rosettes and stems with leaves live, the window plants are pipes | **A C** straight cylinders cut flat, with a lens dropped in: 3100463, 7751433, 2756599. **A** upright walls and a knife edge around the top: 9621224, 9121232, 2225248. **F** white teeth laid on the leaf, not grown from its edge: 8825172, 9323631 |
| 6 | orchid | Ophrys, Dracula, Bulbophyllum | Lives | **F** withered flower with crumbs of petal that hang beside it: 3272505. **A** 2187251: petals in one flat triangle |
| 7 | lantern | hellebore, Tacca | Lives | **A** bright triangular chips on the tips of the petals, seen close: 1068215, 1230470, 6259799. **C** round petals all alike |
| 8 | sundew | Drosera, round and forked leaves | Lives | **P** drops too many, too large and grey: 8243481, 7987655 (number 6 of the first ranking) |
| 9 | tuft | small daisies, Mycena, sea-fan flowers | Lives, by its own rules | Nothing hangs. Stems very thin for the heads: 8182744 |
| 10 | slug | leopard slug, snail, sea slugs | Lives, very good skin | **A** white splinters come through where the snail's neck enters the shell: 7143270 |
| 11 | seedhead | honesty, dandelion, scabious, poppy | Lives, among the best | Seeds that fly are right here |
| 12 | crozier | fern fiddlehead | Lives | Nothing found |
| 13 | maw | pitcher plants, Hydnora, stapelia | Lives | **C** the side mouths are the main one made smaller |
| 14 | ghost | Monotropa, Rafflesia, dodder | Lives | Nothing found |
| 15 | crawler | centipede, caterpillar, velvet worm | Lives, among the best | Nothing found |
| 16 | sporangia | Lycogala, coral fungi | Lives | Nothing found |
| 17 | lichen | Cladonia, Xanthoria, Usnea | Lives, the best of the land | Nothing found |

What to rebuild first on land:

1. The leaf of the walkers: grow it from the back with a midrib, as the leaf insect does, without the stool.
2. Ends of the slime moulds: a closed round tip on every vein, and feet that spread on the bark.
3. Shelves without corners: round lobes, and a thickness that grows towards the trunk.
4. Window plants: round the rim, taper the body, melt the lens into the skin.
5. The crystal cubes: grown into each other on a crust, each of its own size, instead of threaded.

### Microscope (14 families, 168 seeds)

The strongest world as a whole: straight edges belong here in phages, capsids and diatoms, and most subjects could be
mistaken for a plate in a book. The faults are few and precise, and only show close up.

| # | Family | Close to, in nature | Verdict | Breaks the belief |
|---|---|---|---|---|
| 1 | corona | Pediastrum, Trichodina, Actinosphaerium | The wheel and the sun live, the rosette falls apart | **F** the cells of the colony do not touch: each one hangs alone in the water, where Pediastrum is one plate of cells wall to wall. Worst in 2109296488, with one cell alone in the middle; also 2101204187, 2103503880, 2104399280. Eight of the twelve are rosettes |
| 2 | helix | Spirillum, spirochaetes | Lives from afar, breaks close up | **A** at every tight bend the inner wall folds through itself and bursts into a white fan of needles: 2121794442, 2127617558, 2124754169, 2129120381, 2125063167. The long thin ones have none |
| 3 | capsid | adenovirus, coated pits, influenza budding | Lives from afar, breaks close up | **A F** the membrane at the pit is made of three or four straight pieces with corners and ends in a square cut: 2127325254, 2127153685, 2129730161, 2129217008, 2120410376. **A** the grain of the cell stops at a ruled line that crosses the virus: 2122156084, 2120112692. The coil inside is a ring of polygons: 2122156084 |
| 4 | spindle | archaeal spindle viruses (Acidianus) | Lives | **C** the particles round the vesicle are one drawing turned: 2121296051, 2128345014. Some never reach the vesicle, which is right |
| 5 | stalk | Vorticella, Carchesium, Vaginicola | Lives | **F** 2136095415: the coiled stalk under the bell breaks into dashes, so the bell hangs alone. **A** flat rim and straight rungs on the lodges: 2136694825, 2136615700. Contracted colonies leave most of the frame empty: 2138869853, 2138623000 |
| 6 | lobe | Acanthamoeba, foraminifera, choanoflagellates | Lives | **A** the collar is a flat triangle of straight lines: 2106106627, 2102603079. **C** pairs of the same cell one over the other |
| 7 | horn | Stentor | Lives | Contracted ones are a small lump at the bottom of the frame: 2137420211, 2130558227, 2133809107 |
| 8 | phage | T4, lambda, T7 | Lives | Straight by nature. Nothing found |
| 9 | valve | centric and star diatoms, Bacillaria | Lives | Nothing found |
| 10 | flow | Amoeba proteus, Arcella | Lives | Nothing found |
| 11 | rod | E. coli, Bacillus | Lives | Nothing found |
| 12 | rotor | bdelloid rotifers, Brachionus, Stephanoceros | Lives | Nothing found |
| 13 | lance | Paramecium, Spirostomum, Lacrymaria | Lives | Nothing found |
| 14 | mitosis | dividing cells, early embryo | Lives, the best of all fifty | Nothing found |

What to rebuild first under the microscope:

1. The rosette: walls that meet, with small gaps only where four cells come together.
2. The bends of the spirilla: keep the radius of the tube smaller than the radius of the bend, or squeeze the inner wall.
3. The membrane at the pits: one smooth curve, and the grain of the cell clipped by that same curve.

### Tanks (36, a quick look)

Only a quick look, as agreed: each tank once whole at pixel ratio 2 and once from near after a tap, 24 doubtful corners
enlarged and 15 of them photographed again from three sides. Not looked at: every corner of every tank, long movement, the
animals one by one.

All 36 hold as a picture, and the fish are excellent from near. In the 21 tanks of real species (fresh water and sea) four
have a fault; the 15 Ignota ones have most of the others.

| Tank | Part | What is seen |
|---|---|---|
| Corallium (`scape=reef`) | the stony corals, from near | **A** the worst case of all the tanks: fingers and plates are hard blocks with flat faces and cut tips, the stones behind have ruled ridges, the red fan is made of straight bars. From the room it is fine. These are the corals of `src/aquarium/coral.ts`; those of `scapes/madrepore.ts` in the other reefs are round and can take their place |
| Themis, Leuke, Galene | mushroom caps | **A** from the room each cap has about six flat sides and a straight rim, like a folded lampshade. From near the same caps are round |
| Amalthea | curled ferns | **A** from the room every curl is an octagon. From near it is a true spiral |
| Antheia | blue plants and green tables that hang | **F** the thick foot ends in a flat disc in the water, in front of the pillar and under the vault, without touching the stone; two blue ones and at least one green table |
| Arachne | loose cords | **F** the free ends of the short cords start in the water in front of the stone, and short bits hang between two cords |
| Izumi | roots under the vault | **F** some start with a blunt cut in front of the wall |
| Kohaku | branch at the surface, on the right | **A** it ends in one straight vertical cut |
| Conca | the giant clam | **A** the mantle meets the shell along a ruled line |
| 12 of the 15 Ignota tanks (all but Vespera, Selene and Nemea) | white flakes in the water | **C** a few star shapes, all alike and very white: read as snow, not as spores |

The caps and the curls are one cause and one small repair, the best value of this list: `carpet()` in
`src/aquarium/scapes/carpet.ts` (called by `sward.ts`) draws one single mesh with the plainest form for the whole tank while the zoom is under 1.45
(tier high), whatever the size of the plant on the screen. The steps by size (`NEAR`, `MACRO`) only work beyond that zoom. A cap 100
pixels wide is drawn as if it were 10. Give the large plants a rounder far form, or let the size decide from the room too. Measure it
with `npm run bench`: this mesh is there to save vertices.

### All fifty families, from the least to the most believable

The order in which to rebuild. It joins the three tables above, weighing how many of the twelve seeds are touched and how much the
fault hurts on the first look. It is one pair of eyes: neighbours could swap places.

- **Rebuild a part**: 1 knot, 2 crystal, 3 siphon, 4 frond, 5 basket, 6 plasmodium, 7 corona, 8 tube, 9 bell, 10 bracket, 11
  walker, 12 angel, 13 succulent, 14 serpulid, 15 radiolarian, 16 helix, 17 capsid.
- **Correct one detail**: 18 umbra, 19 orchid, 20 swimmer, 21 crinoid, 22 velifer, 23 lantern, 24 trumpet, 25 sundew, 26
  veiled, 27 spindle, 28 stalk, 29 pisces, 30 lobe, 31 tuft, 32 slug, 33 curler, 34 horn.
- **Leave alone**: 35 seedhead, 36 crozier, 37 maw, 38 ghost, 39 ammonite, 40 phage, 41 valve, 42 crawler, 43 flow, 44 rod,
  45 sporangia, 46 rotor, 47 lichen, 48 lance, 49 urchin, 50 mitosis.

Maw, in the last group, has one weak point (its side mouths are copies). What all three worlds share:

1. **Ends and joints.** Most of the floating parts are attached in the code and still look detached, because the root is a cut
   edge with no swelling and no change of colour. A measure of distance will not find them: look for open rims at the joints.
2. **Rods and rings.** Straight bars at equal distances, crossed by perfect circles: harp, net, lace crown, sail, lodge, collar.
3. **One mould.** Salps, swimming bells, crystal cubes, petals, particles round a vesicle: vary size, turn and age of each copy.

## Ranking

This is the first round, made before the random one. Two things now stand above it, because the owner called them the most
important and the random round found them in 30 of the 50 families: **parts that look detached** and **forms too hard and all
alike**. They are cards 1 and 2 of the page, already being repaired by the session that asked for this study, so they carry
no button. Numbers 1 to 6 below are cards 3 to 8. Numbers 7 and 8 left the page: their faults are examples in cards 1 and 2.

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

The 36 tanks as pictures, on the computer and on the phone (their few faults are in the random round). Medusae, sea angels, umbra, veiled and velifer, urchins, curlers.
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

- The random round: one look at rest, one 0.9 s later, one from near after a touch. Movement longer than that was not seen.
- The tanks: a quick look, see above.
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
