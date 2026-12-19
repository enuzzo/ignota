# Vita Ignota, 2026-12-12

## Verification

- TypeScript and production build passed. Lantern intersection check: 48 seeds times 10 phases, zero crossings.
- Compared 2048 single genomes and 2048 hybrids to the pre-round source at 4debf3b. No field differences. This checks genetics, not pixels. Run `node tools/biomes.mjs` for seed boundaries, filters, links, crosses and epithets.
- Isolated Chromium, Apple Silicon, both rendering backends. Checked 390 x 844 touch simulation, filter persistence, hash changes, land to microscope to macro transitions, crosses, lens mount and calibrated JPEG download. Desktop QA is not a physical phone test.
- Compared eye detail, anemone corolla, detector relief and motion to local targets. The visual review judged improvements individually. A pass on the eye does not certify the whole veiled specimen. The first microscope model and two earlier filter treatments failed review. The six-part ballot and private studies stay outside version control.

## Frame intervals

`npm run bench`, 1280 x 800 CSS pixels at device scale 1.5. Each triple is high / medium / low. First run is display paced. Second run disables browser pacing. Intervals measure animation callbacks, not GPU completion. In particular sub-millisecond WebGL2 medians with long tails indicate queued work, not effective kilohertz rendering. The comparison is a workstation sample, not a hardware guarantee. Some QA captures overlapped the runs.

| Seed | Backend | Median fps | Paced scale | Paced p99 ms | Unpaced median ms | Unpaced p95 ms |
|---|---|---|---|---|---|---|
| Baseline 4821 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 10.6 / 6.1 / 2.2 | 13 / 8 / 2.9 |
| Baseline 4821 | webgl2 | 59.9 / 59.9 / 59.9 | 0.8 / 1 / 1 | 33.4 / 16.8 / 16.8 | 13.2 / 11.1 / 4 | 30.4 / 13.7 / 6.4 |
| 4821 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 10.2 / 6.2 / 2.2 | 12.9 / 7.9 / 2.9 |
| 4821 | webgl2 | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 13 / 9.5 / 3.3 | 29.8 / 13.2 / 6.6 |
| 1000000001 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 1.2 / 1.2 / 0.7 | 1.7 / 2 / 1.2 |
| 1000000001 | webgl2 | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 2.3 / 0.2 / 2.1 | 2.8 / 2.7 / 2.7 |
| 1000010 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 12.1 / 9.6 / 5.4 | 14 / 11.1 / 6.9 |
| 1000010 | webgl2 | 59.9 / 59.9 / 59.9 | 0.85 / 0.95 / 1 | 16.8 / 16.8 / 16.8 | 0.7 / 0.8 / 9.5 | 31.7 / 30.2 / 25.1 |
| 100049 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 3.9 / 2.8 / 1.5 | 4.6 / 3.3 / 1.9 |
| 100049 | webgl2 | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 5.6 / 4.2 / 3 | 6.9 / 4.9 / 3.9 |
| 100405 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 5.1 / 3.5 / 2 | 6.7 / 4.4 / 2.5 |
| 100405 | webgl2 | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 6 / 4.4 / 3 | 7.3 / 5.7 / 3.6 |

The baseline uses the default seed. The repeat on 4821 predates the final eye and lip tracking change. The final 100405 run includes tracking, the export adjustment and the final epithets. WebGL2 on the desert still needs profiling on a quiet machine. The pacer reduced resolution, and high unpaced p95 exceeds one display interval.

## Remaining work

- SEM approved in T03. Live microscopic families remain future work. The sensor sweep is a display effect. Only the macro lens uses the GPU depth autofocus.
- Umbra now has a dedicated range in the private T04 build. Its head transition, the veiled animal's pointed fins and orbital pigment, and the curler's jaw still need work. See REFERENCE-MATCH for the sampled gaps.
- The anemone has an open throat only. Improve the cleft shading, soil contact and variation in the hook profile. Revisit the other plants and moss independently.
- The motion study covers a bell. There is no walking animal, planted-foot solver or full set of matched videos yet. Do not infer a pass for other gaits or a physical iPhone.

## T04 follow-up, 2026-12-12

Typecheck, production build, 480 lantern poses, tools/biomes.mjs and tools/umbra.mjs
passed. Six Umbra seeds were tested for common rim positions, normals, thickness and
deformation inputs. This does not rule out contact between moving tips.
The isolated Chromium review checked the three revised subjects on WebGPU and forced
WebGL2, plus touch emulation and video playback on the private host.

The standard npm run bench baseline (#1685, veiled) and revised specimen (#2000001685,
Umbra) both held 59.9 fps in all six desktop runs. These are different specimens, so the
figures are budget checks only. Uncapped frame time in ms, median / p95:

| Backend | Baseline high | New high | New medium | New low |
| --- | --- | --- | --- | --- |
| WebGPU | 6.4 / 9.6 | 3.4 / 6.5 | 2.5 / 5.6 | 1.4 / 4.4 |
| WebGL2 | 8.5 / 11.0 | 4.4 / 7.8 | 4.0 / 7.5 | 3.1 / 5.7 |

T04 review footage samples 150 frames per subject at 30 fps from controlled simulation
steps. It is separate from the live performance measurement. No physical phone test.

### 2026-12-12 | T05 Umbra

