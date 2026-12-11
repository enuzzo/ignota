# Small terrain for macro shots: pebbles, sand, ripples, moss, soil, wetness

Study note for VITA IGNOTA (2026-12-11). Scope: the few centimetres of ground under and in
front of a land creature or a garden, seen through a macro lens at 1:4 to 1:1. Scale
convention used throughout: **1 world unit = 10 mm** (`UNIT_MM`, src/render/lens.ts:11), so a
0.35 mm sand grain is 0.035 units and a creature of reach 2.2 is 22 mm across its radius.

Verification marks: **[v]** checked this session (search or fetch of the page or an index
entry), **[v-abs]** only abstract, index or press coverage seen, **[u]** from memory, not
checked; treat its numbers as approximate.

---

## 1. What the camera actually resolves

At magnification m, a 24 mm sensor short side over 1080 pixels gives 0.0222 mm per sensor
pixel, so the object-side pixel is `0.0222 / m` mm:

| m (lens) | object mm per pixel (1080 p) | 0.35 mm sand grain | 1 mm moss leaf | DOF at f/8, c = 0.03 mm |
|---|---|---|---|---|
| 0.25 | 0.089 | 4 px | 11 px | about 8 mm |
| 0.5 | 0.044 | 8 px | 22 px | about 2.9 mm |
| 1.0 | 0.022 | 16 px | 45 px | about 1 mm |

Total depth of field for macro: `DOF ~ 2 N c (1 + m) / m^2` (N f-number, c circle of
confusion). [u, textbook thin-lens approximation]

Consequences that drive everything below:

- Near the focus band, sand grains and moss leaves are **resolved objects**, not sub-pixel
  statistics. A glint there is one grain's facet, a few pixels wide. The statistical glint
  literature (section 4) only matters where the pixel footprint grows past a grain, which on
  our ground is also where the depth of field has already blurred it.
- The sharp band on the ground is a few millimetres deep. With `LAND_VIEW` at about 11 degrees
  elevation (src/render/landStage.ts:125), that band is a thin horizontal strip across the
  frame. Detail outside it is spent on pixels the DOF gather averages away. Cost should follow
  the circle of confusion, not the distance.
- Unclamped highlights before the DOF (pipeline.ts:17, an AGENTS.md rule) mean any glint above
  about 3 to 5 in linear HDR opens into a polygonal disc out of focus. That is the "sparkle
  bokeh" of real macro photographs of sand, wet moss and dew; it is free once the glints exist.

## 2. Pebbles and stones

### 2.1 Size and shape vocabulary

Udden-Wentworth grade scale, phi = -log2(D / 1 mm). [v] Wentworth 1922.

| class | D (mm) | phi | world units | in our frame (m = 0.5) |
|---|---|---|---|---|
| silt | 0.0039 to 0.0625 | 8 to 4 | < 0.006 | colour only |
| very fine sand | 0.0625 to 0.125 | 4 to 3 | 0.006 to 0.0125 | 1.5 to 3 px |
| fine sand | 0.125 to 0.25 | 3 to 2 | 0.0125 to 0.025 | 3 to 6 px |
| medium sand | 0.25 to 0.5 | 2 to 1 | 0.025 to 0.05 | 6 to 11 px |
| coarse sand | 0.5 to 1 | 1 to 0 | 0.05 to 0.1 | 11 to 22 px |
| very coarse sand | 1 to 2 | 0 to -1 | 0.1 to 0.2 | geometry worth it |
| granule | 2 to 4 | -1 to -2 | 0.2 to 0.4 | geometry |
| pebble | 4 to 64 | -2 to -6 | 0.4 to 6.4 | as big as the subject |

Shape from three orthogonal axes a >= b >= c (long, intermediate, short):

- **Zingg (1935)** classes, threshold 2/3 on b/a and c/b: [v-abs, via Szabo and Domokos and
  the Equidimensional (geology) summary]

| class | b/a | c/b |
|---|---|---|
| disc (oblate) | > 2/3 | < 2/3 |
| sphere (equant) | > 2/3 | > 2/3 |
| blade | < 2/3 | < 2/3 |
| rod (prolate) | < 2/3 | > 2/3 |

- **Sneed and Folk (1958)** ternary form diagram: axes c/a (sphericity proxy) and
  (a - b)/(a - c); ten classes from compact (C) through platy, bladed and elongate, with
  "very" variants. Maximum projection sphericity `psi_p = (c^2 / (a b))^(1/3)`. [v-abs for the
  paper; diagram details u]
- Roundness (Wadell, Krumbein chart) is a separate axis from shape: mean corner radius over
  inscribed radius, 0.1 angular to 0.9 well rounded. [u]

### 2.2 What Domokos and colleagues add

