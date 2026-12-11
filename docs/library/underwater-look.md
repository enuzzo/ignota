# The underwater look: how water forms an image

Study note, 2026-12-11. Scope: the physics of an underwater photograph (attenuation, backscatter,
forward scatter, colour loss with depth), strobe macro practice, god rays, caustics, and what the
owner's "abyssal" Midjourney references actually do. Each section ends in what it means for us.
Companion: `background-water.md` (the water volume behind the subject).

Verification legend: [V] checked against the source page or PDF on 2026-12-11; [S] confirmed
from search-result abstracts only; [M] from memory of the literature, not re-checked: verify
before quoting a number in a commit.

## 1. Sources

| Ref | Source | Status |
|---|---|---|
| JM | Jaffe, J. S. "Computer modeling and the design of optimal underwater imaging systems", IEEE J. Oceanic Eng. 15(2), 1990; McGlamery, B. L. "A computer model for underwater camera systems", Proc. SPIE 208, 1979 (Jaffe-McGlamery model) | [M] |
| AT18 | Akkaynak, D., Treibitz, T. "A Revised Underwater Image Formation Model", CVPR 2018, pp. 6723-6732. https://openaccess.thecvf.com/content_cvpr_2018/html/Akkaynak_A_Revised_Underwater_CVPR_2018_paper.html (author copy: https://csms.haifa.ac.il/profiles/tTreibitz/webfiles/revised-underwater-image.pdf) | [V] equations and measured beta_B read from the PDF text |
| AT19 | Akkaynak, D., Treibitz, T. "Sea-thru: A Method for Removing Water From Underwater Images", CVPR 2019. https://openaccess.thecvf.com/content_CVPR_2019/papers/Akkaynak_Sea-Thru_A_Method_for_Removing_Water_From_Underwater_Images_CVPR_2019_paper.pdf | [S] (PDF too large to fetch; model form [M]) |
| AT17 | Akkaynak, D. et al. "What is the space of attenuation coefficients in underwater computer vision?", CVPR 2017, pp. 568-577. https://openaccess.thecvf.com/content_cvpr_2017/papers/Akkaynak_What_Is_the_CVPR_2017_paper.pdf | [S] |
| PF | Pope, R. M., Fry, E. S. "Absorption spectrum (380-700 nm) of pure water. II. Integrating cavity measurements", Applied Optics 36 (1997) 8710. Data: https://omlc.org/spectra/water/data/pope97.txt | [V] table below read from the data file |
| SM | Solonenko, M. G., Mobley, C. D. "Inherent optical properties of Jerlov water types", Applied Optics 54(17), 5392-5401, 2015. https://dx.doi.org/10.1364/AO.54.005392 | [S] |
| JE | Jerlov, N. G. "Marine Optics", Elsevier, 1976 (Kd tables for types I, IA, IB, II, III, coastal 1 to 9) | [M] numbers below are the commonly reproduced values, not re-read from the book |
| PE | Petzold, T. J. "Volume scattering functions for selected ocean waters", SIO Ref. 72-78, 1972 (backscatter ratio bb/b about 0.018) | [M] |
| MI | Mitchell, K. "Volumetric Light Scattering as a Post-Process", GPU Gems 3, ch. 13, 2007. https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process | [V] |
| GS | Guardado, J., Sanchez-Crespo, D. "Rendering Water Caustics", GPU Gems, ch. 2, 2004. https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-2-rendering-water-caustics | [S] |
| EW | Wallace, E. "Rendering Realtime Caustics in WebGL", 2016 (demo 2011). https://medium.com/@evanwallace/rendering-realtime-caustics-in-webgl-2a99a29a0b2c | [S] |
| SL | Our own `docs/SHALLOW-LIGHT.md` (2026-12-11) | read |

## 2. Image formation: the model in plain notation

### 2.1 Jaffe-McGlamery (JM)

A camera pixel under water receives three components:

    E_total = E_direct + E_forward + E_back

- `E_direct`: light reflected by the object that reaches the lens unscattered,
  `E_d = J * exp(-c * z)` with `c = a + b` the beam attenuation (absorption plus scattering) and
  `z` the range from object to lens.
