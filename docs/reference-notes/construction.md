# Reference study: how a creature is constructed

Study notes on the construction code of the reference project (drschizzo/creatures, no licence).
Written so that we can rewrite every part in our own code without opening the reference again.
Nothing here is source code: algorithms are described in prose and pseudo-formulas. Every number
is the reference's own value.

Files covered (read in full): `src/rng.ts`, `src/geometry.ts`, `src/primitives.ts`,
`src/creature/index.ts`, `src/creature/builder.ts`, `src/creature/fit.ts`,
`src/creature/spine.ts`, `src/creature/shingles.ts`, `src/creature/mix/catalog.ts`,
`mix/forms.ts`, `mix/coats.ts`, `mix/frills.ts`, `mix/scales.ts`. For context also read:
`creature/kinds.ts` (the per-kind tables), `archetypes/hybride.ts` (the code that glues forms,
coats, frills and scales together) and `archetypes/lobes.ts` (growLobes, openness). Not read:
the twelve hand-made archetypes, `physics.ts`, `bake.ts`, `waves.ts`, `flesh.ts`, `gaits.ts`.
Where these notes guess at what those files do, the guess is marked "(inferred)".

Conventions used below:
- `smoothstep(x, a, b)` is the cubic Hermite step (three's `MathUtils.smoothstep`).
- `lerp(a, b, t)`, `clamp(x, lo, hi)` as usual. Colour lerps clamp t to [0, 1].
- `range(a, b)` is a uniform draw from the current random stream, `int(a, b)` an inclusive integer,
  `pick([...])` a uniform choice (repeating an entry weights it), `chance(p)` a Bernoulli draw.
- "width" and "length" of an element are the instance scales of its unit geometry (see Builder.add).

---

## 1. End to end: from a seed to a drawn creature

`generateCreature(params)` in `creature/index.ts`, in order:

1. **Resolve the archetype and palette** (`resolveArchetype`).
   - Stream `A = rng(seed XOR 0x5bd1e995)`.
   - If the archetype is `auto`, pick one among the twelve hand-made archetypes (not `hybride`).
     Then, if `variety > 0` and the first draw of `rng(seed XOR 0x3c6ef372)` is below 0.25, the
     archetype becomes `hybride` instead (a quarter of seeds). The first pick still happens, so
     old links keep their creature.
   - Palette: if `auto` (or unknown), `A.pick(preferred)` where `preferred` is the archetype's
     list (weighted by repetition, e.g. anemone: cobalt, cobalt, lavande). For a hybrid the list
     is the concatenation of the lists of the specimens its body and elements come from.
   - "Stray": if palette is `auto` and `variety > 0`, stream `rng(seed XOR 0x1b873593)`; if its
     first draw is below `0.35 * variety`, pick any palette at all from that stream.
2. **Per-seed sliders** (`seedParams`). If `variety = v > 0`, stream `rng(seed XOR 0x68e31da4)`;
   `k(min, max) = lerp(1, range(min, max), v)`, drawn in this order:
   - density *= k(0.8, 1.12), clamped [0.5, 1.8];
   - elementSize *= k(0.72, 1.18), clamped [0.5, 1.8];
   - lumpiness *= k(0.45, 1.35), clamped [0, 2.5].
3. **Build**: `new Builder(p, palette, rng(seed))`, then the archetype's builder function fills
   `b.body` (list of geometries), `b.batches` (one batch of instances per element kind),
   `b.spine`, `b.anchor`, `b.bell`, `b.statics`, `b.coatDepth`, `b.fit`, `b.ribbon`.
4. **Body mesh**: merge all body parts into one geometry (one draw call).
   - Contraction skeleton: the declared spine branches, or `fallbackSpine` (section 8).
   - `aPulse` (vec4 per vertex) = `pulseField(...)` (section 8).
   - `aRad` (float per vertex) = `curvatureRadius(bodyGeo)`: for every triangle edge (a, b),
     curvature sample `|n_a - n_b| / |p_a - p_b|` (skipped if the edge is shorter than 1e-7),
     accumulated on both ends and averaged by count; then two smoothing passes, each
     `k_i' = (k_i + sum of k over edge neighbours) / (1 + edge count)` (edges are counted per
     triangle, so interior edges twice); finally `radius = 1 / max(k, 1e-3)`. The flesh shader
     reads the body locally as a sphere of that radius (replaced screen-space derivatives,
     which were constant per triangle and showed facets).
5. **Fit**: `pruneFlexible(batches)` unless the understory already did it, then
   `fitRigid(batches)` which returns static spheres; plus `b.statics` (section 6).
6. **Bake** (precomputed lighting, `bake.ts`, not read): every instance becomes a bake item, a
   capsule `a + s*d`, radii r0 to r1, base and tip colours:
   - flexible kinds: root at the matrix translation, `d = matrix column y * shape.height`,
     `r0 = width * shaft`, `r1 = width * head`;
   - scales: a ball over the middle of the scale (root + 0.5 * column x), `d` = column y * 0.01,
     radius `0.32 * width`;
   - rigid kinds: a near-zero-length capsule at `root + column y * centre`, radius
     `radius * width`, length `0.02 * r`.
   The understory's items (kind `grain`) are left out of the coat bake (too many, too low to
   shade anything). The body gets `aCoat` (sky hidden by the coat) from `bakeSurface`. Each
   grain then takes the `aCoat` of the nearest body vertex (hash of body vertices with cell
   `max(4 * grain radius, 0.02)`, rings 1 to 3): visibility `v = 1 - hidden` at the root and
   `min(1, 1.1 v)` at the tip; bounce colour `0.5 * (1 - v) * base` at both ends.
7. **Instanced meshes**, one `InstancedMesh` per kind (section 4 for the attributes), plus an
   optional lighter LOD geometry per kind.
8. **Framing**: bounding box of the group; `maxDim = max side`, times
   `ribbonSpan(angle) + 0.08` for a ribbon creature (built flat, far longer than it will be).
   Scale `s = 4.4 * b.fit / maxDim` (every creature has the same largest dimension, 4.4 world
   units, `fit` is 0.88 when a trunk sticks out), position `-centre * s`. `reach` = largest
   distance from `b.anchor` to a box corner; the wave uniforms get `reach * 0.8`, size `maxDim`.
9. **Physics**: `CoatPhysics(flexible elements, offset attributes, statics)`, then
   `relax(1.5)` (settle 1.5 s before the first frame).
10. **Understory cull**: each grain is tested as a ball at `t = 0.32` up its axis, radius
    `0.5 * width`, against the settled coat (`physics.overlapBalls(balls, 0.3)`); any grain that
    penetrates is drawn at zero scale (matrix set to scale 0, no buffer rebuild).
11. Returns group, physics, counts (placed, kept, culled per kind), LOD records, body mesh,
    coatDepth * s, anchor, bell, skeleton, reach, size, per-stage timings (build, pulse, body,
    prune, fit, bake, bake body, meshes, physics, relax, understory) and a dispose function.

### 1.1 Randomness (`rng.ts`)

- `createRng(seed)` is mulberry32: state `a += 0x6d2b79f5` (uint32), then the usual
  `imul`/xor-shift mix, output divided by 2^32. One sequential stream.
- `range(a, b) = a + (b - a) * next()`; `int(a, b) = floor(range(a, b + 1))`;
  `pick = items[floor(next() * len)]`; `chance(p) = next() < p`;
  `gauss` = Box-Muller with `u = max(1e-9, next())`, uses two draws.
- `randomSeed()` = `floor(random() * 1e9)`.
- Independent concerns get independent streams by XOR-ing the seed with a constant salt
  (0x5bd1e995 archetype, 0x3c6ef372 hybrid, 0x1b873593 palette stray, 0x68e31da4 sliders,
  0x2f6b9d31 traits, 0x6a09e667 hybrid parents). Inside a build, everything else shares
  `b.rng` sequentially: the order of draws is part of the creature. Several draws are
  conditional (e.g. `pattern === 'flecks' && chance(0.14)`), so any code change upstream
  reshuffles everything downstream. This is exactly what our constraint 7 forbids.

### 1.2 Traits (`Builder.trait*`)

A second stream `traits = rng(seed XOR 0x2f6b9d31)` for build proportions that the "variety"
slider may vary, always drawn whatever the variety so the main stream is never shifted:
- `trait(neutral, min, max) = lerp(neutral, min + (max - min) * r, clamp(variety, 0, 1))`.
- `traitInt(neutral, min, max) = round(trait(neutral, min - 0.49, max + 0.49))` (each integer
  gets an equal share).
- `traitPick(neutral, options)`: draw r; if `r < variety` pick with a second draw, else burn a
  second draw and return neutral (always two draws).
- `traitChance(p) = draw < p * variety`.

---

## 2. The Builder API (`creature/builder.ts`)

State: `rng`, `traits`, `noise` (SimplexNoise seeded with `rng`, so it consumes from the main
stream at construction), palette `pal`, params `p`, `body[]`, `batches: Map<Kind, Batch>`,
`anchor`, `coatDepth = 0.3`, `fit = 1`, `still` (new flexible elements are not simulated),
`ribbon`, `spine[]`, `spineSource`, `bell`, `composition`, `statics[]`, `pruned`.

A `Batch` per kind holds parallel arrays: `elements` (flexible records for the physics),
`rigid` (index, root, axis, width, height), `matrices` (Matrix4 per instance), `base`, `tip`,
`deep` (rgb triples), `thin`, `bend` (floats).

### 2.1 Noise helpers

- `n3(p, f, o) = simplex3(p.x * f + o, p.y * f + 1.7 o, p.z * f - 0.6 o)`.
- `fbm(p, f, o) = 0.6 n3(p, f, o) + 0.28 n3(p, 2.1 f, o + 7) + 0.12 n3(p, 4.3 f, o + 13)`,
  roughly in [-1, 1]. The offset `o` is used everywhere as a cheap "salt" so different fields
  over the same body are uncorrelated (o = 2, 3, 4, 7, 9, 11, 13, 21, 31, 41 + 5k...).
- `lumps(freq, amp)` returns `q -> amp * lumpiness * fbm(q, freq, 3)`: a radial bump factor.
- `vary(c, amount = 0.05)`: in HSL, `h += gauss * 0.15 amount`, `s += gauss * amount`,
  `l += gauss * 0.6 amount` (s, l clamped): natural per-element pigment jitter.

### 2.2 Directions

- `anyPerpendicular(d)`: a gaussian random vector, minus its component along d, normalised
  (fallback (1,0,0) projected if degenerate).
- `jitterDir(d, amount)`: `normalize(d + anyPerpendicular(d) * tan(rng() * amount))`: a tilt of
  up to `amount` radians in a random direction (uniform in angle, not in solid angle).

### 2.3 `add(kind, pos, dir, xHint, width, length, base, tip, thin = 0.8, bend = 0, motion?, deep?)`

