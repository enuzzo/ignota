# Natural history of the planted tanks

The [field index](../src/aquarium/plates.ts) contains 56 photographic stations, including 30 new fish portraits. Images come from the renderer. Selecting one aims the camera at a coordinate or follows a live animal. The freshwater shrimp and snail are modelled from live photographs. See the [photographic references and modelling notes](AQUARIUM-GRAZERS.md). A label is an identification of the reference form. The geometry is a procedural study. The aquaria are visual compositions, with no claim about compatibility, water chemistry or stocking density.

## Composition and light

- **Iwagumi.** Use a leaning principal stone, a subordinate group and smaller buried pieces. [Aqua Design Amano's account of Iwagumi](https://www.adana.co.jp/en/aquajournal/suikeiwords01/) names the Oyaishi, Fukuishi and Soeishi and describes a current implied by a stone's inclination. The principal mass in our scene is left of centre. Short runners permit the slope to read, tall stems soften the rear, and the fish cross the open upper section.
- **Sanzon.** A small group of dark, water-worn masses sits over an unbroken low meadow. The crest moves to the other side. The nearly black backing and sparse school expose the silhouette. [ADA's Hakkai study](https://www.adana.co.jp/en/aquajournal/nature-in-the-glass-aj322/) and [its chronology of materials](https://www.adana.co.jp/en/aquajournal/na_chronicle_2000-2009/) informed the separate treatments of worn Hakkai stone and pale seams on Ryuoh.
- **Ryuboku.** The main timber forks over a receding channel. A low counterweight on the other bank leaves empty water. Patchy moss and fern attachment preserve negative space around the old limbs, following [ADA's driftwood layouts](https://www.adana.co.jp/en/aquajournal/ada-layout-material-ryu-boku/). The thirds grid is a framing aid in this implementation. [ADA's composition discussion](https://www.adana.co.jp/en/aquajournal/nature_in_the_glass_14/) also describes a 3:2 split. These proportions are distinct.
- **Corallium.** Keep marine growth separate from the three planted layouts. Its central gap, lights, coral terraces and fish scale refer to the supplied tank studies. [The interactive tank reference](https://cda-social.github.io/aquarium/my-tank.html) informed the separation between the lamp, backdrop and animal settings.

## Plants and films

| Plate | Observable structure | Treatment |
| --- | --- | --- |
| [Eleocharis pusilla 'Mini'](https://tropica.com/products/eleocharis-pusilla-mini) | Fine short stalks spreading by runners | Low tufts with uneven outlines and a shared local lean |
| [Micranthemum tweediei 'Monte Carlo'](https://tropica.com/products/micranthemum-tweediei-monte-carlo-025) | Rounded leaves on creeping shoots | Overlapping pads across the banks, open sand between patches |
| [Eleocharis vivipara](https://www.adana.co.jp/en/aquajournal/ada-plants-gallery-03/) | Tall, fine submersed foliage | Long swaying background tufts behind the stone |
| [Riccia fluitans](https://tropica.com/products/riccia-fluitans) | Floating liverwort tied to stone, branching flattened thallus | Forked green growth on patches of the rock surface |
| [Taxiphyllum barbieri](https://tropica.com/products/taxiphyllum-barbieri-bogor-moss-003-por) | Moss attached to a substrate | Short lateral shoots following exposed timber |
| [Microsorum pteropus 'Trident'](https://tropica.com/products/microsorum-pteropus-trident-008g-yws) | Epiphytic fern with narrow, divided fronds | Branching leaves above the wood |
| [Anubias barteri 'Petite'](https://tropica.com/products/anubias-barteri-petite-101h) | Compact rhizome growth and dark leaf blades | Broad ribbed leaves in a sheltered pocket |
| [Cryptocoryne wendtii 'Tropica'](https://tropica.com/products/cryptocoryne-wendtii-tropica-109e) | Low brown rosette with undulating margins | Bronze leaves close to the base of the main root |
| [Rotala rotundifolia 'H'ra'](https://tropica.com/products/rotala-rotundifolia-h-ra) | Fine stem plant with warm tips | Copper accents confined to the bank |
| [Periphyton](https://pubs.usgs.gov/of/1993/0409/report.pdf#page=28) | Attached community. [Green spot growth](https://www.2hraquarist.com/blogs/beginners-planted-tank-101/freshwater-aquarium-algae-types-causes) is one visual cue | Green films interrupting the mineral surface |

## Materials

The surveyed forms are Ryuoh, Hakkai, Ryuboku timber, [granulated planted substrate](https://www.adana.co.jp/en/release/detail?id=79) and [pale river sand](https://www.adana.co.jp/en/contents/products/na_substrate/detail03.html). The quartz label describes the visual study, independent of the composition of any commercial mixture. The [sand channel](../src/aquarium/nature/ground.ts) combines fine grains, mineral fragments and [irregular pebbles](../src/aquarium/nature/alluvium.ts). Angular cross-sections, tilted crowns and variable proportions distinguish individual stones. The toe of a bank traps more of the coarse fraction. Each pebble contributes to a filtered contact map. The finer fraction remains visible after the small geometry becomes subpixel.

## Fish and collective motion

| Reference animal | Cues for the body and fins |
| --- | --- |
| [Paracheirodon axelrodi](https://animaldiversity.org/accounts/Paracheirodon_axelrodi/) | Slender cardinal tetra, low scarlet flank and long reflective stripe. Angle-dependent colour is informed by [work on the related neon tetra](https://pmc.ncbi.nlm.nih.gov/articles/PMC3024824/). |
| [Petitella bleheri](https://www.seriouslyfish.com/species/petitella-bleheri/) | Firehead, pale silver body, contrasting oblique dark and pale tail markings |
| [Hyphessobrycon amandae](https://researcharchive.calacademy.org/research/ichthyology/catalog/fishcatget.asp?spid=7876) | [Small amber tetra](https://www.blackwaterbotanicalaquariums.co.uk/knowledge/ember-tetra-hyphessobrycon-amandae-habitat-and-care/), warmer translucent fins, compact body |

The [fin mechanics literature](https://sites.harvard.edu/glauder/files/2022/03/Lauder-Madden-2007.pdf) motivates flexible ray-supported webs. [Experimental burst decisions](https://pmc.ncbi.nlm.nih.gov/articles/PMC5783427/) and [small-group interaction studies](https://pmc.ncbi.nlm.nih.gov/articles/PMC7661294/) concern related fish under controlled conditions. The school here is an animation model, with original timing, attention weights and a three-dimensional avoidance field.

In the [freshwater stream](../src/aquarium/nature/stream.ts), cohorts of up to 44 track their members' centre, front and direction. Approaching the glass initiates a turn with a delayed response along the group. Neighbour response weights the best two candidates and handles short-range pressure separately. Demand modulates swimming effort. A continuous phase drives the [four local motions](AQUARIUM-SWIMMING.md) in the vertex shader. Effort, phase, heading and delayed steering persist when the lens changes. The species use separately shaped bodies. They share the swimming solver.

## Freshwater shape studies, 2026-12-21

These three reference forms are now part of the Ryuboku community. The table records their design targets. See the [complete species list](AQUARIUM-SPECIES.md) for the other studies and the limits of the simulation.

| Reference | Anatomy to preserve | First motion test |
| --- | --- | --- |
| [Carnegiella strigata](https://www.seriouslyfish.com/species/carnegiella-strigata) | Deep, muscular pectoral girdle, extreme ventral keel, small pelvic fins. Keep the upper profile close to the surface. | Test the clearance of the pectorals under the meniscus during a turn. Reserve the abrupt bilateral stroke for escape. |
| [Pterophyllum scalare](https://www.fishbase.org/physiology/Pterophyllum_scalare) | Compressed disc with long dorsal and anal rays and vertical bars. Keep a thin silhouette head-on. | [FishBase lists labriform swimming](https://www.fishbase.org/physiology/SwimTypeSummary.php?speccode=4717). Test a slow pivot driven by the two pectorals with little caudal effort. Include the tall fins in the clearance test. |
| [Gastrodermus pygmaeus](https://www.scotcat.com/factsheets/gastrodermus_pygmaeus.htm) | Paired rows of scutes, slender barbels and a dark stripe extending along the flank. | Alternate short substrate searches with [midwater schooling](https://www.seriouslyfish.com/species/gastrodermus-pygmaeus). Resolve barbel contact against the local relief before pitching down. |

## Nocturnal descendants

All three lineages share a tank. The primary lineage takes eight of every twelve slots. The other two travel in their own groups and take two slots each. Each slot retains its species when the population changes. A ray can continue beyond the muscular tail on the last local frame. The [threadfin rainbowfish](https://fishesofaustralia.net.au/Home/species/3639) is a reference for elongated fin rays. The following combinations and their dimensions are fictional.

- *Ignota selene* has a deep, compressed trunk, opposed sails and a narrow stalk supporting a deeply forked caudal fin.
- *Ignota nemea* has a long snout, two dorsal membranes, paired ventral filaments and an asymmetric tail.
- *Ignota vespera* has an enlarged orbit, a deep forward abdomen, a continuous swept dorsal fin, a shorter anal keel and a three-part tail.

The curved stone layers contribute to the same height, exposure and clearance maps as the planted layouts. The maps conservatively treat overhangs as filled underneath. The open whorl is a visual aperture, not a tunnel for the school. [Thalli](../src/aquarium/nature/thalli.ts) carry the light in the tissue. Selene has overlapping low sheets with transverse ridges. Nemea has long, twisted ribbons. Vespera has flattened branching axes with lateral shoots inspired by the branching habit of [Riccardia](https://tropica.com/products/riccardia-chamedryfolia-003d-tc). Each fork shares the parent displacement at its attachment. The three forms differ in flexural response and travel through the same velocity field as the carpet.

## Marine index

[Corals are animals](https://oceanservice.noaa.gov/facts/coral.html). The marine pages distinguish branching and table [Acropora](https://www.coralsoftheworld.org/species_factsheets/species_factsheet_summary/acropora-branchi/), [foliose Montipora](https://www.coralsoftheworld.org/species_factsheets/species_factsheet_summary/montipora-foliosa/), meandering skeletal valleys, fleshy polyps and an octocoral fan. These are form studies at different taxonomic levels. The [marine population](AQUARIUM.md) uses the separate Ignota crosses.

## Reproduction

Run `node tools/aquarium-plates.mjs http://localhost:4286/` against the local dev server to photograph all stations. Additional arguments restrict the work to named plates, layouts or `screens`. In the backdrop comparison only, the photographer freezes the simulation clock across all seven papers. Fish timing in the running aquarium is independent of that tool.