- **Two-phase abrasion** (Domokos, Jerolmack, Sipos, Torok, PLoS ONE 2014): a fragment first
  loses its edges and corners with almost no change of axis lengths; only once convex and
  smooth do the axes shrink. Curvature-driven model (Bloore/Firey type: surface speed grows
  with Gaussian curvature). [v-abs] Rendering reading: **roundness and axis ratios are
  independent knobs**, and a forest-floor stone that never travelled far is phase 1: fragment
  axes, rounded edges.
- **Plato's cube** (Domokos, Jerolmack, Kun, Torok, PNAS 2020): averaged over many natural 3D
  fragments, the shape statistics are those of a cube (mean 6 faces, 8 vertices). In 2D, crack
  mosaics fall between "Platonic" quadrangles and "Voronoi" hexagons; repeated binary breakup
  drives towards the cube. [v-abs] Rendering reading: angular rock and broken crust plates
  should be **cuboid on average** (roughly 4 to 7 faces visible, many near-right-angle
  corners), not icosahedral or 7-to-9-sided.
- **Equilibria** (Gomboc; Domokos and Varkonyi 2006; "Pebbles, graphs and equilibria",
  arXiv 2303.05285): a body's static equilibria count classifies it; natural pebbles have few
  stable rest positions. [v-abs for the 2023 paper; u for 2006] Rendering reading: a stone at
  rest lies with its c axis close to vertical, resting on its largest flat face; random tilt
  should be small and sinking should follow the resting face.

### 2.3 Procedural shapes that are not primitives

| technique | math | cost | fit for us |
|---|---|---|---|
| superellipsoid | inside-outside `F = ((|x/a|^(2/e2) + |y/b|^(2/e2))^(e2/e1) + |z/c|^(2/e1))`; surface where F = 1. e = 1 ellipsoid, 0.3 rounded box, 0.1 box | CPU, once | best single knob for Domokos phase 1: e is roundness, a b c are Zingg axes |
| displaced icosphere + ridged noise | `r(dir) = 1 + A * (1 - |n(dir)|)^2` summed over 2 to 3 octaves | CPU, once | gives knobbly limestone; alone it reads as a potato |
| convex fracture fragment | clip a sphere or box by k random half-spaces; Voronoi cell of a jittered point set gives a whole set of fitting fragments | CPU, once | angular scree, desert pavement; choose plane normals near three orthogonal axes for Plato |
| SDF erosion | `d_eroded = d - r` after `d = max(planes)`; or smooth-max of planes with radius r | GPU raymarch or CPU marching cubes | ideal maths, too dear per frame; fine as a build-time mesher |
| curvature flow on a mesh | move vertex inward by `alpha * K_v`, K_v = angle deficit `2 pi - sum(theta)` over vertex area | CPU, a few ms | exact phase-1 abrasion on any fragment |

Scree and mound slopes: angle of repose about 30 to 34 degrees for dry sand, 34 to 40 degrees
for angular gravel. [u] A pushed-up collar steeper than that reads wrong.

## 3. Sand

### 3.1 Grains as an appearance

Quartz sand is a pile of small, mostly transparent, faceted or frosted grains. Close up:

- most grains diffuse and pale (frosted surfaces, multiple scattering);
- a small share of facets tilted exactly between sun and eye throw a hard specular point;
  those are the sparkle, and they move as the camera or the light moves;
- dark heavy minerals (magnetite, hornblende) are a few percent, as specks; mica flakes add
  rarer, brighter mirror glints. [u, general sedimentology]

### 3.2 Real-time glints in the literature

| paper | idea | cost note |
|---|---|---|
| Zirr and Kaplanyan, I3D 2016 [v] | biscale NDF: each texel at each LOD has N virtual microfacets; the count reflecting towards the eye is drawn as a binomial with p = NDF(h) | multilevel grid lookups, several hash and erf per pixel; not energy-normalised |
| Chermain, Sauvage, Dischler, Dachsbacher, CGF 39(7) PG 2020 [v] | physically based glint BRDF from a dictionary of 1D marginal NDFs, two picked and multiplied per cell, converges to Cook-Torrance as count grows | needs a <1 MiB dictionary texture, several LOD taps; code at github.com/ASTex-ICube/real_time_glint |
| Deliot and Belcour, CGF 42(8) 2023 [v] | correct counting statistics for arbitrary footprints, anisotropic grid in texture space, new binomial approximation, simplex grid for random numbers | reported 1.5x to 5x faster than the prior state of the art |
| Kneiphof and Klein, arXiv 2408.13611 [v-abs] | extends the binomial approach to area lights | relevant because our key is a sized area light (keySize) |

