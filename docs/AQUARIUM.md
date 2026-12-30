# Aquarium

Launch with `npm run dev` and open `/?aquarium`. The specimen finder stays at the root. Its Aquariums button opens the last tank visited, or Iwagumi the first time. The tank with a plus beside it adds the current aquatic genome to the active tank. The Fish tool sets the number of fish (0 through 300), recombines them, changes the quality setting and manages six additional aquatic residents. Each resident can be followed or removed. The selected resident label opens its original specimen link.

Freshwater tanks start with eight Crystal Red shrimp and four ramshorn snails. The population panel changes their counts independently (0 to 24 and 0 to 12). Press the animal label to cycle between individuals. The [modelling notes](AQUARIUM-GRAZERS.md) track the remaining anatomy work.

The URL records the layout, variant, species, fish count, shrimp and snail counts, brood seed, resident IDs, light and backdrop. An explicit population wins over local storage. Editing the population, backdrop or lighting saves it locally for the current layout. Opening a link for viewing leaves the saved population intact. The optional tier, subject and camera mode belong to the URL. Each visit starts a fresh simulation. Camera position and time are transient.

| View | Query |
| --- | --- |
| Aquarium gallery | `?aquarium&gallery` |
| Field plates | `?aquarium&atlas` |
| Shrimp on the sand | `?aquarium&scape=ryuboku&focus=crystal-red` |
| Second snail | `?aquarium&scape=ryuboku&focus=planorbella&individual=2` |
| Backdrops, matched exposures | `?aquarium&scape=ryuboku&screens` |
| Nocturnal gallery | `?aquarium&gallery&alien` |
| Nemea, free orbit | `?aquarium&scape=ryuboku&alien&view=orbit` |
| Midnight paper and orbit | `?aquarium&scape=ryuboku&view=orbit&bg=midnight` |
| Free camera with no fish | `?aquarium&scape=iwagumi&fish=0&view=free` |
| Cardinal school | `?aquarium&scape=iwagumi&follow=1` |
| Swim in the wood | `?aquarium&scape=ryuboku&fish=73&pov` |
| Ember tetras | `?aquarium&scape=sanzon` |
| First brood, blue fish under the lens | `?aquarium&scape=reef&spawn=4821&fish=18&follow=1` |
| Second large fish | `?aquarium&scape=reef&fish=18&follow=2` |
| Umbra and Velata | `?aquarium&scape=reef&stock=2000001685,1685&follow=301` |
| Full load | `?aquarium&scape=ryuboku&fish=300&fps` |
| Macro tour | `?aquarium&scape=reef&fish=18&tour` |
| Empty reef at night on the fallback | `?aquarium&scape=reef&fish=0&stock=&light=2&webgl` |

## Finding the way

There are two places, a specimen and the aquariums. The tanks stand in three groups: fresh water, sea and Ignota. A tank need not have a counterpart in another group.

| Move | Control | Where |
| --- | --- | --- |
| Specimen to aquariums and back | `Specimen / Aquariums` switch | Top centre, the same on the specimen, the tank and the gallery |
| Tank to tank | One row of photographs with their names, which scrolls sideways | The dock at the bottom of the tank |
| Fresh water, sea, Ignota | Three names that bring their part of the row into view | In the dock, before the photographs |

- Each move is one click or tap from the specimen or the front of a tank. Inside a fish or in the free camera, the arrow at the top comes back to the glass first.
- The row opens with the current tank in the middle. A tank is in the list only when it can be opened, so no control is ever dead.
- Tools for the current tank sit in a rail at the right with their names: Fish, View, Light, Index and More (tour, link, full screen). Whole appears only when the camera or the selection has left the opening view.
- The controls fade after 14 seconds without input, 4.3 while a tour, a dive or full screen is on. The tap that brings them back on a touch screen does nothing else.
- The gallery and the field plates remain at their links. The gallery shows the same three groups, in the same order.
- The dock uses `public/aquarium/thumb-*.jpg`, 360 px wide. After a new photograph of a tank: `magick <id>.jpg -resize 360x180 -strip -quality 80 thumb-<id>.jpg`.

