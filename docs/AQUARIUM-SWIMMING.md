# Individual fish locomotion

2026-12-19. The six large fish retain their original Pisces crosses, forms and target hues. In `shoal.ts` each chooses a foraging destination, a pace and whether to linger. Choices are keyed by the inherited motion field, journey and bout. Body length (BL) is the nominal length before ornaments and fin extensions.

The [reference aquarium](https://cda-social.github.io/aquarium/my-tank.html) and its [published movement module](https://cda-social.github.io/aquarium/assets/school-d5aLSKss.js) distinguish cruising, coasting, hovering and turning. These behavioural distinctions informed the controls. The steering, wave transport and parameter choices here are original.

## Swimming by body type, 2026-12-22

[`gaits.ts`](../src/aquarium/gaits.ts) gives each species a mode and [`stream.ts`](../src/aquarium/nature/stream.ts) turns it into motion. Speed is stride length times tail beat frequency, so the tail never slips against the water. Curvature follows the path actually swum.

| Mode | Who | What it does |
|---|---|---|
| tail | tetras, danio, rasbora, livebearers | smooth bouts of beats, then a glide |
| row | tangs, wrasses, chromis, damsel | pectoral oars below 2.1 lengths/s, tail above. The body bobs with each pull |
| disc | angelfish, discus, gourami, ram | hovers, pivots slowly, single tail strokes, stops quickly |
| waddle | clownfish | much tail and head swing for little way, never quite still |
| hang | hatchetfish | hangs under the surface, dashes |
| hop | cory, loach | rests on the bottom, hops, a rare dash to the surface for air (`rites.ts`) |
| cling, crawl, perch | oto and bristlenose, mandarin, fire goby and gramma | holds on, creeps over sand, keeps station and darts |

- Bluegill row at 1.2 Hz at 0.3 lengths/s and 2.1 Hz at 1 length/s ([Gibb et al. 1994](https://sites.harvard.edu/glauder/files/2022/03/Gibb.et_.alPect.fin1994.pdf)). The oars follow that line up to 2.1 lengths/s.
- Angelfish row with alternate pectorals ([Blake 1979](https://cob.silverchair.com/jeb/article-pdf/82/1/255/3275898/jexbio_82_1_255.pdf)), and [juvenile damselfish](https://sicb.org/abstracts/alternative-patterns-of-fin-based-locomotion-fin-coordination-and-gait-transitions-in-juvenile-fishes/) alternate until about 3 lengths/s. Tangs and wrasses pull both together here. These figures come from abstracts and search excerpts, the full papers were not read.
- We found no published kinematics for clownfish. Their waddle, and all timings not cited here, are judged by eye.
- Escape turns are capped at 13 rad/s. Ignota fish use the same modes at about half the tail beat, with wider turns and longer pauses.

## Current implementation, 2026-12-21

The [Godot tutorial](https://docs.godotengine.org/en/stable/tutorials/performance/vertex_animation/animating_thousands_of_fish.html) illustrates the four contributions separately. [WebGL Aquarium](https://github.com/WebGLSamples/WebGLSamples.github.io/blob/master/aquarium/aquarium.html) and [Gates](https://www.cs.ubc.ca/tr/2001/tr-2001-19) also describe travelling waves. [Frankiezafe](https://github.com/frankiezafe/Fish-shader/blob/master/addons/fish-shader/shader/fish.tres) uses additional per-axis controls. We implemented the Godot sequence independently in [Three.js TSL](../src/aquarium/fish.ts) for the small schools and all six large reef fish.

- In Ignota the nose points along +X. Translate in Z and pivot around Y with a common cosine. Then displace Z by a travelling wave and blend with a rotated YZ cross section for the twist. Both travelling components use the same longitudinal phase and smooth mask. The fin roots keep their attachment and long streamers continue beyond the fork.
- At full strength, lateral offset is -0.02 lengths and pivot runs from 0.062 radians (deep bodies) to 0.104 (clownfish), 0.0725 for the tetras. The main wave spans 1.83 radians per body length, with 0.183 displacement and 0.167 radians of roll. For Petitella the mask starts at 0.16 lengths, the phase spans 2.18 radians, displacement is 0.205 and roll is 0.182. Other species run from 1.4 to 2.43 radians. The mask reaches full strength at 1.12 lengths. The tail fin trails its stalk by up to 0.4 radians at the free edge. Two half-interval chords approximate the shortening of the projected spine during a bend. The normal correction uses the derivative of the mask and the phase.
- See "One soft curve" below for why the delay is short. Petitella has a 0.81 tempo multiplier. The [WebGL aquarium](https://github.com/WebGLSamples/WebGLSamples.github.io/blob/master/aquarium/aquarium.html) provides a useful wavelength comparison. [FishSim](https://github.com/nerk987/FishSim) illustrates paired fin control in hovering fish. The [flume recordings](https://www.nature.com/articles/s42003-020-01521-z) motivate alternating thrust and coasting. The selected constants are Ignota animation parameters.
- The [thirty other studies](AQUARIUM-SPECIES.md) have individual wave, rowing and tempo parameters. They share one shader and navigation solver.
- The [swim clock](../src/aquarium/fishMotion.ts) integrates speed-dependent frequency and filters effort. Each instance keeps its phase across coasts, lens changes and transfers between levels of detail. Mesh deformation happens in the vertex shader. The simulation still computes navigation on the CPU. No pose texture or per-fish bone palette is uploaded.
- The shader trades exact arc-length preservation for a continuous visual wave. There is no simulated hydrodynamic force. Earlier measurements of the fitted burst solver below cannot validate this shader.
- Run `node tools/aquarium-anatomy.mjs`, `node tools/aquarium-motion.mjs` and `node tools/aquarium-stream.mjs 60` with and without `--alien`. These check clocks, instance data, geometry and navigation. The local motion study uses the production fish shader with a controlled speed and turn, separate from the actual tank.

## Independent fins, 2026-12-22

`poise()` in `stream.ts` gives every fish four fin poses, uploaded as `fishFins`: left pectoral, right pectoral, median fins raised, tail fanned. The vertex shader rotates each ray around its own root.

- Braking opens both pectorals and the pelvics, raises the back and fans the tail. On a turn the inner pectoral digs in alone. At speed everything folds.
- Now and then one fin flicks by itself. Chases raise the median fins fully. Fins open about twice as fast as they close, and Ignota wings move at a third of that pace.
- The mesh holds each back fin fully raised, and folding turns the rays back from there. Long rays turn by less towards the tip, so they bow in one curve instead of rippling like cloth.
- Long veils and the angelfish sail fold less than a short dorsal. The six large reef fish have one braking pose for both sides, carried in the spare channel of their breath uniform.
- The poses and their timings are artistic choices, not measurements.

## One soft curve, 2026-12-22

The owner found the motion in the [Godot tutorial](https://docs.godotengine.org/en/stable/tutorials/performance/vertex_animation/animating_thousands_of_fish.html) very natural. We had its four motions but not its proportions: its wave is delayed by 1 radian over the body, ours by 3.19 to 5.78. That puts nearly a full S on a small fish, which reads as wriggling.

Three versions were filmed on the same mesh, clock and path: ours, the tutorial's proportions, and one between.

| Tetra, cruising | Delay | Changes of bend along the body | Head sweep | Tail sweep |
| --- | --- | --- | --- | --- |
| Before | 4.35 rad | 1.17 | 0.015 lengths | 0.13 lengths |
| Tutorial proportions | 1 rad | 0.75 | 0.030 | 0.12 |
| Chosen | 1.83 rad | 0.79 | 0.019 | 0.15 |

- The tutorial's own delay keeps body and tail almost rigid together, so on a detailed fish the tail looks like a hinged board. The chosen delay gives the rear half one soft curve and lets the tail fin finish it.
- The fan of the tail trails its stalk, up to 0.4 radians at the free edge. [FishSim](https://github.com/nerk987/FishSim) also separates tail fin from stalk, by about a quarter beat. At 0.7 radians and above ours flopped on escapes.
- Beats are 22% slower and each carries the fish 28% further, so speed hardly changes (Petitella median 0.49 to 0.50 lengths/s). The tutorial clip lasts 2.08 s, far too slow for a 3 cm tetra: its calm comes from shape more than from rate.
- The surface normals used the wrong sign for the phase part of the slope, so light on the flanks did not follow the bend. Fixed.
- Kept: integrated phase, one manner per body type, length compensation, thrust tied to the tail.
- Ideas only were taken from the references. No code was copied or translated. The table comes from the wave formula at 0.6 strength. The constants are chosen by eye, not measured on animals.

## Historical models and measurements

The sections below document earlier experiments, including the now offline solver in `nature/spine.ts` and `nature/stroke.ts` retained for the film comparison.

### Historical swimming mechanics

- **Cruising.** [Di Santo et al., Fig. 3 and methods](https://par.nsf.gov/servlets/purl/10337194) studied 44 species. The pooled peak-to-peak fit `A(u)/BL = 0.05 - 0.13u + 0.28u²` explains 59% of variation. In `fishMotion.ts` each side gets half this excursion aft of 61% BL. We deliberately limit the snout to 0.01 BL peak to peak. The anterior 22% translates together on straight swims and blends into the body wave behind the gills. Wavelength interpolates between reported group medians of 1.14 and 0.75 BL.
- **Propulsion.** The [same study](https://doi.org/10.1073/pnas.2113206118) reports a median Strouhal number of 0.29 with an interquartile range of 0.24 to 0.35. Steady swimming targets 0.270 to 0.312 according to vigour. Frequency is `St * speed / 0.20` for smoothed speed in BL/s, limited to 0.58 to 3.5 Hz. Excursion falls during glides, deceleration and turns. [Red-nose tetra experiments](https://www.nature.com/articles/s42003-020-01521-z) motivate variable propulsion duty. The bout durations here are tuned for our fictional species.
- **Station holding.** [Satterfield et al.](https://doi.org/10.1111/1365-2435.14227) observed station holding in 16 of 48 reef fish species. [Di Santo et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC12280926/) observed continuous pectoral activity in hovering fish. Our animals vary in their propensity to pause. On a pause the axial wave subsides while the paired fins keep sculling.
- **Turning.** [Drucker and Lauder](https://pubmed.ncbi.nlm.nih.gov/11171296/) measured asymmetric pectoral timing and forces. [Clark and Tytell](https://pmc.ncbi.nlm.nih.gov/articles/PMC13134547/) observed snout and tail angular velocities peaking at different times and larger inside fin amplitudes during rapid turns. We commit to the more open side of a reversal, decelerate towards 0.29 BL/s and turn at a bounded angular velocity. Four successive filters delay curvature towards the tail. Peak body heading rates differ from measured snout rates.
- **Separation.** Every fish observes the previous frame before any fish moves. Relative velocity predicts a close pass up to 1.48 s ahead. Braking and small vertical and lateral corrections avoid repeated full-body turns. Added residents without velocity data count as stationary for this prediction.

### Historical numerical checks

For seed 4821 each of six genomes ran at 0.4, 1.0 and 1.6 BL/s for 30 s at 120 Hz. Effort was 0.7. After 2 s settling, 18 s of straight swimming preceded 10 s of sinusoidal steering. Across 64,800 CPU updates the maximum absolute error in summed length of all 32 segments was below 4e-16 BL. Straight runs gave St 0.277 to 0.310. At 1 BL/s beat rates were 1.38 to 1.55 Hz and peak-to-peak excursions were 0.01 BL at the snout and 0.20 BL at the tail.

Nine free-swimming trials used all six fish with no extra residents for 240 s each. Seeds 4821, 77 and 109 ran at 60 Hz, seeds 3150, 91783232, 8026408 and 902 at 30 Hz, and seeds 124875 and 111 at 120 Hz. Trial means were 0.33 to 0.36 BL/s during turns above 1.5 rad/s and 0.72 to 0.76 BL/s on straight runs below 0.3 rad/s excluding holds. Fish spent 4.2% to 7.1% of samples below 0.1 BL/s. Minimum centre separation was 0.388 world units. In the three 60 Hz trials all spine nodes stayed inside the side, front and back panes.

These historical kinematic checks cover the large fish. The smaller reef schools now share the instanced spine solver described below. They do not establish mesh clearance for every fin or simulate wakes and fluid forces.

### Historical instanced spines

The planted tanks and the small reef fish use the same solver. Every fish, including a distant one, retains a swimming phase and a sequence of turns. A separate [24-segment construction](../src/aquarium/nature/spine.ts) walks a unit tangent along the body. The instanced renderer reads positions and rotations from a pose texture. This preserves length through changes in curvature. The [stream tests](../tools/aquarium-stream.mjs) measure the school independently from the reef trials. See the [freshwater notes](AQUARIUM-NATURE.md) for the distinction between animal observations and simulation parameters.

### 2026-12-21 | Recruitment and release

The travel time of a turn and the decay of a swimming stroke are independent. Steering interpolates between two filtered angles. A latched sequence of tangent angles determines how the posterior body bends and relaxes. The tail can finish a stroke as the front of the fish begins to glide. The pectoral blades continue rowing on their own clock and feather on recovery. The six large fish retain the 32-segment solver with delayed release.

[Calovi et al.](https://arxiv.org/abs/1703.03801) motivate deciding at the start of a burst. The interval, lateral bias, vertical bias and occasional foray are deterministic draws per fish and kick. The target direction leads the centre of mass, with limited side thrust during a bank. Short range separation remains active between species. Attention is restricted to the same species. These are kinematic design choices, not estimates of hydrodynamic force.

### 2026-12-21 | From overhead footage to the spine

[Red-nose tetra flume experiments](https://www.nature.com/articles/s42003-020-01521-z) found that time spent producing thrust increases with imposed speed, with comparatively stable oscillations during active swimming. That is why demand selects a complete flick, stroke or sprint and a separate rest interval. It never restarts a kick halfway through. The [profiles](../src/aquarium/nature/stroke.ts) are original smoothed angular controls. Motion at the edge persists after the trunk straightens. Turning adds delayed curvature, motivated by [Howe et al.](https://blogs.uakron.edu/astleylab/wp-content/uploads/sites/1471/2021/01/howe2020.pdf). Filtered heading commands damp sudden changes of neighbour. Freshwater integration subdivides long frames at 1/60 s or less before a single pose upload.

[Dong et al.](https://engineering.jhu.edu/fsag/wp-content/uploads/2014/06/2010_dong.pdf) reconstructed a bluegill pectoral fin from tracked rays. The margins lead the centre during opening. Our vertex shader rotates rays around their bases with a lag along each ray and across the web. Banking changes the relative opening and timing on each side. Dorsal, anal and pelvic fins flex separately. Ray timing, drag, thrust, variation by species and streamer flexibility are artistic approximations. The pectoral study concerns a different species.

[Fish Simulator](https://github.com/ThomasMullen/fish_simulator) demonstrates converting tail angles to coordinates. [Parametric Fishes](https://github.com/anselm/parametric-fishes) demonstrates phase and fin attachment on a moving backbone. These are implementation references. Evidence of a behavioural response comes from separate work. [FishSim](https://www.chemie-biologie.uni-siegen.de/biologie/fachgruppen/oekologie/witte/publikationen/gierszewski_et_al_2016_the_virtual_lover_ii.pdf) reported comparable female molly responses to animated, video and live males in a preference experiment. [Escobedo et al.](https://doi.org/10.1371/journal.pcbi.1014544) compared pair dynamics and tested closed-loop interactions of real and virtual fish. Neither experiment tests Ignota, detailed fin kinematics or human perception of a large school.

#### Reproducing the comparison

Use the paper's three supplementary AVI files in [the order specified by the authors](https://static-content.springer.com/esm/art%3A10.1038%2Fs42003-020-01521-z/MediaObjects/42003_2020_1521_MOESM7_ESM.pdf). Keep them outside the product as tetra-4.avi, tetra-5.avi and tetra-6.avi. With FFmpeg on PATH, run the following from the project root.

```sh
node tools/aquarium-traces.mjs review/kinematics/reference review/kinematics/traces.json
node tools/aquarium-anatomy.mjs
node tools/aquarium-stream.mjs 60
node tools/aquarium-stream.mjs 60 --alien
node tools/aquarium-motion.mjs
```

The [comparison tool](../tools/aquarium-traces.mjs) measures contrast centroids in 910 overhead frames per film, smooths the midline and samples 25 locations along its arc. Length uses a single 63rd percentile of detected lengths per film to reduce sensitivity to a faint tail tip. We assume each consecutive frame represents 1/400 s as in the recording methods. The AVI playback clock is 100 fps. Temporal subsampling, if present, would change the inferred physical timing.

To design controls we estimated tangent angles over eighths of the arc, subtracted pre-bout offsets, reflected beats onto the same side and averaged aligned samples. We simplified these by hand at 20 ms spacing, keeping the skull rigid and returning to rest. Cubic interpolation across space and time produces the 24 segment angles at 2 ms spacing. Runtime uses linear interpolation between these samples.

| Speed (BL/s) | Design events, zero-based frame numbers | Other events used for comparison |
| --- | --- | --- |
| 0.66 | 85, 194, 312 | 408, 516, 612, 708, 804 |
| 1.15 | 114, 251, 376, 524, 616 | 763 |
| 1.90 | 466, 597, 727 | 82, 853 |

The observable is lateral position at 23/24 length relative to 9/24, with its temporal mean removed. Use 77 samples from 24 frames before the chosen peak through 52 frames after it (190 ms). Compare with the actual spine solver at nominal rate, unit strength and zero steering. Event, gait, phase and side were chosen manually. No amplitude or time scaling was fitted per comparison. The median Pearson correlation was 0.870 (range 0.562 to 0.986). Median RMS error was 1.05% of body length (range 0.65% to 2.42%). At frame 612 the small stroke had almost the expected span but a substantially different recovery. At frame 763 correlation reached 0.986 while the model still underestimated excursion (15.27% vs 17.29%).

These are descriptive checks on other bouts from the same three recordings. All speeds are represented unequally. The method does not test unseen animals, other species, propulsion physics, the timing chosen by live navigation, fin contours or perception. The silhouettes include image noise and possible foreshortening. Rendered comparisons use a fixed 60 Hz step and different trajectories. Live performance is measured separately.