The common core, in plain notation: per cell of a world-space grid, with N facets in the cell
and probability `p = D(h) * dOmega` that a facet's normal falls in the cone of half-vectors
reaching the eye from the light (dOmega set by the light's angular size and the pixel), the
number of glinting facets is `k ~ Binomial(N, p)`. Expected radiance stays the smooth
microfacet lobe; variance is the sparkle. When `N * p >> 1` it is just the lobe.

For us (section 1): near focus one grain spans several pixels, so N per pixel is below 1 and
the simplest correct model is **one facet normal per grain** (a hashed tilt per Voronoi cell),
evaluated once, with intensity faded towards the averaged lobe as the footprint grows past a
grain. Full binomial counting only buys correctness where the DOF already blurs.

## 4. Sand ripples

| ripple type | wavelength | ripple index RI = lambda / H | profile | notes |
|---|---|---|---|---|
| wind (impact) ripple, fine to medium sand | about 5 to 15 cm (scales with grain size and wind) | about 15 to 20, typical 18 [v-abs, conflicting conventions in sources; RI here is lambda/H] | asymmetric: stoss 8 to 16 degrees, lee short straight part near crest 26 to 34 degrees then concave [v-abs] | coarsest grains collect on crests, finer in troughs; crests straight to sinuous, Y-junction defects |
| granule (mega) ripple | 0.2 to several m | about 15 | flatter, coarse armour on crest | far beyond our frame |
| current ripple (water, unidirectional) | about 10 to 20 cm, roughly 1000 D (Yalin) [u] | about 5 to 10 | strongly asymmetric, lee near angle of repose | linguoid or sinuous crests in plan |
| wave (oscillation) ripple | set by orbital diameter, about 0.65 d0 [u] | about 4 to 8 | symmetric, sharp crests, round troughs | parallel, bifurcating crests |

Bagnold, *The Physics of Blown Sand and Desert Dunes* (1941) is the classic source on wind
ripples. [u] Typical aeolian ripple amplitude "a few millimetres to a few centimetres" and
the slope values above come from the aeolian ripple literature (Nield et al., JGR; Andreotti
et al., arXiv 0807.4284). [v-abs]

At our scale a wind ripple (lambda about 8 units) is **wider than a whole creature**: one or two
crest lines cross the frame. That is exactly what the desert references show: a smooth,
gently sloping sand surface with fine grain texture, no ripple of grain size.

Asymmetric profile (cheap, analytic derivative): with s = phase along the wind and a the
stoss share (0.7 to 0.8 for wind),

```
t = fract(s)
h(t) = H * smoothstep(0, 1, t / a)            for t < a      (long gentle stoss)
h(t) = H * smoothstep(0, 1, (1 - t) / (1 - a)) for t >= a     (short steep lee)
dh/ds = H * 6u(1-u) / a   or   -H * 6u(1-u) / (1 - a)         (u the smoothstep argument)
```

With RI 18 and a = 0.75 the mean stoss slope is about 4 degrees and the mean lee about 13; the
smoothstep peak slope is 1.5x the mean, close to the measured local maxima. Sinuous crests:
add a slow noise warp to s (amplitude 0.3 to 0.6 wavelengths over 3 to 5 wavelengths).

## 5. Moss at macro range

### 5.1 Structure (bryology) [u, standard bryology texts]

- The visible plant is the gametophyte: a stem a fraction of a millimetre thick with
  spirally arranged leaves, mostly **one cell layer thick** (plus a midrib, the costa), lance
  or ovate, about 0.5 to 3 mm long. Light passes through them: backlit moss glows at its tips.
- **Acrocarps**: upright, mostly unbranched shoots, packed into **cushions or turfs**;
  sporophytes at the shoot tips (Bryum, Ceratodon, Dicranum). Shoots 0.5 to 3 cm in most
  cushion species.
- **Pleurocarps**: creeping, branched, feathery fronds forming **carpets or wefts**;
  sporophytes from the sides (Hypnum, Thuidium, Brachythecium).
- A patch is usually **one species**: cushions of one kind side by side, not every shoot a
  different growth form.
- Sporophyte: a seta (stalk) typically 1 to 4 cm, red-brown to yellow, with a capsule 1 to 5 mm
  long, often nodding, with a calyptra cap when young. Seta length is often 3 to 10 times the
  shoot height.
- Dry moss curls its leaves and turns duller, browner; wet moss spreads them and darkens,
  glistens. Density in tight cushions is high, hundreds of shoots per cm2 [u, not verified].

### 5.2 Rendering methods

| method | how | strength | failure |
|---|---|---|---|
| instanced shoots (ours) | one mesh per shoot, thousands of instances | real silhouettes, parallax, transmission | triangle and vertex cost; no self-shadowing unless shadows cast |
| shell texturing | Lengyel, Praun, Finkelstein, Hoppe, "Real-time fur over arbitrary surfaces", I3D 2001 [v, hhoppe.com/fur.pdf]; popular write-up by Acerola, "How Do Games Render Fur?" (YouTube 9dr-tRQzij4, title fetched [v], date u) | 16 to 64 offset copies of the surface, each discards outside a hashed strand cross-section; cheap fill of a carpet | **gaps between shells at grazing view**; our camera is at about 11 degrees elevation, the worst case; heavy overdraw on tile GPUs; alpha discard breaks early-Z |
| fins | extruded quads along silhouette edges | fixes shell gaps at silhouettes | more passes |
| parallax/relief on the bed | ray-march a height field in the bed's pixel shader | no geometry | flat silhouettes, cost per pixel |

For a camera at beetle height, shells are the wrong primitive for the sharp patch. They can
carry the mid-ground bed where the CoC is large, but only if the shell count stays below about
8 and the gaps sit inside blur.

## 6. Soil crumbs and leaf litter

- Soil structure (USDA Soil Survey Manual): granular and crumb aggregates by size, very fine
  under 1 mm, fine 1 to 2, medium 2 to 5, coarse 5 to 10 mm. [u] At m = 0.5 a 2 mm crumb is 45
  px: geometry, not texture.
- Aggregate sizes follow a heavy-tailed (Rosin-Rammler or power-law) distribution: many small,
  few large. Sample size as `D = Dmin * (Dmax / Dmin)^(u^k)` with k about 2 to 3. [u]
- Litter: broadleaf fragments 5 to 50 mm, curled, skeletonised (holes along veins), darker and
  glossier when wet, with fungal spots. Twigs 0.5 to 3 mm thick.

## 7. Wetness

Lagarde, "Water drop 3b: Physically based wet surfaces", 2013-04-14 [v, fetched]:

```
factor  = lerp(1, 0.2, (1 - metalness) * porosity)
diffuse *= lerp(1, factor, wet)                         // porous: down to 20 % albedo
gloss   = lerp(1, gloss, lerp(1, factor, 0.5 * wet))     // smoother, halved boost
porosity (no map) = saturate((roughness - 0.5) / 0.4)
specular F0 unchanged (0.04 to 0.02 not worth it)
thin water: blend normal towards flat geometric normal with water height; puddle: flat, water props
```

Region types (after Nakamae et al.): wet, drenched (normal slightly smoothed, specular boost),
puddle (flat). Physical background: Jensen, Legakis, Dorsey, "Rendering of wet materials",
EGWR 1999 [v]; Lekner and Dorf, "Why some things are darker when wet", Applied Optics 1988 [u].

## 8. Micro-occlusion and contact shadows

- Grain-scale occlusion: in sand and soil, the cavity between grains is the darkest value in
  the picture; a Voronoi F2 - F1 edge term (already cheap) multiplied into albedo and AO gives
  it. Macro photographs show a dark line under every grain and pebble edge.
- Contact shadow under resting objects: an exponential falloff with distance from the contact
  line, width about the object's radius, plus a hard, narrow core where the object meets the
  floor. Under a low sun this is directional: longer on the side away from the key.
- Screen-space contact shadows (march a short ray towards the light through the depth buffer)
  need a depth readback in the shader. On the WebGL2 fallback there is no depth readback
  (AGENTS.md), so they are WebGPU-only; any proposal must keep a baked fallback.

## 9. How macro photography frames the ground

From the owner's chosen references (refs/midjourney/scelti/, main checkout; looked at the night
desert flower `Extreme_close-up_of_a_glowing_alien_flower...aeefd8a2..._0`, the blue sand
flower `Visualize_an_extreme_close-up...2621226a..._0`, and others in the set):

