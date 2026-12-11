# The water behind the subject: backdrop, haze, light, motion

Study note, 2026-12-11. Scope: the water volume seen behind an in-focus macro subject: its
gradient, how depth of field acts on it, haze and volumetric light, what real macro photographs
show, and which real-time methods (analytic single scattering, froxels, noise shafts) fit our
budget. Companion: `underwater-look.md` (image formation, coefficients, the abyssal look).

Verification legend: [V] checked against the source page on 2026-12-11; [S] confirmed from
search-result abstracts only; [M] from memory, verify before quoting a number in a commit.

## 1. Sources

| Ref | Source | Status |
|---|---|---|
| HP | Hoffman, N., Preetham, A. J. "Rendering Outdoor Light Scattering in Real Time", GDC 2002. https://renderwonk.com/publications/gdc-2002/ (slides: https://drivers.amd.com/developer/gdc/GDC02_HoffmanPreetham.pdf) | [S] |
| SU | Sun, B., Ramamoorthi, R., Narasimhan, S. G., Nayar, S. K. "A Practical Analytic Single Scattering Model for Real Time Rendering", ACM TOG 24(3) 1040-1049, SIGGRAPH 2005. https://www.cs.columbia.edu/CAVE/projects/scattering_model/scattering_model.php | [S] formula [M] |
| HI | Hillaire, S. "Physically Based and Unified Volumetric Rendering in Frostbite", SIGGRAPH 2015 Advances in Real-Time Rendering. https://advances.realtimerendering.com/s2015/ and https://www.ea.com/frostbite/news/physically-based-unified-volumetric-rendering-in-frostbite | [S] |
| WR | Wronski, B. "Volumetric Fog: Unified compute shader based solution to atmospheric scattering", SIGGRAPH 2014 Advances. https://www.advances.realtimerendering.com/s2014/wronski/bwronski_volumetric_fog_siggraph2014.pdf | [S] grid size and timings [M] |
| MI | Mitchell, K. "Volumetric Light Scattering as a Post-Process", GPU Gems 3 ch. 13, 2007. https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process | [V] |
| AT18 | Akkaynak, D., Treibitz, T. "A Revised Underwater Image Formation Model", CVPR 2018. https://openaccess.thecvf.com/content_cvpr_2018/html/Akkaynak_A_Revised_Underwater_CVPR_2018_paper.html | [V] |
| SL | Our `docs/SHALLOW-LIGHT.md`; `docs/DECISIONS.md` entries of 2026-12-10 and 2026-12-11 | read |

## 2. What a real macro photograph's water looks like

The water behind a macro subject is the veiling light B_inf of `underwater-look.md` section 2:
the in-scattered radiance of an infinitely long horizontal path, with nothing behind it. Its
appearance is set by three things only:

1. View elevation. Radiance under water is strongly anisotropic: brightest looking up into
   Snell's window, about an order of magnitude less at the horizon, another order less looking
   down [M]. A camera tilted up sees a brighter, cyan-white top; level, a mid blue; down, a dark
   blue. The gradient belongs to the world's "up", not to a lamp.
2. Exposure for ambient (shutter, aperture, ISO) versus strobe (`underwater-look.md` section 4).
   Strobe exposure ignores the shutter, ambient does not, so the photographer chooses:

   | Setting (full frame, strobe on the subject) | Ambient vs strobe | Water reads as |
   |---|---|---|
   | 1/250 s, f/22, ISO 100, below 10 m | ambient -5 to -7 stops | black |
   | 1/250 s, f/16, ISO 100, 5 to 10 m | -4 to -5 stops | near black, faint navy at top |
   | 1/125 s, f/11, ISO 200, shooting level | -2 to -3 stops | deep blue, darker below |
   | 1/60 s, f/8, ISO 200, shooting upward | -1 to 0 stops | bright blue to cyan, sun ball possible |
   | Snoot, any shutter | strobe only on subject | black, even in daylight |

   (Typical practice figures [M]; the stop differences follow from the settings.)
3. Depth and water type: the hue of B_inf follows the water (oceanic blue for Jerlov I to III,
   green for coastal 3 and up) and its brightness falls with depth.

What is in it: almost nothing in focus. At the magnification of a macro frame anything more than
a few subject sizes behind is a disc of its own circle of confusion: particles become soft
rounds, a reef wall becomes colour blotches, shafts become broad tonal bands. Real backgrounds
therefore show (a) a smooth vertical gradient, (b) a few very soft blotches if anything solid is
within a metre or two, (c) out-of-focus particles, (d) in shallow water, a slow brightness
flicker of the whole top of the frame as the surface moves. Nothing else.

