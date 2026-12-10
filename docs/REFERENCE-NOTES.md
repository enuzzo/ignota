# Reference notes: drschizzo/creatures

Studied on 2026-12-10 at commit `246a1a3` (three.js 0.187, classic WebGLRenderer, GLSL patched
into three's shader chunks). The repo has no licence: we credit it as declared inspiration and
reuse ideas and starting values only. No file, function or shader of it is copied or translated.

Each section says: how it works, why it works, where it is weak, what Ignota does instead.

## 1. Camera and lens

How it works
- Perspective camera, FOV 20 degrees, about 11.5 units from a subject scaled to about 4.4 units.
  Pixel ratio capped at 1.5.
- Circle of confusion in pixels: `coc(d) = clamp(|1 - F/d| * A * M, 0, M)`, where `d` is linear
  view depth, `F` the focus distance, `A` an "aperture" slider times 0.35 and `M` a "max blur"
  in pixels (16 times the pixel ratio).
- Autofocus: every 12th frame a shader folds a 5x5 depth pattern around the AF point into a
  1x1 float target (sum, count, nearest), read back synchronously. Focus = 0.8 nearest + 0.2 mean,
  so the front of the coat wins. Click sets a manual world point.
- Focus transition: `distance += (target - distance) * min(1, 5 dt)`, time constant 0.2 s.

Why it works
- A long lens close to the subject is what makes the picture read as macro.
- Favouring the nearest depth keeps the front of a hairy subject sharp instead of its average.

Where it is weak
- The CoC has no focal length, f-number or sensor: the far field saturates at `A * M` (7.5 px by
  default), so the background can never melt further however far it is.
- Synchronous float readback stalls the pipeline and needs float colour buffers.
- Focus target is a Euclidean distance while the CoC uses view depth (off-axis error).
- Exponential ease has no inertia: real lenses overshoot slightly and settle.

Ignota
- Physical thin lens: focal length in mm, f-number, focus distance, 36x24 sensor. CoC diameter
  on the sensor `c = f^2 * |d - s| / (N * d * (s - f))`, converted to pixels by
  `screenHeight / 24`. Field of view follows from the lens extension at the focus distance
  (`v = f s / (s - f)`), so focus breathing is real. Presets 60, 100, 180 mm keep the subject
  framed by moving the camera, as a photographer would.
- Autofocus stays on the GPU: a 1x1 ping-pong target reads depth at the AF point and eases the
  focus there; every pass that needs the focus samples that texel. No readback at all, same
  code on WebGPU and WebGL2.
- Focus eases as a critically damped spring (no pop when the AF point moves).

## 2. Render chain

How it works (order)
1. Shadows: custom dual-layer depth maps per lamp (front faces, back faces, merged mid layer),
   key 4096 squared, back 2048 squared; PCSS with a 12 tap blocker search and 10 to 28 Vogel
   taps against the receiver's tangent plane.
2. G-buffer: view normal, element id, baked visibility (RGBA16F, no MSAA).
3. Scene colour: depth prepass, then colour with 4x MSAA.
4. Screen-space GI and AO (visibility bitmask, half resolution, blurred, contact shadows).
5. Subsurface: separable screen-space blur, 2 passes of 12 taps, per-channel width.
6. Depth of field: full resolution, 96 tap golden-angle spiral, scatter-as-gather weights,
   tile map of the largest CoC for early exit.
7. Motes: 1100 instanced quads over the blurred image, each drawing its own defocus disc.
8. Tone map (Neutral), SMAA, then grade: CDL, film curve, split toning, vignette, grain.

Why it works
- Scatter-as-gather: a sample only counts where its own disc reaches the pixel, weighted by
  the inverse of its disc area. Energy is conserved and sharp silhouettes do not bleed.
- Motes as sprites with their own disc avoid the gather's limits (tiny bright points).
- Dual-layer shadow maps remove bias tuning. Area light shadows give real penumbrae.
- The material replaces Lambert with pre-integrated multiple scattering (Burley profile LUT
  by curvature) plus thickness from the two shadow layers: the flesh glows where it is thin.

Where it is weak
- DOF clamps colours at 1.6 before blurring: bokeh discs with bright cores are impossible by
  design. Circular only, no jitter, single layer, full resolution (about 3.5 ms).
- Clamps everywhere to hide fireflies (2.2, 3.0, 1.6): the usable HDR range is tiny.
- About 150 shadow reads per fragment, geometry drawn 7 times a frame, 4x MSAA about 8 ms on
  dense coats. Reported frames: 12 to 49 ms. The 60 fps target is missed on dense creatures
  even on the author's machine.
- Screen-space SSS blurs final colour (specular kept by a luminance threshold).
- Regex patches of three's GLSL chunks break on upgrade and cannot run on WebGPU.

Ignota
- WebGPURenderer with TSL node materials: one code path for WebGPU and the WebGL2 fallback
  (verified against r187 sources: MRT, half-float targets, depth sampling and instancing all
  hold on the fallback; no MSAA on G-buffer targets, no compute, no depth readback).
- Order: shadow (one key map, tier-sized) -> scene HDR colour + depth -> subsurface blur
  (tiers high and medium) -> half-resolution DOF with polygonal aperture and unclamped
  highlights -> motes with their own discs -> tone map -> FXAA -> grain and vignette.
- DOF at half resolution with a per-pixel rotated kernel: a quarter of the fill cost for more
  usable taps. Highlights are weighted up, never clipped, so bright points open into discs
  shaped by the diaphragm blades.
- Geometry is drawn twice (shadow, colour), not seven times.
- Every effect has a tier. If the frame misses its slot, the effect degrades, not the rate.

## 3. Movement

How it works
- One wave field: six travelling sines (two per axis, the second at 0.3 weight), long enough
  that the body sways as a whole. The field is written twice by hand: GLSL for the vertices,
  a cached table on the CPU (`WaveTable`) for the physics.
- Coat: one element in eight is a "guide", a damped spring (0.46 Hz, fixed 60 Hz steps, up to
  4 per frame) pushed by current, travel flow, gait rocking and the pointer. Followers blend
  three guides and add an eddy of their own. Each element is a capsule; contacts are solved
  on tips only with at most 12 neighbours, corrections warm-started.
- Gaits: nine kinds chosen by body type (jet, screw, cilia, fin, rings, tadpole, flex, clap,
  auto). Thrust is a formula of the animation clock; travel integrates
  `dv/dt = (S^2 f - v|v|) / (S tau)` with four times more drag across the heading.
- The creature stays near the origin: the "operator" follows it with a 0.9 s lag.

Why it works
- Long waves read as water; short unrelated ones read as "a sine pushed through a mesh".
- Guides and followers give coherent sway for one eighth of the cost.
- Quadratic drag makes speed follow effort with believable coasting.
- Contraction as two half-cosines (rise over 32 percent, release over 68) has no kick.

Where it is weak
- Every creature breathes to the same clock: no per-creature phases or frequencies.
- One gait for life, swapped instantly. No idle, burst or rest. Attitude is prescribed sines.
- Coat elements are one rigid segment: long tentacles cannot carry a wave.
- Touch only combs the coat. The animal never reacts.
- No habitat: no gravity, substrate or wind.
- CPU physics costs 1 to 6.5 ms and scales with element count. The CPU and GPU mirrors must
  be edited twice.

Ignota
- One field definition (a table of waves drawn from the movement gene) compiled to both a TSL
  node and a CPU function: a single source, per-creature phases and rates.
- Coat sway is fully in the vertex shader: each element samples the field with a delay that
  grows from root to tip, so a wave travels along it (tentacles curl and lag instead of
  tilting as sticks). No CPU cost per element, which is what keeps phones at 60.
- Gaits are parameter sets, not code paths: stroke rate, amplitude, pulse, glide, turn. A
  behaviour state machine (drift, cruise, burst, rest, startle) blends between sets over
  time, and phase is integrated, so rate changes never pop.
- Touch is felt: a tap sends a ring through the coat and startles the animal (contraction,
  burst away from the finger, then a slow return to cruise).
- Habitat is a gene that changes the physics (buoyancy, drag, current now; gravity and wind
  for the terrestrial habitats in phase 2).

## 4. Frame pacing

How it works
- A frame is submitted only if fewer than two GPU fences are pending. Frames are drawn every
  `cadence` refreshes. The rate of missed slots, not a GPU time, drives the resolution scale
  (steps of 0.05, floor 0.6) and then the cadence. A retry at higher quality waits for a
  clean period that doubles after each failure (2 s up to 60 s).

Why it works
- Over-submitting shows as stutter, not as a lower rate (eleven frames at 8 to 17 ms, one of 95).
- GPU times mislead: an idle GPU slows its clock, so a time budget chases it down.
- Time steps come from display timestamps, so the waves never hitch with callback jitter.

Where it is weak
- Only resolution and cadence change: no pass is ever lightened, so a slow device ends at
  30 or 15 fps with every effect still on.
- `fenceSync` is WebGL only.

Ignota
- Same principle (miss rate, hysteresis, doubling retry, display timestamps), plus quality
  tiers: resolution scale first, then tier (DOF taps, SSS, shadow size, instance count, motes).
  Cadence is never raised: the frame rate is the constraint, everything else gives way.

## 5. Creature generation

How it works
- One seed feeds sequential RNG streams (XOR constants per decision). 13 hand-written
  archetypes plus a composer: a body from 13 forms, one to three coats from 12 element kinds,
  one of six layouts. Bodies expose a surface query (`part, along, crown, bend, open`) that
  coats use to place and size elements. Poisson scatter targets about 3800 roots whatever the
  body area. Crossed elements are leaned, trimmed, then removed.
- 12 hand-picked palettes of four role colours and a backdrop.
- Build takes 0.5 to 4 s on the main thread, including a CPU bake of sky visibility.

Why it works
- The surface query is the contract that lets any coat grow on any body.
- A constant root budget keeps cost flat across bodies.
- Role colours (main, second, accent, deep) make any palette work on any creature.

Where it is weak
- No genome: a new random draw shifts every later decision ("drawn anyway so the seed's
  other draws keep"). Body is an enum, crossing is choosing from two lists.
- Pattern is hard-wired inside each coat. Palettes are a fixed list.
- Elements are single instances with no hierarchy. Bodies are tubes or star-shaped blobs.
- Seconds of blocking build.

Ignota
- A genome of independent genes (body, covering, pattern, palette, habitat, movement). Each
  gene value is `hash(seed, gene, field)`: adding a field never shifts another. Crossing
  picks or blends gene by gene, deterministically from the two seeds.
- Body is a continuous parameter space (spine curve, radius profile, lobes, symmetry).
- Pattern is its own gene: a field over (along, around) shared by body and coat.
- Palette is generated in OKLCH from hue, harmony and depth genes.
- Build is instant (tens of ms): no CPU bake, placement by lattice, sway on the GPU.

## 6. Lessons taken from their comments

- "Too flat, 3D demo look": ambient, bounce and back light each lit as much as the key. The
  key must be the light of the picture; everything else is fill.
- A studio that turns with the camera lights every view flat and makes shadows slide.
- A back light without a shadow is a grey fill, not a rim.
- Glossy clearcoat 0.45 to 0.9 reads as plastic. Satin wetness reads as flesh.
- Hand-made glow terms hid the physical ones: remove them rather than tune them.
- Motes blurred by the DOF pass come out as hard dots: draw their discs yourself.
- Strong effort swings and stroke kicks read as jerks: smooth thrust over 0.4 s or more.
- Zero-intensity lights still cost a turn of the light loop.
- A ciliary power stroke shorter than 0.4 of the beat reads as a twitch.
- Colours mixed in linear light wash patterns out: mix pattern colours perceptually.