The single way an element is created. Instance frame:
- `y = normalize(dir)` (the element's axis, root to tip);
- `x = xHint` minus its component along y, normalised (or anyPerpendicular if degenerate);
- `z = x cross y`.
- Matrix = basis `(x * width, y * length, z * width)`, translation `pos`. So the unit geometry
  (1 tall along +Y, radius 0.5) is stretched to `length` and `width`. Uniform kinds pass
  `width = length = size` (`addUniform`).
- `deep` (colour inside cavities) defaults to `base * 0.35`.
- If the kind is flexible (`DYNAMIC[kind]` exists, see 2.5), a physics record is pushed:
  `len = length * shape.height`; `rest = y * len + x * bend * len` (the bent rest vector:
  `bend` leans the tip sideways along x); `normal = y`;
  `shaft = width * shape.shaft + 0.25 * |bend| * len`, `head = width * shape.head + 0.25 * |bend| * len`
  (a curved element bulges off its straight axis by about a quarter of its curl);
  headStart/headEnd from the shape; optional swing, phase, current; `still` flag.
- Otherwise a rigid record `{index, root: pos, axis: y, width, height: length}`.
- `bend` is also stored per instance (the shader curves the element).

### 2.4 Other builder methods

- `addSpine(points, amp = 1)`: pushes a contraction branch (copies points); the first branch's
  first point becomes `spineSource` unless already set.
- `pushBody(geo)`: pads the geometry with zero `aFrill`, `aFrill2`, `aFrill3`, `aFrill4`
  (vec4 each) and zero `aOcc` (float) if missing, so all body parts can be merged into one
  geometry with one shader. (Cost: 17 extra floats per body vertex.)
- `tubeAlong(b, pts, radius(t), colour, lump)`: declares the points as a spine branch and pushes
  a `buildTube` with radial 48, colour `colour * 0.45` (the body is mostly hidden under the
  coat, what shows reads as shadow), `aThin = 0.03`, both caps, bump `lumps(1.1, lump)`.
- `lerpColor(a, b, t)` = clone of a lerped to b with t clamped [0, 1].

### 2.5 Kinds table (`kinds.ts`, context)

Flexible kinds (`DYNAMIC`): `height` is the geometry height in instance-scale units; capsule
radii `shaft`, `head` in widths; the head swells over `[headStart, headEnd]` of the length.

| kind | height | shaft | head | headStart | headEnd |
|---|---|---|---|---|---|
| straw | 1 | 0.5 | 0.5 | 0 | 1 |
| cup | 1 | 0.2 | 0.5 | 0.58 | 1 |
| trumpet | 1 | 0.14 | 0.4 | 0.62 | 0.98 |
| clubLong (h 6.5) | 6.5 | 0.15 | 0.5 | 1 - 1/h | 1 - 0.5/h |
| clubShort (h 2.6) | 2.6 | 0.15 | 0.5 | 1 - 1/h | 1 - 0.5/h |
| bristle | 1 | 0.5 | 0.45 | 0 | 1 |
| paddle | 2.2 | 0.1 | 0.5 | 0.5 | 0.75 |
| fingerS/finger/fingerL (h 2.3/3.3/4.6) | h | 0.29 | 0.5 | 0 | 0.9 (1 - 0.5/h) |
| spine | 1 | 0.5 | 0.27 | 0 | 1 |
| rod | 1 | 0.38 | 0.5 | 0.35 | 0.95 |
| hair (h 11) | 11 | 0.18 | 0.5 | 1 - 1/11 | 1 - 0.5/11 |

Rigid kinds (`RIGID`), collided as one sphere: centre along the axis in heights, radius in
widths: bead, pearl, grain `{centre 0.32, radius 0.5}`; coin `{0, 0.47, dominant}`; drum
`{0.3, 0.5, dominant}`. "Dominant" spheres win over flexible elements in pruning and are never
shrunk by them.

Scales (`scale`, `scaleP`, `scaleK`) are neither: placed clear of everything by construction,
not simulated, not fitted. Their nod about the root has amplitude `SHINGLE_FLAP = 0.1` rad.

Geometry per kind (`PRIMS`, full) and lighter LOD (`PRIMS_LIGHT`):

| kind | full | light |
|---|---|---|
| straw | straw(wall 0.2, depth 0.6, 14 sides, floor 0.22) | 10 sides, rings [6, 4, 3] |
| cup | cup() | cup(0.34, 0.13, 0.3, 12 sides, 0.55, rings [7, 5, 3]) |
| pearl | bead(12, 8) | none |
| trumpet | trumpet() | none |
| clubLong | club(6.5, stalk 0.12) | 10 sides |
| clubShort | club(2.6, 0.16) | 10 sides |
| bead | bead() | bead(10) |
| coin | coin() | none |
| bristle | bristle() | none |
| fingerS/finger/fingerL | finger(h) | finger(h, 14) |
| paddle | paddle() | none |
| spine | spine() | spine(8) |
| rod | rod() | rod(9) |
| hair | club(11, 0.16, 16 sides) | 8 sides |
| drum | drum() | none |
| scale/scaleP/scaleK | shingle(shape) | shingle(shape, 9, 10) |
| grain | bead(12, 8) | bead(10, 6) |

---

## 3. Geometry primitives (`primitives.ts`): the elements

All are unit shapes: 1 tall along +Y, radius 0.5 (1 wide), root at the origin, scaled per
instance by (width, length, width). `Primitive = {geometry, height (in widths, for shapes that
must keep proportions), uniform (must be scaled uniformly)}`.

### 3.1 Lathe profiles and their attributes

`lathe(profile, segments)`: each profile point `{r, y, grad, shade, cav?, lip?}` becomes a
`LatheGeometry` point `(max(r, 1e-4), y)` (never exactly 0, so normals stay defined), UVs are
deleted, and two attributes are added by vertex index `i mod n` (three's lathe orders vertices
segment-major, profile-minor):
- `aGrad` (float): 0 at the root, 1 at the tip. Drives the base to tip colour and the sway.
- `aShade` (vec3): x = painted shade (1 outside, darker down cavities); y = `cav`, depth below
  the cavity rim measured in inner radii (the shader turns it into closed-form occlusion);
  z = `lip`, 1 on the rounded rim (a pale satin edge in the shader).
LatheGeometry duplicates the seam column: vertex count = `(segments + 1) * n`, triangles
`2 * segments * (n - 1)`.

`lip(out, rOut, rIn, y, grad, steps = 5, height = 1)`: inserts `steps - 1` points on a half
circle from the outer wall over the top to the inner wall: centre `c = (rOut + rIn)/2`,
radius `rad = (rOut - rIn)/2`, for k = 1..steps-1 with `a = k pi / steps`:
`r = c + cos(a) rad`, `y = y0 + sin(a) rad * height` (height < 1 flattens the lip), shade 1,
lip 1.

### 3.2 The catalogue

**straw(wall = 0.2, depth = 0.55, segments = 14, floor = 0.08, rings = [6, 7, 5])**: open hollow
tube. `top = 0.97`, `rIn = 0.5 - wall`.
- Wall: i = 0..nWall, `t = i/nWall`, point `(0.5, t top)`, grad t, lip 0.7 on the last. One
  extra point at y = 0.93 top inserted before the last wall point (keeps the pale lip a ring).
- Lip: `lip(0.5, rIn, top, grad 1, nLip, height 0.8)`.
- Bore: i = 0..nBore, `t = i/nBore`, point `(rIn, top - t depth)`, grad 1,
  `shade = lerp(0.85, floor, t^0.6)`, `cav = t depth / rIn`, lip 0.6 on the first.
- Floor centre `(0, top - depth)`, shade `0.6 floor`, cav `depth / rIn`.
- Counts (defaults [6,7,5]): 21 profile points; 14 sides: 315 vertices, 560 triangles. Light
  version ([6,4,3], 10 sides): 16 points, 300 triangles (the wall keeps its rings because they
  carry the gradient).

**cup(root = 0.34, wall = 0.13, depth = 0.3, segments = 14, floor = 0.55, rings = [8, 6, 5], flare = 2.1)**:
a short trumpet-like tube, narrower at the root. Outer radius
`rOut(y) = 0.5 (root + (1 - root) (y / top)^flare)`, top 0.97. Same structure as the straw:
wall points follow rOut (plus the 0.93 top extra point), lip from 0.5 to `0.5 - wall`, bore
`rIn = max(rOut(y) - wall, 0.05)`, shade `lerp(0.9, floor, t^0.8)`, cav `t depth / (0.5 - wall)`,
floor centre shade `0.85 floor`. A light floor (0.55): light reaches the bottom of a short wide
cup. 22 points, 588 triangles; light version 408.

**trumpet(segments = 30, aspect = 2.8)**: a conical stem curving into a ruffled cup, swept along
a bent spine (not a lathe). All in widths, then y divided by `aspect` so the mesh is 1 tall.
- `neck = 0.6`, `wall = 0.14`. Radius `R(t) = 0.17 + 0.1 t/0.6` below the neck, then
  `0.27 + 0.23 ((t - 0.6)/0.4)^1.7` (widest about 0.5).
- Spine: tangent angle from +Y towards -X, `th(t) = -lean + (0.8 + lean) smoothstep(t, 0.45, 0.9)`
  (BEND = 0.8 rad tips the cup up). Integrated in 200 steps of unit total length
  (`x -= sin(th)/200`, `y += cos(th)/200`, th at mid-step). `lean` is found by 30 bisection steps
  in [0, 0.8] so the spine ends back on the Y axis (the straight collision capsule root to tip
  still passes through stem and cup). The stem leaves leaning towards +X (towards the body when
  the element lies along it), then curls to -X so the cup opens away.
- `scale = 0.93 * aspect / yEnd` (rim centre at 0.93 of the length), `at(t)` interpolates the
  spine and gives position and angle.
- Rings: 8 on the neck (t = i/7 * 0.6, grad 0.5 t/0.6); 10 up the cup (t from 0.6 to 1,
  grad 0.5 + 0.05 i, lip 0.6 on the last); 3 over a thick lip (`a = k pi/4`,
  `r = R(1) - wall/2 + cos(a) wall/2`, lifted along the spine by `sin(a) * 0.7 wall`, lip 1);
  8 down the throat (`t = 1 - (i/7) 0.36`, `rIn = max(0.012, R(t) - wall)`,
  shade `lerp(0.9, 0.45, (i/7)^0.6)`, `cav = (i/7 * 0.36 * scale / aspect) / max(rIn, 0.12)`,
  lip 0.5 on the first); a closing ring at `t = 1 - 0.36 - 0.02`, r 0.001, shade 0.4. 30 rings.
- Ruffle: `f = smoothstep(t, 0.63, 1)^1.3` (only the bell ruffles). Around the ring,
  `w = 5 phi + 1.1 sin(2 phi + 1.3)` (five uneven lobes);
  radius `r * (1 + f (0.11 sin w + 0.025 sin(11 phi + 0.6)))` (a finer crimp on top);
  along-spine lift `lift + f (0.07 cos w - 0.03 sin w)` (petunia-like up and down waves).
- Cross-section frame: e1 = (cos th, sin th, 0), e3 = Z, tangent (-sin th, cos th, 0):
  `x = cx + r cos(phi) cos th - along sin th`, `y = cy + r cos(phi) sin th + along cos th`,
  `z = r sin phi`; then `y /= aspect`. Seam welded by modulo (no duplicate column), normals
  computed. 30 rings x 30 sides: 900 vertices, 1740 triangles. Only exact at length/width = 2.8.

**club(height, stalk = 0.13, segments = 12)**: thin stalk ending in a ball. Height in ball
diameters, uniform scale. Ball centre `ballY = height - 0.5`; the ball starts at angle
`a0 = -acos(min(0.99, stalk/0.5))` (where it meets the stalk), `neckY = ballY + 0.5 sin a0`.
Stalk: `N = max(4, round(2 height))` points, `y = i/N * neckY`,
`r = stalk (1.2 - 0.2 y/neckY)` (slight taper), grad `0.8 y/height`. Ball: 11 points,
`a = a0 + k/10 (pi/2 - a0)`, `r = 0.5 cos a`, `y = ballY + 0.5 sin a`, grad `0.85 + 0.015 k`.
clubLong (6.5): 24 points, 552 triangles at 12 sides; clubShort (2.6): 16 points, 360;
hair (11, 16 sides): 33 points, 1024.

**bead(segments = 14, N = 10)**: a sphere sunk in the skin: `a = -pi/2 + k pi/N`,
`r = 0.5 cos a`, `y = 0.32 + 0.5 sin a` (centre 0.32 above the root, bottom at -0.18),
grad `clamp(y + 0.18, 0, 1)`. Uniform. 11 points, 280 triangles; bead(12, 8): 192; bead(10, 6): 120.

**coin(segments = 28)**: thickness `th = 0.16`; profile: (0, 0) grad 0.2; (0.44, 0) grad 0.4;
rounded edge k = 1..7, `a = -pi/2 + k pi/8`, `(0.44 + 0.06 cos a, 0.08 + 0.08 sin a)` grad 0.7;
(0.44, 0.16) grad 0.9; dished top (0.2, 0.82 th), (0, 0.78 th) grad 1. Translated down by th/2
so it sits centred (stuck edge-on halfway into the body). Height 0.16, uniform. 12 points, 616
triangles.

**bristle(segments = 8)**: 7 points `r = 0.5 (1 - 0.15 t)`, `y = 0.96 t`; tip k = 1..4,
`a = k pi/8`, `(0.425 cos a, 0.96 + 0.04 sin a)` (a flat dome that the length stretches).
160 triangles.

**finger(height = 3.4, segments = 22)**: fat tentacle, height in widths, uniform. `top = height - 0.5`;
10 points `r = 0.5 (0.55 + 0.45 smoothstep(t, 0, 0.9))`, `y = t top` (narrow root, full width
three quarters up); hemispherical tip, 10 points `a = k pi/20`. grad `y / height`. Used at three
fixed heights 2.3, 3.3, 4.6 so the tip stays round whatever the length (choose the nearest
proportion, then scale almost uniformly). 836 triangles; 14 sides: 532.

**paddle(height = 2.2, stalk = 0.07, segments = 28)**: a coin rotated 90 degrees about X (its
axis becomes Z: it faces sideways), moved up to y = height - 0.5, its grad overwritten to
`0.8 + 0.2 clamp(y - (height - 1), 0, 1)` (takes the tip colour). Stalk lathe (8 sides): 7
points `r = stalk (1.3 - 0.4 t)`, `y = t (height - 0.85)`, grad `0.8 t (height - 0.85)/height`.
Merged. 712 triangles.

**spine(segments = 10)**: tapering spine, tip half the root width: 9 points
`r = 0.5 - 0.25 t^0.8`, `y = 0.96 t`; tip 5 points `a = k pi/10`, `(0.25 cos a, 0.96 + 0.04 sin a)`.
260 triangles; 8 sides: 208.

**rod(segments = 12)**: silicone cord cut flat: `r(t) = 0.5 (0.74 + 0.26 smoothstep(t, 0.35, 0.95))`,
9 points to y = 0.965 t; soft edge 4 points `a = k pi/8`, `(0.38 + 0.12 cos a, 0.965 + 0.035 sin a)`
lip 0.5; then (0.2, 0.997) and (0, 0.994): a very slightly dished end. 336 triangles; 9 sides: 252.

**drum(discs = 4, segments = 24)**: stack of rounded discs, `H = 0.6`, `th = H/discs`,
`R = 0.46`. Base (0, -0.08), (R - 0.07, -0.08) (sunk). Each disc d (y0 = d th): a groove point
`(R - 0.07, y0)` shade 0.55, then a half-round edge k = 1..5, `a = -pi/2 + k pi/6`,
`(R - 0.035 + 0.035 cos a, y0 + th (0.5 + 0.42 sin a))`, grad `0.8 (y0 + th/2)/H + 0.1`. Top:
(R - 0.06, H), (0.4 R, H - 0.012), (0, H - 0.015). Height 0.6, uniform. 29 points, 1344 triangles.

### 3.3 Shingles (scales held by their root)

A thick little plate lying along +X (root at the origin, free end at x = 1), outer face +Y,
width along Z. `ShingleShape = {width, point, waist, thick, dome, curl, keel}`:

| shape | width | point | waist | thick | dome | curl | keel |
|---|---|---|---|---|---|---|---|
| scale (round, nacre fish scale) | 0.74 | 0 | 0.56 | 0.06 | 0.05 | 0.05 | 0 |
| scaleP (pointed bract, artichoke) | 0.58 | 1 | 0.42 | 0.065 | 0.06 | 0.09 | 0.018 |
| scaleK (pangolin, blunt point, keel) | 0.8 | 0.45 | 0.5 | 0.07 | 0.07 | 0.04 | 0.035 |

Outline half width at x (0 outside (0, 1)):
- `rise = sin(pi/2 * min(1, x/waist))^0.55`;
- `end = 1` up to the waist, then with `v = (x - waist)/(1 - waist)`:
  `end = sqrt(1 - v^2) * (1 - v)^(0.5 point)` (point 0: elliptic round end; 1: pointed);
- `half(x) = 0.5 width * rise * end`.

Middle surface and half thickness at (x, s), s = z/half in [-1, 1], `rel = half(x)/(0.5 width)`:
- `th = thick (1 - 0.55 x) * min(1, sqrt(2.2 rel))` (thicker at the root, thinner where narrow);
- `mid = dome (1 - s^2) rel + curl x^2` (arched across, free end turned up);
- `halfThick = 0.5 th (1 - s^2)^0.25` (rounded edges);
- `top(x, s) = mid + halfThick + keel exp(-(s/0.3)^2) sin(pi x)`; `bottom = mid - halfThick`.

Mesh `shingle(shape, along = 16, around = 18)`: root pole (0, 0, 0); rings i = 1..along-1 at
`x = 0.5 - 0.5 cos(pi i/along)` (denser at both ends); around each ring `phi = 2 pi k/around`,
`s = cos phi`, `up = sin phi`, `y = mid + sign(up) halfThick sqrt|up| + keelTerm`
(keel only on the upper half, times `sqrt(up)`), `z = s half(x)`; tip pole (1, curl, 0).
Attributes: aGrad = x; aShade = (up >= 0 ? 1 : 0.72, 0, rim) with
`rim = (1 - |up|)^2 smoothstep(x, 0.35, 0.8)` (pale thin free edge). Fans at the poles, quads
between. Uniform, height 1. Counts: 272 vertices, 540 triangles; light (9, 10): 82 and 160.
When laid: `addUniform(kind, root, dir = scale normal y, xHint = along-the-scale x, len)`, so the
instance x column is along the scale, y off its face.

---

## 4. Instancing layout (per kind, `index.ts`)

One `InstancedMesh` per kind with `instanceMatrix` from the batch, plus instanced attributes
(WebGL allows 16 vertex attributes in all, so values are packed):
- `iOffset` (vec4, DynamicDraw): written by the physics every frame (tip offset, inferred).
- `iBase` (vec4): base rgb + bend.
- `iTip` (vec3): tip rgb.
- `iPulse` (vec4): contraction field at the element's root (pulseField on the roots).
- `iVisThin` (vec3): baked sky visibility at root, at tip, and translucency `thin`.
- `iDeepBounce` (vec2): two colours packed into floats: `deep` colour and the mean of the
  baked bounce at root and tip. Packing: each channel `q = round(sqrt(clamp(c)) * 255)`
  (finer in the darks), `float = qr + 256 qg + 65536 qb` (exact in a 24-bit mantissa).
Per-vertex attributes of the unit geometry: position, normal, aGrad, aShade.

Other per-mesh settings: bounding box and sphere computed, then `frustumCulled = false`;
cast/receive shadow on, except pearls (glass beads: their hard shadows dappled stems) and
grains (small, many, in shade). Materials per kind are shared node materials (`MATERIALS`).

LOD: for kinds with a light geometry, the light geometry gets the same instanced attribute
objects (shared buffers), and a record keeps the median instance width (times the framing
scale). Per frame `updateDetail(creature, pxPerUnit)`: on-screen width = width * pxPerUnit
(device pixels at the nearest point of the creature); switch to light below 32 px, back to
full above 40 px (hysteresis). Halving triangles of 4400 straws took a quarter off the frame.

---

## 5. Sowing a surface (`Builder.scatter`)

`scatter(geo, spacing(p, n), minSpacing, maxCount = 40000, tries = 12)` returns
`SurfacePoint {p, n, gap, nearest}`. This is the core of "evenly packed, cellular" coats.

1. **Area-weighted samples**: three's `MeshSurfaceSampler` with `b.rng` as its random source.
   It builds a cumulative distribution of triangle areas; a sample draws a uniform number
   times total area, binary-searches the triangle, then a uniform barycentric point (fold
   u + v > 1 back), and a normal (interpolated vertex normals, or the face normal, depending on
   the three version). Uniform density per unit area, independent of the mesh's triangulation.
2. **Candidate budget**: `area = surface area` (sum of triangle areas);
   `candidates = min(14 maxCount, round(area / minSpacing^2 * tries))`.
3. **Grid**: a dense 3D grid over the bounding box, cell = minSpacing, dims
   `floor(extent/cell) + 3` per axis; if the product exceeds 12e6 cells, cell *= 1.26 until it
   fits. Origin `box.min - cell`. Points are stored as linked lists per cell: `head`
   (Int32Array filled with -1) and `next` (index array). `closer(q, d, skip)` scans the cells
   within `ceil(d/cell)` and returns the first stored point closer than d; `around(q, d, f)`
   visits all points in those cells.
4. **Dart throwing**: for each candidate (until candidates or maxCount run out):
   reject if `closer(p, minSpacing) >= 0` (cheap test first: spacings are never below
   minSpacing, so the result is unchanged, and the spacing function is often expensive);
   `s = spacing(p, n)`; reject if `s <= 0` (the spacing function doubles as a mask);
   if `s > minSpacing`, reject if `closer(p, s) >= 0`; accept: link into its cell, store
   `{p, normalize(n), gap: s, nearest: s}`. Variable spacing: each point only checks its own
   spacing against earlier points (asymmetric, fine in practice).
5. **Relaxation**, 6 iterations (Jacobi: all moves computed, then applied): for point i, for
   each neighbour k within `1.8 want_i` of i's birth position (`home`, so the grid is never
   rebuilt: points move by less than a cell): `R = 0.75 (want_i + want_k)`; if the current
   distance d < R, push `move += (p_i - p_k) * 0.22 (R - d)/d`. Project the move onto the
   tangent plane (remove the normal component), clamp its length to `0.3 want_i`. Points are
   not re-projected onto the mesh: they drift slightly off a curved surface (tiny for small
   moves). This evens out the holes that dart throwing leaves.