`src/aquarium/catalog.ts` holds the switch (`places`), the names and the travel between tanks. `scapes/list.ts` is the list of tanks, `dock.ts` builds the dock from it, `controls.ts` the rail.

## Communities and individual fish

| Layout | Starting fish | Main and accompanying groups |
| --- | ---: | --- |
| Iwagumi | 96 | Cardinals, fireheads and embers with zebrafish, Otocinclus and honey gouramis |
| Ryuboku | 84 | Fireheads, cardinals and embers with hatchets, pygmy catfish and angelfish |
| Sanzon | 72 | Embers, cardinals and fireheads with harlequins, pygmy catfish and rams |
| Corallium | 90 | Six original crosses plus chromis, damselfish, Banggai cardinals, clownfish, firefish and yellow tangs |

Each nocturnal variant inherits the starting count of its planted counterpart. Explicit counts and saved populations take precedence, including zero. Additional residents, snails and shrimp are independent. The first twelve fish in a planted community preserve the original tetra order. Subsequent slots mix in the companions without reassigning existing individuals when the count changes. Fish respond to their own group and avoid other groups at close range.

The [field guide](AQUARIUM-SPECIES.md) lists thirty additional profiles. Choose one in the fish panel or inspect it in the atlas. A species selection replaces the swimming population and leaves additional residents in place. The original procedural reef school remains available as `?aquarium&scape=reef&species=pelagic`. To observe a single surface swimmer use `?aquarium&scape=ryuboku&species=hatchet&fish=1&follow=1`.

## Freshwater variants

The Ignota twins are Selene (Iwagumi), Nemea (Ryuboku) and Vespera (Sanzon). The planting maps and the open swimming lanes anchor the three compositions. Selene has nested mineral sails, Nemea has ribs among the roots and Vespera has an open stone whorl. Each nocturnal tank carries three lineages. At default settings, individuals 1, 4 and 6 represent the three groups. Try `?aquarium&scape=ryuboku&alien&follow=4`. Overlapping sheets, twisted ribbons and branching thalli share the circulating velocity field with the carpet. Their veins and margins emit light directly from the moving tissue. Emission follows the mineral seams, leaf structure, shell pigment and fin rays. The original field index records the natural ancestors. Each variant has its own saved population, lamp and backdrop.

Run `node tools/aquarium-plates.mjs http://localhost:4286/ --alien` against the development server to photograph the three variants and their screens. Run `npm run bench -- --auto --scape ryuboku --fish 300 --alien --view orbit --spin` to measure a continuous drag across the waterline.

## Thalassa and Galene

The other two Ignota tanks hold the sea creatures of the studio, in `src/aquarium/ignota/`. Thalassa (`?aquarium&scape=reef&alien`) is the twin of the reef: colonies on dark basalt, crinoids adrift, ammonites and swimmers. Galene (`?aquarium&scape=galene&alien`) is a drum of open water without an aquascape, lit from the sides, where a slow wheel of current carries the small bells round a few large animals. The warm colours of Thalassa are two amber sea slugs on the ground and two golden crinoids that rise and sink between the bed and midwater.

- `cast.ts` bakes a species once from its seed. Three levels of detail share one set of vertices.
- `flesh.ts` lights and moves it. Each animal has a `Pose`, read through per-object uniforms, so one material serves all.
- `drift.ts` swims them. A `carried` animal rounds the drum, the others keep near a station. `realm.ts` holds water, lamps and walls.
- `index.ts` holds the two compositions: seed, place, size. Numbers there were set by eye in the tank.
- `&fish=<n>` sets how many of the drifting animals are shown.

