# Suspended particles: marine snow in a macro lens

Study notes for `src/render/motes.ts`. Physics first, then photography, then real-time practice,
then a critical reading of our code and a ranked list of changes. Units in our world: 1 unit =
10 mm (`src/render/lens.ts:11`). Figures marked "approx." are order-of-magnitude values from the
literature, good enough to set constants, not to quote.

## 1. What is in the water

### 1.1 Kinds and shapes

- Marine snow (Alldredge and Silver 1988, "Characteristics, dynamics and significance of marine
  snow", Progress in Oceanography 20:41-82) is the name for aggregates larger than 0.5 mm:
  amorphous flocs of mucus, diatoms, discarded larvacean houses, fecal matter and mineral grains.
  Most are fragile, porous (over 99% water by volume) and translucent; they look like grey-white
  fluff, torn tissue, comet shapes with tails, and strings or chains a few mm long.
- Below that size: detritus and microaggregates (tens to hundreds of um), fecal pellets (compact,
  dense, oblong or cylindrical, 50-500 um, darker, brown or olive), phytoplankton cells and
  chains, mineral silt (bright, angular, glittering when flat: mica, shell fragments).
- In a macro frame a few centimetres wide this means: a fine haze of sub-pixel to few-pixel
  specks, a smaller number of clearly visible flecks, and rarely a flake or string that is large
  even in focus (several px to tens of px).

### 1.2 Size distribution

- Particle number spectra in the ocean follow a power law, n(d) proportional to d^-beta (number
  per unit volume per unit diameter). Jackson and Burd (1998, "Aggregation in the marine
  environment", Environmental Science and Technology 32:2805-2814) and the coagulation models
  behind it give beta roughly 2 to 4.5, commonly around 3 to 4 for aggregates; the Junge slope
  of about 4 for smaller particles is the classic open-ocean value.
- Consequence: for every 1 mm flake there are about 10^3 particles of 0.1 mm (beta = 4) and the
  cumulative count above d falls as d^-(beta-1). With beta = 3, the share above 0.5 mm among
  particles above 0.1 mm is (0.1/0.5)^2 = 4%.
- Sampling a truncated Pareto from a uniform u in [0,1):
  `d = dmin * (1 - u * (1 - (dmin/dmax)^(beta-1)))^(-1/(beta-1))`.
  This is continuous: no special "flake" class is needed, the tail produces them.

### 1.3 Concentration

- Marine snow abundance (Alldredge and Silver 1988, approx.): from well under 1 to tens of
  aggregates per litre, higher in blooms and near the bottom; smaller detritus is orders of
  magnitude more numerous (hundreds to thousands per litre in the 10-100 um range).
- A 5 cm wide macro frame with a few cm of depth behind the subject holds well under 1 litre.
  Visible flakes are therefore few (a handful), while the "haze" is limited only by how many
  sub-pixel specks the photo resolves; a lit strobe cone makes thousands visible as backscatter.

### 1.4 Sinking

- Small particles, Stokes law: `w = (2/9) * (rho_p - rho_f) * g * r^2 / mu`. For r = 10 um and an
  excess density of 50 kg/m^3 (organic matter), w is about 1.1e-5 m/s, roughly 1 m/day. For
  r = 50 um, about 25 m/day. Dense mineral grains sink faster.
- Aggregates are porous, so excess density falls with size and w grows far slower than d^2.
  Alldredge and Gotschalk (1988, Limnology and Oceanography 33:339-351) measured in situ speeds of
  roughly 16 to 370 m/day, with a weak size law of about `w = 50 * d^0.26` m/day (d in mm).
  Fecal pellets: tens to hundreds of m/day (approx.).
- In camera terms: 1 to 100 m/day is 0.012 to 1.2 mm/s. A 1 mm flake falls around 0.5 mm/s,
  a tenth of a frame width every 10 s in a 50 mm frame. Sinking is slow, steady, straight down
  in world space, and faster for larger particles. Flat flakes flutter and slowly tumble.

### 1.5 Motion: what matters at our scale

- Brownian motion is invisible. Diffusion `D = kT / (6 pi mu r)` for r = 1 um gives about
  2e-13 m^2/s, an rms step of about 0.7 um per second per axis: at 2:1 magnification that is a
  fraction of a pixel. Anything we can see (above ~20 um) moves less.
- Inertia is negligible. Particle response time `tau_p = (2/9) * (rho_p/rho_f) * r^2 / nu`
  is about 15 ms for r = 0.25 mm. Compared with the Kolmogorov time below (1 to 10 s), the
  Stokes number is about 0.01: snow is a passive tracer plus its own sinking.
- Turbulence sets the motion. Kolmogorov scales with nu = 1e-6 m^2/s and dissipation epsilon:
  - eta = (nu^3/epsilon)^(1/4): 1 mm at epsilon = 1e-6 W/kg (stirred surface layer), 3 mm at
    1e-8 (typical open ocean), 1 cm at 1e-10 (very calm, deep).
  - u_eta = (nu * epsilon)^(1/4): 1 mm/s at 1e-6, 0.3 mm/s at 1e-8.
  - tau_eta = (nu/epsilon)^(1/2): 1 s at 1e-6, 10 s at 1e-8.
  Below eta the flow is smooth: a linear shear and strain field. So inside a macro frame the
  water moves as a few smooth eddies of 3 to 10 mm turning over in 1 to 10 s, at 0.3 to 1 mm/s.
  Neighbouring particles move together; their separations change slowly and smoothly. This
  coherence is what the eye reads as "water"; independent random paths read as insects or gas.
- Mean current and surge carry the whole field at once. In the camera frame (the photographer
  hovering, the animal holding station) this is a slow uniform translation plus parallax.
- A swimming animal pushes water: ahead of the body and to the sides particles are shoved away,
  then drawn back and slightly forward after it passes (drift). Fins and cilia make local jets.

### 1.6 Optics of the particle itself

- Marine particles scatter strongly forward: phase functions peak in the first few degrees
  (Petzold 1972 measurements, mean cosine g around 0.9). Henyey-Greenstein is the usual fit:
  `p(theta) = (1 - g^2) / (4 pi (1 + g^2 - 2 g cos theta)^1.5)`. A particle between the light
  and the lens (back-lit) is far brighter than one lit from the side or front.
- Translucent flocs glow softly and have no hard specular; mineral flakes and shell fragments
  are mirrors that flash as they tumble: short, very bright, then gone.
- Ambient-lit particles take the water's colour (blue-cyan in clear water, green in coastal);
  strobe-lit or sunlit ones near the lens are near white.

## 2. How it looks in macro underwater photography

- Backscatter: with strobes, every particle in the lit cone in front of the lens becomes a bright
  speck or, out of focus, a disc. Photographers aim strobes outward or behind the port ("edge
  lighting") so the cone between lens and subject stays dark; macro suffers less because the
  water column is short. The look: a few bright discs, many faint ones, darkness between, often
  only on one side of the frame (where the strobe cone overlaps the field of view).
- Sunlit shallow water: particles in a caustic sheet or a ray are bright, the rest dim; the shafts
  are made visible by the particles themselves.
- Mostly out of focus: at macro depths of field (well under 1 mm to a few mm), nearly every
  particle is defocused. The few in focus are tiny and sharp, often a pixel or two; the rest are
  discs of very different sizes depending on depth, and discs behind the subject can be large
  (5 to 15% of the frame height at f/2.8 to f/5.6 is common).
- Tyndall-like halos: back-lit particles near the line to a light source glow with a soft halo
  from forward scatter, and the lens adds veiling flare around them.
- Disc appearance: the disc takes the aperture's shape (round wide open, a polygon stopped down),
  pinched into cat's eyes near the frame edges by mechanical vignetting, with edges and interior
  set by spherical aberration (see 4.3) and a coloured rim from longitudinal chromatic
  aberration.

## 3. Motion fields for a stateless vertex shader

### 3.1 Curl noise

Bridson, Hourihan and Nordenstam (2007, "Curl-Noise for Procedural Fluid Flow", ACM TOG 26(3),
SIGGRAPH) build velocity as the curl of a vector potential: `v = curl(psi)`. Any curl is
divergence-free, so tracers neither bunch up nor thin out, which is the defect of plain noise
velocities. They also handle obstacles by ramping the potential's tangential part to zero near a
boundary, so flow slides around the obstacle without entering it.

### 3.2 Analytic curl of sines (no textures, no derivatives)

Take the potential as a sum of plane waves, `psi = sum_i b_i * sin(k_i . x - w_i t + phi_i)`.
Its curl is `sum_i cos(k_i . x - w_i t + phi_i) * (k_i x b_i)`. So the velocity is a sum of
transverse plane waves whose amplitude vector `c_i = k_i x b_i` is perpendicular to `k_i`, and
each term has zero divergence on its own (`div = -(c_i . k_i) sin(...) = 0`). Precompute `k_i`,
`c_i`, `w_i`, `phi_i` on the CPU from a fixed seed; the shader does one dot, one sin and one
multiply-add per wave.

For a stateless shader we need positions, not velocities. A displacement field built the same way
`D(x,t) = sum_i A_i * c_i_hat * sin(k_i . x - w_i t + phi_i)` with `c_i_hat` perpendicular to
`k_i` is also divergence-free, so the map `x -> x + D(x,t)` preserves volume to first order
(Jacobian determinant `1 + div D + O(|grad D|^2)`): particles slosh coherently without clumping,
as long as `|grad D| = A_i |k_i|` stays well below 1 (keep it under about 0.3).

Matching the physics of 1.5: wavelengths 3 to 12 mm (0.3 to 1.2 units), periods 4 to 20 s,
velocity amplitude `A_i * w_i` of 0.2 to 0.8 mm/s (0.02 to 0.08 units/s). Five waves with
directions spread over the sphere are enough; fewer read as a regular lattice.

True advection (integrating the velocity) needs state: a compute pass on WebGPU, ping-pong render
targets on WebGL2. The displacement approach is exact enough to look like water for a slow,
sub-Kolmogorov flow, and costs nothing. Mean transport (current, drift, sinking) is linear in time
and added before the displacement.

### 3.3 The body as an obstacle (stateless)

- Volume-preserving hole: with r the distance from the body centre c, move each particle to
  radius `r' = (r^3 + R^3)^(1/3)`. The shell between r and r+dr maps onto a shell of equal volume,
  so a hole of radius R opens with no pile-up at its rim and no visible density change far away
  (`r' - r` falls as `R^3 / (3 r^2)`).
- Push from motion: the potential flow around a sphere moving at U through still water is the
  dipole `u = (R^3 / (2 r^3)) * (3 (U . n) n - U)`, n the unit vector from the centre. Water ahead
  is pushed forward, water at the flanks slides back. As a stateless displacement use
  `tau * u` with U a low-passed body velocity and tau around 0.5 to 1 s: particles get shoved as
  the animal surges and settle back when it slows.

### 3.4 Parallax and camera motion

Particles must live in world space so orbiting and zooming give true parallax: near ones sweep
fast, far ones barely move. This is the strongest depth cue the motes carry and it is free.

## 4. Rendering defocused particles

### 4.1 Circle of confusion per particle

A point at distance z with focus s gets a disc of radius `C = A * (z - s) / z` (thin lens; A the
radius a point at infinity would get). Signed: negative in front of the focus, positive behind.
A sub-pixel particle cannot be blurred by a gather (it may not exist in the colour buffer at all),
so each particle draws its own disc: sprite scatter, the approach of the Samaritan demo era
(Mittring and Dudash, "The Technology Behind the DirectX 11 Unreal Engine Samaritan Demo",
GDC 2011) and of Pettineo's sprite bokeh notes ("How To Fake Bokeh", 2011).

### 4.2 Energy

The light a particle sends to the sensor does not depend on focus. Spread over a disc of radius
R its peak falls as `1/R^2` (plus the in-focus footprint: `R_eff^2 = r_own^2 + C^2`). A 20 px disc
is 400 times dimmer per pixel than a 1 px point. This is why, in photos, defocused backscatter is
visible only for strongly lit particles, and why the background reads as a sparse field of discs
over darkness rather than a uniform haze. Softening the law (peak proportional to R^-k, k < 2)
lets large discs gain total light as R^(2-k): a perceptual tweak that makes the far field look
like glowing fog instead of photographed water.

### 4.3 Disc shape

- Aperture blades: stopped down, the opening is a polygon with as many sides as blades (odd blade
  counts, seen in star points, give twice as many spikes; discs show the polygon itself). Wide
  open, rounded blades give a near circle. McIntosh, Riecke and DiPaola (2012, "Efficiently
  Simulating the Bokeh of Polygonal Apertures in a Post-Process Depth of Field Shader", Computer
  Graphics Forum 31(6)) build polygons from separable skewed box blurs; for a sprite the polygon is
  an analytic distance test in the fragment shader.
- Cat's eye: toward the frame edges the lens barrel clips the oblique bundle; the disc becomes the
  intersection of two circles, the second shifted toward the frame centre, so the eyes run
  tangentially around the centre. Clipped light is lost (that is the optical vignetting).
- Spherical aberration: an undercorrected lens (most) gives background discs with a soft edge and
  a brighter centre and foreground discs with a bright, hard rim; overcorrected lenses do the
  opposite. Extreme overcorrection gives soap-bubble bokeh (bright thin rim, dim interior, the
  Meyer-Optik Trioplan look).
- Onion rings: concentric ripples inside discs from moulded aspherical elements; a modern-lens
  artefact, subtle.
- Longitudinal chromatic aberration ("bokeh CA"): colours focus at slightly different distances,
  so disc radii differ per channel. Typically foreground discs carry a magenta or purple rim and
  background discs a green rim, the colour flipping at the focus plane.
- Dust inside the lens and sensor noise texture the disc in real photos; a perfectly flat disc
  reads as CG.

### 4.4 Sprites, sorting, overdraw

- Additive or premultiplied-over blending of light-emitting discs is order independent for the
  additive part, so no sorting. True occlusion between particles is irrelevant at these densities.
- Overdraw scales with the sum of disc areas: `sum (2 * pad)^2` per particle for a square quad.
  It is bounded by capping C per particle, by thinning counts on lower tiers, and by fading discs
  whose peak falls below a visible threshold (with the 1/R^2 law, large dim discs can be culled or
  shrunk at no visual cost). A circumscribing hexagon or octagon instead of a quad saves 17% to 22%
  of the fragments for round discs.
- Depth-aware compositing: test the particle's depth against the scene depth per fragment so discs
  behind the subject are hidden by it. A defocused particle behind a defocused edge should be
  softly occluded; using the sharp depth buffer cuts it with a hard edge, acceptable when the
  subject is in focus.

### 4.5 Sparkle

A flat flake tumbling with normal n(t) reflects the light toward the lens when n is close to the
half vector h of light and view: `I proportional to max(n . h, 0)^m` with m in the tens to
hundreds (a mirror-like facet). The result is a short burst a few frames long, then nothing for
seconds. Out of focus, the burst lights the whole disc at once: the characteristic twinkle of
particles in underwater video.

### 4.6 Real-time practice

- Jimenez 2014 ("Next Generation Post Processing in Call of Duty: Advanced Warfare", SIGGRAPH
  Advances): scatter-as-gather with tile max CoC, foreground and background layers, careful
  weighting so bright small sources keep their energy; still a gather, so sub-pixel points need
  help. Our `focused` pass (`src/render/pipeline.ts:306-359`) follows this family.
- Abadie 2018 ("A Life of a Bokeh", SIGGRAPH Advances, Unreal Engine 4 diaphragm depth of field):
  gather at reduced resolution, with bright out-of-focus pixels optionally scattered as sprites
  (hybrid scatter and gather), blade count and roundness from the lens. Same split we already
  have: gather for surfaces, sprites for points.
- Kawase (GDC 2003, "Frame Buffer Postprocessing Effects in DOUBLE-S.T.E.A.L"): the lineage of
  cheap multi-pass glare and blur; relevant here only as the reason glare belongs after the
  particles, not baked into them.
- Unreal and Unity practice for underwater dust: GPU particle systems (Niagara, VFX Graph) in a
  camera-attached box that wraps around the camera, depth fade against the scene, curl-noise
  forces, and a choice of whether translucency is drawn before or after the depth of field
  (Unreal's per-material "translucency pass": before DOF gets the gather's blur and its sub-pixel
  flicker; after DOF needs the particle to blur itself, as ours does).
- Shadertoy "Just snow" (baldand) and the many "dust in a light shaft" shaders: layered 2D cells,
  one hashed point per cell per depth layer, each layer offset by parallax and blurred by its
  depth; light shafts as a mask that brightens the points inside them. Cheap and convincing for a
  fixed camera, wrong under orbit (no true 3D parallax), so only the shaft-mask idea transfers.

## 5. How it maps to our code

All lines refer to `src/render/motes.ts` unless noted.

### 5.1 What we do today

- Placement: 1200 fixed homes from a seeded LCG (`:46-52`), uniform in a box of
  7.3 x 4.5 x 7.3 animal radii centred at the world origin (`src/main.ts:81`), wrapped by `mod`
  and faded at the faces (`:100-103`). Box volume for reach 2.5 units is about 3.75 litres; at
  the high tier 208 to 520 motes (`src/main.ts:85`, scaled by murk) means 55 to 140 per litre.
- Sizes (`:80-81`): `radius = (u^4 * 0.034 + 0.008) * scale`, plus a separate class of flakes
  (`r.w > 0.955`, 4.5%) with `radius = (u * 0.045 + 0.035) * scale`. `scale = reach / 2.2`.
- Motion (`:83-100`): per-mote sum of three terms plus the global drift:
  - `eddy`: two sines per axis with per-mote phase and speed (periods 12 to 35 s, loops of 0.5 to
    1.2 mm), independent of position.
  - `wander`: a per-mote constant velocity in a random direction, up to 0.25 mm/s, forever.
  - `sink`: `r.w * 0.035 + 0.008` units/s (0.08 to 0.43 mm/s), keyed to `r.w`, not to size.
  - `flow`: `(sin(y), sin(z)/2, sin(x))` of the home position, an ABC-like divergence-free
    pattern of about 9 cm wavelength, but evaluated at the fixed home, so it is a slow per-mote
    oscillation, not advection.
  - `drift`: the animal's travel, opposite its heading, times 0.25 (`src/main.ts:238`).
- Exclusion (`:102-111`): a sphere of 1.3 to 1.75 reach around the world origin, and a cone from
  the lens to the animal. Both are centred on the origin, while the animal bobs and surges at
  `behaviour.position` (`src/main.ts:234`, `src/motion/behaviour.ts:154`).
- Disc (`:113-127`): `disc = sqrt(drawn^2 + coc^2)` with `coc = |cocRadius(z)|` capped per mote at
  `maxBlur * (0.12 to 0.52)`; `maxBlur = min(tier blur, max(8, 3% of frame height))`
  (`src/main.ts:253-254`), so no disc is wider than about 1.6% of the frame height.
- Brightness (`:119-125`): `strength = (own^2/drawn^2) * (drawn^2/disc^2)^0.75`, so peak falls as
  `disc^-1.5`, not `disc^-2`; times a slow `|sin|^3` pulse of +-38% called glint, times a random
  0.4 to 1, times 0.6 for flakes, times `level` (0.55 in water, 0.25 on land).
- Fragment (`:141-150`): rotated ellipse (aspect 0.4 to 1 when sharp, round when defocused),
  smoothstep edge, a 28% Gaussian heart, one scene-depth fetch for occlusion with a 0.25 unit
  soft band. Rotation `cos`/`sin` are evaluated per fragment (`:142`).
- Colour (`:152-159`): white between slightly warm and slightly cool; on pale backdrops a lighter
  shade of the backdrop, one in four a darker one (`bg * 0.84`), premultiplied blend
  `One, OneMinusSrcAlpha` (`:69-74`).
- Pipeline: motes are their own full-resolution `pass` (`src/render/pipeline.ts:382-384`) and
  the result is added to the depth-of-field output: `smoothed + motesColour.rgb` (`:388`), before
  tone mapping, so HDR values survive.

### 5.2 Where it departs from physics and photography

1. Pale-backdrop compositing is broken. The `OneMinusSrcAlpha` destination factor acts on the
   motes' own render target (cleared to black), not on the picture, and `graded` adds only `.rgb`
   (`pipeline.ts:388`). So "a shade of the backdrop laid over it" is added light, and the "one in
   four darker" motes (`bg * 0.84 * a`) also brighten. No mote can darken anything. This is a bug,
   not a style choice.
2. Motion is incoherent. `wander` and `eddy` give every mote its own heading and loop, so
   neighbours a millimetre apart move in unrelated directions: the gas or insect look. Real snow
   in sub-Kolmogorov flow moves as a coherent, slowly deforming field (1.5). Our speeds and
   periods are in the right range; the spatial structure is wrong.
3. Sinking is not tied to size (`:94` uses `r.w`, size uses `r.x`), so tiny dust can fall faster
   than flecks of ten times its size.
4. Size law is shallow. `radius = u^4 * k` has density proportional to `radius^-0.75`, far from
   the `d^-3` to `d^-4` of the ocean; the flake class (`step(0.955, r.w)`) is a hard switch, so
   there is a gap in sizes between dust and flakes.
5. Brightness law gains energy with defocus (total light proportional to disc^0.5), so the far
   field becomes an even glow of similar soft blobs instead of a sparse set of discs over dark
   water. Combined with the 0.12 to 0.52 cap, large real-macro discs never happen.
6. No lighting. Every mote has the same irradiance and no phase function: no backscatter cone,
   no brighter back-lit side, no particles lighting up in the caustic columns that
   `src/render/water.ts:50` already computes on surfaces. Colour ignores the water (motes stay
   near white in deep blue water).
7. Glint is a slow smooth pulse on all motes (`:123-124`), not a specular flash on flat flakes.
8. Disc shape does not match the scene's. The gather pinches discs into cat's eyes near the frame
   edges (`pipeline.ts:338-352`); motes stay round everywhere, so two kinds of bokeh sit side by
   side. The heart-weighted profile (`:147`) is the background (undercorrected) look, applied also
   in front of the focus, where a real lens draws a rim. No chromatic rim. Round, not polygonal,
   is the owner's choice (`docs/DECISIONS.md`, 2026-12-10) and stays.
9. No interaction with the animal: motes are cut out of a fixed sphere at the origin, never
   pushed, and the hole does not follow the animal's bob and surge.
10. Pass overhead: a separate full-resolution RGBA16F target (with a depth attachment it does not
    need) is cleared, filled and read back every frame; at our counts this costs more bandwidth
    than the discs themselves (6).

### 5.3 Cost on integrated GPUs and phones

Quad side is `2 * pad`, `pad = disc + feather + 1`, about `1.22 * coc + 2` once defocus dominates
(`:127-128`). Worst case is every mote at its cap (f/2.8, or close up), cap uniform over
`0.12 to 0.52 * maxBlur`:

| Tier | Frame (px) | maxBlur | Motes | Mean quad (px) | Fragments | Share of frame |
|---|---|---|---|---|---|---|
| high (laptop, ratio 1.5) | 2160 x 1350 | 40 to 44 | 520 | about 1630 | about 850k | 0.29 |
| medium | 2160 x 1350 | 32 | 380 | about 920 | about 350k | 0.12 |
| low (phone, ratio 1.15) | 450 x 970 | 20 | 220 | about 420 | about 92k | 0.21 |

At f/8 framed, CoC is mostly 0 to 8 px and the high tier draws around 100k fragments. Fragment
work is about 40 ALU plus one depth fetch and an RGBA16F blend (16 bytes read and write): about
14 MB at the high-tier worst case, well under 0.3 ms on a 2020s integrated GPU. The separate pass
costs more: clearing and reading back a full-resolution RGBA16F target is about 47 MB per frame at
2160 x 1350 (plus 12 MB of depth clear), on the order of 0.5 to 0.8 ms at 60 to 100 GB/s. On tiled
phone GPUs the clear is nearly free but the store and the read in `graded` are not. Vertex work
(4 vertices x up to 1200 instances) is negligible even with five more sines and a noise call.

The changes below add about 15 to 25 ALU per fragment and at most double the vertex work; the
energy-correct law (item 5) lets large dim discs be culled, which can reduce overdraw.

## 6. Apply next (ranked)

### 1. Make the pale-backdrop cover real (bug fix)

What: the motes target accumulates premultiplied colour in rgb and coverage in alpha; the
composite applies it as "over".
- Blend: `blendSrc = One`, `blendDst = OneMinusSrcAlpha`, `blendSrcAlpha = One`,
  `blendDstAlpha = OneMinusSrcAlpha` (`:70-74`).
- The motes pass must clear to (0,0,0,0): check the renderer's clear alpha for `pass()`, and set
  it to 0 for this pass if it is not.
- Composite (`pipeline.ts:388`): `m = motesColour.sample(at)`;
  `out = smoothed * (1 - m.a) + m.rgb`. On dark water `opacityNode` stays 0 (`:159`), so the
  result is unchanged there.
- Drop the depth attachment of the motes pass if three allows (`depthBuffer: false`); motes never
  depth-test (`:67`).
Gain: dark flecks on pale water finally darken, pale motes stop washing the backdrop out; the
documented 2026-12-10 intent works. Cost: none measurable.

### 2. One coherent, divergence-free flow (replaces `wander`, `eddy`, `flow`)

Position, in the vertex shader:
```
x0 = mod(home * box + drift + current * t + (0, -w(d) * t, 0), box) - box / 2
p  = x0 + D(x0, t)
D(x, t) = sum_{i=1..5} A_i * c_i * sin(dot(k_i, x) - w_i * t + phi_i)
```
- CPU, fixed seed: `k_i = (2 pi / lambda_i) * khat_i`, `khat_i` spread over the sphere
  (golden-spiral directions plus jitter), `lambda_i` in 0.3 to 1.2 units times `scale`;
  `c_i = normalize(cross(khat_i, b_i))` for a random `b_i` (so `c_i . k_i = 0`); periods 4 to
  20 s; `A_i = V_i / w_i` with `V_i` in 0.02 to 0.06 units/s times `scale`; enforce
  `A_i * |k_i| < 0.3`. Pass as `uniformArray` of vec4 (`k`, `w`) and vec4 (`c * A`, `phi`).
- Sinking by size, `w(d) = w1 * (d / 1 mm)^0.5` with `w1` about 0.05 units/s (0.5 mm/s for a 1 mm
  flake): between Stokes and the Alldredge and Gotschalk aggregate law, so dust visibly hangs and
  flakes fall.
- Flakes alone get a small falling-leaf flutter: a horizontal circle of radius about one size
  with a 2 to 4 s period, `flake` weight from item 5.
- `current`: a per-species slow mean flow (0 to 0.03 units/s), from the genome's habitat current.
Gain: the single largest step toward "water": neighbours drift together and shear apart slowly,
no clumping, sinking reads as gravity. Cost: 5 x (dot, sin, madd) per vertex, fewer trig calls
than today.

### 3. The animal displaces the water

Uniforms: `centre` (creature.group world position, `src/main.ts:234`), `bodyVel` (CPU low-pass
of the body's velocity over about 0.5 s), `R = reach * 1.25`.
```
q  = p - centre;  r = length(q);  n = q / r
r2 = pow(r*r*r + R*R*R, 1/3)                 // volume-preserving hole
q2 = n * r2
dip = (R^3 / (2 * r2^3)) * (3 * dot(bodyVel, n) * n - bodyVel)
p  = centre + q2 + tau * dip                 // tau about 0.7 s
```
Replace the `length(p)` fade at `:104` (keep a thin fade near r2 = R to hide the rim) and centre
the lens cone at `:108-110` on `centre`. For long bodies use an ellipsoid: transform q into body
axes and scale by the half-lengths before the radial map, transform back after.
Gain: motes part around the animal and get shoved when it surges, the strongest proof that the
animal is in the water; the hole stops lagging behind the bob. Cost: one `pow`, a few multiplies
per vertex.

### 4. Light the particles: cone, caustic columns, forward scatter, true glints

Per mote, in the vertex shader, with `v = normalize(cameraPosition - p)`:
- Irradiance: in pale (sunlit) water `E = causticsAt(p)`, a variant of `caustics()`
  (`src/render/water.ts:50`) taking a position: the pattern is constant along the sun, so motes
  inside bright columns light up and the shafts appear by themselves. In the dark studio,
  `E = smoothstep(cosOuter, cosInner, dot(normalize(p - keyPos), keyAxis))` for the key lamp,
  with a dimmer floor (0.15) so unlit ones are not black.
- Phase, Henyey-Greenstein normalised to 1 at 90 degrees, with `mu = dot(-L, v)` (L toward the
  light): `HG = ((1 + g^2)^1.5) / (1 + g^2 - 2 g mu)^1.5`, g = 0.55 (forward/side ratio about 12;
  the measured g = 0.9 is too extreme for a display). Use `mix(1, HG, 0.7)`, summed over key and
  back light with their intensities.
- Glint, flakes only: `n = (sin b cos a, cos b, sin b sin a)` with `a = s1 t + phi1`,
  `b = s2 t + phi2` (s in 0.3 to 1.2 rad/s), `h = normalize(L + v)`,
  `spark = pow(abs(dot(n, h)), 96) * 8` added to strength. HDR, unclamped: defocused, it flashes
  the whole disc. Remove the `|sin|^3` pulse (`:123-124`).
- Colour: `mix(waterTint * 0.6, tone, saturate(E * HG / 2))`, so ambient motes take the water's
  blue and only lit ones go white.
Gain: the motes stop being a uniform overlay and become backscatter: bright on the lit, back-lit
side, faint elsewhere, twinkling flakes, rays in shallow water. Cost: two `mx_noise_float` and a
`pow` per vertex in pale water; nothing per fragment.

### 5. Physical size and brightness, discs that can grow

- Size: truncated Pareto, `d = dmin * (1 - u * (1 - (dmin/dmax)^(beta-1)))^(-1/(beta-1))`,
  beta = 3, dmin = 0.06 mm, dmax = 2.5 mm (times `scale`); `flake = smoothstep(0.35, 0.8, d in mm)`
  drives aspect, flutter, glint and translucency. Removes the `step(0.955)` class (`:80-81`).
- Brightness: `strength = (own^2 / disc^2) * (disc / drawn)^(2 - k)`, uniform `k`, default 2
  (energy conserved), 1.5 reproduces today. With item 4 supplying contrast, k = 2 gives the
  photographic look: a few bright lit discs, the rest nearly invisible.
- Cap: raise the per-mote cap from `0.12 to 0.52` to `0.2 to 1.0` of a new `maxMoteBlur` (up to
  6% of frame height on high, 3% on low), and skip motes whose peak `strength * E` is under
  0.002 (push them out of the frame as `:138` does): large dim discs cost fragments and add
  nothing.
Gain: size variety and sparse large discs typical of real macro frames. Cost: neutral to lower
overdraw after culling; must be benched at f/2.8 close up (worst case).

### 6. Discs drawn by the same lens as the scene

In the fragment shader, with `R = vShape.x`, `q` the pixel offset (`:143`), `sgn` the sign of the
mote's CoC (pass it in `vLook`), `ecc` the mote's frame position as in `pipeline.ts:339`
(computed in the vertex shader from clip `xy / w`):
- Cat's eye: `eye = 1 - smoothstep(R - f, R + f, length(q + ecc * 0.55 * R))`, multiplied into
  alpha, no renormalisation (the lost light is vignetting). Verify the sign of y against the
  gather on a disc at a frame corner, on both backends.
- Profile by side of focus: behind (`sgn > 0`) keep the heart (`:147`); in front, a rim:
  `a *= 0.75 + 0.6 * smoothstep(0.6 R, R, d)`.
- Longitudinal CA: per channel radius `R_c = R * (1 + chi_c * sgn * smoothstep(3, 8, R))` with
  `chi = (-0.02, +0.02, -0.02)`: green rim behind the focus, magenta in front. Three smoothsteps
  instead of one; colour becomes `colour * a_rgb`.
- Move `cos`/`sin` of the rotation (`:142`) to the vertex shader as a vec2 varying.
Gain: motes and scene bokeh agree at the edges of the frame; front and back discs differ as in a
real lens; the rim colour sells the optics. Cost: about 15 ALU per fragment. The rim and CA touch
the owner's 2026-12-10 choice of soft round discs: show them on a SCEGLI page before landing.

Order of work: 1 alone (bug), then 2 and 3 together (motion), then 4, then 5 and 6 (optics), with
`npm run bench` before and after each, on both backends (`?webgl`).
