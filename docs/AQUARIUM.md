# Aquarium

2026-12-19. Launch with `npm run dev` and open `/?aquarium`. The specimen finder stays at the root. Its aquarium button opens the tank. The adjacent plus adds the current aquatic genome. The bottom fish control sets the number of fish (0 through 300), recombines them, changes the quality setting and manages six additional aquatic residents. Each resident can be followed or removed. The selected label opens its original specimen link.

The URL records the fish count, brood seed, resident IDs and light. An explicit population wins over local storage. Editing the population or lighting saves it locally. Opening a link for viewing leaves the saved population intact. The optional tier belongs to the URL. A tank link restores the genomes and lighting. It starts a fresh simulation.

| View | Query |
| --- | --- |
| Four live layouts | `?aquarium&gallery` |
| Field plates | `?aquarium&atlas` |
| Cardinal school | `?aquarium&scape=iwagumi&follow=1` |
| Swim in the wood | `?aquarium&scape=ryuboku&fish=73&pov` |
| Ember tetras | `?aquarium&scape=sanzon` |
| First brood, blue fish under the lens | `?aquarium&scape=reef&spawn=4821&fish=18&follow=1` |
| Second large fish | `?aquarium&scape=reef&fish=18&follow=2` |
| Umbra and Velata | `?aquarium&scape=reef&stock=2000001685,1685&follow=301` |
| Full load | `?aquarium&scape=ryuboku&fish=300&fps` |
| Macro tour | `?aquarium&scape=reef&fish=18&tour` |
| Empty reef at night on the fallback | `?aquarium&scape=reef&fish=0&stock=&light=2&webgl` |

Tap a swimmer to follow it or tap a reef feature to magnify. Drag to explore, pinch or use the wheel to change the magnification. The frame control restores the full view. Portrait displays initially crop to a full-height section. The tour alternates macro subjects and the whole tank. The camera shifts the film plane while keeping its projection centre fixed in front of the glass.

Choose a fish and use the eye or F to ride along. Moving the mouse or dragging on the right looks around. WASD and arrow keys take over propulsion. Look up or down while moving forward to change depth. On touch screens, steer with the left thumb and look with the right. Space hands the fish back to its school. Esc or F leaves the fish and 0 restores the wide view.

## From observed fish to the four reef body plans