6. **Local gap**: for each point, distances to all points within `2.2 gap` of home, sorted.
   If at least 3: `gap = min(mean of the 3 nearest, 2 gap)`. If any: `nearest = min(d0, 2 gap)`.
   `gap` is the typical neighbour distance (to size round things so they touch), `nearest` the
   closest one (an upper bound on width so neighbours do not overlap).

How coats use it: an element's width is a fraction of `nearest` or `gap` (0.82 to 1.35, see
section 11), so the coat touches without overlapping, as cells pressed together.

---

## 6. Fitting and packing (`creature/fit.ts`)

Construction-time cleanup of what the simulation could never separate (roots are fixed).

### 6.1 Helpers

- `capsuleRadius(e, t)`: `k = clamp((t - headStart)/max(1e-3, headEnd - headStart), 0, 1)`,
  `r = shaft + (head - shaft) k^2 (3 - 2k)` (smoothstep from shaft to head).
- `closestSegSeg(p1, d1, p2, d2)`: closest parameters s, u in [0, 1] of two segments (Ericson,
  Real-Time Collision Detection 5.1.9); when parallel (`den <= 1e-9 A E`) s = 1 (tips).
- `keepInstances(batch, keep(i))`: compacts every parallel array of a batch and re-indexes the
  flexible and rigid records.

### 6.2 `pruneFlexible(batches)`

Constants: `JAM = 0.2`, `TRIM_KEEP = 0.25`, `LEAN_STEPS = [0.15, 0.3, 0.45, 0.6]` rad.

1. Collect every flexible element as `C = {batch, e, mid = root + 0.5 rest, dead, scale = 1,
   full = |rest|, turn = identity quaternion}`. `reach = max(|rest|/2 + max(shaft, head))`.
   Hash by `mid` with cell = reach (string keys).
2. **Dominant rigid spheres first** (coins, drums): for each, any capsule within reach + R
   whose closest point to the sphere centre is nearer than `R + capsuleRadius(t)` dies.
3. `clash(a, b)`: closest parameters (s, u) between the two rest segments, points P, Q,
   `gap = |P - Q| - r_a(s) - r_b(u)`.
   - `unequal` = different batches and one radius more than 2.2 times the other at that point.
   - margin = `(ra + rb) * (max(s, u) > 0.6 ? 1.4 : unequal ? 1.6 : 0.06)`: a tip resting near
     another's root (across a crevice) needs a wide berth (it will sway into it); a small
     element by a big one of another kind too; otherwise almost touching is fine.
   - `jammed = -gap / max(s, u, 0.3) > JAM * min(|rest_a|, |rest_b|)`: crossing deep higher up
     (two sides of a crease leaning into each other) would need more lean than the coat has.
   - hit if `(gap < margin and min(s, u) < 0.3)` or jammed: crossing low down cannot be
     separated by leaning; crossing near the tips is left to the physics (it fans them out).
   - returns s (where on a) or -1.
4. For each live a, each live b within 2 reach: if `clash(a, b)`, compute `clash(b, a)`; the
   smaller gives way, smaller = smaller `head * |rest|`. The victim v versus the other o:
   - **lean**: the direction away from o, `away = mid_v - (closest point on o to mid_v)`, made
     perpendicular to v's axis; rotation axis `dir x away`; try the LEAN_STEPS angles about
     the root; the first that clears o is kept (turn accumulated, mid updated).
   - else **trim**: `keepMin = max(0.25 full, 3 head)`; `f = 0.9 at` (at = clash parameter);
     up to 6 tries, `f *= 0.85` each, while `f L0 >= keepMin`: shorten rest by f; if it clears,
     keep (scale *= f).
   - else dead.
   (Cutting back leaves a short undercoat in a crease instead of bare skin.)
5. Second pass: any leant or trimmed element that now clashes with anyone dies.
6. Apply: leant elements: matrix premultiplied by the rotation, translation reset to the root
   (rotation about the root), physics normal rotated. Trimmed: the matrix y column times scale.
   Dead: removed with keepInstances. Debug mode `pruneDebug.show` paints dead red, leant blue,
   trimmed green instead of removing.

### 6.3 `fitRigid(batches)`

`SWAY_ROOM = 0.07` (clearance kept between a rigid ball and a stem, as a share of the stem
length, growing with height). Numeric cell keys `((x + 32768) 65536 + (y + 32768)) 65536 + (z + 32768)`.

1. Every rigid instance as a sphere: `centre = root + axis * centre * height`,
   `radius = def.radius * width`, scale 1. Hash with cell `2 maxR`.
2. **Sphere vs sphere**: for each pair within `2 maxR`: share = 0.5, unless the radius ratio is
   above 1.6 or below 0.625, then share = `r / (r + o)` (a big drum among beads is not shrunk
   by every small neighbour); `room = distance * share`; `scale = min(scale, room / r)`.
3. **Sphere vs capsule at rest**: each capsule visits only the cells of its own padded box
   (`pad = max(shaft, head) + maxR + SWAY_ROOM |rest|`); dominant spheres are skipped (they won
   in pruning); `free = dist(centre, closest point) - capsuleRadius(t) - SWAY_ROOM t |rest|`;
   `scale = min(scale, max(0, free)/r)`.
4. Apply: drop spheres with scale below 0.45 (too small to read); others scale the matrix
   uniformly by `f = min(1, 0.985 scale)` (basis columns only: shrink about the root). Every
   kept sphere except grains is returned as a `StaticSphere {root, offset = axis * centre * height * f, radius * f}`
   for the physics. Rigid batches are compacted, their rigid records cleared, empty batches
   deleted.

### 6.4 The understory (`Builder.understory`)

Small rigid grains that fill the skin the coat leaves bare (the reference's coats are layered:
a carpet of papillae under the main elements, so the body almost never shows). Called last.

`understory(geo, spacing, {color(p, n), tip?, where?, size = 1, maxCount = 30000, fine = true, avoid?})`:
1. `pruneFlexible` first (so holes left by pruning are filled), `pruned = true`.
2. Obstacles in a numeric hash with cell `max(4 spacing, 1e-3)`, each stored in every cell its
   box covers: every flexible capsule with lean room `LEAN = 0.45` (stems lean up to about 40 %
   of their length where crowded, then sway; box padded by `max(shaft, head) + 0.45 |rest|`);
   every rigid sphere (main bead); extra `avoid` spheres (e.g. over scales).