## 3. Depth of field on the backdrop

Thin lens: a surface at distance `d` with focus at `s` has blur `blur * (d - s) / d`
(pipeline.ts:141, lens.ts:35-40). At `d` to infinity this tends to `blur`, the uniform
`lensUniforms.blur` in full-resolution pixels: 40 by default, and grows in the macro regime
(lens.ts:121-145). So the largest feature the backdrop may show must be no sharper than a disc
of radius `blur` pixels. Any noise, band or blotch painted on the backdrop must have no energy at
wavelengths shorter than about `2 * blur` pixels, or it will read as painted on a card behind a
sharp lens. This is a hard rule that links any backdrop detail to the lens:

    feature scale (pixels) >= 2 * lensUniforms.blur
    in screen UV, y: scale_uv >= 2 * blur / frameHeight

Our pipeline excludes the backdrop from the depth-of-field gather: background pixels (depth 1)
carry no blur of their own and the tiles skip them (pipeline.ts:281-284, 310-313, "there is
nothing behind it to gather"). That is right for a smooth gradient and wrong for anything with
structure: it must arrive pre-blurred. Land does exactly that for its plates: mip level 2.5 plus
an 8-tap ring (land.ts:149-158).

## 4. Haze and volumetric light in an in-focus-subject shot

- Haze between lens and subject: 2 to 8% veil over 10 to 30 cm (see `underwater-look.md`
  3.4). Visible in shadows only.
- Haze behind the subject: there is no "far object" to fade, the backdrop is already the haze.
  The only place haze shows is where a second object sits at a few times the subject distance
  (land's moss bed, a companion plant): there, mix toward B_inf with `1 - exp(-beta_B * z)`.
- Volumetric light (shafts): in the frame of a macro shot, light shafts are wider than the frame,
  so they show as a gradient across the backdrop and, in shallow water, a few soft slanted bands
  of perhaps 3 to 8% contrast that drift with the surface. The subject's own shadow volume in the
  water behind it is physically there but at a few percent of the in-scatter of the whole
  infinite path it is nearly invisible; skip it.

## 5. Real-time methods and whether they fit

### 5.1 Analytic single scattering, Hoffman and Preetham 2002 [S]

For a homogeneous medium lit by a distant source (sun) of irradiance `E`, with extinction
`beta_ex`, scattering `beta_sc(theta)` (theta the angle between view ray and light), seen over
distance `s`:

    L(s, theta) = L0 * exp(-beta_ex * s) + (beta_sc(theta) / beta_ex) * E * (1 - exp(-beta_ex * s))

As `s` goes to infinity the second term is B_inf: `B_inf(theta) = E * beta_sc(theta) / beta_ex`.
With a Henyey-Greenstein phase (g about 0.9 for ocean particles) B_inf is strongly brighter
toward the sun and nearly flat away from it. Under water we should use the direction to Snell's
window rather than the sun for the dominant light, and separate RGB `beta` for direct and
backscatter (AT18). Same structure as the veil in `underwater-look.md` Apply next 1: the backdrop
then is `B_inf(view direction)`, a function of direction only, evaluated per backdrop pixel.
Cost: a dot product and an HG evaluation per pixel; free.

### 5.2 Analytic airlight of a point light, Sun et al. 2005 [S, formula M]

For an isotropic point source of intensity `I0` at distance `D_sv` from the viewer in a
homogeneous isotropic medium of coefficient `beta`, the single-scattered radiance along a view
ray of length `D_vp` at angle `gamma` to the source:

    T_sv = beta * D_sv,  T_vp = beta * D_vp,  A1 = T_sv * sin(gamma)
    A0 = beta^2 * I0 * exp(-T_sv * cos(gamma)) / (2 * pi * T_sv * sin(gamma))
    L_a = A0 * [ F(A1, pi/4 + 0.5 * atan((T_vp - T_sv * cos(gamma)) / A1)) - F(A1, gamma / 2) ]
    F(u, v) = integral from 0 to v of exp(-u * tan(xi)) d xi       (a 2D lookup texture)

(Check against the paper's equation before coding: the form above is from memory.) It gives the
glow around a light and the gradient of strobe backscatter across a frame. For a strobe outside
the frame in a black-background shot, it predicts a faint haze brighter toward the strobe side,
falling with the square of the distance: exactly what a turbid-water strobe photo shows and what
our painted `paperNode` imitates by hand. Cost: two lookups in a 64 x 64 texture per backdrop
pixel. On WebGL2 the lookup texture is an ordinary float or half-float texture; no compute.

### 5.3 Froxels, Wronski 2014 and Hillaire 2015 [S, numbers M]

A low-resolution 3D grid aligned to the view frustum (in AC4, 160 x 90 x 64 at 1080p, depth
slices distributed exponentially); per cell, compute shaders write density and in-scattered light
(with shadow-map lookups), then a second pass integrates front to back so every pixel reads its
accumulated in-scatter and transmittance with one 3D texture tap. Hillaire makes it physically
based (extinction and scattering in real units, energy-conserving integration per slice,
temporal reprojection with jitter to hide the low resolution) and unifies fog, particles and
participating-media lights. Reported costs were around 1 ms on 2013 to 2015 consoles [M].

Why it does not fit us:

- Compute shaders: our WebGL2 fallback has none (AGENTS.md). A fragment-shader version that
  writes 64 slices of a 3D texture is possible in WebGL2 only one layer per draw: 64 draws per
  frame plus the integration, which is the cost we cannot pay on phones.
- Our medium is homogeneous and our light is one spot (the key) whose cone mostly misses the
  frustum: the integral has a closed form (5.1, 5.2). A froxel grid would compute numerically
  what is analytic.
- Temporal reprojection would need history buffers and motion vectors we do not keep.
- What froxels buy (heterogeneous density, many lights, shadowed shafts across a big scene)
  does not appear in a macro frame.

Verdict: no. If one day a shadowed shaft is needed (the subject's own shadow volume in the
key's cone), a quarter-resolution ray march of 12 to 16 steps through the key's shadow map,
WebGPU `high` tier only, with a bilateral upsample, is the cheaper and sufficient form.

### 5.4 Mitchell radial blur [V]

Requires the light on or near the screen; ours is off-screen above and in front (stage.ts:45).
Its known artefacts (sample spacing blowing up, edge flicker) are worst exactly in that case.
Verdict: no (see `underwater-look.md` 6.1).

### 5.5 Noise-based slow shafts (the fitting option)

Shafts seen from below in shallow water are sheets radiating from the anti-solar point
below the camera; within a backdrop seen at a narrow field of view (our camera's fov is about 10
degrees at framing, stage.ts:38) they are nearly parallel slanted bands. A cheap, honest model:

    // per backdrop pixel, screen coordinates p in [0,1]^2, y up
    dir  = normalize(vec2(sunSlantX, 1))           // band direction, from the sun azimuth
    u    = dot(p - 0.5, vec2(dir.y, -dir.x))      // across the bands
    v    = dot(p - 0.5, dir)                      // along them
    n    = fbm1(u * k + t * 0.02, 2 octaves) * 0.5 + 0.5   // 1D noise across, slow
    fade = smoothstep(-0.2, 0.6, v)               // bands strongest toward the top (surface)
    band = (n - 0.5) * amount * fade              // amount 0.03 to 0.06, pale water only
    backdrop *= 1 + band

with `k` chosen so a band is no narrower than `2 * blur` pixels (section 3). One noise call per
backdrop pixel, only on pixels where depth is 1. In the black-background strobe look the amount
is 0: there is no ambient light to make a shaft.

## 6. Subtle large-scale motion: so the backdrop is not a plate

The owner asked on 2026-12-10 for "photographic, not generative" water and the backdrop then
lost its moving noise (DECISIONS 2026-12-10, lines 41 and 45). The correct motions are few and
slow, and each has a physical cause:

| Motion | Cause | Amplitude | Period | Where |
|---|---|---|---|---|
| Gradient follows camera pitch and orbit | B_inf depends on view direction | full gradient | as the camera moves | always in water |
| Surface flicker on the top of the backdrop | waves modulate light through the surface | 1 to 3% luminance | 2 to 6 s | pale water only |
| Slanted bands drifting | shafts move with the waves | 3 to 6% | 10 to 30 s to cross | pale water only |
| Very large blotch field | distant water masses, out-of-focus reef | 2 to 4% | 60 s or more | optional, pale and abyss |
| Particles | marine snow | motes.ts | already | all water |

Rules: luminance only (the hue of B_inf does not flicker), features at least `2 * blur` pixels
wide, no high-frequency temporal change (flicker periods above 2 s), and none in the black strobe
look except particles. Land's plates already do the analogue (a 0.0025 Hz sine drift and
parallax from camera azimuth, land.ts:131-141).

## 7. How it maps to our code (what we do now)

- `scene.backgroundNode` is `paperNode()` in water (stage.ts:139-140, 331). `paperNode`
  (stage.ts:156-170) is the gradient between two circles in screen space: a small bright circle
  at `backdrop.x` (0.1, left) near the top, a large one centred lower, mixed in display values
  from `backdrop.centre` to `backdrop.edge`. Colours from the palette: pale water OKLCH
  (0.8, 0.05, 224) to (0.56, 0.035, 234), dark (0.4, 0.095, 232) to (0.15, 0.05, 252)
  (palette.ts:85, 127-129); abyss pale (0.62, 0.12, 252) to (0.42, 0.11, 260), abyss dark
  (0.3, 0.12, 263) to (0.09, 0.05, 268) (palette.ts:150-151).
- The gradient is fixed to the screen: orbiting or tilting the camera changes nothing in it.
  Its brightest point sits toward the key's side, a studio-paper idea, not water.
- It does not move at all (DECISIONS 2026-12-10).
- It is excluded from the depth-of-field gather (pipeline.ts:281-284, 312).
- The environment that lights the subject (stage.ts:207-219 for pale water) has its own up-down
  gradient that is not tied to the backdrop's: the subject's fill can come from a brighter "up"
  than the backdrop shows, or the reverse.
- Motes are the only moving element in the water (motes.ts), tinted by the backdrop
  (motes.ts:219-222).
- Land already does direction-tied parallax and drift for its plates (land.ts:131-141, and
  `turn` from camera azimuth in `landBackdropNode`).

### Gaps against physics

1. Backdrop not a function of view direction (section 2.1, 5.1).
2. Backdrop and environment dome disagree on where "up" is bright.
3. No flicker or bands in shallow water, where they always exist.
4. The dark aquatic backdrop is a lit paper (bright circle at top-left) rather than the
   black-to-navy of a strobe exposure; acceptable as a "blue background" exposure, but then the
   gradient should rise to the top, not to a lamp.

### Gaps against the owner's references (refs/midjourney/scelti)

The references' water is a smooth gradient in one hue, lighter at the top and middle, darker at
the bottom and corners, with no visible structure (see `underwater-look.md` section 7). Our
gradient is close in kind. The differences: their gradient is centred and vertical, ours is a
lopsided spot off the top-left; and their subject is pulled into the water's hue, ours is not
(the veil, `underwater-look.md` Apply next 1). They show no shafts or caustics in the water at
all; so any band or flicker we add must stay under the threshold of notice in a still and only
read in motion.

## 8. Cost on integrated GPUs and phones

Backdrop work runs only on background pixels (often 40 to 70% of the frame) and only once per
pixel, before nothing else; it is the cheapest place in the frame to spend ALU.

| Option | Per backdrop pixel | Iris Xe / M1 at 1080p | Mid phone | WebGL2 |
|---|---|---|---|---|
| Direction-tied gradient (5.1) | inverse projection, 1 normalize, 1 pow | under 0.05 ms | under 0.1 ms | yes |
| HG forward-scatter lobe toward the window | + 1 dot, 1 pow | negligible | negligible | yes |
| Bands (5.5), 2-octave 1D noise | about 30 ALU | under 0.05 ms | about 0.1 ms | yes |
| Flicker (uniform from CPU) | 1 multiply | 0 | 0 | yes |
| Sun et al. airlight, 2 lookups in 64 x 64 | 2 taps + 20 ALU | about 0.05 ms | about 0.15 ms | yes |
| Froxels 160 x 90 x 64 with shadow taps | compute | 1 to 2 ms | 4 ms or more | no |
| Shadow-map raymarch, quarter res, 16 steps | 2 passes | 0.5 to 1 ms | 2 to 4 ms | yes, slow |

(Estimates, not measured; `npm run bench` before and after any of them, AGENTS.md.)

## 9. Apply next (ranked)

stage.ts and water.ts belong to another session, pipeline.ts is shared: these are proposals
with code detail, not changes.

### 1. Backdrop as a function of view direction (stage.ts `paperNode`)

Replace the screen-space two-circle gradient in water with the veiling light seen along the
view ray. In TSL, from `screenUV` (y down) to a world direction:

    const ndc = vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2)));
    const view = vec3(ndc.x.mul(tanHalf.mul(aspect)), ndc.y.mul(tanHalf), -1);  // camera space
    const dir = normalize(cameraWorldMatrix.mul(vec4(view, 0)).xyz);            // world
    const up = dir.y;                                   // -1 down .. 1 up
    const t = smoothstep(-0.35, 0.45, up);              // horizon band; at fov 10 deg the frame
                                                        // spans about +-0.09 in y: widen with
                                                        // a framing-dependent scale (below)
    const toWindow = pow(max(dot(dir, windowDir), 0), 8).mul(0.15);   // HG-like lobe
    return EOTF(mix(edge, centre, t)).add(centreLinear.mul(toWindow));

