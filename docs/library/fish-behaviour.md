# Fish behaviour: contact, night, manners between two, news through a shoal

2026-12-24. Study for the live tanks (`src/aquarium`). It adds to `docs/AQUARIUM-SCHOOLS.md` (who answers whom),
`docs/AQUARIUM-SWIMMING.md` (gaits) and `docs/FEEDING.md`. In our own words; "abstract" means that the number comes from an
abstract or a search extract and not from the full text, "hobby" that keepers report it and nobody measured it here.

## Sources

| # | Reference | Checked |
|---|---|---|
| B1 | Calovi et al. 2018. Disentangling and modeling interactions in fish with burst-and-coast swimming. PLoS Comput. Biol. 14. https://arxiv.org/abs/1703.03801 | full text |
| B2 | Lafoux et al. 2023. Illuminance-tuned collective motion in fish. Commun. Biol. https://doi.org/10.1038/s42003-023-04861-8 | text of the preprint 2301.09577 |
| B3 | Xue et al. 2023. Tuning social interactions' strength drives collective response to light intensity in schooling fish. PLoS Comput. Biol. (PMC10691717) | abstract |
| B4 | Danos, Lauder 2007. The ontogeny of fin function during routine turns in zebrafish. J. Exp. Biol. 210: 3374 | full text |
| B5 | Hobson 1972. Activity of Hawaiian reef fishes during the evening and morning transitions between daylight and darkness. Fish. Bull. 70 | full text |
| B6 | Cryan et al. 2025, J. Fish Biol.: cleaner wrasse filmed by hand and by unattended cameras | full text |
| B7 | Burggren 1979. Bimodal gas exchange in the blue gourami | abstract |
| B8 | Kramer, Graham 1976. Synchronous air breathing, a social component of respiration in fishes | cited by Pineda et al. 2020 |
| B9 | Hall, Wardle, MacLennan 1986. Predator evasion in a fish school: test of a model for the fountain effect. Mar. Biol. 91: 143 | citation |
| B10 | Marlin and sardine schools, 2024, press page of the IGB Berlin. https://www.igb-berlin.de/en/node/13537 | page |
| B11 | Di Santo et al. 2025. Inherent instability leads to high costs of hovering in near-neutrally buoyant fishes. PNAS 122(28) | abstract |
| B12 | Rosenthal et al. 2015. Revealing the hidden networks of interaction in mobile animal groups. PNAS 112 | abstract |

## Figures

| What | Measured | Source | Ours |
|---|---|---|---|
| Kick and glide of a rummy-nose | one kick each 0.5 s, 70 mm of it, speed decays with 0.80 s | B1 | already in `integrate()` |
| Personal space | neighbours repel under about 1 length, attract most at 6 to 7 | B1 | `room`, `respond()` |
| Wall | felt from about 2 lengths | B1 | `warning` in `stream.ts` |
| Company in the dark | under about 45 lx no cohesive group forms, polarised between 45 and 180, milling above | B2 | `heed` down to a fifth, spread up by a third |
| Kick in the dark | 0.31 s at 0.5 lx against 0.51 s at 50 lx | B3 | slower and rarer beats instead: a sleeping tank should read as calm |
| Routine turn | 82 degrees on average, 26 to 154; an adult needs about 0.15 s | B4 | `turn` in `gaits.ts` |
| Day fish of a reef at dusk | plankton feeders sink step by step before sunset, small ones first; nearly all in cover some 15 minutes after | B5 | homes sink with the lamp, each fish at its own pace |
| One cleaning | 4.4 s (diver) to 7.6 s (camera left alone) of work per client, 1.5 poses a minute at a busy station | B6 | 7 to 15 s with the approach, one to four a minute in the reef |
| Breath of a blue gourami | 12 an hour at 27 degrees | B7 | every 1.5 to 3.7 minutes, or nobody would see one |
| Breathing together | one goes up, others follow within seconds | B8 | 40% of those within 7 lengths, once each |
| Fountain | prey flee at some 30 degrees off the hunter's path; the school parts and closes behind the tail; from behind it moves as one | B9, B10 | `part()` |
| Hovering | costs almost twice as much as resting, tail corrections cost most | B11 | asleep: fins slower by 40%, never still |

Not found, and therefore ours: how often tank fish parade, how long a guard stays calm after a quarrel, the size of a border in
lengths (keepers give 20 to 30 cm for a female Apistogramma).

## In the code

- `nature/bodies.ts`, `contact()`: a line from snout to tail root with an upright ellipse. `touch()` uses it twice: now, to keep
  bodies apart, and 0.26 s ahead, to steer past. Two that have business (`mark`) may come as near as their skins.
- `nature/stream.ts`, `dusk()` reads the lamp, `hush` is how far one fish has dropped off; negative for those who wake up (`owl`
  in `gaits.ts`). `manners.ts` turns it into longer pauses, slower ways, looser shoals and lower homes.
- `nature/rites.ts`: `clean`, `breathe`, `parade`, `defend`, `turnabout` with `relay`, `part`.
- `tools/aquarium-contact.mjs` measures bodies in bodies and in scenery, `tools/aquarium-habits.mjs` counts acts and events by day,
  by night and with a fish at the controls.

## Apply next

1. Corals are not in the map the fish swim by (`front` in `scapes/kit.ts`), stony ones included: up to 11 seconds a minute with
   their middle inside one. A map of their own with a margin of 0.12 brings it to nothing; the margin of the rock, 0.36, would
   press twice as many fish against the pane.
2. Night colours: tetras fade when they sleep. That is skin (`pelt.ts`), from the same `hush`.
3. Sleeping places: wrasses bury themselves, tangs wedge into a crack. It needs named shelters per tank.