Run `npm run bench -- --seed 2000001685`. Median / p95 uncapped frame gaps in ms
for high, medium and low. All paced medians were 59.9 fps with zero errors.

| Backend | T04 high | T05 high | T04 medium | T05 medium | T04 low | T05 low |
| --- | --- | --- | --- | --- | --- | --- |
| WebGPU | 4.6 / 9.0 | 2.7 / 6.8 | 2.7 / 7.0 | 1.9 / 5.1 | 1.5 / 3.7 | 1.1 / 2.7 |
| WebGL2 | 4.2 / 5.3 | 3.6 / 4.6 | 3.7 / 6.6 | 3.3 / 4.3 | 3.0 / 5.5 | 2.2 / 3.5 |

Run `node tools/umbra.mjs` for the shared rim and `node tools/umbra-motion.mjs`
for arm sector clearance and fin ordering. Six specimens passed 120 sampled poses
each after narrowing the moving region near the eyes and rounding the mouth.
These checks cover Umbra only and cannot certify every possible animation.
Typecheck, build, biome and petal tests passed. The comparison uses controlled
30 fps playback. The touch viewport was simulated. Physical phones remain untested.

### 2026-12-12 | T06 Umbra

The same seed and benchmark as T05 gave 59.9 fps median across six cases,
zero errors. Uncapped median / p95 in ms from high through low were
2.8 / 8.7, 2.0 / 6.0, 1.2 / 3.7 on WebGPU and 4.2 / 7.5, 3.4 / 6.5,
3.0 / 5.6 on WebGL2. The review browser also ran during parts of this test.
Build, typecheck, shared rim and 720 sampled poses passed. The motion check now
measures midline and edge excursions at 39 percent of mantle length.
Tested simultaneous playback, zoom, comment export and the live private link
with simulated touch in Chromium. No physical phone measurement.

### 2026-12-12 | T07 Umbra

Seed 2000001685, same benchmark as T06, 59.9 fps paced median in all cases.
Uncapped median / p95 ms for high, medium and low were 2.7 / 7.8, 1.9 / 5.0,
1.0 / 2.9 on WebGPU and 4.1 / 5.2, 3.2 / 4.2, 2.4 / 3.5 on WebGL2.
No errors. No physical phone measurement. The build ran during part of the test.
Typecheck, production build, petal and Umbra tests passed. At 39 percent of
mantle length, check both spindle faces against both fin edges in 720 poses.
The profile images differ by four simulation steps. The three-quarter lens
study holds the same pose and changes camera distance with focal length.
Run `node tools/lens-macro.mjs` for 246 optical cases. Checked real WebGPU and
WebGL2 renders of the three lenses and macro views of seeds 2000001685,
1000010 and 100405.

### 2026-12-12 | V1 private field test and T08

Seed 2000001685, same desktop bench as T07. Paced medians 59.9 fps with
zero reported errors. Uncapped median / p95 in ms from high to low.

| Backend | Eyes only | V1 macro and camera changes |
| --- | --- | --- |
| WebGPU | 2.8 / 9.1, 2.0 / 6.3, 1.0 / 3.7 | 2.7 / 6.9, 2.0 / 5.1, 1.1 / 2.7 |
| WebGL2 | 4.2 / 7.4, 3.3 / 6.0, 2.7 / 4.6 | 3.6 / 4.6, 3.2 / 4.3, 2.2 / 3.6 |

The final portrait-only framing adjustment followed the desktop run. Measured
16.7 ms median and p95 over 94 frame intervals at 0.075 field width in a
390 by 844 WebGL2 medium viewport on the Mac. Physical mobile performance and
external connectivity from home remain untested. Build and timing runs partly
overlapped. Do not infer a speedup from the difference.

Checked live habitat changes, filter persistence, random draws, crosses,
SEM, the settings sheet, lens changes, macro, touch refocus, JPEG download
and the private comparison with comment export. Reviewed five portrait
poses after correcting the fin crop. The two macro surfaces use procedural
shading in rest space. The additional detail is not extra mesh geometry.

### 2026-12-12 | Pupil response

Run node tools/pupil.mjs for hold, light steps, startle recovery and frame
rate independence. Typecheck, build, biome, lens, rim, motion and petal
checks passed. Reviewed macro views of 100405 and 2000001685 on both backends.
Desktop bench, seed 2000001685, median 59.9 fps and no errors in six cases.
Uncapped median / p95 ms, high to low, after the iris changes.

| Backend | High | Medium | Low |
| --- | --- | --- | --- |
| WebGPU | 2.9 / 9.0 | 2.0 / 5.4 | 1.1 / 3.4 |
| WebGL2 | 3.9 / 6.6 | 3.4 / 6.5 | 2.1 / 3.7 |

Build and timing partly overlapped. See the preceding V1 results for baseline.

### 2026-12-12 | Living collections

- Rendered 9269111, 7978538, 1972421, 9704522, 1000000000, 2100000000,
  2100000002 and 2100000003 in Chromium on WebGPU and forced WebGL2. Checked
  the full view and a close approach. The curler eye has a shaded socket.
  Tap the crown before zooming for the close view of the stigma.
- The loading screen was inspected with the module download suspended. Checked
  habitat icons, family selection, Space and the settings sheet with mouse
  and emulated touch. No physical phone timing result is available.