Caveat that decides the numbers: at our field of view (about 10 degrees, stage.ts:38) the frame
covers only about 0.17 of `dir.y`, so a physically scaled gradient would be nearly flat across
the frame. Scale `up` by `1 / tanHalf` times a share (for example `up * 0.35 / tanHalf`) so the
frame still spans the gradient as the paper does today, while the gradient now moves when the
camera tilts or orbits. `tanHalf` and `aspect` exist in pipeline.ts `post` (lines 40, 45); stage
can use `cameraProjectionMatrixInverse` instead. Same node on WebGPU and WebGL2. Show the owner
before/after on a SCEGLI slider page (frozen pose, camera orbit) because it changes every
aquatic picture.

### 2. One "up" for backdrop and environment (stage.ts:207-219)

Build `waterScene`'s horizon and deep colours from the same palette pair as the backdrop
(`backdrop.centre` at the horizon, `backdrop.edge` below) instead of the fixed linear triples
(stage.ts:212), so that what lights the subject from the side is the colour seen behind it. The
PMREM is re-rendered on `setStudio` only when the palette changes (once per creature), into the
same target (stage.ts:227-231): no recompile, one PMREM render per new animal (about 1 to 3 ms,
not per frame). Do the same for the proposed abyss dome (`underwater-look.md` Apply next 2).