3. `free(p, n, want, h)`: ball centre `p + n h`, start `r = want`, visit every cell the ball can
   reach; for a capsule: `r = min(r, dist - capsuleRadius(t) - 0.45 t |rest|)`; for a sphere
   with `d = dist - R`, if `d < 2R`: `r = min(r, d, grain ? d : 0.6 R)` (a grain near a main bead
   is at most 0.6 of it, so fitRigid never shrinks the bead for a grain).
4. Passes `[1, 0.5]` (or only 1 if `fine` is false: half grains shimmer when sub-pixel):
   `sp = spacing * pass`. Scatter with a spacing function that is the mask: `sp` if `where`
   allows and `free(p, n, 0.6 sp size, 0.12 sp size) >= 0.27 sp size`, else -1;
   minSpacing sp, tries 4. (Blocked candidates are refused while sowing, so the dart throwing
   spreads its points over the free skin only.)
5. For each point: `want = 0.62 gap size * (pass 1 ? range(0.85, 1.2) : 1)`;
   `free(p, n, want, 0.2 want)`; skip if `r < 0.45 want`; diameter `d = 1.9 r` (0.95 of the free
   space); `addUniform('grain', p - 0.24 d n, jitterDir(n, 0.15), anyPerpendicular(n), d, base, tip, thin 0.85)`
   with tip default `1.12 base`. The bead's centre is at 0.32 d over its root, so it sits
   `0.08 d` above the skin: a sunk dome. In pass 1 the grain becomes an obstacle sphere
   `c = p + 0.08 d n`, `r = min(d/2, gap/2)` (the size fitRigid will leave it).
6. Returns the count.

Graded packing: full grains, then half-size grains in the holes left between them and the coat.

---

## 7. Body surface primitives (`geometry.ts`)

### 7.1 Frames along a polyline

`frames(points)`: tangent `T_i = normalize(P_{i+1} - P_{i-1})` (one-sided at the ends). First
normal: `T_0 x ref`, ref = +Y unless `|T_0.y| >= 0.9` then +X. Then for each i: project the
previous normal off `T_i` and normalise (keep the previous one if degenerate); `B_i = T_i x N_i`.
Parallel transport by projection: no flips, no twist beyond what the curve forces.

### 7.2 `buildTube(points, radii, {radial, color?, thin?, grad?, capStart?, capEnd?, bump?})`

- Rings: optional start cap (5 rings, `k = 5..1`, `th = k/6 * pi/2`, centre `P_0 - T_0 r_0 sin th`,
  radius `r_0 cos th`, t = 0), the n path rings (t = i/(n - 1)), optional end cap (5 rings, the
  mirror). CAP = 5: rounded hemispherical ends.
- Each ring vertex j: `a = 2 pi j / radial`, `dir = N cos a + B sin a` (frame of the ring's path
  point), `p = centre + dir r (1 + bump(centre + dir r))`. The seam is welded (index modulo
  radial, no duplicate column) so computed normals are smooth all round.
- Quads `(a, b, c), (b, d, c)` counter-clockwise from outside. Pole vertices close the caps
  (`P_last + T r`, `P_0 - T r`) with triangle fans.
- Attributes: position, optional colour(t), `aThin(t)` (translucency), `aGrad = t`; normals
  computed.
- Vertices: `(n + 5 capStart + 5 capEnd) * radial + poles`. For a hybrid coil (n = 221,
  radial 40): 9242 vertices, about 18 500 triangles.

### 7.3 `buildBlob(radius, bump, color)`

`SphereGeometry(radius, 128, 96)`, normals and UVs deleted, `mergeVertices` (welds the seam
and poles so normals are smooth), each vertex `v *= 1 + bump(v)`, colour(v), `aThin = 0.15`,
normals computed. About 12 200 vertices, 24 300 triangles.

### 7.4 Metaball lobes: `lobeField`, `buildLobes`

- `lobeField(lobes, x) = sum over lobes of (r^2 / (|x - c|^2 + 1e-9))^2`: 1 on a lone ball's
  surface, more inside, falling as 1/d^4 outside; neighbouring balls blend into necks.
- `buildLobes(lobes, bump, color)`: a unit `SphereGeometry(1, 176, 128)`, merged (about 22 350
  vertices, 44 700 triangles). For each vertex direction v: march inwards from
  `far = 1.25 max(|c| + r)` in steps of `0.2 min(r)` while the field is below 1; then 10
  bisection steps in [t, t + step] for the crossing. Position `v * t`, then
  `*= 1 + bump(v)`, colour, `aThin = 0.15`.
- It keeps the **outermost** crossing of each ray from the origin: one ball must contain the
  origin, the union must be roughly star-shaped about it, and anything hidden behind a lobe is
  simply not there (no interior surface to sow elements on). Overhangs (a lobe bending back)
  would be stretched into radial curtains, so lobes grow outwards.

### 7.5 `buildSheet` (a sheet standing on its edge, folded in plan)

Used by the volants archetype. Options: centreline in plan `line [(x, z)]` (M + 1 points), rim
height `top(u)`, `bottom`, `wall` (thickness), `place(x, z, y)` (plan position at height y:
flare, lean), colour, `rows = 44`. LIP = 5 rows of rounding at top and bottom, END = 6.
- Plan normals of the centreline `(-tz, tx)/|t|`.
- Outline (closed loop in plan): the front face (each j, offset +n), 5 points turning round
  the far free edge (`a = e/6 pi`, rotating from +n to -n through the outward tangent), the
  back face (j from M down, offset -n), 5 points round the near edge. `K = 2 (M + 1) + 10`.
- Rows `rr = 0..LIP + rows + LIP`, `r = rr - LIP`: below 0 a quarter circle under the bottom
  (`a = (-r/5) pi/2`, `y = bottom - wall/2 sin a`, `off = wall/2 cos a`); in the middle
  `y = bottom + (top(u) - bottom) r/rows`, `off = wall/2`; above, the mirror over the top.
  Vertex `place(line_j, y) + outlineDir * off`, height y. At the last rows `off` reaches 0 so the
  outline collapses onto the centreline: one closed skin with a rounded rim everywhere, ends
  included.
- Constant colour, `aThin = 0.03`. Orientation fixed afterwards: probe the normal at the middle
  of the front face; if it points against the outline direction, flip every triangle and
  recompute normals. Vertices `(2 LIP + rows + 1) K`.

### 7.6 `buildFrill` (a ruffled frill on a tube, folded in the shader)

Options: the tube's `points`, `radii`; `angle(t)` where round the tube the frill is rooted (in
the frames' N, B); `width(t)`; `folds` (count along the whole length); `swing` (sideways swing
of the edge, in widths); `phase`; `thickness`; `color(t, v)`; `thin = 0.8`; `curl` (0 a plain
wave, past 1 the folds overhang).

The mesh is a flat unfolded strip (two faces sharing positions); the vertex shader folds it
and gives it thickness. Every point is moved across the strip only (never along it), so the
sheet is a graph over (length, width) and cannot cross itself however deep the folds.
- `M = 14` (15 vertices across). `k = 2 pi folds / total length` (fold phase per unit length);
  `lap = -curl / (2k)`.