- `E_forward`: object light scattered at small angles on the way. It is `E_d` convolved with a
  point spread function that widens with `z`. Visible as soft glow and loss of fine contrast.
- `E_back`: light from the source (sun or strobe) scattered by the water between lens and object
  back into the lens without ever touching the object. This is the veil (backscatter, "veiling
  light", the fog).

JM's point for strobes: `E_back` depends on the overlap between the strobe's cone and the camera's
field of view. Move the strobe away from the lens axis and the overlap volume shrinks; that is
the entire theory behind wide strobe arms.

### 2.2 The atmospheric form and why it is wrong underwater (AT18) [V]

Most underwater vision inherited the dehazing equation:

    I_c = J_c * exp(-beta_c * z) + B_inf_c * (1 - exp(-beta_c * z))        (old, one beta per channel)

AT18 shows the direct and backscatter terms are governed by different wideband coefficients
(their Eq. 20):

    I_c = J_c * exp(-beta_D_c(v_D) * z) + B_inf_c * (1 - exp(-beta_B_c(v_B) * z))

    v_D = { z, rho, E, S_c, beta }      (range, object reflectance, ambient spectrum, sensor, water)
    v_B = { E, S_c, b, beta }           (ambient spectrum, sensor, scattering, water)

Things that matter to a renderer:

1. `beta_D` depends on the range itself and on the colour of the object: the effective
   attenuation of a red object is not that of a blue one, because a broad RGB channel integrates
   a spectrum whose red end is eaten first. Per-channel `exp(-beta * z)` is an approximation
   that over-darkens at short range and under-darkens at long range.
2. `beta_B` hardly changes with range for a given water (AT18 Fig. 4a) and is less sensitive to
   the sensor; it moves with depth because the ambient spectrum moves.
3. The two are numerically different. Measured `beta_B` in the Red Sea (AT18, Sec. 5.2, mean
   of five charts) [V]:

   | Scene depth | beta_B R | beta_B G | beta_B B (1/m) |
   |---|---|---|---|
   | 2 m | 0.32 | 0.22 | 0.18 |
   | 6 m | 0.29 | 0.25 | 0.20 |

   Compare `beta_D` for red in clear ocean water: about 0.3 to 0.45 /m, for blue about 0.02 to
   0.05 /m (table 3.2). So `beta_B` in blue is several times `beta_D` in blue. A renderer that
   uses one coefficient for both gets either the veil too weak or the colour loss too strong.
4. `B_inf` (the colour the veil saturates to) is the colour of open water seen horizontally. It
   is proportional to ambient light, i.e. it falls with depth. AT18 notes the veil saturates only
   after tens to hundreds of metres in clear water.

### 2.3 Sea-thru (AT19) [S, form M]

Sea-thru fits the AT18 model to an RGB-D photo: backscatter is estimated from the darkest pixels
per range bin as `B_hat(z) = B_inf * (1 - exp(-beta_B * z)) + J' * exp(-beta_D' * z)`, and
`beta_D(z)` is modelled as a sum of two exponentials `a*exp(b*z) + c*exp(d*z)` in range. For us
the lesson is the same as AT18: beta_D falls with range, beta_B is flat.

## 3. Coefficients

### 3.1 Pure water absorption, Pope and Fry 1997 [V]

| nm | a (1/m) | nm | a (1/m) |
|---|---|---|---|
| 400 | 0.00663 | 560 | 0.0619 |
| 420 | 0.00454 | 580 | 0.0896 |
| 440 | 0.00635 | 600 | 0.2224 |
| 450 | 0.00922 | 620 | 0.2755 |
| 460 | 0.00979 | 640 | 0.3108 |
| 480 | 0.0127 | 650 | 0.340 |
| 500 | 0.0204 | 660 | 0.410 |
| 520 | 0.0409 | 680 | 0.465 |
| 540 | 0.0474 | 700 | 0.624 |
| 550 | 0.0565 | | |

Absorption minimum at about 420 nm. From 580 to 600 nm it more than doubles: this is the edge
that makes water cyan-blue and why orange disappears almost as fast as red.

Pure seawater scattering is tiny, about 0.002 to 0.006 /m in the blue, falling as
lambda^-4.3 (Morel 1974) [M]. Real water scatters 10 to 100 times more because of particles,
and particle scattering is nearly flat with wavelength and very forward-peaked: Petzold's
average backscatter fraction bb/b is about 0.018 [M], a Henyey-Greenstein g of about 0.92 is the
usual stand-in [M].

### 3.2 Jerlov water types, diffuse attenuation Kd (1/m) [M]

Commonly reproduced values of Jerlov 1976 (verify against JE or SM before quoting). The RGB
columns are our own wideband reduction: R = mean of 600 and 650 nm, G = 525 to 550 nm,
B = 450 to 475 nm.

| Type | 450 | 475 | 550 | 600 | 650 | 700 | R | G | B |
|---|---|---|---|---|---|---|---|---|---|
| I (clearest ocean) | 0.019 | 0.018 | 0.063 | 0.235 | 0.36 | 0.56 | 0.30 | 0.06 | 0.019 |
| IA | 0.026 | 0.025 | 0.067 | 0.24 | 0.37 | 0.57 | 0.31 | 0.065 | 0.026 |
| IB | 0.036 | 0.033 | 0.072 | 0.245 | 0.375 | 0.58 | 0.31 | 0.07 | 0.035 |
| II | 0.067 | 0.062 | 0.092 | 0.26 | 0.40 | 0.61 | 0.33 | 0.09 | 0.065 |
| III | 0.13 | 0.116 | 0.13 | 0.29 | 0.43 | 0.64 | 0.36 | 0.13 | 0.12 |
| coastal 1 | 0.24 | 0.2 | 0.15 | 0.33 | 0.45 | 0.68 | 0.39 | 0.15 | 0.22 |
| coastal 3 | 0.4 | 0.33 | 0.22 | 0.38 | 0.5 | 0.72 | 0.44 | 0.22 | 0.37 |
| coastal 5 | 0.6 | 0.5 | 0.3 | 0.45 | 0.6 | 0.8 | 0.52 | 0.30 | 0.55 |
| coastal 7 | 0.9 | 0.75 | 0.4 | 0.55 | 0.75 | 0.95 | 0.65 | 0.40 | 0.8 |
| coastal 9 | 1.4 | 1.15 | 0.56 | 0.7 | 1.0 | 1.2 | 0.85 | 0.56 | 1.25 |

Reading it: oceanic water (I to III) is blue because B < G < R; coastal water (3 and up) is
green because G is the minimum. A "cobalt" look is type I to IB at depth; a "green kelp" look is
coastal 3 to 5. Kd is an apparent property (it depends on the light field), so these are
approximate stand-ins for `beta_D`, not for `beta_B`.

### 3.3 Colour loss with depth

Sunlight reaching depth d and travelling a further horizontal range z to the lens keeps
`exp(-Kd * d - beta_D * z)`. With pure-water absorption only (Pope and Fry), vertical path:

| Depth | 450 nm | 550 nm | 600 nm | 650 nm | 700 nm |
|---|---|---|---|---|---|
| 1 m | 99% | 94% | 80% | 71% | 54% |
| 2 m | 98% | 89% | 64% | 51% | 29% |
| 5 m | 95% | 75% | 33% | 18% | 4% |
| 10 m | 91% | 57% | 11% | 3% | 0.2% |
| 20 m | 83% | 32% | 1% | 0.1% | 0 |

"Red is gone by 5 m" is a photographer's rule: at 5 m the 650 nm band is down to a fifth while
blue keeps 95%, a gap of about 2.4 stops; with a metre of horizontal path to a subject and
real (type II) water it is closer to 3 stops. A white balance can pull back one or two stops, not
more without noise, which is why strobes are used from 5 m down. At 10 m red is effectively
absent from ambient light and orange (600 nm) is down to a ninth.

### 3.4 Backscatter at macro range: the numbers that decide what we draw

Macro working distance lens to subject: 5 to 15 cm. With beta_B about 0.2 to 0.3 /m:

    1 - exp(-0.25 * 0.10) = 2.5 %    of B_inf over 10 cm
    1 - exp(-0.25 * 0.30) = 7.2 %    over 30 cm

SL said "under 1 percent"; that was low by about a factor of 2 to 3, but the conclusion holds:
with a sunlit subject at many times B_inf the veil is invisible on lit flesh. It is not invisible
in the shadows: a crevice at 3% of B_inf after the occlusion pass is lifted to about 5%, which
after the film curve is the difference between a black and a navy gap. That matters for the
abyssal references, whose shadows are navy, never black (section 7).

Range differences across the subject (a few centimetres of depth) change the veil by well under
1%. Physically, the far side of a macro subject does not fade into the water; it only blurs.

## 4. Strobes in macro photography

- Inverse square: strobe at 15 cm from a subject at 10 cm from the lens; water 1 m behind the
  subject receives (0.15 / 1.15)^2 = 1.7% of the strobe's light at the subject, 5.9 stops down,
  times `exp(-c * 1)` for the extra path. Anything behind the subject at that exposure is black.
- Black background: fast sync speed (1/200 to 1/250 s), small aperture (f/16 to f/22 on full
  frame for depth of field), low ISO. Ambient is underexposed by 4 to 6 stops while the strobe
  exposure does not depend on shutter speed. Result: subject lit, water black.
- Blue background: open the shutter (1/60 to 1/125), widen the aperture a stop, shoot upward
  toward the surface. The strobe still lights the subject; the ambient water reads as blue,
  brighter toward the surface. Shutter speed is the slider between the two looks and does not
  change the subject.
- Snoot: a tube that narrows the strobe beam to a spot a few centimetres wide. The beam lights
  only the subject: no light on the water around it, so no backscatter, and a black ground even
  with a slower shutter. Gives a hard-edged pool of light with falloff on the subject itself.
- Backscatter in strobe photos is not a fog; it is discrete particles inside the strobe cone in
  front of the subject, lit at close range, so bright and out of focus: bright discs. Strobes are
  angled outward so only the cone's edge reaches the subject (edge lighting).
- Speculars: tissue against water reflects about a hundredth of what it does in air (SL), and
  that holds at any depth, not only in shallow water.

## 5. Forward scattering and veiling glare

Small-angle scattering blurs the object's own light. Over macro ranges the spread is tiny;
what shows in photos is (a) port flare and lens glare around bright points and (b) a soft halo
around strobe-lit highlights in turbid water. A cheap stand-in is a low-level, wide glow (a few
percent of energy) of the brightest HDR values before tone mapping, scaled by the water's
turbidity. We have no bloom pass today (pipeline.ts:13-19). It is not a priority: the owner wants
crisp silhouettes (pipeline.ts:402-403).

## 6. God rays and caustics

### 6.1 Crepuscular rays

Physical origin: the wavy surface focuses sunlight into sheets; seen edge-on through the
scattering column they are bright shafts converging on the anti-solar point below. Width tens of
centimetres to metres, visible over metres of water, strongest from 0 to 10 m at midday in
clear water (SL sources). Across a macro frame a few centimetres wide, one shaft is wider than
the frame: what reaches the photograph is a broad brightness gradient and, in the far water, a
few soft slanted bands, never a sunburst. Sunbursts are a wide-angle phenomenon.

Mitchell (MI) [V]: a screen-space radial blur toward the light's screen position. Pass 1
renders occluders black over the light; pass 2 marches `NUM_SAMPLES` texels toward the light:

    delta = (uv - lightUV) * density / NUM_SAMPLES
    for i in 0..N: uv -= delta; s = tex(uv) * decay^i * weight; sum += s
    out = sum * exposure

It is derived from the Hoffman-Preetham daylight model with an occlusion term. Limits stated by
the chapter: the light off-screen or near 90 degrees from the view makes the sample spacing blow
up (clamp to a guard band or fade); shafts flicker when occluders cross the frame edge; texture
on occluders streaks. For us the sun is always above and in front of the frame
(stage.ts:45, `keyFrom` (-4.5, 6.2, 3.2), i.e. behind the camera's plane): the screen-space
light position is off-screen by construction. Mitchell's method is the wrong tool here.

Raymarched shadow-map shafts (march the view ray through the key's shadow map, accumulate
in-scatter where lit) are correct for any light position, and would draw the subject's own
shadow as a darker volume in the water behind it. Cost and the fallback are discussed in
`background-water.md` section 5.

### 6.2 Caustics

- GS [S]: render the surface's refracted light onto the floor from a height field, with the
  "noon at the equator" simplification (light straight down), as a texture projected on the
  scene. Aesthetic, not physical.
- EW [S]: light as a mesh wavefront refracted through the surface height field; brightness is
  the ratio of the original triangle area to the refracted area. Rendered once per frame into a
  light-space texture, then projected onto the scene. Physically right in the single-refraction
  limit; costs a mesh pass per frame.
- Voronoi-like approximations [M]: the edges of a distorted cellular pattern (F2 minus F1 of a
  Worley field, or iterated sine warps) look like a caustic net; animated by moving feature
  points. Cheap but too regular when large in frame.

Real statistics: mean irradiance is preserved (a caustic only redistributes light), lines
carry up to about twice the mean in a few metres, the troughs lose only a little, contrast falls
with depth and with sun elevation, and the net's cell scales with depth below the surface (5 to
20 cm at 1 to 3 m, SL).

## 7. The abyssal Midjourney look (owner's references)

Looked at in `/Users/enuzzo/Documents/Mitnick/ignota/refs/midjourney/scelti/` (65 images, flat
folder): the cobalt catfish-like animal (`bizarre_deep_ocean_..._410e626a..._1`), the
navy-ground frilled head (`deep_sea_creature_..._698ba690..._1`), the black-ground green-crested
animal (`..._5cde84bb..._0`), the blue-gradient spotted swimmer (`..._e4d99ae2..._0`), the green
"pea" field (`bizarre_deep_earth_..._9acbf561..._1`).

What they share, read as a photographer:

1. Background: a smooth, noiseless gradient in one hue. Cobalt (OKLCH roughly L 0.45 to 0.6,
   hue 255 to 265, chroma high) lighter at the top and middle, darker toward the bottom and
   corners; or navy to near black. No god rays, no caustics, no visible haze structure. The
   gradient follows "up", not a lamp.
2. The subject is pulled toward the water's hue: highlights are cool white, mid-tones lean to
   the background hue, shadows are the background colour darkened, never neutral black. This is
   the veil (B_inf) plus direct attenuation, exaggerated far past what 10 cm of water does: it
   reads like a subject 1 to 3 m away. It is a grade, not physics at macro range.
3. One warm accent only (coral, red-pink) survives on the blue: physically a fluorescent or
   strobe-lit red at short range, where red has not been absorbed.
4. In the navy ground image the animal's far side dissolves into the background: depth of field
   plus the veil. Fine sparkles (photophores) are the brightest things in frame.
5. Contrast is low in the shadows and high only at the top-lit ridges: a large soft key from
   above, no rim light visible, no hard speculars.

Our palette already sets abyss backdrops (palette.ts:150-151) and the film adds a fixed
green-teal shadow tint (pipeline.ts:432, hue 155). Points 2 and 5 are not done at all; see
"Apply next".

## 8. How it maps to our code (what we do now)

- Shallow water (pale, aquatic, not night) is one uniform, `water.shallow` (water.ts:21), set in
  `placeRig` (stage.ts:248, 256). It lowers specular, film and sheen (water.ts:25-27), raises
  light through thin flesh (water.ts:29) and turns the key's colour into a caustic gain
  (water.ts:50-61, wired at stage.ts:137).
- Caustics: two `mx_noise_float` lookups per lit fragment on world position projected across
  the sun's direction (water.ts:52-56), ridged and raised to the 4th power (water.ts:57), mapped
  to a gain of 0.85 to about 1.5 (water.ts:60). Pattern fixed in the world, drifting at 0.07/s.
  Physically sound in scale (one or two bands across the frame). Not checked: that its mean is
  1 (it should be; a ridge^4 of noise has a mean near 0.2, giving about 0.98).
- Environment: pale water uses `waterScene` (stage.ts:207-219: Snell's window radiance 1.9 above
  y 0.6 to 0.7, halo, sea 0.022/0.05/0.075 to 0.2/0.33/0.4). Dark water uses the grey studio
  cyclorama with a soft box at radiance 5 and four panels (stage.ts:177-196), plus a warm grey
  floor bounce from below (stage.ts:103, 254, colour 0xd8d0c4). The abyss palette changes only
  the backdrop colours.
- Backdrop: a screen-space two-circle gradient (stage.ts:156-170), colours from the palette
  (palette.ts:85, 127-129, 150-151), drawn as `scene.backgroundNode` (stage.ts:139-140).
- No attenuation or veil on the subject at all, by decision (SL section 1, DECISIONS 2026-12-11).
- No god rays, no forward-scatter glow, no bloom.
- Particles: marine snow motes with their own circle of confusion (motes.ts, pipeline.ts:382-392).
- Print: fixed shadow tint hue 155 (pipeline.ts:432), highlight tint hue 0 (433), vignette 0.22
  (pipeline.ts:42, 467), aberration a third on dark water (454).

### Gaps against physics

1. Dark water reflects a photo studio: a soft box and rim strips in the PMREM (stage.ts:191-194)
   and a warm floor bounce from below (stage.ts:103). In open water at depth nothing is bright
   except the strobe, and there is no floor below the subject. The ambient fill should be a dim
   blue-navy dome.
2. The tissue-in-water specular reduction is gated on `shallow` (water.ts:25-27 via
   `underwater()`), so the dark aquatic studio keeps air speculars. The physics (SL section 1)
   does not depend on depth or light: an animal in dark water reflects as little as in pale.
   This one is a taste call for the owner (dark-ground speculars read as "wet"), but the current
   state is inconsistent.
3. No veil in shadows: crevices go to near black (occlusion clamp 0.92, pipeline.ts:216) where a
   photo in blue water has the water's colour at a few percent.
4. The caustic is on the key only; the backdrop and motes do not see the light flicker that
   shallow water has.

### Gaps against the owner's references

1. Shadows tint green-teal (hue 155) on every picture; the cobalt references want shadows at the
   backdrop hue (250 to 265).
2. No pull of the subject toward the water colour (the references' single strongest trait).
3. The backdrop gradient is anchored to the screen and to a lamp position (`backdrop.x`,
   stage.ts:108, 160), not to "up" in the world: it does not change when the camera orbits.

## 9. Cost on integrated GPUs and phones

Rough per-frame costs at 1080p on an integrated GPU class Intel Iris Xe or Apple M1, and on a
mid-range phone (estimates from experience, not measured here; `npm run bench` decides):

| Feature | Work | Iris Xe / M1 | Mid phone | WebGL2 |
|---|---|---|---|---|
| Veil + attenuation in an existing full-screen pass | 1 exp, 2 mix per pixel | under 0.05 ms | about 0.1 ms | same |
| Caustic via 2 Perlin noise per lit fragment (now) | about 2 x 40 ALU | 0.1 to 0.3 ms | 0.3 to 0.8 ms | same |
| Caustic via 1 tileable texture tap (256 squared, two layers, min blend) | 2 taps | under 0.05 ms | about 0.1 ms | same |
| Mitchell radial blur, half res, 48 taps | 1 pass | 0.3 to 0.5 ms | 1 to 2 ms | same |
| Shadow-map raymarch shafts, quarter res, 16 steps + upsample | 2 passes | 0.5 to 1 ms | 2 to 4 ms | same, no depth readback needed |
| Wallace caustic mesh (128 squared grid) into a 512 squared light texture | 1 mesh pass | about 0.3 ms | about 1 ms | needs float targets |
| Bloom (5-level mip chain) | 10 small passes | 0.3 ms | 1 ms | same |

Only the first two rows fit without asking for a tier gate; everything else would sit behind the
`high` tier and must not run on `low`.

## 10. Apply next (ranked)

Ownership: water.ts and stage.ts belong to another session, pipeline.ts is shared. Each item
says where the lines go; nothing is applied by this note.

### 1. Water veil and direct attenuation on the subject, in `prepared` (pipeline.ts:262-266)

The single biggest step toward the references and nearly free. Applied in HDR before the depth
of field so the veiled colour blurs correctly:

    // new uniforms in pipeline.ts `post`:
    veil: uniform(0),                          // 0 land, 1 water (set by the stage or main)
    veilColour: uniform(new Color()),          // B_inf, linear: the backdrop's edge colour
    betaD: uniform(new Vector3(0.33, 0.09, 0.065)),   // Jerlov II, 1/m (table 3.2)
    betaB: uniform(new Vector3(0.30, 0.23, 0.19)),    // AT18 Red Sea mean, 1/m
    waterScale: uniform(1),                    // apparent metres per real metre (art)

    // in `prepared`, d = distanceFromDepth(...) already computed:
    const z = d.mul(0.01).mul(post.waterScale);            // world unit = 10 mm
    const tD = exp(vec3(post.betaD).mul(z).negate());
    const tB = exp(vec3(post.betaB).mul(z).negate());
    const lit = denoised.sample(at).rgb.mul(occlusionSoft.sample(at).r);
    const wet = lit.mul(tD).add(vec3(post.veilColour).mul(float(1).sub(tB)));
    const solid = depth.sample(at).r.lessThan(0.9999);
    return vec4(select(solid, mix(lit, wet, post.veil), lit), coc);

At `waterScale` 1 (literal, about 0.3 m of water) this is a 5 to 8% veil and a few percent
of red lost: correct and subtle. For the abyss palette set `waterScale` 6 to 10 (reads as 2 to
3 m) and use Jerlov IA (0.31, 0.065, 0.026): that is the references' cobalt pull, and the far
side of the animal gets measurably more veil than the near side (at scale 10, about 2% per
centimetre of depth), which is what dissolves the tail into the water. `veilColour` should be
the backdrop's colour behind that pixel; the cheap and nearly right choice is the backdrop's edge
colour (`palette.backdropEdge`, linear), passed from main.ts next to `setStudio`. The exact one
is the backdrop node itself, which needs stage.ts to export it (item 3 of `background-water.md`).
Do not apply on land (veil 0) or on backdrop pixels (already B_inf). Cost: one exp of a vec3,
two mixes, one depth tap already paid. Check on both backends; bench before and after.

### 2. A water dome for dark water (stage.ts, owner of stage)

In `placeRig` (stage.ts:258) choose `'abyss'` when `dark && habitat === 'aquatic'`, rendered
into the same PMREM target (no recompile, as SL did): a BackSide sphere whose colour is the
backdrop's navy edge at 0.3 to 0.5 times near the horizon, falling to 0.1 below, with one soft
disc for the strobe at the key's direction (radiance 3 to 5, angular radius about 15 degrees,
because the strobe really is the only bright thing to mirror). Set `fill.intensity` to 0 in water
(stage.ts:254): no warm floor bounce in open water. Keep the cyclorama for land. Gate the
specular reduction (`underwater()`) on aquatic rather than on shallow, if the owner agrees after
a SCEGLI page with both.

### 3. Shadow tint from the water (pipeline.ts:432)

Replace the constant `SHADOW_TINT = hueDirection(155).mul(0.035)` by a uniform set per picture:
the chroma direction of the backdrop edge colour (OKLCH hue 250 to 268 for abyss and night,
234 for pale water), at the same 0.035 strength, and keep 155 for land. Computed on the CPU
with the same `hueDirection` maths into a `uniform(new Vector3())`. Zero cost.

### 4. Caustic mean and statistics (water.ts:57-60, owner of water)

Measure the mean of `ridge` once (sample the function on the CPU with the same noise or read a
debug render) and rescale so the gain averages exactly 1: a caustic must not change exposure.
Optional on the low tier: replace the two 3D noises with one tileable 256 x 256 caustic texture
baked once at load (two scrolled layers, `min` of them, the usual cheap net), saving two Perlin
evaluations per lit fragment on phones.

### 5. Do not add Mitchell god rays

The sun is off-screen by construction and a sunburst does not exist at macro scale. If shafts
are wanted, they belong to the backdrop as broad slanted bands (`background-water.md`, item 4),
not as a radial blur over the subject.