- Run node tools/swimmer.mjs for two owner examples and a high curvature
  stress case. No nonadjacent fin triangles crossed in 61 poses per animal.
  This samples time and does not test all individual coat filaments.
- Run node tools/papillae.mjs for 64 builds and node tools/plankton.mjs
  for 432 poses. Minimum tested separations in local coordinates were
  0.000243 for the stigma and 0.00313 for the inclusions.
- Typecheck, build (480 petal poses), biomes, lens-macro, pupil and
  umbra-motion passed. The live namespace preserves old microscope links.

Desktop bench, 1280 by 800 viewport. Median paced fps 59.9 across the
three tiers on both backends for 9269111 and 2100000003. At high quality
uncapped WebGPU / WebGL2 median frame times were 9.4 / 12.4 ms for the
swimmer and 2.2 / 2.2 ms for the lobed cell. Some before runs overlapped
other checks. Do not interpret them as evidence of a speedup.

### 2026-12-12 | Garden macro and culling

On 1972421 at 1120 by 780 in Chromium, high quality, the automatic approach
at 0.102 field width pulled in the stigma with 340 of 19503 moss shoots
submitted on each backend. Checked the return to full framing and a manual
tap on the left petal, then a portrait pass on 1000003, 9704522, 1000010
and 1972421. No browser errors. The portrait run emulates touch on a Mac.

Run node tools/garden-view.mjs to check full-density bounds and stable
shoot indices through 0.42, 1, 0.7 and 1 density. The tested beds had 108
and 107 batches. Small dew beds retain their three original batches.

Desktop bench 1972421. All tiers on both backends had 59.9 median fps.
At high quality the paced WebGL2 size improved from 1536 by 960 to
1920 by 1200. Paced p99 was 33.4 ms before and 33.3 ms after. WebGPU
held 1920 by 1200 with a 16.8 ms p99. Uncapped high median / p95 ms
were 12.5 / 14.3 on WebGPU and 12.5 / 27.3 on WebGL2 in the last run.
Build work overlapped part of the run. These are individual measurements,
not a guarantee that every frame fits its slot.

### 2026-12-12 | Round 12, anticipatory gaze

Baseline 5a72b8c. Run `node tools/gaze.mjs` to replay 51 seconds per case,
including both turn directions, full and macro pose blends, a frozen clock,
interrupted glances and repeated taps on either side. The test reconstructs
both sight lines from the actual instance axes and checks world azimuth
against the same heads with fixed eyes. At shared times over 30, 60, 120 Hz
and uneven intervals up to 50 ms, maximum horizontal disagreement against
120 Hz was 0.220 degrees for 7978538 and 0.174 degrees for 2000001685.

- Matched captures used a fixed mood draw of 0.1, steps of 1/60 s, wide field
  and field widths 0.10 (curler) and 0.084 (Umbra Fuso). On the first frame
  moving more than 0.05 degrees horizontally per step, the glance led the
  first heading reversal by 0.60 s (8.68 vs 9.28) and 0.53 s (19.38 vs 19.92).
  Reviewed both flanks of the curler, its return at 38.43 s and a tap at 4 s.
  Body rotation and pupil drive matched across the paired clips. Eye motion
  is subtle in the full view. Highlights, pupil dilation and the brief focus
  pull on touch also appear in the baseline.
- The first review found weak Umbra anticipation and excessive excursion under
  rapid taps. Measured again after adding a relative lead, partial release and
  bounded compensation through the rebound. The curler stayed below 14 degrees
  in the same-side stress runs. A second independent review found no blocking
  sign or motion defect. The pauses remain intentionally long.
- Run `node tools/swimmer.mjs --dense 7978538 9269111`. No nonadjacent
  membrane triangles crossed in 901 poses per animal, including touch and
  recovery. Peak fin rates held at 0.2722 and 0.3253 Hz. The second animal
  has no eyes and is a swimming control. The ordinary three-seed run and
  720 Umbra poses also passed. Sampling does not certify all possible poses.
- Typecheck, production build, petals, pupil, biomes, lens-macro and Umbra
  rim checks passed. Checked all three animals on both backends in isolated
  headless Chromium, including manual refocus through a further approach
  with mouse and emulated touch. No console or page errors.

Run `npm run bench -- --seed 7978538` at 1280 by 800, device scale 1.5.
All six cases held 59.9 median fps with 16.8 ms paced p99, full tier
resolution and zero errors in both runs. Uncapped median / p95 in ms follow.
Some other checks overlapped the runs. These are desktop samples, not
physical phone measurements or evidence of a speedup.

| Backend | Tier | Before | After |
| --- | --- | --- | --- |
| WebGPU | High | 3.8 / 4.4 | 3.8 / 6.2 |
| WebGPU | Medium | 2.9 / 3.3 | 2.9 / 3.4 |
| WebGPU | Low | 1.7 / 2.0 | 1.7 / 2.0 |
| WebGL2 | High | 4.6 / 5.6 | 4.5 / 5.6 |
| WebGL2 | Medium | 4.0 / 4.7 | 3.9 / 4.7 |
| WebGL2 | Low | 2.8 / 3.5 | 2.8 / 3.4 |

## Curler flank wings, 2026-12-12

- Compare to ecd97f5 at aquatic seed 7978538. Replay the same turn from
  7.7 s through 13.56 s at 30 fps with a fixed mood draw of 0.1. Match the
  framing, camera, lighting and focus target in each pair. Compare the wide
  view, shoulder and overhead silhouette. Also inspect the reverse flank,
  underside and specimens 9120 and 8493. Review footage stays local.