Bench on the M4 Max, 2026-12-22, uncapped median in ms at high, medium, low: Thalassa 3.0, 2.3, 1.1 on WebGPU and 3.3, 2.9, 1.9 on WebGL2. Galene 2.9, 2.1, 1.0 and 3.2, 2.9, 2.1. At the size of a phone both stay under 2.4. Paced runs hold 60 fps with no late frame. A base M2 and a phone remain unmeasured.

## The collection

Eleven tanks chosen by the owner from sketches, one file each in `src/aquarium/scapes/tanks/`. The rules they follow are in
[AQUASCAPING.md](AQUASCAPING.md).

- `list.ts` holds the names, in the order of the shelves, and is the only part in the first load. `ready` opens a tank to visitors.
- `open.ts` loads one tank and the builders when it is asked for.
- `places.ts` has grounds, paths, waters and stone looks; `kit.ts` the builders (rock, wood, moss, lawn, herbs, litter, polyps).
- `sketch.html?id=<id>&light=0|1|2` shows a tank without the interface. `node tools/scape-look.mjs local <folder> <ids>`
  photographs it, `<id>@<name>/x/y/z/span` from near, `--live` in the real aquarium.

`node tools/scape-fish.mjs [ids] [seconds]` swims a tank without a screen: positions stay finite, and no fish is in stone or wood.

To add a tank: a file in `tanks/`, a line in `list.ts`, a line in `open.ts`, two pictures in `public/aquarium/`.

## Cameras and controls

The View tool opens the camera and backdrop controls. A wheel, trackpad, pinch, + or - works in all four modes. The menu includes zoom controls and a saved sensitivity for looking around underwater. The grid beside the backdrop name opens seven photographs of one frozen frame. Background choices are `natural`, `midnight`, `pelagic`, `opal`, `jade`, `tea` and `basalt`. A separate lamp selects daylight, dusk or night.

| Key | View | Mouse or touch |
| --- | --- | --- |
| R, 0 | Reset to front | Tap a fish to follow or a detail to magnify. Drag the enlarged image to pan. A drag at the wide setting starts an orbit. |
| O | Orbit | Drag around the tank. Use a second finger, Shift or the secondary mouse button to pan. Tap a fish for a moving pivot. |
| V | Free | Drag to look. Move independently, even in an empty tank. Press V or Esc again to return. |
| F | Fish | Use the selected animal or choose a swimming observer. Drag to look without taking over. Esc or F returns to tracking. |
| I | Field plates | Select a living subject in the gallery. A tap on a plate label in the tank reopens the index. |

Underwater, WASD or the arrows control propulsion and lateral movement. Q dives and E rises. Looking up or down while moving forward also changes depth. The left thumb drives and the right thumb looks. Pinch on the right to zoom. In a fish, Space exchanges control with the school. The viewing direction holds when the pointer reaches a screen edge. Turn rate, lens and velocity are damped in seconds. The camera retains a level horizon through a fish's banking turns. It is read after the fish have moved and carried on damped springs (`glide.ts`); `tools/ride-check.mjs` rides 24 fish without a browser and fails when a view jerks. The free camera clips each small step against the terrain, glass and a solid occupancy field. It can slide along obstructions. Plant tips can brush through the lens.

The front camera walks up to the glass as the picture gets smaller, while its lens turns from the opening focal length into a 105 mm macro. Focus and aperture are real and follow the subject (`photographer.ts`, reasons in [DECISIONS.md](DECISIONS.md)). `view.optics` tells focal length, f-number and focus distance, and `tools/aquarium-camera.mjs` photographs eight zoom steps or films a continuous one. Portrait initially crops to a full-height section. The orbit camera fits the cylinder swept by the tank at each elevation. Its field of view stays constant through horizontal turns at a fixed pivot and magnification. Drag angles use critically damped motion with no detents. The camera zooms optically once further approach would enter the glass. Whole or R clears both the moving pivot and the zoom, including from inside the tank. Vertical glass transmits the chosen wall colour in every view. The surface mixes the reflection with light entering the critical cone. The own fish is hidden only for the final eye view. The tour alternates macro subjects and the whole tank.

