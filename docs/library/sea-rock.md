# Sea rock, and who holds on to it

Study note, 2026-12-24. Scope: what a rock of the shallow sea looks like in a macro photograph, how animals that
live anchored are attached to it, and how the place is lit and blurred in such a picture. Companions:
`underwater-look.md` (light in water), `nature-photography.md` (where the lens stands), `reef-masters.md` (tanks).

Marks: [V] opened and looked at for this note; [S] read from a search result or abstract only; [M] from memory.
No picture was copied or stored: what follows is what was seen in them.

## 1. Photographs looked at

| Picture | What it shows that we use |
|---|---|
| "Eunicella singularis in France", Shahar Chaikin, Wikimedia Commons (iNaturalist 388004743) [V] | A white sea fan grows out sideways from a dark overhanging wall on the right. The left half is clear blue water. The rock is rust red sponge, olive brown turf and pale crusts, soft with distance. The foot is one dark point in the turf |
| "Anemona joya (Corynactis viridis), Arrabida", Diego Delso, Wikimedia Commons [V] | Rock is hardly ever bare: purple pink coralline plates with pale lobed margins, yellow white sponge crusts, red weed, black holes between. Foreground and background both melt |
| Category "Cerianthus membranacea", Wikimedia Commons [V] | Tube anemones stand in pale coarse sediment with pebbles and shell grit; the mouth of the tube is barely above the sand |
| Category "Actinia equina", Wikimedia Commons [V] | Domes on golden brown rock with encrusting patches; the pedal disc shows as a thin rim that follows the stone |
| Category "Lithophyllum", Wikimedia Commons [V] | A knobbly pink crust with a pale growing edge covers half a stone; the other half is bare and olive |
| Categories "Metridium senile" and "Corynactis", Wikimedia Commons [V] | Plumose anemones on dark rock against darker water; jewel anemones side by side under overhangs |

## 2. What grows where

| Source | What it says | Mark |
|---|---|---|
| Thesis on subtidal reefs of the San Juan Islands, University of Washington, https://digital.lib.washington.edu/researchworks/bitstreams/01b37218-9510-4ab8-a9a5-d37c1b5722aa/download | Coralline crusts and leafy red weed cover more of the horizontal rock, animals more of the vertical | [S] |
| Elahi, R., 2012, subtidal rock walls, https://digital.lib.washington.edu/researchworks/bitstreams/f8080c58-5653-4d41-9a6b-c1d3dde68ebe/download | Walls are held by sessile animals: sponges, sea squirts, bryozoans, cup corals | [S] |
| MarLIN habitat 358, https://www.marlin.ac.uk/habitats/detail/358/sponges_bryozoans_and_ascidians_on_deeply_overhanging_lower_shore_bedrock_or_caves | Overhangs and caves: sponges, bryozoans, sea squirts, hardly any weed | [S] |
| MarLIN habitat 373, https://www.marlin.ac.uk/habitats/detail/373 and JNCC biotope 00000230, https://mhc.jncc.gov.uk/biotopes/jnccmncr00000230 | Animal turf on tide-swept rock | [S] |

So: turf likes what looks up, crust and sponge the shade, sediment the hollows of what looks up and never a wall.

## 3. How the picture is taken

Divers shoot anchored animals from low, a little upward or level, so that open water and not the bottom stands behind
them, with the aperture open enough to melt the rest [S] (https://scubadiverlife.com/shooting-black-blue-background-macro-images/,
https://ikelite.com/blogs/cheat-sheets/anemones-underwater-camera-settings-and-technique, https://dan.org/?p=34988).
For us: a rock that falls away behind the animal, not a floor that rises to the top of the frame.

## 4. How animals hold on [M]

| Animal | Holds by | In our code |
|---|---|---|
| Sea anemone | pedal disc, a muscular sole that follows the stone | the crust of `colony()` (plans/reef.ts) |
| Tube anemone, sea pen | tube or bulb sunk in sediment, which stands in a low collar round it | `drape` in creature/holdfast.ts |
| Sea fan, soft coral | a sheet that spreads over the stone in round lobes | creature/grip.ts |
| Whip coral | a small sheet with short runners | creature/grip.ts |
| Hydroid (plume) | stolons that creep over the rock | creature/grip.ts |
| Sea urchin | tube feet with suckers, in five double rows, and the lower spines | creature/grip.ts |
| Shingle urchin | skirt of flat spines pressed on wave-swept rock | `lift` 0.02 |
| Sand dollar (Dendraster) | stands on edge, a third to a half of the disc in the sand | `sit: 'disc'` |
| Heart urchin | ploughs half sunk in sand | `sit: 'heart'` |
| Upside-down jelly | lies on its bell, used as a sucker, on sheltered sand | `sit: 'bell'` |

## 5. How it maps to our code

- `render/reefShape.ts`: a skin of heights over a plane, on rings that grow wider away from the foot. Slabs that lean
  each its own way (two sizes), cracks where they meet, knobs, pores, terraces; loose stones on a bed; ripples on sand
  with a long back and a short face.
  Pure numbers, run in `render/reefWorker.ts`.
- What is finer than the mesh at that distance is left out (`shows`), or it draws teeth.
- The sky a point sees is baked from the rock itself (six directions, three distances) and from the animal over it (its
  plan in 12 by 12 flat clouds, the form factor of a small patch to a disc).
- `creature/plans/stonecover.ts`: the crusts, one function for the stone an animal came with and for the place round it.
  Coralline plates get round lobes away from that stone and stand a little proud of the rock, with a soft margin.
- `render/reefRock.ts`: the stone colours of `creature/tissue.ts`, quieter with distance from the foot.

## 6. Apply next

1. Red foliose weed and small hydroids as cards in the middle distance, out of focus.
2. Sediment that lifts when an animal is touched.
3. The same skin of heights as furniture for a tank with a single wall.