- The ground is either **almost absent** (night flower: a dark, out-of-focus floor broken into
  coloured discs) or **one smooth slope of very fine grain** (blue sand flower: the sand reads as
  a uniform granular texture, a mound under the stem, bright rim where the low light skims it,
  nothing in focus except a narrow strip at the stem's foot).
- No reference shows a busy, evenly detailed floor. Detail density in focus is low, the
  grain is fine, and the picture's richness comes from bokeh discs and a soft foreground bank.
- Foreground: an out-of-focus band of the same material, darker, across the bottom edge.
- Sparkle bokeh: points of light on the floor become discs the size of the CoC, with the
  aperture's shape; they are sparse (a handful per frame), not a glitter carpet.

---

## 10. How it maps to our code

### Ground bed (src/render/ground.ts)

- Seven surfaces in `LOOKS` (ground.ts:44-52). Geometry relief from CPU value-noise fbm on a
  221 x 221 grid warped towards the middle (ground.ts:111-125). Fine relief is one height
  function read at three points for a world-space normal (ground.ts:140-182), deliberately not
  screen derivatives (ground.ts:19-21). Good choice, keep it.
- Sand fine relief (ground.ts:164-165): `1 - worley` plus `sin(0.9 x + 0.4 z) * 0.4`. The sine
  has a period of about 6.4 units (64 mm), a plausible ripple wavelength, but it is
  **symmetric** and, through `depth = detail / e`, tilts the normal by about 0.005 rad: the
  ripples are invisible. There are no wind ripples on any surface.
- Crust (desert, ground.ts:166-174, 202-228): silt, coarse grains, Voronoi plates in a
  crust mask, quartz and dark specks as **albedo** (ground.ts:212-216), "gravel" patches whose
  cells are 0.55 mm (ground.ts:218), which is coarse sand, not gravel.
- Specular is turned down to 0.15 on moss, crust and sand (ground.ts:130) to kill a grey
  grazing band. Right for moss; for sand and crust it also **removes any chance of sparkle**:
  quartz exists only as pale albedo specks, which never open into discs.
- Contact darkening under the animal: Gaussian of `contact.radius` (ground.ts:197-200), also
  used as `aoNode` (ground.ts:231). Isotropic, no core, no direction.
- The bed has **no wetness** at all, while shoots and stones darken and gloss with
  `soil.wet` (soil.ts:70, 108-110, 140-145). Wet stones sit on a dry bed.
- Cost: `mx_worley_noise_float` in three r0.187 always runs the **3D** Worley loop, 27 cells
  (node_modules/three/src/nodes/materialx/MaterialXNodes.js:94 maps it to `_3d` whatever the
  input), and our calls pass `vec3(q, salt)` anyway. Crust bed per pixel: 4 such calls (3 in
  `fine` plus one in colour) = 108 cells, plus 6 two-dimensional Worley vec2 calls (54 cells),
  plus about 11 octaves of 3D Perlin. Moss bed: 3 x (27-cell Worley + 5 octaves) + 3 octaves.
  This covers the lower half of every land frame.

### Ground cover materials (src/render/soil.ts)

- One shared set, two looks by uniforms (soil.ts:42-63). Shoots: dark foot, paler tips, wetness
  darkens 30 % and smooths roughness 0.75 to 0.35 (soil.ts:93-121). Lagarde would allow up to
  80 % darkening on porous matter; moss is very porous, so 30 % is timid but fine for a mostly
  dry look.
- Stones (soil.ts:123-152): three mineral tones, specks, mottle, veins, lichen on top faces,
  dark buried foot, wet clearcoat 0.6. **Colour only: no normalNode.** Codex's "stones too smooth,
  no surface relief" is literally this.
- Crumbs (soil.ts:186-200): Worley at frequency 220 in geometry space as colour on a smooth
  collar mesh. Silhouette stays smooth.
- Contact shade discs (soil.ts:206-215): transparent multiply-like discs, depthWrite off.

### Carpet (src/flora/carpet.ts)

- Shoot geometries: acrocarp shoot (carpet.ts:54-90) and pleurocarp frond (carpet.ts:96-130),
  assigned **round-robin `i % 3`** (carpet.ts:208-214): every cushion mixes both growth forms
  shoot by shoot, which no real patch does.
- Moss stones (carpet.ts:133-144): icosphere detail 2 dented by three sines, scaled
  x(0.9..1.3), y 0.62, z 1. Every moss stone is a Zingg **disc**, from only three geometries,
  scaled uniformly (carpet.ts:281, no `shape` on moss stones). Rounded but blobby, neither
  fragment nor river pebble.
- Desert rock (carpet.ts:491-512): icosahedron detail 1 projected onto 7 planes. The clip moves
  vertices but triangle edges do not follow the cut lines, so faces are jagged; seven random
  normals give no cuboid tendency.
- **Bug: `desert = (o.stoneSize ?? 1) > 1` (carpet.ts:221)**. Moss passes `stoneSize: scale *
  0.5` (moss.ts:64), which exceeds 1 for any subject of reach over 2 units, and the fringe
  passes 3 for moss and 3.5 for desert (fringe.ts:54). So the forest fringe, and the moss of
  every animal larger than 20 mm, get desert rock geometry, 3x stones, nine fragments round each
  large stone, 3x grit and a quarter of the litter (carpet.ts:222-275, 298). Size and look are
  coupled through one number.
- Contact shades only under the first `big` stones (carpet.ts:284-295); grit gets none, which is
  fine at its size.
- Setae (carpet.ts:322-338): 2.2 to 3.8 shoot heights tall, capsule 0.12 shoot heights. Real
  setae are longer relative to the shoot and capsules larger (section 5.1). Not a priority.
- All carpet parts `castShadow = false` (carpet.ts:403): no moss self-shadowing under the low
  backlight of rig B (land.ts:67-69, key from behind at about 20 degrees).

### Moss round animals (src/render/moss.ts) and stage (src/render/landStage.ts)

- `growMoss` sizes shoots at `reach * 0.11` (moss.ts:60): 2.4 mm for reach 2.2, the low end
  for acrocarps but plausible (Bryum-like). Up to 7000 shoots (moss.ts:63), plus dew drops as
  icospheres with clearcoat and a warm emissive core (moss.ts:35-50, 77-103). The dew is the
  one existing source of sparkle bokeh on the moss, and it works.
- `setMossShare` (landStage.ts:147-151) thins instances by tier: share = density x 0.85
  (main.ts:60).

### Fringe (src/render/fringe.ts)

- A carpet unrolled into a strip, three copies sharing instance buffers, placed each frame
  halfway to the subject on the frame's bottom edge (fringe.ts:43-121). Good design, matches
  section 9. Inherits the `desert` bug above for its moss version.

### Backdrop (src/render/land.ts)

- `plateSoft` (land.ts:149-158) and `lensDiscs` gated by local peaks (land.ts:174-215) already
  imitate far bokeh. Ground sparkle would add the near-field discs the references show.

---

## 11. Cost on integrated GPUs and phones

| item | current or proposed cost | note |
|---|---|---|
| bed fine relief, procedural | 81 Worley cells + 15 octaves (moss) or 162 cells + 11 octaves (crust) per pixel | dominant per-pixel cost of land scenes; half the frame |
| bed fine relief, baked | 1 to 3 texture taps per pixel | RGBA16F 1024^2 = 8 MiB; bake once per enterLand |
| instanced shoots | about 100 triangles x 7000 + fringe 3000 x 3 copies | vertex bound on phones; already tiered by share |
| per-grain glint | 1 Worley vec2 (9 cells) + a hash + a pow, only where CoC small | branch on CoC is coherent (horizontal band) |
| asymmetric ripples | one fract, two smoothsteps, analytic slope | negligible |
| superellipsoid or fragment stones | CPU at build, under 5 ms for 8 variants of 600 triangles | zero per frame |
| stone normal relief | 3 noise taps in object space per stone pixel | stones are a few % of the frame |
| shell moss | 8 to 32 full-surface passes with discard | avoid on tile GPUs; overdraw and early-Z loss |
| screen-space contact shadow | 8 to 16 depth taps per pixel | WebGPU only; no depth readback on WebGL2 |

Phone and integrated rule of thumb: a fullscreen pass costs about 1 ms per 20 to 40 ALU-heavy
noise octaves at 1080p on a mid phone [u, order of magnitude]. The procedural bed is therefore
plausibly 2 to 5 ms alone on a phone; baking it is the largest single win available on land.

---

## 12. Apply next (ranked)

These belong to the ground-polish session (ground.ts, soil.ts, moss.ts, land.ts, carpet.ts
through the Flora session where noted). Each needs `npm run bench` before and after, both
backends.

### 1. Decouple stone look from stone size (bug fix, carpet.ts, ask Flora)

`desert` must not be inferred from `stoneSize`. Add `rock?: 'pebble' | 'shard'` to
`CarpetOptions` (carpet.ts:33-51) and replace carpet.ts:221 with
`const desert = o.rock === 'shard';`. Callers: moss.ts:64 passes nothing (pebble); fringe.ts:52-55
passes `rock: desert ? 'shard' : 'pebble'`; the desert garden passes `'shard'`. Expected visible
change: forest fringe and large-animal moss lose angular rock chips, 3x grit and the litter
cut. Cost: none, likely a small saving.

### 2. Bake the bed's fine height to a texture; switch the rest to 2D Worley (ground.ts)

- At `buildGround`, render `fine(p)` once into a tiling RGBA16F target over a period
  `T = 12` units (120 mm, bigger than the sharp region; repetition falls in blur and haze):
  R = height, G and B = analytic or finite-difference slope, A = crest/cavity term. Make it
  tile by blending four offset reads during the bake:
  `h = mix(mix(f(p), f(p - Tx), wx), mix(f(p - Tz), f(p - Tx - Tz), wx), wz)` with `wx = x / T`,
  `wz = z / T` (contrast loss in the middle of the tile is small for Worley-dominated heights). Use `rtt` as the pipeline already does; works on WebGL2.
- In the material: `const s = bakedMap.sample(p.div(T))` with mipmaps on; normal from `s.gb`;
  mips give free anti-aliasing far away, which the procedural noise does not have (shimmer under
  the DOF gather becomes flicker in discs).
- Wherever a Worley call must stay per pixel, use `mx_worley_noise_vec2(q).x` with a vec2 input
  (2D, 9 cells) instead of `mx_worley_noise_float(vec3(q, salt))` (27 cells); offset q by a
  constant per salt. Pattern changes slightly: show the owner a before/after.
- Expected: bed shading from about 100+ noise evaluations to 1 to 3 taps per pixel; the WebGL2
  high tier (the 30 fps case in the round-1 note) gets head room for the next items.

### 3. Grain glints that open into discs (ground.ts sand and crust; soil.ts stones)

One facet per grain, faded to the lobe where grains are smaller than a pixel:

```ts
// p: world xz; grain: L.grain (0.035 sand, 0.03 crust); key direction and colour from stage.
const cell = (mx_worley_noise_vec2 as N)(p.mul(1 / grain));           // F1, F2
// Per-grain random numbers from the F1/F2 pair (the trick ground.ts:214 already uses for specks);
// constant inside a grain away from its edges, which the `inside` mask below keeps.
const r1 = fract(cell.y.sub(cell.x).mul(53.1));
const r2 = fract(cell.y.sub(cell.x).mul(91.7).add(cell.x.mul(13.3)));
// Facet normal: up, tilted by up to ~35 degrees in a random direction.
const tiltAng = r1.mul(0.6), az = r2.mul(6.2832);
const facet = normalize(vec3(sin(tiltAng).mul(cos(az)), cos(tiltAng), sin(tiltAng).mul(sin(az))));
const H = normalize(keyDirWorld.add(viewDirWorld));
// Light cone: key angular radius (keySize / keyDistance) sets the exponent.
const hit = smoothstep(cosCone, 1, dot(facet, H));
const isGlinter = step(0.93, r1.mul(13.7).fract());                    // ~7 % of grains are glassy facets
const inside = smoothstep(0.15, 0.05, cell.x);                         // centre of the grain only
const footprint = viewDistance.mul(pixelAngle);                       // world size of one pixel
const resolved = clamp(float(grain).div(footprint.mul(2)), 0, 1);     // fade where grains < 2 px
const glint = hit.mul(isGlinter).mul(inside).mul(resolved).mul(keyColour).mul(glintGain); // gain 20 to 60
material.emissiveNode = existingEmissive.add(glint.mul(shadowTerm));
```

Notes: use the existing key light direction uniforms; multiply by the key's shadow so glints
do not appear in shade; `pixelAngle = 2 tan(fov/2) / screenHeight` as a uniform from the lens,
no screen derivatives (keeps the ground.ts rule). Drop `specularIntensity` back up only for
`crust` and `sand` if the lobe is needed; the glint above carries the sparkle. Keep the glint
HDR and unclamped so the DOF opens it (AGENTS.md). Target: 3 to 15 visible discs per frame in
the desert, per the references; tune `isGlinter` threshold, not the gain, for density. Same
recipe on quartz stones (soil.ts:143 `quartz` mask) in object space. Cost: one 9-cell Worley
plus a few ALU, skippable with a CoC branch.

### 4. Wind ripples on sand and crust, asymmetric, a gentle mound (ground.ts reliefAt and fine)

- Geometry (CPU, `reliefAt` ground.ts:74-94, case `sand` and `crust`): add
  `H * ripple(s)` with `lambda = 8` units, `H = lambda / 18` (about 4.4 mm), `a = 0.75`,
  wind direction from the seed, `s = (x cos th + z sin th) / lambda + 0.4 * fbm(x * 0.05, z * 0.05)`.
  At 221 rows over a disc of about 15 units radius (warped denser in the middle) a 80 mm
  wavelength is well sampled; geometry carries the shading at this scale, so the fine function
  needs no ripple term (remove the invisible `sin` at ground.ts:165).
- Sorting cue in colour: `crestMask = smoothstep(0.6, 0.75, t) * smoothstep(1.0, 0.8, t)`;
  on crests grains 10 % darker and coarser (scale the grain Worley frequency by 0.7 there).
- For the blue-sand reference look: a broad mound under the subject, `0.25 * reach *
  exp(-(r / (1.5 reach))^2)`, slopes under the angle of repose (about 30 degrees).

### 5. Stones as fragments with rounded edges (carpet.ts, ask Flora; soil.ts normal relief)

- Replace `stoneGeometry` (carpet.ts:133-144) with 8 variants of a **superellipsoid**:
  `e1, e2` in 0.35 to 0.8 (rounded cuboid; Domokos phase 1), axes drawn from Zingg classes
  with weights disc 0.35, sphere 0.3, blade 0.2, rod 0.15; c/b and b/a sampled in 0.45 to 0.95.
  Build from an icosphere detail 3 by mapping each unit direction d to the surface point
  `x = d / F(d)^(e1/2)` (radial scaling to F = 1), then add one octave of ridged noise at
  amplitude 0.04.
- Desert shards (carpet.ts:491-512): pick 5 to 7 plane normals as the three axes and their
  opposites jittered by up to 20 degrees (Plato's cube), cut with a proper half-space clip on a
  finer mesh (or a smooth-max SDF sampled on the icosphere directions with small radius 0.04),
  so edges are straight and corners nearly square.
- Orientation: stones rest with c vertical, tilt at most 0.15 rad, sink 0.2 to 0.4 of c.
- Surface relief in `stoneMaterial` (soil.ts:123-152): add `normalNode` from a 3-tap object
  space height (`mottle` and `speck` already computed, reuse them as height), depth about 0.3
  of the current colour contrast. Fixes Codex's "no surface relief".

### 6. One bed, one moss: wetness on the bed, back-lit tips at distance, one growth form per patch

- ground.ts colour: read `wetAt` (export it from soil.ts:70) and apply Lagarde with porosity 0.8
  for soil and moss, 0.3 for crust: `colour *= mix(1, mix(1, 0.2, porosity), wet * 0.6)`,
  roughness `mix(L.roughness, 0.25, wet * 0.5)`. Wet stones then sit in dark damp ground.
- Moss bed at distance reads "dark turf": add a forward-scatter term, cheap and view dependent,
  `emissive += keyColour * keyIntensity * k * pow(saturate(dot(viewDir, -keyDir)), 4) * crestMask`
  with k about 0.05 to 0.1, matching the shoots' transmission under rig B's backlight.
- carpet.ts:208-214: choose the shoot geometry by a slow patch noise (`vnoise(x * 2, z * 2)`),
  not `i % 3`: cushions of acrocarp shoots and separate carpets of fronds.

Skip for now: shell-textured moss (wrong for a camera at 11 degrees), full binomial glints
(Deliot and Belcour) until a scene shows glints far from focus, and screen-space contact
shadows (WebGPU only).

---

## Sources

- Wentworth, C. K. (1922). A scale of grade and class terms for clastic sediments. Journal of
  Geology 30(5): 377-392. https://doi.org/10.1086/622910 ; PDF https://zenodo.org/record/1431467 [v]
- Zingg, T. (1935). Beitrag zur Schotteranalyse. Schweiz. Mineral. Petrogr. Mitt. 15. [v-abs,
  via https://en.wikipedia.org/wiki/Equidimensional_(geology)]
- Sneed, E. D., Folk, R. L. (1958). Pebbles in the lower Colorado River, Texas: a study in
  particle morphogenesis. Journal of Geology 66(2). https://www.journals.uchicago.edu/doi/10.1086/626490 [v-abs]
- Domokos, G., Jerolmack, D. J., Sipos, A. A., Torok, A. (2014). How river rocks round:
  resolving the shape-size paradox. PLoS ONE 9(2): e88657. https://pmc.ncbi.nlm.nih.gov/articles/PMC3922984 ;
  https://arxiv.org/abs/1311.6574 [v-abs]
- Domokos, G., Jerolmack, D. J., Kun, F., Torok, J. (2020). Plato's cube and the natural geometry
  of fragmentation. PNAS 117(31): 18178-18185. https://pmc.ncbi.nlm.nih.gov/articles/PMC7414180 ;
  https://arxiv.org/abs/1912.04628 [v-abs]
- Varkonyi, P. L., Domokos, G. (2006). Mono-monostatic bodies: the answer to Arnold's question.
  Mathematical Intelligencer 28(4). [u]
- Domokos, G. et al. (2023). Pebbles, graphs and equilibria: higher order shape descriptors for
  sedimentary particles. https://arxiv.org/abs/2303.05285 [v-abs, author list not checked]
- Zirr, T., Kaplanyan, A. (2016). Real-time rendering of procedural multiscale materials. I3D
  2016. https://research.nvidia.com/publication/2016-02_real-time-rendering-procedural-multiscale-materials [v]
- Chermain, X., Sauvage, B., Dischler, J.-M., Dachsbacher, C. (2020). Procedural physically based
  BRDF for real-time rendering of glints. CGF 39(7): 243-253. https://doi.org/10.1111/cgf.14141 ;
  code https://github.com/ASTex-ICube/real_time_glint [v]
- Deliot, T., Belcour, L. (2023). Real-time rendering of glinty appearances using distributed
  binomial laws on anisotropic grids. CGF 42(8). https://doi.org/10.1111/cgf.14866 ;
  https://arxiv.org/abs/2306.05051 [v]
- Kneiphof, T., Klein, R. (2024). Real-time rendering of glints in the presence of area lights.
  https://arxiv.org/abs/2408.13611 [v-abs]
- Bagnold, R. A. (1941). The Physics of Blown Sand and Desert Dunes. Methuen. [u]
- Andreotti, B. et al. Formation of aeolian ripples and sand sorting. https://arxiv.org/abs/0807.4284 [v-abs]
- Nield, J. M. et al. Aeolian ripple dynamics (JGR, revision). https://eprints.soton.ac.uk/506673/ [v-abs, title not checked]
- Lengyel, J., Praun, E., Finkelstein, A., Hoppe, H. (2001). Real-time fur over arbitrary
  surfaces. I3D 2001. https://www.hhoppe.com/fur.pdf [v]
- Acerola. How Do Games Render Fur? YouTube. https://www.youtube.com/watch?v=9dr-tRQzij4 [v title; date u]
- Lagarde, S. (2013-04-14). Water drop 3b: Physically based wet surfaces.
  https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/ [v]
- Jensen, H. W., Legakis, J., Dorsey, J. (1999). Rendering of wet materials. EGWR 1999.
  https://groups.csail.mit.edu/graphics/pubs/wet_materials_egwr99.pdf [v]
- Lekner, J., Dorf, M. C. (1988). Why some things are darker when wet. Applied Optics 27(7). [u]
- USDA NRCS (2017). Soil Survey Manual, ch. 3 (soil structure size classes). [u]