See [aquascapes and the field index](AQUARIUM-NATURE.md) for planting, mineral and freshwater species references.

## From observed fish to the four reef body plans

The owner's wide and macro frames and 30-second recording informed the tank proportions, upper light bars, paired reefs, pink branch colony and change of lighting. [Nachat's gallery](https://cda-social.github.io/aquarium/models-gallery.html#reef) and the [author's method](https://cda-social.github.io/aquarium/kit/fish/making/README.md) show the importance of separate fins, opercula and eyes, a recognizable outline, and distinct near and far meshes. That project derives meshes from side images. Ignota constructs the axial sections, webs and colours procedurally from its own genomes. No reference model, image, texture or code is shipped.

Anatomical references for each cross in the initial tank are below. Counts and markings in the literature belong to living species. The meshes use selected external traits. A ray in the shader is a structural direction in a flexible membrane, without a separate bony skeleton.

| Form and population | Reference | Structural cues retained |
| --- | --- | --- |
| Moon, fish 1 | [Paracanthurus hepatus, Museums Victoria](https://fishesofaustralia.net.au/home/species/2203) and [Nausicaa](https://www.nausicaa.fr/en/my-visit/animals/palette-surgeonfish) | Laterally compressed deep oval, high orbit, short downsloping snout, opposing dorsal and anal webs sweeping back over the caudal peduncle. The eye sits in the dark saddle. |
| Sail, fish 2 and 3 and the small orange school | [Amphiprion ocellaris](https://fishesofaustralia.net.au/home/species/1275) and [Australian Museum](https://australian.museum/learn/animals/fishes/western-clown-anemonefish-amphiprion-ocellaris-cuvier-1830/) | Blunter cheek, broad trunk, single dorsal with anterior and posterior lobes, rounded caudal and 17 pectoral rays. Bands follow the cheek, shoulder and tail stalk independently. |
| Wing, fish 4 and 6 and the small green school | [Pseudanthias squamipinnis](https://fishesofaustralia.net.au/home/species/4402) and [live animal](https://reefguide.org/pix/pseudanthiassquamipinnis1.jpg) | Narrower flank, elongated anterior dorsal ray, upper and lower caudal extensions and a streak under the eye directed at the pectoral attachment. |
| Ribbon, fish 5 and the small blue school | [Paracheilinus filamentosus](https://fishesofaustralia.net.au/home/species/2307) and [live animal](https://www.thereefexperience.com/products/filamentous-flasher-wrasse-paracheilinus-filamentosus) | Longitudinal livery, streamlined body, crescent tail and extensions of the soft dorsal. The tank uses three shorter extensions so their bases stay legible while turning. |

Each of the four plans has a [specimen plate](AQUARIUM-SPECIES.md#specimen-plates) painted as an animal of its own, not as its reference species. [The caster](../src/aquarium/cast.ts) lofts the body from the outline on the plate, with half widths at thirteen stations from [anatomy.ts](../src/aquarium/anatomy.ts), and [fish.ts](../src/aquarium/fish.ts) turns the hue of the plate to the hue in the genes. Genes also set how tall and stout the fish grows. The eye sits in a recessed orbital rim. Pectoral and pelvic fins attach separately on each side, and the near operculum overlaps a recessed seam. The aquarium retains the Pisces form, parental seeds, motion and palette fields. The existing standalone plate retains its original interpretation of these genes, so its outline and livery can differ. No existing seed field changed.

`node tools/aquarium-anatomy.mjs` measures the nine crosses at four resolutions. The test checks the bilateral eyes, fin regions, tail narrowing, valid indices and attributes, stable dimensions across densities and recovery of the proportions from the parental hash. It does not certify biological equivalence.

## Motion

New tanks start with 60 fish in Iwagumi, 48 in Ryuboku, 36 in Sanzon and 42 on the reef. Saved counts and explicit links take precedence.

- [Individual propulsion and turning](AQUARIUM-SWIMMING.md) describes the four GPU motions, the phase clock and historical comparisons with tetra recordings.
- [Schooling literature](AQUARIUM-SCHOOLS.md) separates visibility from attention, and speed cues from turns. The code ranks two same-form neighbours by projected area, range, orientation, bearing and pod membership. It tests imminent contact separately across forms. There is no retinal occlusion map. Each pod has a wandering foraging region. Local velocity integration determines actual positions.
- [Cephalopods](AQUARIUM-CEPHALOPODS.md) describes intake, mantle contraction, coast, refill and arm delay.

`node tools/aquarium-motion.mjs` simulates 6 large fish and 294 small fish for 60 seconds at 60 Hz, without extra residents. The seed is 4821. It checks phase continuity, bounds, active instance counts and initial trajectory invariance under zoom and a change of quality. In the final 57 seconds, 167,580 focal observations at 10 Hz gave a median nearest small neighbour distance of 1.253 focal body lengths, median speed 1.193 lengths per second and median eight-member heading agreement of 0.930. Twelve sampled distances fell below half a length. Zero centres were below the rock height field. These are centre measurements. They do not count mesh contacts, coral penetration or distinct collision events.

Across 36 complete pods, 73 reversals sustained by all eight fish passed the longitudinal speed threshold in four successive observations. The median first-to-last spread was 4.2 seconds. The first fish came from the forward half in 67 of 69 untied starts. This spread includes manoeuvring through the tank and the choice of foraging targets. It is not a measured neural delay.

## Rendering

A ray grid refracts light through the same moving slope field used by the surface. Its footprint drives three irradiance samples packed into the colour channels at depths of 118, 317 and 519 mm. Materials interpolate the result in light space. Direct light, attenuation by wavelength and a depth-dependent blue fill shade the reef and animals. A 192 by 96 four-channel field receives soft projected shadows at four heights. Only the water surface reflects the scene. High quality adds live reflected images of the six large fish and additional residents. The small instanced schools do not enter that extra pass. The surface is a wave mesh. Full fluid dynamics, refraction of each view ray and secondary bounces are outside this approximation.

The legacy pelagic reef school shares three instanced draws. Each additional species in a community has its own instanced batch. Small fish send their phase, amplitude, fin and steering state through instance attributes. Culling and geometry density change with the lens while offscreen fish keep swimming. The tank retains GPU autofocus, depth of field and colour processing. It omits two shadow denoise passes. Quality starts at high and the pacer lowers resolution before changing tier. Forced tiers lock the tier only. No frame skipping or in-loop GPU readback is used.

Changing the backing re-exposes the surface reflection once. The moving exterior view uses a separate thin shell with low-iron edges and a disturbed reflection of two overhead emitters. The environment and caustics are approximations for real-time rendering.

### Light, water and room

Every eighth frame `sunprint.ts` photographs the scenery from the lamp: one picture with the height and the colour of what the light meets first. The finished frame reads it once per pixel (`relight` in `pipeline.ts`): how much of the bar a point sees, so a shadow is sharp at the foot and soft further down; the colour of the leaf the light came through; the colour the neighbourhood throws back. `medium.ts` reads the same picture to cut the shafts in the haze. Its strengths are set per kind of water in `printFrom`. `darkroom.ts` then prints the frame. Rows of the page count from the top and the world counts from below: turn y before you compare the two.

One lamp lights everything. `lamp.ts` describes a row of lights above the tank: brightest under the bars, weaker towards the foot and the ends. Scenery, fish, the rear pane, the glass edges and the haze all read the same field, together with the shade volume (`canopy`) and the caustics (`irradiance`).

Water is resolved once per pixel, after the scene, in `medium.ts`. The line of sight is clipped to the water box, then the picture loses light by wavelength along that length and gains the light the water sends to the lens. The lit part samples lamp, shade and caustics along the ray, so shafts and shadows show in the haze. Overlapping grass costs nothing extra. Each tank has its own loss, glow and shaft contrast. Inside the water the older fog on the materials takes over.

A lens also spreads a little light: 7% of the frame returns from a blur at one eighth of the resolution. Outside the tank `room.ts` adds a wall and a two-door stand that show only the light the tank gives away, always darker than the tank. They are one surface with one material.

In the Ignota tanks `daylight.ts` also outlines wood, stone and leaves with light from the water behind them and returns some light from the bed to their undersides. Dark pigments are lifted a little, and the wood keeps a violet cast that sets it apart from blue water and green leaves.

`nature/scallop.ts` holds one tile of weathered relief: shallow bowls that meet in sharp crests, cracks and calcite threads. `nature/crag.ts` holds a second tile for the stones of Iwagumi by day: worn beds, fractures, a few long calcite veins, and hollows that differ in size, fade out at their own edge and are missing over whole areas. There the lamp draws the relief: only deep fractures and wide rubbed areas change the colour. A painted net of bowls reads as leopard spots. The ryuoh stones read their tile from three sides, so a slope is never a stretched projection. The river stones and the reef rock read it once, and on corals it stands for the cups of the polyps. Each ryuoh vertex also knows its height above the bed, which stains the foot of the stone with soil.

Coral tissue dies back where the baked shade is deep, tans in drifts and loses some saturation. `vivid` in `makeCoral` keeps a few colonies in full colour among them. Fish cast soft shadows on ground, stone, plants and coral through `penumbra.ts`. They never shade one another. The skin of the fish belongs to `pelt.ts` and must not add haze of its own.

| Tier | Steps through the water | Lens veil |
| --- | --- | --- |
| high | 4 | yes |
| medium | 3 | yes |
| low | 2 | no |

`node tools/aquarium-light.mjs <url> <folder>` photographs every tank at the same instant, from the front, close, on a fish, in orbit, from behind, above and below, with `--webgl`, `--phone`, `--tier` and `--with 'bg=tea&light=1'`. Run it on two builds to compare light.

## Frame checks

Local Apple M4 Max, Playwright Chromium headless with Metal, 2026-12-19. The two backends are checked by name after initialization. The regular run observes five seconds per case after warm-up, then launches a separate uncapped browser. Times below are median and p95 browser frame intervals in milliseconds, including CPU work. The uncapped figures are throughput measurements, not GPU timestamps. The paced runs below averaged 60 fps with zero console errors.

| Scene | Render pixels | WebGPU | WebGL2 |
| --- | --- | --- | --- |
| Original specimen high, before | 1920 x 1200 | 6.2 median | 9.0 median |
| Original specimen high, after | 1920 x 1200 | 6.2 / 7.9 | 8.9 / 11.2 |
| Tank, 300, high | 1920 x 1200 | 2.3 / 5.4 | 3.0 / 3.6 |
| Tank, 300, medium | 1664 x 1040 | 1.7 / 3.5 | 2.4 / 3.5 |
| Tank, 300, low | 1280 x 800 | 1.4 / 1.7 | 1.6 / 2.5 |

Run `npm run bench` for the specimen, `npm run bench -- --fish 300` for Iwagumi and `npm run bench -- --fish 300 --scape reef --auto --tour` for a 49-second camera sweep per backend. The count excludes resident slots. The reef includes Umbra by default. A physical base M2 and a phone remain unmeasured.

In the final 49-second tour, each backend held the high tier at 2304 x 1440 with scale 1.0, 60 mean fps, a 16.8 ms p99 paced interval and zero reported late frames or console errors. The measurement excludes initial loading and compilation. It does not predict sustained thermal behaviour.

### Camera pass, 2026-12-20

Run `node tools/aquarium-navigation.mjs http://localhost:4286/` to exercise the splash, the three moves between places, the controls at every screen size, paired backdrop photographs, filterable field index, camera controls, handoff to a swimmer, isolated browser storage and touch gestures. Add `webgpu` or `webgl2`, then `mouse` or `touch`, to run one part. The four parts can run at the same time. The test uses the real canvases and checks the active backend. Touch events and viewport changes are simulated.

On the same M4 Max, the planted Ryuboku tank with 300 swimmers gave these results in the forced-tier bench. Browser frame intervals are measured in a second uncapped run. The two high-tier baselines before the camera work were 2.9 / 3.6 ms and 3.9 / 4.8 ms.

| Tier | Pixels | WebGPU median / p95, ms | WebGL2 median / p95, ms | Paced mean, both |
| --- | --- | --- | --- | --- |
| High | 1945 x 1216 | 2.9 / 3.6 | 3.6 / 4.8 | 60 fps |
| Medium | 1664 x 1040 | 2.1 / 2.6 | 3.0 / 3.7 | 60 fps |
| Low | 1280 x 800 | 1.4 / 1.9 | 1.7 / 3.1 | 60 fps |

Unforced runs measured 10 seconds after 4.5 seconds of warmup. At 2304 x 1440 and 300 fish, the three separate Ryuboku runs (`--pov`, `--view orbit --bg midnight`, `--view free --bg midnight`) each held 60 mean fps and 0% late frames for both backends. Front views of Iwagumi, Sanzon and Corallium averaged 59.9 to 60 fps with 0 to 0.2% late. The original specimen at 2160 x 1350 averaged 59.9 WebGPU and 59.7 WebGL2. All runs stayed high with scale 1.0 and zero console errors. Results exclude shader compilation on first switching modes and are specific to this computer.

### Water, planting and freshwater grazers, 2026-12-20

The return, skimmer and solid layout define a 48 x 22 x 20 staggered velocity grid. A pressure projection runs at setup for three flow modes. Their time-dependent sum and decaying fish wakes drive suspended particles, stems, leaves, moss and the reef. The short delayed response varies by growth form. The mesh, film of light, local currents and bottom detail approximate different scales of the water. Surface waves are prescribed separately from bulk circulation.

[Ultra-Water](https://github.com/IanCadle/Ultra-Water) informed the study of projected light and suspended particles. [Nachat's Aquarium](https://cda-social.github.io/aquarium/my-tank.html) informed the study of movement by plant type. These are independent implementations. Further references include [vegetation bending in flow](https://dspace.mit.edu/entities/publication/1a8d145b-fca7-41b1-90ca-c127f9aad631) and [tentacle motion](https://pmc.ncbi.nlm.nih.gov/articles/PMC7329047/).

The release check used `npm run bench -- --scape ryuboku --fish 300` on the same M4 Max with the default grazers. All six cases averaged 60 fps, with 0% late frames and zero reported errors. Uncapped browser median / p95 intervals were 2.6 / 5.9, 2.2 / 3.6 and 2.1 / 2.6 ms in WebGPU and 4.2 / 5.7, 3.1 / 4.3 and 2.1 / 3.1 ms in WebGL2, in high, medium, low order at the resolutions above. With `--scape reef --fish 300 --auto` at 2304 x 1440 high, WebGPU averaged 59.9 fps (0.2% late) and WebGL2 60 fps (0% late). Neither run measures a base M2 or a physical phone.

## Nice to have

- Feeding. Drop a pinch of food at a chosen point with a click or a tap. Let the particles drift and sink in the existing current. Nearby fish should notice, turn, intercept a particle at the mouth and return to the school. Limit the portions and reuse consumed particles. Check this with 300 fish, including free and fish cameras.

### 2026-12-20 | Orbit regression

On Apple M4 Max, the paced 1440 x 900 Chromium run (2304 x 1440 render buffer, high, scale 1) with 300 fish measured 60 mean fps, 16.8 ms p99 and 0% late frames on WebGPU and WebGL2. This held for stationary Ryuboku before and after the camera changes and for a moving Nemea run with `--alien --spin`. The latter drags continuously for ten seconds through more than one revolution and across the waterline. This is a desktop result. Mobile navigation tests emulate touch and viewport sizes only.