- Early versions left a pale stripe along the root, near-identical triangular
  tips or a tight notch. Widen the shoulder, give the leading paddle a distinct
  profile and carry the bead rows onto the web. The last independent review
  found no blocking attachment defect. A rhythm remains in the small scallops
  and the leading wing covers part of the belly during the downstroke.
- The original frill test alone now sees only the crest on the curler. Refit a
  tree of triangle bounds at each pose. Test the crest against itself and the
  folded skin against the whole body and crest, excluding shared vertices.
  Verify the duplicated angular seam before treating the two copies as one.
  Check paired lift, lag and opposite normal slopes. The intended crest root
  inside the back and unrelated skin pairs are outside this test.
- Run `node tools/swimmer.mjs --dense 7978538 9269111 9120 8493`.
  Each had 901 sampled poses over 30 s including a tap at 4 s. No detected
  crossings. Each curler included 10852 wing triangles out of 57768 total.
  The ordinary swimmer 9269111 had 10728 frill triangles. Peak fin rates for
  the first two seeds remained 0.2722 and 0.3253 Hz.
- Run `node tools/swimmer.mjs 7978538 1001 9120 4156 2801 1179 7554 8493 4964 6324 9258 2072 9269111 456`.
  All passed 61 poses each. The extra curlers sample extremes of fringe,
  flare and coil count in both lobe counts among the first 10000 seeds.
  These are samples, not proof for all poses or all seeds.
- Typecheck and build passed, including 480 lantern poses. Gaze, pupil,
  lens-macro, biomes, Umbra seams and 720 Umbra poses passed. On isolated
  headless Chromium, checked WebGPU and WebGL2 at wide and eye scale for
  7978538, 9269111 and 2000001685. A click or emulated tap retained manual
  focus through another approach. No page or console errors.

Run `npm run bench -- --seed 7978538`. At 1280 by 800 CSS pixels and
device scale 1.5, all six cases held 59.9 median fps, 16.8 ms paced p99
and full tier resolution, with zero errors before and after. Uncapped
frame intervals in ms follow. Some CPU tests overlapped the second run.
WebGL2 high and WebGPU low showed longer uncapped tails. These desktop
measurements do not establish phone performance.

| Backend | Tier | Before median / p95 | After median / p95 |
| --- | --- | --- | --- |
| WebGPU | High | 4.2 / 7.6 | 3.6 / 4.1 |
| WebGPU | Medium | 3.1 / 7.7 | 2.8 / 5.4 |
| WebGPU | Low | 1.7 / 2.0 | 1.7 / 4.9 |
| WebGL2 | High | 4.5 / 5.5 | 4.9 / 9.4 |
| WebGL2 | Medium | 3.9 / 4.5 | 3.9 / 4.7 |
| WebGL2 | Low | 2.8 / 3.3 | 2.9 / 3.5 |

## Marine anatomy at reduced quality, 2026-12-12

Baseline 83f9a0d. Chrome on an M4 Max showed complete bodies in a live
sequence of 16 aquatic specimens at high quality. On the same release at
low quality, 151 lost one wing and one horn. The ring of 12 tentacles on
7 fell to 5. These were draw counts, independent of asset loading.

Run `node tools/marine.mjs` to repeat 1, 0.7, 0.42, 0.7 and 1 density
at far, macro and far scales. The baseline failed on 151 at 0.7. All 779
fitted ring organs and eyes across 17 specimens stayed in the draw range
after the fix. All three root coordinates were checked against the active
instance buffer. The scattered coat still thins, including the separate
oral tuft under the bell of 7. This checks the fitted geometry. The
collision pass can still omit a planned organ at every tier.

### Vertex diagnostic

To reproduce the angle probe in isolated Chrome, use this Playwright init
script before navigation with the current three.js version. It clips
vertices that evaluate atan2 at the origin, independently of the driver's
math optimizations. Treat the result as a fault injection. The actual
driver on the reported M1 has not been measured.

```js
await page.addInitScript(() => {
  const create = GPUDevice.prototype.createShaderModule;
  GPUDevice.prototype.createShaderModule = function (cfg) {
    let code = cfg.code;
    if (code.includes('@vertex') && code.includes('atan2(')) {
      if (!code.includes('return varyings;') || !code.includes('varyings.builtinClipSpace')) {
        throw Error('Unexpected vertex output');
      }
      code = code.replaceAll('atan2(', 'probeAngle(').replace('return varyings;',
        'if(hitOrigin){varyings.builtinClipSpace = vec4<f32>(0.,0.,2.,1.);} return varyings;') + `
        var<private> hitOrigin: bool;
        fn probeAngle(y: f32, x: f32) -> f32 {
          if(x==0.0 && y==0.0){hitOrigin = true;}
          return atan2(y, x);
        }`;
    }
    return create.call(this, { ...cfg, code });
  };
});
```

Open `?biome=aquatic&tier=high#7`, then 9 and 20. Confirm WebGPU via
`window.__ignota.backend()`. On the baseline the two bells and the wall
of the anemone disappear under the probe. On 7, 20800 of 23104 body
triangles had all three centres on the vertical axis. Check the ordinary
render alongside the probe and check 7978538 as an off-axis control.

