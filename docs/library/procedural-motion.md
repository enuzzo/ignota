# Movement studies for land and the microscope

2026-12-13. A twenty second shot in [tools/motion-lab](../../tools/motion-lab/).
The three movement models take a time in seconds. Only the views import three.js or use a canvas.
All three read a fixed seed of 2102206390 using the project's hash. This is a laboratory
sequence, independent of the organism at that address. No production entry point imports it.

## What to transfer, in order

1. **A travelling gust in peripheral vegetation.** Start with the broad bend in
   [understory.ts](../../src/render/understory.ts#L43). Store each tuft's root and
   relative height once, assign stones zero flexibility, and drive the existing merged
   mesh in its vertex stage from one shared time. Keep the corridor mask. Test one patch
   against still foliage under the real lens, then on an M1. Avoid the per-plant
   convolution below at forest density. Keep the focal flowers, their attachments and
   bounds in [garden.ts](../../src/flora/garden.ts#L1058) unchanged until the same
   pose can drive flower, shadow and focus during pause and replay.
2. **Two flagella on a new free swimmer.** Couple a clearly visible phase mismatch
   to the turn, allow a long straight section, then restore the paired stroke. Keep
   the established [ciliary wave](../../src/micro/plankton.ts#L111), attached
   preparations, rolling helix and [passive particles](../../src/micro/specimen.ts#L100).
   The lab's plane is a view for reading tracks, not a rule for every specimen.
3. **One walking visitor on a known patch.** The [land path](../../src/main.ts#L344)
   holds the subject at rest. A visitor needs its own transform and a surface query
   including the placed mesh, scale, [relief](../../src/render/ground.ts#L273),
   stones and [moss](../../src/render/landStage.ts#L139). Check reachable touchdown,
   body clearance and missing support there before allowing travel on arbitrary terrain.
   Reuse the foot states on eight legs only with a different coordination schedule.
4. **Keep the existing bell stroke and fish steering.** The
   [bell controller](../../src/motion/behaviour.ts#L158) already separates squeeze,
   release and recovery thrust. Revisit length constraints only after measuring a
   tentacle stretching. A caterpillar would need sequential grips along its abdomen.
   Neither a whole-body slide nor the six-leg schedule produces that effect.

## Reading notes

V means the article, documentation or project page was available. S marks indexed
paper passages, abstracts or figure descriptions where direct access was limited.
The timings and geometry below are original animation choices. No third-party code,
artwork, motion data, solver or runtime was incorporated.

| Source | Observation and choice |
|---|---|
| V [NeuroMechFly v2](https://www.nature.com/articles/s41592-024-02497-y) ([author copy](https://gizemozd.github.io/assets/pdf/2024_neuromechflyv2.pdf)) and [FlyGym locomotion](https://flygym.readthedocs.io/latest/api_ref/examples/locomotion.html) | Rhythms and contact feedback solve different problems. A known pebble needs only a foot schedule. Obstacle feedback would matter on a changing surface. |
| V [Mendes et al.](https://elifesciences.org/articles/00231) ([archive](https://pmc.ncbi.nlm.nih.gov/articles/PMC3545443/)) | Stance time varies more with speed than swing duration. Vary timing continuously inside a walking bout. The flat, straight walks do not prescribe a climb. |
| V [Schilling and Cruse](https://journals.plos.org/ploscompbiol/article?id=10.1371%2Fjournal.pcbi.1007804) and [NeuroWalknet](https://github.com/hcruse/neuro_walknet) | A neighbour in swing can inhibit lift. Start the hind foot slightly earlier and keep a supporting tripod. Consider a local release rule when an expected foothold is absent. |
| V [Aristidou and Lasenby, FABRIK](https://www.andreasaristidou.com/FABRIK.html) and [Joensuu, Unity demo](https://github.com/jerejoensuu/procedural-animation) | Separate placement from joint solving. A two-link knee has a closed form. Reserve iterative reaching for longer chains. |
| V [Sousa, GPU Gems 3, chapter 16](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) | Separate whole-plant response from blade detail. Keep the local phase and stiffness stable across frames. |
| V [Zioma, GPU Gems 3, chapter 6](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees) | Carry parent rotation to children. Remove fine flutter first with distance. |
| V [Habel et al.](https://www.cg.tuwien.ac.at/research/publications/2009/Habel_09_PGT/) and S [paper](https://www.cg.tuwien.ac.at/research/publications/2009/Habel_09_PGT/Habel_09_PGT-draft.pdf) | Integrate a curved stem using a varying tangent. Pass that tangent to each attachment. Full spectral precomputation is unnecessary here. |
| V [Tadrist et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC6000177/) | Flutter saturates while larger branches take over in strong wind. Apply a bounded envelope to the fine roll. |
| S [Berg and Brown](https://www.nature.com/articles/239500a0) ([archived paper](https://www.nemenmanlab.org/~ilya/images/f/f8/Berg-brown-1972.pdf)) | Three-dimensional tracks show sustained runs interrupted by short changes of heading. Use distinct intervals and a small shared drift. |
| V [Polin et al., abstract](https://wrap.warwick.ac.uk/id/eprint/63048/) and S [paper](https://drescherlab.org/files/2009_Polin_etal_science.pdf) | A sustained mismatch between the two beats accompanies reorientation. One extra cycle on the leading side is a visual convention for this shot. |
| V [Sims, reaction-diffusion](https://www.karlsims.com/rd.html) | Gray-Scott evolves a pattern. Keep this possible pigment layer independent of locomotion. |
| S [Lin and Trimmer](https://pmc.ncbi.nlm.nih.gov/articles/PMC2974084/) | Future larva study. Alternate gripping and release along the body, with a rear-to-front compression wave. |
| S [Gemmell et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC3816424/) | Recovery can add propulsion during relaxation. Preserve the existing secondary impulse. |
| V [Macklin et al., XPBD](https://mmacklin.com/xpbd.pdf) | Compliance scaled by the squared time step can control stretch in a future chain. The experiment has no such dependency. |

The [FlyGym repository](https://github.com/NeLy-EPFL/flygym/blob/main/LICENSE)
lists Apache 2.0. [NeuroWalknet](https://github.com/hcruse/neuro_walknet/blob/608f6e728b95dc8a173b092319f1206d7ee4eb71/LICENSE)
lists GPL 3.0. No explicit reuse grant was evident in the
[Unity demo overview](https://github.com/jerejoensuu/procedural-animation/blob/b8f0186d0391cb5247af293d63df37f37d3cdf36/README.md).
These repositories were consulted for design only.

## Reproduce

Run `npm run dev` and visit `/tools/motion-lab/?t=6.5` at the local server.
Append `&pause` for a still and `&webgl` to force WebGL2. The slider seeks and
pauses. Space toggles playback outside buttons. Restart preserves the selected speed.
The end cuts to the initial positions. Only the wind field is periodic across this cut.
Reduced motion starts paused.

```sh
npx tsc --project tools/motion-lab --noEmit
node tools/motion-lab/check-walk.mjs
node tools/motion-lab/check-wind.mjs
node tools/motion-lab/check-swim.mjs
node tools/motion-lab/qa.mjs --full
```

### Three checks for this seed

- **Ground.** The height function gives the vertical intersection on one smooth
  surface. A toe holds one world position throughout stance. Swing follows the
  local height plus a raised arc. The knee lies on the intersection circle of
  spheres of radii 0.51 and 0.78 around the hip and toe. Reject invalid joint angles
  in the test. Over 4,801 poses at 240 Hz, the minimum support count was three,
  the maximum planted drift was zero, and 23 of 108 landings rose more than 0.01
  above the plain. Every leg supported the body on the pebble. This is a prescribed
  path with kinematic checks, without a force solver or collision recovery.
- **Air.** The front moves at 2.2 world units/s across roots spaced 2.85 apart.
  Finite damped responses sampled at 24 Hz drive the stem and then the petiole.
  The arrows show local wind. The table gives peaks sampled at 60 Hz. Roots and
  branch bases had zero drift over 1,201 poses. Maximum segment error was below
  1e-12. Blade roll speed fell from 5.63 to 6.19 rad/s RMS in moderate air to
  1.91 to 1.96 rad/s in strong air.
- **Slide.** Four seconds of fading tracks, with dots 0.25 s apart, reveal the
  slow pivot and wider spacing during a run. Turn off organisms to hide both the
  bodies and the state label. A check on positions alone uses 100 ms chords of
  the 120 Hz tracks. It found four turns for the alga and 14, 15 and 15 for the
  three rods. The mean chord/path ratio in a four-second window was 0.785 for the
  alga and 0.512 to 0.595 for the rods. The flagella returned to synchrony after
  each of the four turns. These are trajectory checks, not a human recognition study.

| Peak in seconds | Left | Middle | Right |
|---|---:|---:|---:|
| Wind | 7.73 | 9.03 | 10.32 |
| Stem tip | 8.03 | 9.43 | 10.67 |
| Petiole relative to stem | 8.17 | 9.57 | 10.82 |

## Rendering check

Isolated headless Chrome on Apple M4 Max. The lab uses three.js on the ground
and Canvas 2D for the slide and arrows. The desktop viewport was 1440 x 900
at ratio 2. The portrait viewport was 390 x 844 with touch, ratio 3 and the
lab's canvas cap of 2. Desktop WebGPU ran the entire sequence in real time
and again over 80 seconds. The other paced cases ran five wall seconds at
each speed from t = 7 s. No console or page errors occurred.

| View | Backend | Mean fps at 1x | Mean fps at 0.25x | Worse paced p95 gap (ms) | Unpaced median / p95 gap (ms) |
|---|---|---:|---:|---:|---:|
| Desktop | WebGPU | 60.0 | 60.0 | 16.8 | 0.6 / 1.1 |
| Desktop | WebGL2 | 60.0 | 60.0 | 16.8 | 0.7 / 1.4 |
| Portrait | WebGPU | 60.0 | 60.0 | 16.8 | 0.6 / 1.0 |
| Portrait | WebGL2 | 59.8 | 60.0 | 16.8 | 0.6 / 1.0 |

The unpaced column measures animation callback intervals in a separate
three-second run with Chrome's frame limit and GPU vsync disabled. It includes
submission and queue effects. It cannot isolate GPU execution time. The script
also checks seeking, wrap, rate, touch, switching from follow to wind, hiding
the organisms and selecting silhouettes. Screens and timing rows stay under
`bench-out/motion-lab`.

The production control, `npm run bench -- --auto --phone --seed 2102206390`,
held 59.9 median fps before and after in all four cases, high tier at full
scale. The Pages app bundle matched the previous build byte for byte.
An M1 and a physical phone remain unmeasured. Keep the cast at this size
until measuring with the production lens on those devices.