### 3. Export the backdrop colour for the veil (stage.ts, then pipeline.ts)

`export function backdropAt(): N` returning the backdrop node (it reads only `screenUV` and
uniforms, so it evaluates correctly inside a full-resolution `rtt` pass). pipeline.ts uses it as
`veilColour` in the veil of `underwater-look.md` Apply next 1: the subject then fades into
exactly the colour behind it, with no seam at the silhouette after the depth of field. Check the
y convention: pipeline.ts flips y when it moves between the focus point and texture coordinates
(pipeline.ts:85), so verify on both backends that the veil and the backdrop line up (a still
frame with veil forced to 1 must show no silhouette).

### 4. Shallow-water life in the backdrop: flicker and bands (stage.ts `paperNode`, gated by `water.shallow`)

- Flicker: a CPU uniform `flicker = 1 + 0.02 * (0.6 sin(2 pi t / 3.7) + 0.4 sin(2 pi t / 5.3))`
  multiplying the top half of the backdrop (`smoothstep(0.6, 0.1, screenUV.y)`), and the same
  factor on the environment intensity (`scene.environmentIntensity`), so subject and water
  breathe together. Zero GPU cost.
- Bands: section 5.5, amount 0.04, band width from `lensUniforms.blur` so they are never
  sharper than the lens allows (section 3), slant 15 to 25 degrees toward the key's side, drift
  0.02 per second across. Only in pale water; 0 in dark and abyss dark.
- Owner check: this reverses part of the 2026-12-10 decision (no moving noise in the backdrop).
  Present it on a SCEGLI page as a short loop beside the current still backdrop, and write a
  dated line in DECISIONS.md with the choice.

### 5. Black-background exposure as a dark-water option (stage.ts, palette)

Model the strobe exposure explicitly instead of painting a lit paper: in dark aquatic, backdrop
= `edge * ambient` with `ambient` from a per-genome "shutter" in stops (-5 for black, -2 for
deep blue), and a Sun et al. airlight term (5.2) for the key spot with `beta` about 0.05 to 0.2 /m
in world units (scaled by 0.01 per unit) so turbid seeds get a faint glow toward the key's side.
New genome fields must be appended and hash-drawn (AGENTS.md rule 7). Lower priority than 1 to 4:
the current navy paper already reads close to the references.

### Not recommended

Froxel volumetrics (5.3) and Mitchell god rays (5.4): wrong tool for an analytic, homogeneous,
off-screen-light macro frame, and no compute path on the WebGL2 fallback.