### Desktop measurements

Run `npm run bench -- --seed 2707778`. At 1280 by 800 CSS pixels, DPR 1.5,
all six cases sustained 59.9 median fps at tier scale 1 with paced p99
16.8 ms and zero errors, both before and after. Uncapped intervals in ms
on the same Mac follow.

| Backend | Tier | Before median / p95 | After median / p95 |
| --- | --- | --- | --- |
| WebGPU | High | 8.7 / 11.1 | 8.7 / 11.6 |
| WebGPU | Medium | 5.2 / 7.2 | 5.3 / 7.3 |
| WebGPU | Low | 2.5 / 3.7 | 2.8 / 5.7 |
| WebGL2 | High | 11.3 / 14.8 | 11.1 / 28.8 |
| WebGL2 | Medium | 7.8 / 9.1 | 8.2 / 13.4 |
| WebGL2 | Low | 4.3 / 5.7 | 4.5 / 7.5 |

Two alternating repeats on uncapped high WebGL2 gave p95 of 18.5 and
27.8 ms before, 19.4 and 27.9 ms after. The last case finished at
1728 by 1080 instead of 1920 by 1200. The long tail varies in both
builds. For dense rows on 72, 2 and 7978538, extra low tier comparisons
at 1472 by 919 changed median time by at most 0.1 ms on either backend.
These desktop measurements do not establish M1 or phone performance.

### Regression checks

- Typecheck and production build passed, including 480 lantern poses.
  Gaze, pupil, lens-macro, biomes, Umbra seams and 720 Umbra poses passed.
  Both 7978538 and 9269111 passed 901 sampled poses each with no detected
  membrane crossings.
- In isolated headless Chrome, visited the 17 cases from the density test
  on low WebGPU, medium WebGL2 and high WebGPU with the diagnostic above.
  No page or console errors. Inspected motion for 151 on low WebGL2 and
  the simulated loss on 7, 9 and 20 alongside their corrected equivalents.
  Motion can drift between captures. The dark forms behind the bell of 7
  follow the tentacles through intact translucent tissue.

## Frame pacing and marine cost, 2026-12-12

Baseline 2caf64a. The reported laptop is an M1 running Chrome. All physical
measurements here were taken on an M4 Max. Neither a simulated interval nor
a Retina viewport emulates an M1 GPU.

- Run `node tools/pacer.mjs`. Sustained 20, 30, 40, 50, 55 and 58 fps
  triggered a first reduction in 1.02 to 1.05 seconds including startup.
  At a constant 30 fps the low tier was reached in 2.77 seconds. Tested
  60, 90 and 120 Hz, mixed cadence, a single long frame, a suspended tab,
  locked tiers, rollback, backoff and recovery after switching subjects.
- Run `node tools/marine.mjs`. All 862 fitted organs and eyes across 19
  cases stayed present. The scale sweep checks both mesh variants, both
  sides of the hysteresis band, original roots and unthinned high counts.
- A fixed-tier profile in Chrome ran at 1440 by 900 CSS pixels and DPR 2.
  The table shows the first visit to each specimen, uncapped, measured
  over 2.1 seconds after a 650 ms settle. Times are median ms before and after at high
  quality, drawing at 2160 by 1350. Main triangle counts exclude shadows.

| Seed | Triangles before / after | WebGPU | WebGL2 |
| --- | --- | --- | --- |
| 7922304 | 2864972 / 1031628 | 13.1 / 7.9 | 17.7 / 11.0 |
| 8232781 | 2427456 / 908656 | 8.7 / 5.6 | 12.0 / 8.2 |
| 2707778 | 1521684 / 633212 | 8.7 / 6.0 | 12.9 / 8.5 |

At low quality the steady WebGPU pass count fell from 22 to 19. On 7922304
the median fell from 4.1 to 2.5 ms on WebGPU and 6.1 to 3.8 ms on WebGL2.
Repeated switching retained no dispose listeners on the outgoing coat
meshes in this trace. Releasing every mesh in that draft introduced a
WebGL2 regression. Alternating 7 and 7922304 rebuilt three shader programs
per change. Retaining one detached mesh per shared surface material
eliminated recompilation on the seven warm switches. Time from changing
the hash to the first animation callback with the new title was 174 to
216 ms in the final build, 171 to 185 ms in the baseline and 312 to
358 ms with unconditional disposal. New specimens still take time to
generate and the first appearance of a material still compiles shaders.
The steady measurements exclude these transitions.

Run `npm run bench -- --seed 4250354`. At 1280 by 800 and DPR 1.5 all six
cases held 59.9 median fps before and after with full tier scale, 16.8 ms
paced p99 and no errors. The forced-tier run preceded the final unlocked
tier recovery and surface reuse changes. Uncapped median / p95 frame intervals in ms follow.

| Backend | Tier | Before | After |
| --- | --- | --- | --- |
| WebGPU | High | 6.1 / 8.2 | 5.5 / 7.2 |
| WebGPU | Medium | 2.4 / 3.0 | 2.4 / 3.0 |
| WebGPU | Low | 1.4 / 1.9 | 1.2 / 1.6 |
| WebGL2 | High | 8.3 / 11.8 | 7.4 / 12.6 |
| WebGL2 | Medium | 4.2 / 5.5 | 4.1 / 6.6 |
| WebGL2 | Low | 2.9 / 3.8 | 2.8 / 3.7 |