The owner's wide and macro frames and 30-second recording informed the tank proportions, upper light bars, paired reefs, pink branch colony and change of lighting. [Nachat's gallery](https://cda-social.github.io/aquarium/models-gallery.html#reef) and the [author's method](https://cda-social.github.io/aquarium/kit/fish/making/README.md) show the importance of separate fins, opercula and eyes, a recognizable outline, and distinct near and far meshes. That project derives meshes from side images. Ignota constructs the axial sections, webs and colours procedurally from its own genomes. No reference model, image, texture or code is shipped.

Anatomical references for each cross in the initial tank are below. Counts and markings in the literature belong to living species. The meshes use selected external traits. A ray in the shader is a structural direction in a flexible membrane, without a separate bony skeleton.

| Form and population | Reference | Structural cues retained |
| --- | --- | --- |
| Moon, fish 1 | [Paracanthurus hepatus, Museums Victoria](https://fishesofaustralia.net.au/home/species/2203) and [Nausicaa](https://www.nausicaa.fr/en/my-visit/animals/palette-surgeonfish) | Laterally compressed deep oval, high orbit, short downsloping snout, opposing dorsal and anal webs sweeping back over the caudal peduncle. The eye sits in the dark saddle. |
| Sail, fish 2 and 3 and the small orange school | [Amphiprion ocellaris](https://fishesofaustralia.net.au/home/species/1275) and [Australian Museum](https://australian.museum/learn/animals/fishes/western-clown-anemonefish-amphiprion-ocellaris-cuvier-1830/) | Blunter cheek, broad trunk, single dorsal with anterior and posterior lobes, rounded caudal and 17 pectoral rays. Bands follow the cheek, shoulder and tail stalk independently. |
| Wing, fish 4 and 6 and the small green school | [Pseudanthias squamipinnis](https://fishesofaustralia.net.au/home/species/4402) and [live animal](https://reefguide.org/pix/pseudanthiassquamipinnis1.jpg) | Narrower flank, elongated anterior dorsal ray, upper and lower caudal extensions and a streak under the eye directed at the pectoral attachment. |
| Ribbon, fish 5 and the small blue school | [Paracheilinus filamentosus](https://fishesofaustralia.net.au/home/species/2307) and [live animal](https://www.thereefexperience.com/products/filamentous-flasher-wrasse-paracheilinus-filamentosus) | Longitudinal livery, streamlined body, crescent tail and extensions of the soft dorsal. The tank uses three shorter extensions so their bases stay legible while turning. |

The new [loft](../src/aquarium/anatomy.ts) interpolates upper, lower and transverse measurements at thirteen stations. The eye sits in a recessed orbital rim. Pectoral and pelvic fins attach separately on each side, and the near operculum overlaps a recessed seam. Jaw and operculum ventilation share a clock. Membrane rays, pupil, scale rows, lateral pores and countershading live in [rest-space coordinates](../src/aquarium/fish.ts). The aquarium retains the Pisces form, parental seeds, motion and palette fields. The existing standalone plate retains its original interpretation of these genes, so its outline and livery can differ. No existing seed field changed.

`node tools/aquarium-anatomy.mjs` measures the nine crosses at four resolutions. For brood 4821 the large moon's solid depth, width and eye diameter were 0.355, 0.129 and 0.058 nominal lengths. The first sail measured 0.352, 0.190 and 0.061. The test checks the bilateral eyes, fin regions, tail narrowing, valid indices and attributes, stable dimensions across densities and recovery of the proportions from the parental hash. It does not certify biological equivalence.

## Motion

- [Individual propulsion and turning](AQUARIUM-SWIMMING.md) covers the six separately steered large fish and the length-preserving spine.
- [Schooling literature](AQUARIUM-SCHOOLS.md) separates visibility from attention, and speed cues from turns. The code ranks two same-form neighbours by projected area, range, orientation, bearing and pod membership. It tests imminent contact separately across forms. There is no retinal occlusion map. Each pod has a wandering foraging region. Local velocity integration determines actual positions.
- [Cephalopods](AQUARIUM-CEPHALOPODS.md) describes intake, mantle contraction, coast, refill and arm delay.

`node tools/aquarium-motion.mjs` simulates 6 large fish and 294 small fish for 60 seconds at 60 Hz, without extra residents. The seed is 4821. It checks the spine, bounds, active instance counts and initial trajectory invariance under zoom and a change of quality. In the final 57 seconds, 167,580 focal observations at 10 Hz gave a median nearest small neighbour distance of 1.251 focal body lengths, median speed 1.198 lengths per second and median eight-member heading agreement of 0.931. Nine sampled distances fell below half a length. Zero centres were below the rock height field. These are centre measurements. They do not count mesh contacts, coral penetration or distinct collision events.

Across 36 complete pods, 74 reversals sustained by all eight fish passed the longitudinal speed threshold in four successive observations. The median first-to-last spread was 4.2 seconds. The first fish came from the forward half in 65 of 67 untied starts. This spread includes manoeuvring through the tank and the choice of foraging targets. It is not a measured neural delay.

## Rendering

The water light field accumulates refracted rays in a tiled density and slope texture. Moving samples of the slopes displace the caustics. Direct light, attenuation by wavelength and a depth-dependent blue fill shade the reef and animals. A 192 by 96 four-channel field receives soft projected shadows at four heights. The side glass and surface sample fixed narrow reef reflections. High quality adds live reflected images of the six large fish and additional residents. The small instanced schools do not enter those three extra passes. The surface is a wave mesh. Full fluid dynamics, refraction of each view ray and secondary bounces are outside this approximation.

The small fish share three instanced draws. Culling and geometry density change with the lens while offscreen fish keep swimming. The tank retains GPU autofocus, depth of field and colour processing. It omits two shadow denoise passes. Quality starts at high and the pacer lowers resolution before changing tier. Forced tiers lock the tier only. No frame skipping or in-loop GPU readback is used.

## Frame checks

Local Apple M4 Max, Playwright Chromium headless with Metal, 2026-12-19. The two backends are checked by name after initialization. The regular run observes five seconds per case after warm-up, then launches a separate uncapped browser. Times below are median and p95 browser frame intervals in milliseconds, including CPU work. The uncapped figures are throughput measurements, not GPU timestamps. The paced runs below averaged 60 fps with zero console errors.

| Scene | Render pixels | WebGPU | WebGL2 |
| --- | --- | --- | --- |
| Original specimen high, before | 1920 x 1200 | 6.2 median | 9.0 median |
| Original specimen high, after | 1920 x 1200 | 6.2 / 7.9 | 8.9 / 11.2 |
| Tank, 300, high | 1920 x 1200 | 2.3 / 5.4 | 3.0 / 3.6 |
| Tank, 300, medium | 1664 x 1040 | 1.7 / 3.5 | 2.4 / 3.5 |
| Tank, 300, low | 1280 x 800 | 1.4 / 1.7 | 1.6 / 2.5 |

Run `npm run bench` for the specimen, `npm run bench -- --fish 300` for the tank and `npm run bench -- --fish 300 --auto --tour` for a 49-second camera sweep per backend. The count excludes resident slots. The default tank includes Umbra as an extra resident. A physical base M2 and a phone remain unmeasured.

In the final 49-second tour, each backend held the high tier at 2304 x 1440 with scale 1.0, 60 mean fps, a 16.8 ms p99 paced interval and zero reported late frames or console errors. The measurement excludes initial loading and compilation. It does not predict sustained thermal behaviour.