- For each face in (+1, -1), walking the path with arc length `arc`, phase `ph` from `phase`:
  - Fold length wanders: `q = arc k`, `seed = 7.3 phase`,
    `f = 1 + 0.3 sin(0.37 q + seed) + 0.2 sin(0.83 q + 1.7 seed + 2)` (local frequency factor),
    `deep = f^-0.8 * (1 + 0.16 sin(0.59 q + 2.3 seed + 4))` (long folds deeper, short shallow);
    `ph += step k f`.
  - Root direction `out = N cos a + B sin a`, sideways `side = -N sin a + B cos a`.
  - Bend toward the frill: `bend = max(0, (T_{i+4} - T_{i-4}) . out / |P_{i+4} - P_{i-4}|)`.
    On the inside of a bend everything is squeezed by `1 - bend * distance`; the width is
    limited to `w = min(width, max(0.05 width, 0.75/bend - 0.85 r_i))` (stops short of a
    quarter squeeze).
  - `end = min(1, min(i, n - 1 - i)/6)` (nothing at the strip's ends).
  - Across, j = 0..14, `v = j/14`, `e = max(v^1.5, 1e-4)` (flat at the root, ruffle grows
    outwards; v^2 moved only the rim), `reach = 0.85 r_i + w v`,
    `squeeze = max(0.25, 1 - bend reach)`. Position `P_i + out reach` (both faces). Normal
    `side * face`. Colour `color(t, v)`.
  - `amp = swing w e deep squeeze`. Attributes:
    `aFrill = (side * amp, ph)`; `aFrill2 = (T_i, k f / squeeze)`;
    `aFrill3 = (1.5 swing sqrt(v) deep squeeze, (lap/f) squeeze e^2 deep^2, halfThickness, face)`;
    `aFrill4 = (arc, 0, 0, 0)`. Half thickness
    `th = 0.5 thickness (1 - 0.5 v + 0.35 smoothstep(v, 0.6, 0.85)) sqrt(max(0, 1 - u^4)) end`,
    `u = max(0, (v - 0.8)/0.2)` (thinner towards the edge, a rounded lip at the end).
    The run back along the frill (a meander) grows as the square of the swing (e^2 deep^2):
    growing linearly it overhung half way out and pinched the folds.
- Indices per face, the back face with reversed winding. No computeVertexNormals: the normal is
  `side`, bent by the shader. Vertices `2 n 15`; triangles `4 * 14 (n - 1)`. With the path
  densified to 1600 points that is 48 000 vertices and about 89 500 triangles per frill row.
- (inferred, shader not read) Likely fold: offset along `side` by `amp * sin(ph)`, along the
  tangent by `aFrill3.y * sin(2 ph)` or similar (the meander's run back), normal rotated by the
  derivative, faces pushed apart by `face * th` along the folded normal; `aFrill2.w` is the
  local d(phase)/d(arc) needed for the derivative. We will design our own fold.

### 7.7 `buildRevolve` (profile that may double back)

`{rows, radial, origin, axis, vertex(i, a, colour) -> {x, r, thin, occ?}}`. Basis
`u = axis x ref`, `v = axis x u`; vertex `origin + axis x + u r cos a + v r sin a`; the profile
function may vary r with the angle (ribs, ripples) and may run out along a neck, over a lip and
back down inside a cup. Seam welded, no caps. Attributes colour, `aThin`, `aOcc` (how much sky
a point deep in a throat cannot see, 0..1). The profile is followed with the axis on the left so
its outer side is the lit one. Vertices rows x radial.

---

## 8. The contraction skeleton (`creature/spine.ts`)

Every body vertex and every element root gets, once at build time, a vec4: the vector to its
own part's axis times the local amplitude (contracting by c moves the point c of the way there:
a tube narrows, a bell closes, a lobe draws in) and w, the distance the wave travels along the
skeleton to reach it (0 at the source, 1 at the farthest tip, measured round a coil, not across).

`SpineBranch = {points, amp(t)}`.

### 8.1 Sampling and geodesic distance

- `MAX_SAMPLES = 240`; `step = max(total length / 240, 1e-3)`.
- Each branch is resampled at `n = max(1, round(len/step))` even arc steps (n + 1 samples),
  each with `amp(k/n)`, its branch id and running order.
- Distance from the source: Dijkstra on the complete graph of samples (O(n^2), n <= ~250):
  edge weight `d` if the two are consecutive on the same branch, or on different branches and
  closer than `junction = max(2.5 step, 0.12 extent)` (extent = largest absolute coordinate);
  any other jump costs `10 d` (a coil's turns are not shortcuts). Start = the sample nearest the
  source. `sigma = dist / farthest`.

### 8.2 `pulseField(branches, source, points, count, out, stride = 3)`

- Samples grouped in runs of `G = 8` consecutive samples, each with its centroid and radius
  (bounds kept in doubles: a float lower bound above the upper bound skipped every run and gave
  NaN holes).
- Per point: `lb_g = |p - c_g| - r_g`, `ub = min(|p - c_g| + r_g)`; exact nearest distance
  `dmin` over the samples of groups with `lb <= ub` (branch and bound).
- Soft nearest: `tau = max(0.75 step, 0.2 dmin)`, reach `dmin + 2 tau`; each sample within reach
  weighs `w = (1 - 0.25 t^2)^2` with `t = (d - dmin)/tau` (compact support, zero at t = 2).
  Weighted mean position m, sigma, amp. Output `((m - p) * amp, sigma)`. Continuous where
  branches meet; the kernel widens with distance but stays under a coil's spacing.

### 8.3 `fallbackSpine(geo)`

For a body that declared nothing: the longest box axis through the box centre, from
`centre + 0.4 maxDim axis` (the source) to `centre - 0.4 maxDim axis`, amplitude 1.

---

## 9. Laying scales clear of each other (`creature/shingles.ts`)

Scales are not simulated; each nods about its root (flap in waves.ts), neighbours slightly out
of step, and must clear every scale already laid in all those poses.

- `LIFT_MAX = 2 * SHINGLE_FLAP = 0.2` rad (largest lift: amplitude times 1 + 0.75 + 0.25).
- `LIFT_GRADIENT = 2.5 * SHINGLE_FLAP = 0.25` rad per world unit (how fast the lift changes from
  place to place, its steepest).
- `Laid = {root, x (along), y (off the face), z, len, sh}`.
- `SHINGLE_SAMPLES` per shape, in its unit frame: for x in {0.1, 0.24, 0.38, 0.52, 0.66, 0.8, 0.92}
  and s in {-0.92, -0.5, 0, 0.5, 0.92}: a top point `(x, top(x, s), s half(x))` and a bottom
  point; plus the bottom rim points at s = +/-1; plus the tip `(0.985, top(0.985, 0), 0)`.
  85 samples (`all`). `under` = the bottom points with x > 0.2 (30): the underside past the root.
- `pose(k, a)`: lift by rotating about the scale's z axis: `x' = x cos a + y sin a`,
  `y' = y cos a - x sin a`.
- `enters(A, B)`: does any sample of posed B enter A's slab, or lie on both sides of it within
  its outline? Margin `m = 0.012` (unit lengths), `room = 0.003 / A.len` (world 3 mm, scale
  dependent). For each sample: world point, then A-local `lx = w . xA / lenA` (skip outside
  (0.02, 1.01)), `lz = w . zA / lenA`, skip if `|lz| > half_A(lx) + m`;
  `ly = w . yA / lenA`, `s = lz/half`; above `top + m + room`: +1, below `bottom - m - room`: -1,
  else 0 (inside: clash). Clash also if samples were seen on both sides (B pierces A).
- `clash(A, B)`: early out if `|rootA - rootB| > lenA + lenB + 0.05` or if the rest midpoints are
  further apart than `(0.52 + 0.5 LIFT_MAX + 0.02)(lenA + lenB) + 0.01` (each scale lies within
  0.52 of its length of its middle; the lift moves that by at most half a length times
  LIFT_MAX). Else `d = min(LIFT_MAX, LIFT_GRADIENT * gap)` and test the 7 pose pairs
  (0, 0), (0, d), (d, 0), (L, L), (L - d, L), (L, L - d), (L/2, L/2) with L = LIFT_MAX, both
  directions of `enters`.
- `eachPosedSample(k, visit)`: every sample in world space at lift 0 and LIFT_MAX (stops if the
  visitor returns false).
- `ShingleField(cell)`: laid scales hashed by root (string keys); `near(v, reach)` returns all
  scales in the cells within reach.

---

## 10. The mix catalogue (`mix/catalog.ts`) and the hybrid recipe

### 10.1 Bodies

| body | label, hint | form family | source specimen | count (one/many, min..max) |
|---|---|---|---|---|
| cluster | many small buds | buds | anemone | bud/buds, 3..10 |
| lobed | a core with short arms | buds | pompom | arm/arms, 1..7 |
| globes | a few big balls | buds | urchin | ball/balls, 1..6 |
| pebble | one smooth mass | blob (buds builder) | straws | swelling, 1..5 |
| chain | balls in a row | string | chenille | ball, 2..7 |
| serpent | a long winding tube | coil | volants | bend, 1..5 |
| spiral | a tube coiled like a shell | coil | helix | turn, 1..3 |
| arch | a tube bent over | coil | arche | none |
| star | a head with drooping arms | star | medusa | arm, 3..10 |
| coral | forked branches | star | dendrite | branch, 2..7 |
| club | a head on a stalk | stalk | ecailles | none |
| trunk | a body with a neck and a bell | stalk | trompe | none |
| sheet | a wide wavy sheet | sheet | volants | lobe, 3..8 |

### 10.2 Elements (coats)

straws (Tubes, from straws), cups (from medusa), heap (Cup heap, trompe), knobs (Ball stalks,
dendrite), drums (Stacked discs, arche), frills (volants), fingers (anemone), beads (helix),
spines (urchin), fur (pompom), rods (chenille), scales (ecailles). `MAX_ELEMENTS = 3` kinds per
creature.

Each archetype hands down one body and one signature coat, never shared (so a cross always
shows both parents): anemone cluster/fingers, straws pebble/straws, helix spiral/beads, pompom
lobed/fur, dendrite coral/knobs, medusa star/cups, urchin globes/spines, chenille chain/rods,
arche arch/drums, volants serpent/frills, ecailles club/scales, trompe trunk/heap.

`composition(p)`: if the link names a body and elements, use them (unique, at most 3).
Otherwise parents: asked ones if valid and distinct, else `r = rng(seed XOR 0x6a09e667)`,
mother = pick, father = pick until different; body = mother's body, elements = [mother's coat,
father's coat].

### 10.3 Layouts (how the coats share the body)

crowns (tallest on top of each ball, the back of each turn), patches (spots), bands (rings
along the body), sides (one on top, one underneath), ends (head to tips), parts (each ball, arm
or lobe its own).

Auto layouts per form family (repetition weights): buds [crowns, crowns, patches, parts];
blob [crowns, patches, bands]; string [sides, parts, bands]; coil [bands, sides, patches];
star [ends, sides, patches]; stalk [ends, bands, patches]; sheet [sides, ends, parts].

`layoutFits(layout, body, elements)` is false for: parts on a coil; crowns on the sheet (its
back face never shows); parts on the club with more than 2 elements; patches with frills;
bands on coral with frills; bands on the sheet with frills; sides on the club with frills.
`trunkFits(body)`: not on trunk or club.

### 10.4 Assembly (`buildHybride`)

1. Composition; coats = elements. The layout is drawn first, always (so other draws keep):
   among the auto layouts minus patches and sides if frills are present (ribbons need zones
   that run along), else all. Use the asked layout if it fits, else the drawn one if it fits,
   else bands. For crowns, sides and ends, coats are sorted by height (tallest first: tall
   coats where the eye goes).
2. Tones per coat k: roles `[p1, p2, p3]`, `main = roles[k mod 3]`, `second = roles[k+1]`,
   `accent = roles[k+2]`, `deep = p4`. Body flesh colour `lerp(p4, p2, 0.3) * 0.55`.
3. `form = buildForm(b, body, flesh, {count, trunk})` (section 12).
4. **Unit spacing**: `meanInv = mean over coats of 1/spacing_c^2`;
   `u = clamp(sqrt(area * meanInv / 3800), 0.04, 0.1) * sqrt(1.45 / density)`: about 3800
   elements whatever the body size. Element size factor
   `size = (0.55 + 0.45 elementSize) * trait(1, 0.75, 1.3)`. Optional per-coat size ranges
   `[lo, hi]` in [0.3, 2]: `t = clamp(0.5 + 0.85 fbm(p, 0.9, 41 + 5k) + 0.45 (hash01(p) - 0.5))`,
   size `* lerp(lo, hi, t)` (smooth field plus a little grain, neighbours stay close in size);
   `hash01(p) = fract(sin(127.1 x + 311.7 y + 74.7 z) * 43758.5453)`.
5. **Zones**: draws `freq = range(2.2, 3.6)`, `cut = range(-0.15, 0.25)`,
   `cut2 = range(-0.6, -0.35)`, `endAt = range(0.3, 0.55)`, a Fisher-Yates shuffled `order` of
   coats. `wob = 0.12 n3(p, 1.3, 31)`. "Bendy" bodies: chain, serpent, arch, star, coral, trunk.
   Field per layout:
   - crowns: `(bendy ? probe.bend ?? probe.crown : probe.crown) + wob`;
   - patches: `fbm(p, 0.55, 7)`;
   - ends: `a = lengthwise(p)`; `1 - spanOf(a) + wob/2` with 3 coats, else `1 - a + wob/2`;
   - sides: `n.y + wob` (sheet: `(p.y - midY)/halfY + wob`, its upper and lower halves);
   - bands: `(k > 2 ? spanOf(a) * max(k + 0.6, freq (alongMax - alongMin)) : a freq) + 0.6 fbm(p, 0.5, 13) + 10`.
   Cuts (coat c is the first with `f > cuts[c]`, else the last): crowns [0.55, 0] (3 coats) or
   [0.35]; patches [0.08], or for 3 coats the two terciles of the fbm over the body's vertices
   (every 7th); ends [0.68, 0.36] or [1 - endAt]; sides [0.3, cut2] or [cut]. Border softness
   `inside = clamp(min |f - cut| / cutWidth, 0, 1)`, cutWidth crowns 0.2 (3 coats) or 0.25,
   patches 0.15, ends 0.1 or 0.12, others 0.2. Bands: `t = f mod k`, coat by band edges
   (0, 1, ..., k by default), `inside = clamp(min(t - edge_c, edge_{c+1} - t)/0.18)`. Parts:
   `order[part mod k]`, inside 1. One coat: inside 1.
   `lengthwise(p)`: on "ballish" bodies (buds, blob, or the sheet with ends) the principal
   horizontal axis of the vertices (2x2 covariance in x, z, 24 power iterations), normalised
   between the 2nd and 98th percentiles; else `probe.along`. `spanOf(a)` renormalises along
   between its 2nd and 98th percentiles on this body (3 coats only).
   Optional shares per coat (factor in [0.25, 4]): triangles' centres (up to ~6000, area
   weighted) are bucketed; cuts are moved so the skin above each makes up its share (at least
   3 % each), band widths set proportional, or whole parts handed to the coat furthest short
   of its share, biggest parts first.
6. **Scatter once** over `form.geo` with the spacing of the coat whose zone the point falls in
   (`COATS[c].spacing * u`), minSpacing `u * min spacing`.
7. **Frills** (if a coat is frills): `layFrills(b, form, gate = inside where the zone is the
   frills coat, else 0)`; coat depth at least half the widest frill; frill statics added.
8. For each scattered point: skip if `form.buried(p)`; probe, zone, size; skip if a frill
   would be in the way (`frills.clear(p, height u sz, spacing u, n)`); build the `Site`
   (`{...point, probe, inside, open(h) = form.open(p, n, h)}`); defer scale sites; otherwise
   `COATS[c].place(b, site, u, sz, tones[c])`; coat depth `max(height u sz 0.6)`.
9. **Scales** last: `layScales(b, form, scaleSites, 2.3 u, size * (lo + hi)/2, tones)`; depth;
   statics.
10. **Understory**: `b.understory(form.geo, 0.55 u, {avoid: scale cover balls, where: clear of
    frills (frills.clear(p, 0.5 u, 0.5 u)), color: vary(lerp(flesh, p1, 0.3) * 1.4, 0.04)})`.

---

## 11. Coats (`mix/coats.ts`): how each element is grown at a site

`Coat = {spacing (in u), height (rough, in u), flexible, place(b, site, u, size, tones)}`.
`Site` = SurfacePoint plus `probe`, `inside`, `open(h)`. `edge(site) = 0.55 + 0.45 inside`
(shorter near a border so tall elements do not reach over the next zone). Most roots are sunk
into the skin by `0.1 to 0.3 s` along -n.

| coat | spacing | height | flexible |
|---|---|---|---|
| scales | 2.3 | 0.8 | no (laid apart) |
| frills | 0.8 | 1.6 | yes (the fuzz) |
| fingers | 1.75 | 5 | yes |
| spines | 1.05 | 5 | yes |
| fur | 1 | 8 | yes |
| straws | 1.35 | 4 | yes |
| beads | 1 | 1.5 | yes |
| rods | 1.1 | 4.5 | yes |
| cups | 2.3 | 5 | yes |
| heap | 1.5 | 2.5 | yes |
| knobs | 1.8 | 2 | yes |
| drums | 1.3 | 1.2 | no |

Placement formulas (s = spacing * u unless noted; `open(h)` is in [0.4, 1]):

- **frills** (the fuzz between frills): `s = 0.8 u`; tone
  `vary(lerp(second, deep, 0.02 + 0.2 (0.5 + 0.5 fbm(p, 0.45, 9))), 0.02)`; width
  `min(0.82 s, 0.9 nearest)`; spine at `p - 0.15 s n`, dir `jitterDir(n, 0.08)`, length
  `1.9 s range(0.8, 1.1) (0.55 + 0.45 size) edge`; base `lerp(tone, deep, 0.12)`, tip
  `lerp(tone, white, 0.6)`, thin 1, bend `range(-0.04, 0.04)`, deep `lerp(deep, tone, 0.6)`.
- **fingers**: `s = 1.75 u`; `open = open(3.5 s size)`;
  `w = 0.95 min(1.1 s (0.55 + 0.45 open), nearest)`; length ratio `rel`: 18 % `range(1.7, 2.3)`,
  70 % `range(2.8, 3.8)`, 12 % `range(4.2, 5)`; `reach = w rel (0.6 + 0.4 open) min(size, 1.1) edge`;
  `want = clamp(reach/w, 1.6, 4.6)`; kind fingerS if want < 2.8, finger if < 3.95, else fingerL;
  `girth = w range(0.9, 0.98)`; colour milk `vary(lerp(main, white, 0.3), 0.015) * 0.86` at base
  and tip; length passed `girth want / FINGER[kind]` (so the scale is nearly uniform); dir
  `jitterDir(n, 0.1 open)`, bend `range(-0.09, 0.09) open`, deep `lerp(accent, white, 0.6)`.
- **spines**: `s = 1.05 u`; `reach = 6 s size`, `open = open(reach)`;
  `eye = smoothstep(crown, 0.72, 0.95)`, `ring = smoothstep(crown, 0.25, 0.6)(1 - eye)` (long
  round each crown, short in its eye); length
  `s (3.5 + 2.2 ring - 1.2 eye) range(0.88, 1.08) (0.3 + 0.7 open) size edge`; zone
  `smoothstep(0.5 + 0.7 fbm(p, 0.5, 11) + 0.35 eye, 0.35, 0.7)`, tone
  `vary(lerp(main, second, zone), 0.02)`; width `min(0.86 s, 0.9 nearest)(0.62 + 0.38 open)`;
  base `lerp(tone, deep, 0.22)`, tip `lerp(tone, white, 0.34)`, deep `lerp(deep, tone, 0.4)`.
- **fur**: `s = u`; `open = open(8 s size)`; 2.2 % chance (if open > 0.7 and inside > 0.6) of a
  paddle of size `s range(3.2, 5)(0.5 + 0.5 open)(0.7 + 0.3 size)`, tilt 0.25 open; else a
  bristle, length by mix 20 % `range(3.5, 5.5)`, 70 % `range(5.5, 8.5)`, 10 % `range(9, 10.5)`, times
  `s (0.8 + 0.25 n3(p, 1.4, 3)) open (0.4 + 0.6 size) edge`, width
  `s range(0.55, 0.7)(0.6 + 0.4 open)`, base `0.92 tone`, thin 0.9, bend `range(-0.05, 0.05)`.
- **straws**: `s = 1.35 u`; `open = open(3 s size)`; colour band
  `smoothstep(sin(2.1 p.y + 2.4 fbm(p, 0.45, 2)), -0.1, 0.1)` between main and second, varied 0.05;
  length `s range(2.4, 3.4)(0.5 + 0.5 open) size edge`; bend `range(-0.05, 0.05)`;
  width `min(0.88 nearest, 0.86 gap) range(0.96, 1) - 0.5 |bend| length` (a bent straw is
  thinner so it still clears); root sunk `0.3 s`; base `0.6 zone`, tip
  `lerp(zone, accent, 0.15)`, deep `0.25 zone`.
- **beads**: `s = u`; zone colour `lerp(main, second, smoothstep(clamp(0.5 + 0.6 fbm(p, 0.7, 4)), 0.45, 0.6))`;
  chance `rise = (0.1 + 0.25 smoothstep(crown, -0.2, 0.7)) smoothstep(inside, 0.15, 0.5)` of a
  ball-tipped tentacle (clubShort 30 %, else clubLong), dir `jitterDir(normalize(n + UP range(-0.3, 0.3)), 0.15)`,
  size `s range(0.8, 1.2) size edge open(6 s)`, bend `range(-0.25, 0.25)`; else a bead of
  diameter `gap range(1.12, 1.25)` (slightly larger than the gap: fitRigid shrinks them to touch),
  root sunk 0.12 s, tip `lerp(base, accent, 0.35)`.
- **rods**: `s = 1.1 u`; width `min(1.05 s, 0.95 nearest)`; length
  `s range(3.2, 4.4)(0.45 + 0.55 open(4 s size)) size edge`; base `lerp(tone, second, 0.4)`, tip
  `lerp(tone, white, 0.3)`, deep `lerp(second, deep, 0.3)`, bend `range(-0.04, 0.04)`.
- **cups** (trumpets): `s = u`; width `min(nearest, 2.6 s) range(1.15, 1.35)` (wider than the
  spacing: the cups overlap above their thin stems); length
  `w range(1.9, 3)(0.6 + 0.4 size)(0.5 + 0.5 open(2.5 w)) edge`; tilt 0.14; base
  `vary(lerp(main, white, 0.4), 0.02)`, tip `vary(lerp(accent, deep, range(0, 0.35)), 0.03)`,
  deep `(0.45, 0.55, 0.6) * deep` per channel, bend `range(-0.08, 0.08)`.
- **heap** (flared cups): `s = 1.5 u`; width `min(0.95 nearest, gap) range(0.95, 1.05)`; length
  `w range(1.1, 1.7)(0.6 + 0.4 open(2 w))(0.7 + 0.3 size)`; tilt 0.12; tone
  `vary(lerp(main, second, range(0, 0.4)), 0.03)`, base `lerp(tone, deep, 0.3)`, tip
  `lerp(tone, white, 0.25)`, thin 0.8, deep `lerp(deep, tone, 0.25)`.
- **knobs**: `s = 1.8 u`; clubShort, dir `jitterDir(normalize(n + 0.3 UP), 0.3)` (they reach up),
  size `s range(0.5, 0.75) size (0.6 + 0.4 edge) open(1.5 s)`; colour along the body
  `lerp(main, second, smoothstep(along, 0.2, 0.9))`, tip toward accent 0.3, bend `range(-0.3, 0.3)`.
- **drums**: `s = 1.3 u`; 45 % a drum of size `gap range(1.05, 1.6)` (sunk 0.05 s), else a bead of
  `gap range(1.05, 1.2)` (sunk 0.12 s). Rigid: fitRigid shares the room (ratio rule).

---

## 12. Bodies (`mix/forms.ts`)

Every body pushes its geometry and spine to the builder and returns a `Form`:
- `geo` (the merged body so far), `girth` (typical part radius);
- `probe(p, n) -> {part, along (0 root to 1 far end), crown (1 facing the way the part points,
  -1 opposite), bend? (on tubes: 1 outside of the bend, -1 inside)}`;
- `open(p, n, h)`: 1 on open convex ground, down to 0.4 where elements h long from facing
  surfaces would meet;
- `buried(p)`: true for a point of one part's surface inside another (arms start inside the core);
- `skin(p)`: rough signed height over the body (without the lumps);
- `flow(p, n) -> {dir, rank}`: the way things lying on the skin point (scales: towards a tube's
  far end, down from a ball's crown), rank grows that way (laying order);
- `axes?` (tube centre lines and radii, for frills), `lobes?` (balls with their crown pole),
  `count?`.

A module-level `asked` holds the count asked for (clamped to the body's range) while building;
`countOf(drawn)` returns it or the drawn count. The drawn count is always drawn first so the
stream keeps its order.

### 12.1 Shared machinery for tube bodies (`tubeForm`)

- Pushes one merged geometry of `buildTube(pts, r, radial 40, colour flesh, aThin 0.03, both caps)`
  per axis with more than one point (one-point axes are balls, drawn elsewhere).
- Bend direction per point (axes of at least 5 points): window `w = max(2, round(N/12))`;
  second difference `k_i = -(P_{i-w} + P_{i+w} - 2 P_i)`; summed over `[i - w, i + w]`, made
  perpendicular to the local tangent, normalised (holds through straighter stretches).
- `near(p)`: min over axes and points (every 2nd point when more than 120) of `|p - P_i| - r_i`
  (signed distance to a union of balls) with which axis and index.
- probe: `along = index/(count - 1)`; crown by axis type: `up` -> n.y, `out` -> n dot horizontal
  direction of the axis point from the vertical axis, `tip` -> n dot (last - first) normalised;
  `bend = n dot bendDir`.
- open: `clamp(near(p + n h).d / h, 0.4, 1)`.
- buried: another axis with `nearAxis(A, p) < -0.02 girth`.
- skin: min over balls of distance minus radius, and over tubes within `d + girth` of
  `overTube(A, p)`.
- flow: on a ball part `fromPole(n, UP)` with rank - 2 (balls laid before tubes); on a tube
  `dir = P_{i+1} - P_{i-1}`, rank `i/last`.
- `fromPole(n, pole)`: `c = n . pole`, `dir = -pole + 1.5 n - 1.5 c pole`, `rank = -c` (down from
  the crown, and outwards round it right at the pole).
- `overTube(A, p)`: walk the axis; where `(p - P_j) . T_j` changes sign from >= 0 to < 0 between
  j - 1 and j, interpolate the ring through p (`w = prev/(prev - next)`), its radius r and
  radius slope `dr` per unit length; height `(|p - c| - r)/sqrt(1 + dr^2)` (slope-corrected, a
  union of balls bulges where girth changes fast); keep the smallest in magnitude; also the
  distances from both end balls.

### 12.2 Buds (cluster, lobed, globes, pebble)

`growLobes(b, core, buds, {size, chain, reach, flat})` (lobes.ts): `reach *= 0.55 + 0.26 lumpiness`;
the core ball at the origin; for each bud, up to 30 random directions (y times 1 - flat), the
first whose dot with all earlier ones is below 0.55; `r = core range(size)`, `c = 0.8 core d`;
chain length `int(chain)`; for each link: push lobe (c, r), `d = jitterDir(d, 0.45)`,
`c += 0.95 r reach d`, `r *= range(0.7, 0.85)`. Each chain is a spine branch from the origin
through the lobe centres.

| kind | core | count | size | chain | reach |
|---|---|---|---|---|---|
| anemone (cluster) | range(0.6, 0.68) | int(6, 8) + traitInt(0, -3, 2) | [0.58, 0.78] | [1, 2] | 1.45 |
| pompom (lobed) | range(0.85, 1.05) | int(3, 5) + traitInt(0, -2, 2) | [0.5, 0.8] | [1, 3] | 1.2 |
| urchin (globes) | range(0.8, 0.95) | int(2, 4) + traitInt(0, -1, 2) | [0.74, 1.0] | [1, 2] | 2.1 |
| blob (pebble) | range(1.15, 1.35) | int(2, 3) | [0.45, 0.65] | [1, 2] | 1 |

Body: `buildLobes(lobes, lumps(1.2, 0.05), flesh)`. Poles: core `jitterDir(UP, 0.5)`, others
`jitterDir(normalize(c), 0.35)`. probe: part = lobe with the largest `r^2/d^2`; along
`|p| / max(|c| + r)`; crown `normalize(p - c) . pole`. `open = openness`:
`1 - clamp((lobeField(p + n h) - 0.24) * 1.8, 0, 0.6)` (valleys between lobes, where elements
from both sides converge, get shorter and thinner elements). Never buried. skin = min over balls.
flow = `fromPole(normalize(p - c_best), pole_best)` (the lobe's own normal, not the skin's).

### 12.3 String (chain)

`balls = int(3, 5)`, `R = range(0.62, 0.74)`, `L = 1.75 balls R`, `sag = range(-0.5, 0.5)`,
`bend = range(-0.9, 0.9)`, phase; `N = 40 balls`; per-ball size `range(0.82, 1.1)`. Point at
`t = i/N`, `u = min(balls - 1e-6, t balls)`, `k = floor u`:
`P = ((t - 0.5) L, sag cos(1.3 pi t + ph), bend sin((t - 0.5) pi))`,
`r = R size_k (0.3 + 0.7 sin(pi (u - k))^0.5)` (pinched between balls). Spine, tubeForm crown up,
girth R; part `floor(along balls)`.

### 12.4 Coil (spiral conch, serpent snake, arch)

`R = range(0.42, 0.55)`, phase, `drawnTurns = range(1.2, 1.5)`; conch turns
`asked + drawnTurns - 1` if asked; snake bends `countOf(2)`;
`N = round(220 max(1, turns/1.5, bends/2.5))`.
- conch: `a = 2 pi turns t`, `Rt = 1.25 (1.2 - 0.55 t)`, `P = (Rt cos a, 2.3 turns (t - 0.5), Rt sin a)`,
  `r = R (0.45 + 0.75 sin(pi t^0.8)^0.6)`; crown "out".
- snake: `f = bends == 2 ? 1 : bends/2`, `len = bends == 2 ? 1 : 0.75 + 0.125 bends`,
  `P = (5.6 len (t - 0.5), 0.9 sin(2.1 pi f t + ph), 0.7 cos(1.7 pi f t + 1.3 ph))`,
  `r = R (0.8 + 0.2 sin pi t) min(1, sqrt(min(t, 1 - t)/0.04))` (closed ends).
- arch: `a = 1.15 pi (t - 0.5)`, `P = (2.3 sin a, 2.3 cos a - 1.4, 0.3 sin(5 t + ph))`,
  `r = 1.1 R (0.85 + 0.15 cos(2 pi (t - 0.5)))`.
Count reported: conch `max(1, round(turns - 0.3))`, snake bends.

### 12.5 Star (medusa star, dendrite coral)

| | medusa | coral (branching) |
|---|---|---|
| core | range(0.85, 1) | range(0.55, 0.7) |
| count | int(5, 8) | int(3, 5) |
| droop | range(-0.75, -0.35) | range(-0.15, 0.2) |
| curl (random sign) | range(0.6, 1.3) | range(0.1, 0.5) |
| reach | range(2, 2.8) | range(1.7, 2.2) |
| start dir y | range(-0.15, 0.15) | range(0.2, 0.6) |
| arm r0 | core range(0.34, 0.42) | core range(0.45, 0.55) |

`N = 40`. The core is a one-point axis; spine source at the origin. `arm(p, d, L, r0, taper, steps)`:
for i = 0..steps (`t = i/steps`): record p and `r = r0 (1 - taper t)`; rotate d about UP by
`curl (0.5 + t)/N`; `d.y += 1.6 droop (0.3 + t)/N`; normalise; `p += d L/N`. Note the step is
always L/40: an arm of `steps` steps is `L steps/40` long. Each arm starts at angle
`(k + range(-0.2, 0.2))/count 2 pi`, at `0.55 core d`, length `L = reach range(0.75, 1.1)`.
Medusa: one arm, taper 0.68, 40 steps. Coral: a stem of `fork = round(40 range(0.4, 0.55))`
steps, taper 0.3; at its end two arms at `normalize(d +/- side range(0.45, 0.75))` (side =
d x UP), length `L range(0.6, 0.8)`, `r0 = 0.85 r_end`, taper 0.6, `40 - fork` steps. Core body
`buildLobes([{0, core}], lumps(1.2, 0.04))`; tubeForm girth `0.4 core`; the core reports along 0.

### 12.6 Trunk (trompe's body)

`R = range(0.9, 1.1)`, `rs = R range(0.32, 0.4)`, `bell = R range(0.7, 0.85)`,
`t1 = range(0.4, 0.48)`, `rise = range(1.6, 2.3)`, `lean = range(-0.4, 0.4)`, phase; N = 220.
`up = smoothstep(t, 0.8 t1, 1)`;
`P = (4.2 (t - 0.45)(1 - 0.35 up), rise up^2 - 0.8, lean up + 0.2 sin(4 t + ph))`.
Radius: `body = t < t1 ? R sin(pi min(1, 0.9 t/t1 + 0.05))^0.6 : 0`, `neck = rs (1 - 0.2 t)`,
`flare = bell smoothstep(t, 0.8, 1)^1.6`; `r = smax(smax(body, neck, 0.14 R), flare, 0.1 R)`
times `min(1, sqrt(min(t, 1 - t)/0.02))`, with the smooth maximum
`smax(a, c, k) = 0.5 (a + c + sqrt((a - c)^2 + k^2))`. Parts: 0 body (along < t1), 2 bell
(along > 0.8), 1 neck. girth 0.6 R.

### 12.7 Stalk (ecailles' club: an egg on a stalk)

`H = range(4.4, 5.2)`, `R = range(0.85, 1.05)`, `t1 = range(0.38, 0.5)`, `rs = R range(0.3, 0.38)`,
`lean = range(-0.5, 0.5)`, `sway = range(0.3, 0.55)`, phase; N = 200.
`P = (lean t^2 + sway sin(3.4 t + ph)(1 - 0.6 t), H (t - 0.5), 0.6 sway cos(2.7 t + ph))`;
`u = (t - t1)/(1 - t1)`, head `R sin(pi u^0.65)^0.75` inside (0, 1); stem
`rs min(1, sqrt(t/0.03))(1 - 0.15 t)`; `r = smax(stem, head, 0.14 R)`. The spine is declared
reversed (the wave starts at the head's tip). Crown "tip". Parts: 1 head (along > t1), 0 stalk.

### 12.8 Sheet (a sea fan)

`k = int(4, 6)` lobes; `R = range(2, 2.4)`, `lobe = range(0.12, 0.2)`, phases ph, ph2;
rim half thickness `c = range(0.14, 0.18)`; `swell = range(0.8, 1.3)`;
`waves = k` or `2k` (half chance); `wave = min(range(0.28, 0.42), 0.9 (R/waves)^2)` (troughs no
tighter than radius about 1.1: long elements in a tighter trough close in on each other);
`cup = range(-0.25, 0.55)`. Stood up facing the usual camera: `face = normalize(0.8 normalize(-4.23, -1.55, -10.6) + (range(-0.25, 0.25), range(0.35, 0.55), range(-0.25, 0.25)))`,
`tilt = rotation(UP -> face) * rotation about UP by a random angle`.
- `rim(th) = R (1 + lobe cos(k th + ph)) - c`;
  `W(r, th) = (r/R)^2 (wave cos(waves th + ph2) + cup)` (height of the mid-surface);
  `half(r, rf) = c (1 + swell (1 - min(1, r/rf)^2))` (thick middle, thin rim).
- Grid NT = 288 columns round, each column: top from the middle out (NR = 44,
  `r = rf sqrt(j/NR)`, y = +half), round the rim (13 points, `a = pi/2 - j pi/14`,
  `(rf + c cos a, c sin a)`), back under (y = -half); every y plus W. 103 rows. Winding flipped
  if a top triangle half way out does not face up. `mergeVertices`, normals, colour flesh,
  aThin 0.15, tilt applied. About 29 800 vertices before welding, 58 750 triangles.
- Spine: k branches of 24 points from the centre to the rim at each lobe tip
  (`th_j = (2 pi j - ph)/k`), amplitude 0.5 (a wide sheet folds under a full wave).
- `sd(q)`: in local coordinates; beyond the rim `hypot(r - rf, y) - c`; inside
  `(|y| - half)/sqrt(1 + |grad W|^2)` with finite differences (e = 0.02).
- Axes for the frills: the rim line (240 points) with radius `0.98 c`.
- probe: part = lobe index `round((k th + ph)/2 pi) mod k`, along `r/(rim + c)`, crown = local
  normal y. open via sd. flow radial outward, rank `r/(rim + c)`. girth 2c.

### 12.9 Trunks grown on any body

`buildForm` sets `b.fit = 0.88` when a trunk is added (frame a little wider).

**Solid trunk** (`withTrunk`, coated like the rest): site = the vertex (every 11th, normal y >= 0.35,
not buried) maximising `(y - mid.y) + 0.6 horizontal distance from the centre + 0.3 n.y`; `out`
= horizontal direction from the centre. `size = |box diagonal|/sqrt 3`. `L = size range(0.4, 0.5)`,
`rs = clamp(0.055 size, 0.13, 0.24)`, `bell = rs range(2.4, 2.9)`. Cubic Bezier:
`P0 = at - 1.3 rs n`, `P1 = at + 0.35 L n`, `P2 = at + 0.75 L UP + 0.3 L out`,
`P3 = at + 0.72 L UP + 0.85 L out`; 160 evenly spaced points;
`r = smax(rs (1.2 - 0.25 t), bell smoothstep(t, 0.78, 1)^1.6, 0.3 rs) * min(1, sqrt((1 - t)/0.02))`.
Tube radial 40. The neck is one more part (`base part + 1`); on the neck (`overTube(neck) < base.skin`)
along runs from the base's along to 1 (or 0); open, buried, skin combine base and neck; flow
along the neck with rank `1 + i/N`.

**Hollow trunk** (`withHollowTrunk`, the trompe's bell, bare, the body's jet):
- Heading from the gait code (`swimHeading`, not read): `back = -heading`. Site (every 5th
  vertex, facing `n . back >= 0.45`, then >= 0 if none) maximising
  `a - 1.3 off + 0.25 size facing` (a = distance along back from the centre, off = distance from
  that axis). Axis `A = normalize(back + 0.2 n + (spins ? 0 : 0.3) up)`.
- `L = size range(0.42, 0.52)`, `rNeck = clamp(0.085 size, 0.18, 0.32)`,
  `rRim = rNeck range(2, 2.4)`, `wall = 0.14 rNeck`. Foot depth: march into the body in steps of
  0.1 rNeck while skin < 0, at most 2.6 rNeck (never out through a thin sheet).
  `x0 = -max(0.3 rNeck, 0.75 deep)`, `xNeck = 0.45 L`, `xRim = L`,
  `xFloor = max(0.6 rNeck, 0.4 xNeck)`, `depth = min(0.6 rNeck, 0.8 xFloor)`.
  `flare(x) = rNeck + (rRim - rNeck) clamp((x - xNeck)/(xRim - xNeck))^2.1`;
  `outer(x) = (flare(x) + 0.9 rNeck (1 - smoothstep(x, 0.3 x0, 0.75 xNeck))^2) sqrt(smoothstep(x, x0, 0.4 x0))`
  (the foot flares into the body instead of meeting it at an edge).
- `buildRevolve`, radial 200, rows 90 outside + 8 lip + 110 inside + 20 floor = 228
  (45 600 vertices, about 90 800 triangles). Ribs `int(26, 34)`, twist `+/- range(0.7, 1.3)`,
  ripples `range(30, 38)`. Outside: `ridge = (0.5 + 0.5 cos(ribs a + 1.5 twist x/rNeck + 1.3 sin(2.3 x + rph)))^1.6`
  (swirling ribs, pale crests, fading on the flare), radius `outer + rNeck (0.12 - 0.09 f)(ridge - 0.5)(1 - foot)`;
  colours between pink `lerp(p2, white, 0.25)`, milk `lerp(p1, white, 0.55)`, p2, dimmed
  `0.62 + 0.38 ridge (1 - 0.5 f) + 0.2 f`, foot fading into the flesh colour; thin
  `0.55 + 0.35 f`. Lip: half circle of the wall. Inside: wall at `flare - wall`, then a quarter
  circle floor; ripples `0.5 + 0.5 sin(t ripples stretch + 1.6 sin(2a + rph) + 0.9 sin(5a - 6t + 2 rph))`,
  dark deep `lerp(p4, p2, 0.3)` to pink near the lip; `aOcc = h/sqrt(h^2 + 4)` with
  `h = 0.6 (xRim - x)/max(flare - wall, 0.3 rNeck)`; thin 0.95.
- `b.bell = {origin, axis, from xNeck, to xRim, radius rRim, own false, swim heading}`.
- Fringe of rods round the rim: rod width `0.15 rNeck / sqrt(density)`,
  `count = floor(2 pi rRim / (1.08 width))`, 1 or 2 staggered rows; root just inside the lip,
  direction along the flare slope (`slope = 2.1 (rRim - rNeck)/(xRim - xNeck)`) blended 0.25 to
  0.45 towards radial; length `rNeck range(0.75, 1)(1 - 0.25 min(row, 1.6))(0.55 + 0.45 elementSize)`;
  colour from `pick([p3, p3, p4, p2])`.
- Statics: spheres down the axis from `max(0, 0.5 x0)` to `0.8 xRim`, step `0.5 outer(x)`,
  radius `0.92 outer(x)`. Not part of `form.geo` (nothing is sown on it); `over(p)` (height over
  the outer wall, mouth taken as closed) enters open, buried (`over < 0.05 rNeck`) and skin.

---

## 13. Frills as a coat (`mix/frills.ts`)

Ruffled sheets standing on the body, part of the body mesh (not simulated). Two rows per run:
a wide pale one and a narrow dark one rooted side by side.

1. **Paths along tubes** (axes of at least 8 points): `twist = +/- range(1.2, 2.4)` turns of the
   root line round the tube over its length; facing
   `normalize(range(-0.3, 0.3), 1, range(-0.3, 0.3))`; base angle in the mid frame
   `a0 = atan2(facing . B_mid, facing . N_mid) - twist/2`; `angle_i = a0 + off + twist i/(n - 1)`
   (middle on the upper side). `inZone(off)` = mean gate over every 4th root; if below 0.5 try
   `off = m pi/3`, m = 1..5, keeping one only if it beats the best by 0.1. Width
   `mean radius * range(1.3, 1.6)`.
2. **Collars on buds** (lobes with r >= 0.3): height `h = r range(0.15, 0.35)` along the pole
   (tries `hr` in [0.55, 0.05, -0.25, -0.5] if out of zone, 16 samples round the ring);
   `rho = sqrt(r^2 - h^2)`, path circle of radius `rc = 0.72 rho` (inside the bud), open on one
   side (`span = 2 pi range(0.75, 0.85)`, random gap angle), 73 points, tube radius
   `rho - rc` (so the root sits on the bud's surface), angle = the radial direction in the path
   frames; width `r range(0.95, 1.15)`.
3. `densify`: `m = clamp(ceil(len / (0.012 w)), n, 1600)` points on a Catmull-Rom curve
   (tension 0.5), radii and angles interpolated linearly (on 72 or 220 points a fold had 7 to 9
   vertices and came out angular).
4. Gate per point: 0 if the root is buried or `skin(root + 0.04 out) < 0`, else the zone gate;
   box-smoothed over `max(5, round(n/44))` points each side, then `smoothstep(avg, 0.35, 0.8)`.
   Root line length counts the curvature (`segment (1 + radius/curvature radius)`, a collar's
   roots run longer than its path). `share` = mean gate. A run is kept if
   `share length >= least w`, `least = 1.4` if any run qualifies, else 0.6 (shorter frills
   rather than none). Fade `g_i * smoothstep(min(i, n - 1 - i)/(n - 1), 0, 0.08)`.
5. Rows (phase random, girth = mean radius):
   - wide: `da 0`, `w`, swing 0.25, pleat `range(0.4, 0.44)`, thickness `0.1 girth`, edge
     `lerp(main, white, 0.25)`, root `lerp(deep, second, 0.35)`, sheen main;
   - narrow: `da range(0.44, 0.52)` rad round the tube, `w range(0.45, 0.55)`, swing 0.3, pleat
     `range(0.48, 0.52)`, thickness `0.12 girth`, edge `lerp(accent, black, 0.72)`, root
     `lerp(lerp(accent, deep, 0.4), black, 0.86)`, sheen `lerp(accent, black, 0.45)`.
   `folds = max(3, round(1.15 length / (w pleat)))`, curl 1.17, phase `ph + 2 da`. Colour:
   root to edge by `smoothstep(v, 0.1, 0.8)`, then towards sheen by
   `0.22 v (0.5 + 0.5 sin(2.1 s folds + 3 v))`. thin 0.9. Each row is a `buildFrill` pushed to
   the body.
6. Roots every `max(2, round(n/110))` points where faded width >= 5 % (for both rows):
   `{p, n = out, w}`.
7. Swing volume `reach(v) = 0.08 + 0.42 v^1.5` (the edge swings a third to a half of the width
   aside, little near the root). Physics statics: for roots with index mod 4 in {0, 1} and
   w >= 0.05, balls at v = 0.25, 0.55, 0.85 (centre `p + n w v`, radius `w reach(v)`). A finer
   set for sowing: v = 0.1, 0.3, 0.5, 0.7, 0.9, in a grid with cell `2 max(0.05, max r)`.
8. `clear(p, h, spacing, n?)`: false if p is within `0.3 min(h, w) + 0.6 spacing` of any root
   (a linear scan over all roots), or if the segment from p along n of length `1.15 h` comes
   within `r + 0.35 spacing` of any swept ball.

---

## 14. The scale coat (`mix/scales.ts`)

Laid last, after all other coats, in one go.
- Kind `pick([scale, scale, scaleP, scaleK])`; base lift `lift0 = range(0.34, 0.46)` rad; colour
  pattern `pick([patches, patches, rims, flecks])`. `OVERLAP = 1.7`: full length
  `full0 = 1.7 spacing min(size, 1.15)` (scales 1.7 times their root spacing, so they overlap).
- Obstacles: every other coat's capsule (lean room `LEAN = 0.15` of height: little, the physics
  keeps stems off the scales with balls) and rigid ball, in a string-keyed grid of cell
  `1.5 full0`. `clear(q, r, lean)`: distance to each capsule minus its radius minus
  `lean t |rest|` minus margin `0.01 full0` must exceed r; spheres likewise.
- Cover balls (for the physics and the understory): `COVER = [[0.2, 0], [0.5, -0.5], [0.5, 0.5], [0.8, -0.45], [0.8, 0.45]]`
  (along, across in half widths), posed at half lift; radius `min(0.55 half(a), 0.22) len`.
- Order: sites sorted by `form.flow(...).rank` ascending (upstream first: each scale covers the
  roots of those after it).
- Per site: flow projected onto the tangent plane (skip if tiny);
  `lift = lift0 (1 + 0.3 (1 - inside)) + range(-0.03, 0.03)` (more lifted at zone borders);
  frame `x = flow cos lift + n sin lift`, `y = n cos lift - flow sin lift`, `z = x cross y`;
  `full = full0 (0.75 + 0.25 open(full0)) range(0.94, 1.04)`; root `p - 0.03 full n`.
  Try lengths `full * [1, 0.88, 0.76, 0.64, 0.52]`:
  1. skin test: every `under` sample must stand at least `0.012 len` above the skin (relative
     to the skin height at the root, since `Form.skin` ignores lumps);
  2. every posed sample (rest and full lift) clear of other coats (points, lean 0.15);
  3. every cover ball clear (lean 0);
  4. no `clash` with laid scales within `2.2 full + 0.1`.
  First success is laid; else dropped (why: skin, other, scale counted for diagnostics).
- Laid: field add; depth `max(len (sin lift + 0.15))`; cover balls to `avoid` and statics.
- Colour: `tone = vary(lerp(main, second, smoothstep(fbm(p, 0.6, 21), -0.05, 0.25)), 0.03)`,
  `edge = lerp(tone, white, 0.25)`; rims: `edge = lerp(tone, white, 0.4)`,
  `tone = lerp(tone, deep, 0.6)`; flecks: 14 % chance `tone = vary(accent, 0.04)`,
  `edge = lerp(tone, white, 0.2)`. Instance `addUniform(kind, root, y, x, len, base = lerp(tone, deep, 0.5), tip = edge, thin 0.6)`.

---

## 15. Performance tricks worth keeping

1. **Flat linked-list grid for the scatter** (Int32Array head per cell, next per point), cell =
   minSpacing, at most 12 million cells (cell grows by 1.26 until it fits). A hash map lookup per
   query was most of the build time.
2. **Cheap rejection first**: test minSpacing before calling the (costly) spacing function.
3. **Spacing function as mask**: returning <= 0 rejects; the understory uses this so darts land
   only on free skin.
4. **Relaxation without rehashing**: neighbours are looked up around the birth position; moves
   are clamped below a cell.
5. **Numeric cell keys** `((x + 32768) 65536 + (y + 32768)) 65536 + (z + 32768)` in the hot
   paths (understory, fitRigid); string keys elsewhere (prune, shingles, scales, frills) are
   slower and worth replacing.
6. **Obstacles registered in every cell their box covers**, so a query only reads its own
   cells (no "largest element" padding).
7. **Branch and bound** for the nearest skeleton sample (groups of 8 with centroid and radius).
8. **Early-out bounds** before expensive tests (scales: root gap and midpoint distance; only 7
   pose pairs; precomputed 85 samples per shape).
9. **Element count target**: unit spacing chosen so a hybrid carries about 3800 coat elements
   whatever its size; understory capped at 30 000 per pass, scatter at 40 000 by default and
   14 maxCount candidates.
10. **One draw call per kind** (InstancedMesh) and one for the whole body (merged parts, padded
    attributes so one shader serves all).
11. **LOD by on-screen width** with hysteresis (32/40 device px), same instance buffers, about
    half the triangles; triangle count bound the camera passes.
12. **Attribute packing** under the 16-attribute limit: (vis root, vis tip, thin) in one vec3;
    two colours sqrt-encoded 8 bits per channel in two floats.
13. **No shadows** from the many small things (grains) and from glass beads.
14. **Understory kept out of the costly bake**; it borrows the nearest body vertex's value.
15. **Culling after physics by zero-scale matrices**, no buffer rebuild.
16. **Frills are not simulated**: static spheres stand in for their volume in the physics;
    they fold in the vertex shader from precomputed per-vertex fold data.
17. **Per-stage timings** recorded on every build (build, pulse, body, prune, fit, bake,
    meshes, physics, relax, understory): measure, then optimise.
18. Caps on densification (frill paths 1600 points) and skeleton samples (240).

Costs to be aware of (things we must not copy blindly): metaball bodies at 176 x 128 (44 700
triangles), the hollow trunk at 90 800 triangles, a long frill at about 90 000 triangles per row;
Dijkstra O(n^2); `frills.clear` scans every root linearly; three's sampler and relaxation run on
the main thread; the physics relax of 1.5 s happens before the first frame.

---

## 16. What we must build

Our current construction is deliberately simple. Where it stands:
- One body only: a tube swept along a curled and twisted spine, radius from head, belly, tail,
  bulb, ribs and lobes genes (`src/creature/shape.ts:23-89`), meshed at 150 rings by 48 sides
  (`src/creature/creature.ts:109`, `src/creature/shape.ts:92-122`). The reference has thirteen
  body forms of seven families, plus metaball lobes and trunks.
- Coat roots are placed on the parametric surface `(u, around)` by a golden-ratio sequence
  (`src/creature/creature.ts:56-75`), chosen so that any prefix is an even thinning for the
  quality tiers (`setDensity`, `src/creature/creature.ts:175-177`). No spacing, no notion of
  neighbours (`gap`, `nearest`), no collision, no pruning, no understory free-space test.
- Element size is a function of u and a fixed hash per index (`src/creature/creature.ts:124-131`),
  not of the local room. The reference sizes every element from `nearest`/`gap` so neighbours
  touch.
- Four element profiles (tentacle, club, cilia, frond) plus a "down" bud, solid, closed, no
  cavities, no lip or cavity attributes (`src/creature/elements.ts:17-35`); a nice trick the
  reference lacks: unnormalised normals rescaled in the shader by each instance's proportions
  (`src/creature/elements.ts:51-54`).
- Instancing: a plain `Mesh` with instanced attributes `iRoot`, `iAxis`, `iCentre`, `iParams`,
  `iAlong`, later `iShade` (`src/creature/creature.ts:77-81`, `:155`), draw count changed for the
  tiers. No per-instance colours, bend, x-axis (roll), deep colour or LOD geometry.
- Occlusion: capsule field `exp(-0.75 sum r^2/d^2 * stretch)` sampled at root, middle and tip,
  baked over frames as a generator (`src/creature/occlusion.ts:20-78`,
  `src/creature/creature.ts:194-235`). This is our equivalent of the reference's bake; it is
  already time-sliced, which the reference is not.
- Genome: per-field hashed genes (`src/genome/hash.ts:35-44`), body and cover genes
  (`src/genome/genome.ts:15-56`, `:119-147`), cross by whole-gene inheritance or numeric blend
  (`src/genome/genome.ts:218-250`). Counts: 500 to 1500 elements, cilia 2200 to 3600, down 0 to
  2600 (`src/genome/genome.ts:138`, `:145`).

The work, in the order it unlocks the look (each item is ours to write from the descriptions
above, never by translating reference code):

1. **A surface sampler and a Poisson-disk scatter with relaxation** (sections 5). Inputs: any
   body geometry, a spacing function (also a mask), minSpacing, a cap. Outputs: points with
   normal, `gap`, `nearest`. Use our own hash for randomness (see item 12). Replaces
   `src/creature/creature.ts:56-75`. Must keep the tier thinning: give each accepted point a
   stable random rank (hash of its index) and sort instances by it, so any prefix is still an
   even subset (Poisson output in acceptance order is not).
2. **A Form interface for bodies** (`probe`, `open`, `buried`, `skin`, `flow`, `axes`, `lobes`,
   section 12) and the first new forms: metaball lobes ray-marched from a sphere (7.4, 12.2),
   multi-tube stars (12.5), coils (12.4). Our `BodyShape` (`src/creature/shape.ts:9-19`) becomes
   one Form (a tube form) among several. New body genes are new fields with their own hashes
   (constraint 7), e.g. `body.form`, `body.parts`.
3. **The element library with profile attributes** (section 3): hollow straws and cups with
   `cav`, `lip`, shade down the bore; trumpets swept on a solved spine; clubs, beads, coins,
   bristles, fingers in three fixed proportions, paddles, spines, rods, drums, shingles; each
   with a light version. Extend `src/creature/elements.ts:17-35` from "radius(t)" profiles to
   general (r, y, grad, shade, cav, lip) point lists, keeping our normal rescaling trick.
4. **Instance data like Builder.add** (2.3): a full frame (x hint for roll), width and length,
   base, tip and deep colours, translucency, bend; per-kind collision shapes (2.5 table). Pack
   under 16 vertex attributes (WebGPU's limit is also 16, and our WebGL2 fallback has the same).
   Extends `src/creature/creature.ts:50-97`.
5. **Fitting** (section 6): `capsuleRadius`, segment-segment closest points, `pruneFlexible`
   (lean, trim, remove), `fitRigid` (share rule, SWAY_ROOM, drop below 0.45). Without it a
   denser coat interpenetrates.
6. **The understory** (6.4): two-pass grains sized by free space. Replaces the blind "down"
   coat (`src/creature/creature.ts:138-151`, gene `src/genome/genome.ts:145`). This is what keeps
   bare body from showing.
7. **Coats and zones** (sections 10.3, 10.4, 11): a coat as `{spacing, height, flexible, place()}`
   and a zone field per layout with soft borders (`inside`, `edge()` shortening). Our single
   `cover` gene (`src/genome/genome.ts:38-56`) becomes up to three coat kinds plus a layout gene.
   The unit spacing formula `u = sqrt(area meanInv / N)` lets us set the element budget per tier.
8. **Scales** (sections 3.3, 9, 14): shingle mesh, sample sets, pose and clash tests, flow-ordered
   laying with size fallback.
9. **Frills** (7.6, 13): flat strip plus fold data, folded in a TSL vertex function of our own
   design; static spheres for their volume.
10. **The contraction skeleton** (section 8): per-vertex and per-root vec4 for the motion code;
    our motion currently uses `centre` and `along` (`src/creature/shape.ts:91`, `:118-119`).
11. **Framing**: normalise every creature to the same largest dimension (4.4 units in the
    reference) or keep our world-scale lens; decide and log it in `docs/DECISIONS.md`.
12. **Determinism under constraint 7**: the reference draws everything from sequential streams
    and conditional draws, which we forbid. Gene values stay `hash(seed, gene, field)`.
    Construction randomness (scatter candidates, per-element jitter, colour variation) must
    also not come from one shared stream: key each draw by a stable identity, e.g. candidate i
    of the scatter draws from `hash(seed, 'scatter', i)`, and each accepted element's jitter
    from `hash(seed, coat, elementIndex, field)`. Acceptance still depends on candidate order,
    so the candidate sequence is part of the format: changing the algorithm changes coats.
    Log that rule in `docs/DECISIONS.md`.
13. **Build time and frame time**: the reference spends long builds on scatter, relaxation,
    pruning, bake and a 1.5 s physics relax, on the main thread. We must time-slice or move the
    scatter and fitting to a worker (our occlusion generator already shows the pattern,
    `src/creature/creature.ts:156-174`), and keep the coat triangle budget per tier with LOD by
    on-screen width (section 4) so 16.6 ms holds; `npm run bench` before and after each step.
    Avoid the reference's heaviest meshes (176 x 128 metaball sphere, 200-sided revolve, 1600-point
    frills) unless the bench allows them on the high tier only.