Run `npm run bench -- --auto --seed 7922304` for an unforced Retina
viewport. After 4.5 s to settle, the final build averaged 60.0 fps on
WebGPU and 59.8 fps on WebGL2 over 10 s at high quality, 2160 by 1350.
Intervals longer than 1.45 frames accounted for 0 and 0.3 percent
respectively. Both medians were 59.9 fps. Use `?biome=aquatic&fps#7922304`
in Chrome for an on-device check of frame time, tier and active size.

Typecheck and the production build passed, including 480 lantern poses.
The garden, gaze, pupil, macro lens, biome and Umbra checks passed.
Both 901 pose membrane sweeps (7978538 and 9269111) had zero failures.
In isolated Chrome on both backends, synthetic 30 Hz timestamps drove
the live renderer to low at scale 0.6. A 60 Hz trace restored high at
full scale. On 7922304 the same 2639 grains switched from 224 triangles
each to 624 in macro and back. Checked click focus, switches between
habitats and return to water with no browser errors or warnings.

## Cilium flicker on 9761212, 2026-12-12

Chrome on M4 Max, baseline 59dd432. Reproduced broken blue tips on the
published aquatic knot, both at 390 by 844 CSS pixels with mobile and
touch emulation and at 1280 by 800 desktop. Checked WebGPU and WebGL2.
No physical phone was used.

For a controlled test, run `node tools/cilia.mjs http://localhost:5173/`
against the running site with Chrome installed. Hold after 84 steps at
60 Hz. Exclude film grain and controls. Capture the upper tips over 16
successive poses, one simulation step apart. Use a 206 by 59 region at
(185, 340) in the 585 by 1266 drawing buffer. Count pixel changes of
at least 25 levels of eight-bit luma between successive frames. Check
the excess luma above 88 as well, so fading the tips away cannot pass.
These are local changes in a moving image, including genuine motion.

A separate sweep held the pose fixed and moved the projection by 0.10
pixels horizontally and 0.06 vertically per step for 12 steps. Counts
of changes at the same threshold follow, measured on native-resolution
crops of the upper tips. The desktop crop was 380 by 105 and the low
tier crop 158 by 45. Only compare within a row and backend.

| View | WebGPU before / after | WebGL2 before / after |
| --- | --- | --- |
| Phone, medium | 932 / 35 | 955 / 37 |
| Phone, low | 722 / 0 | 797 / 3 |
| Desktop, high | 822 / 112 | 839 / 109 |

The original, first filter and corrected filter drew 320 / 533 / 762
cilia at low / medium / high. Reviewed the two close views at 0.49
and 0.21 field width. Checked additional coats on 173, 303, 130 and
260, a return via 7978538 and touch focus on both backends. The first
filter subdued tip light too far. The final curve restores some of the
contrast while retaining a fine taper.

The automated Chrome replay rejected the original build. WebGPU jumps
fell from 2494 to 231, WebGL2 from 2598 to 279. Mean excess luma per
frame fell from 19842 to 13316 and 20435 to 13697 respectively, partly
because the brightest flashes are gone. The tips are softer in portrait.

Run `npm run bench -- --seed 9761212 --phone`. All twelve paced cases
held 59.9 median fps before and after, zero browser errors. Mean fps
afterwards ranged from 59.6 to 60.0. The baseline phone WebGL2 high
paced case used scale 0.9. All other paced cases used full scale.
Uncapped median frame intervals in ms, high / medium / low, follow.

| View | Backend | Before | After |
| --- | --- | --- | --- |
| Phone | WebGPU | 4.2 / 2.1 / 1.2 | 4.3 / 2.2 / 1.2 |
| Phone | WebGL2 | 5.6 / 3.1 / 2.6 | 5.5 / 3.1 / 2.7 |
| Laptop | WebGPU | 8.0 / 4.1 / 1.6 | 8.9 / 4.6 / 1.8 |
| Laptop | WebGL2 | 10.9 / 6.5 / 2.9 | 11.1 / 6.7 / 3.0 |

The largest increase was desktop WebGPU high, with p95 up from 10.6
to 12.6 ms. The mobile viewport uses the Mac GPU. These timings cannot
establish a phone's frame rate.

Typecheck, build, marine anatomy, gaze, pacer, macro lens, pupil and
biome checks passed. Playwright WebKit also drew the published candidate
at 585 by 1266 on both backends without console or page errors.

### 2026-12-12 | Microscope families, film and suspension

- `node tools/micro.mjs` builds 12 specimens per family. All 72 had
  distinct meshes within each family, finite attributes and unit normals.
  Rebuilding a representative of each family reproduced its geometry and
  stain bytes. There were 6 to 10 occupied 30-degree hue bands per family.
  The largest sample had 61,968 triangles. Tested 600 poses per specimen,
  stationary roots and contact masks for supported forms, bounded travel for
  the suspended ones, and ray hits at four angles on each close-up target.
- `node tools/biomes.mjs` covers the new range, epithets, all family
  filters and both orders of new and old microscope crosses. A phage and
  a lobe once produced a helix by reading the wrong family table. The
  regression case 2120000000x2100000003 now gives a lobe. A separate
  comparison to f8940b7 found no change to genomes, categories or microscope
  names across 16,384 legacy seeds and 16,384 crosses. `node tools/plankton.mjs`
  checked 432 poses with a minimum gap of 0.00276 scene units.
- Isolated Playwright, WebGPU and WebGL2. Chrome at 390 x 844 with touch
  input passed all ten filters and redraws, hybrid links, orbit,
  tap sweep, 0.6x to 12x scale bars, JPEG download, habitat changes and
  reduced motion with no reset on resume. Inspected the centred printed
  plate separately from the inset viewfinder. WebKit in an iPhone 13
  profile rendered the six families, a valve and a lobe on both backends.
- Reviewed 18 initial portrait specimens. The first framing hid tips under
  the tool strip. Rechecked after reserving the strip and increasing the
  film relief. Inspected details at 2.5x and checked 12x on 2120000036,
  2120000046, 2120000049, 2120000081 and 2120000089. All five now show a
  cell instead of the hole in the bend. Compared a six-second sequence of
  2100000003 at 1.5 s intervals before and after the clock change. Checked
  the drift, roll and fixed roots of 2120000004, 2120000025, 2120000085 and 2120000081 over the
  same interval. Typecheck and the production build passed, including the
  existing 480 lantern poses.

`npm run bench -- --seed 2100000003 --phone`, f8940b7 and the revised
microscope, before the final close-up and JPEG adjustments. Display-paced
median 59.9 fps throughout, zero browser errors. Unpaced median intervals
in ms, high / medium / low, on Apple M4 Max.

| Frame | Backend | Before | After |
|---|---|---|---|
| Laptop | WebGPU | 2.2 / 2.2 / 2.3 | 2.3 / 2.3 / 2.2 |
| Laptop | WebGL2 | 2.2 / 2.1 / 2.2 | 2.3 / 2.3 / 2.3 |
| Phone | WebGPU | 2.2 / 2.2 / 2.2 | 2.3 / 2.3 / 2.3 |
| Phone | WebGL2 | 2.2 / 2.1 / 2.3 | 2.2 / 2.3 / 2.3 |

Automatic quality, `npm run bench -- --auto --phone --seed 2120000001`
and the same command with 2120000025. Both the attached chain and the
rolling helix held median 59.9 fps at scale 1 on Retina and portrait
with both renderers. Means ranged from 59.3 to 60 fps. No browser errors.
The portrait measurements use the Mac GPU and do not predict device fps.

### 2026-12-12 | Pisces

The four review specimens are 2020000041 (sail), 2020000043 (wing),
2020000021 (ribbon) and 2020000006 (moon). Each link in the field guide
starts with the Pisces filter. The early fork allowed faces to cross.
Driving the sweep by the height of the web and welding the two lips
removed those crossings in the following sample.

- `node tools/pisces.mjs --rest {2020000000..2020000128}` inspected
  129 specimens. Each had a single closed, consistently wound body with
  61,312 triangles. The eyes are separate. The fins, including both
  faces of each pectoral, belong to the body.
- `node tools/pisces.mjs --dense` replayed the four fish above and
  2020000022 for 305 poses including rest, a tap at four seconds and
  recovery. No crossing pairs in the sample. The check uses the built
  mesh and a CPU reconstruction of the vertex displacement. It excludes
  pairs sharing a vertex and purely coplanar overlap.
- `node tools/pisces-motion.mjs` passed 35,280 poses at 30, 60 and
  120 Hz, including glides, eye lead, both touch directions, a hold
  and the return to an unrelated species. `node tools/biomes.mjs`
  checked the family filter, link round trips, names and hybrids.
  `node tools/gaze.mjs`, typecheck and the Pages build also passed,
  including 480 poses in the existing petal test.
- Compared flank to membrane shading across 13.5 seconds per fish at
  1152 by 720. The earlier bright spur and heavy stippling at the base
  were distracting. Reduced the highlights, thinned the outer skin
  and inspected the bank from both sides of the broadside view. The
  underside of the pink wing darkens in silhouette but stays joined.
  In the 960 by 600 view the second toolbar covered the tip of the
  snout. The initial framing now measures that toolbar on layout.

Automatic quality, `npm run bench -- --auto --phone --seed <id>` on
Apple M4 Max. Figures below are mean fps and the final resolution
multiplier. Every row held 59.9 fps median, high tier, 16.8 ms p99
and zero browser errors. The portrait frame uses the same Mac GPU.

| Frame and backend | 7978538 at 21cdc32 | 7978538 with Pisces | 2020000041 final |
|---|---|---|---|
| Retina WebGPU | 60.0 / 1 | 59.8 / 1 | 60.0 / 1 |
| Retina WebGL2 | 59.9 / 1 | 59.7 / 1 | 60.0 / 1 |
| Portrait WebGPU | 60.0 / 1 | 60.0 / 1 | 60.0 / 1 |
| Portrait WebGL2 | 59.8 / 1 | 59.7 / 0.9 | 60.0 / 1 |

The post-change run on 7978538 preceded the fish-only toolbar correction.
The pacer used 90% resolution for that portrait WebGL2 run. The fish
stayed at full scale in all four cases before and after that correction.
No physical M1 or iPhone measurements here.

Isolated headless Chrome and WebKit rendered all four links on WebGPU
and WebGL2 with no browser errors. Checked the 960 by 600 desktop
composition in Chrome and the portrait layout in both engines. On
Chrome, verified the tap reticle, pinch and wheel zoom, orbit, family
picker, another draw within Pisces and a return to 7978538. The
portrait check emulates a touch viewport on macOS.

### 2026-12-12 | Cilia on 2102206390 and related forms

- `node tools/plankton.mjs` now checks a tip relative to its moving root
  at half and full beat. All 14 specimens passed, including the reported
  seed and the grazer on 1000000000. The inclusion gap stayed positive.
- Compared 31 samples per specimen with 225437a on 2102206390,
  2100000000, 2100000002, 2100000003, 1000000000 and
  2100000002x2100000003. Positions of the body, inclusions and roots
  matched at equal time. Relative strand positions matched the earlier
  animation at 80% time to within 0.0000002 model units.
- `npm run bench -- --auto --phone --seed 2102206390` on M4 Max, Retina
  and portrait, WebGPU and WebGL2. Median 59.9 fps before and after,
  high tier at scale 1. Means 59.7 to 60 before and 59.9 to 60 after,
  p99 16.8 ms throughout, zero browser errors. Typecheck and build passed.
- Inspected an 8.1 second side-by-side replay of 2102206390, with equal
  camera, zoom and simulation steps. Checked the single-seed specimens
  above and 2120000085 in isolated Chrome and portrait WebKit, on
  WebGPU and WebGL2. No console errors.

### 2026-12-13 | Nomen, Systema and Forma

- `npm run typecheck`, `node tools/biomes.mjs`, `node tools/specimen-labels.mjs`
  and `IGNOTA_BASE=/ignota/ npm run build` passed. The label test checks
  1,736 records, including 392 crosses. It sees 94 plate names and 94
  fictional binomials across all 33 leaf families. It counts the actual
  spindle filaments and bead geometry on three seeds.
- Open the name on #2120000032. Switch tabs with a pointer or with Tab
  and the arrow keys. On Forma, change the hash to #2120000017 and then
  #2120000020. Forma stays selected. The rib count goes from 14 to 17
  between the two unicaudata specimens. Both have 16 beads per rib.
  Check the two parents of #2120000000x2120000006.
  Escape returns focus to the name. Reopen on Nomen. On #2020000002,
  tap to focus, open the record and tap the picture to dismiss. The first
  tap should leave focus intact, the next should move it.
- Isolated headless Chrome with WebGPU and WebGL2, including portrait,
  landscape, Italian and English, 320x568 through 1280x800. WebKit with
  WebGL2 at 390x844. No page or console errors. Also checked #7978538,
  #9269111, #2000000000, #2102206390 and #1972421. The label can cover
  part of a close subject. It stays closed until requested.
- `npm run bench -- --auto --phone --seed 2120000032` with the label
  closed, Apple M4 Max. Mean fps before / after on high at full scale.
  Retina WebGPU 59.9 / 59.9, WebGL2 59.7 / 59.8. Phone viewport WebGPU
  59.9 / 59.9, WebGL2 59.7 / 60.0. No errors in either run. The small
  differences are within run variation. No physical phone or M1 measurement.

### 2026-12-15 | Random button and land parallax

- Compared abbc603 and the local build on #1000018 at 960x600. Held the
  plant pose and used identical orbit angles. For the shift measurement,
  hid foreground meshes in the test page and matched the RGB crops of
  lossless screenshots at -0.5 and +0.5 degrees. The best horizontal
  match moved from 138 to 11 CSS pixels on WebGPU and 137 to 11 on
  WebGL2. The new background moved by 10 or 11 pixels per degree across
  the blended edges, the azimuth wrap and the rear view. One full orbit
  returned to the same position on both backends.
- Ran `npm run bench -- --seed 1000018` at 1280x800, DPR 1.5, on both
  revisions in isolated directories. Median paced rate was 59.9 fps in
  every row, zero console errors. Mean paced rates and the final scale
  varied substantially across runs.

| Backend | Tier | Original mean fps / scale | New mean fps / scale |
| --- | --- | --- | --- |
| WebGPU | High | 59.8 / 0.7 | 57.0 / 0.7 |
| WebGPU | Medium | 60.0 / 1.0 | 60.0 / 1.0 |
| WebGPU | Low | 60.0 / 1.0 | 60.0 / 1.0 |
| WebGL2 | High | 59.2 / 0.6 | 49.6 / 0.6 |
| WebGL2 | Medium | 57.8 / 0.8 | 57.0 / 0.6 |
| WebGL2 | Low | 60.0 / 1.0 | 60.0 / 1.0 |

- A separate paired test under changing load ran the old and new builds
  in the same isolated Chromium at the same viewport. After five seconds
  of automatic pacing, mean rates over the next five seconds were
  60.0 / 60.0 fps on WebGPU and 48.0 / 53.8 on WebGL2 (old / new).
  Forced high also varied, 56.2 / 37.8 on WebGPU and 24.1 / 25.2 on
  WebGL2. Do not infer a stable frame budget or a causal speed difference
  from these runs. No changes to the pacer, tier settings or scene density.
- Browser smoke covered land families #1000002, #1000071, #1000010,
  #1000018 and a transition through water #4821. Checked the random
  action by mouse, touch and Space under the terrestrial tuft filter.
  Verified button and lens separation from 320px through 844px widths.
  No physical phone measurements. Strict typecheck, build with
  `IGNOTA_BASE=/ignota/`, 480 petal poses and `node tools/biomes.mjs` passed.
