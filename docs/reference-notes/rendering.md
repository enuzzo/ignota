# Reference study: rendering (complete notes)

Studied on 2026-12-10 from the reference project (drschizzo/creatures, no licence), files
`src/flesh.ts, ssProfile.ts, shadows.ts, bake.ts, stage.ts, studio.ts, lightGrip.ts, focus.ts,
pipeline.ts` and `src/post/{dof, finish, gbuffer, gi, motes, probe, scene, subsurface}.ts`, every
line read, plus the defaults in `settings.ts` and the frame loop in `main.ts` where the files above
depend on them. Everything below is described in our own words and formulas so that we can write
it again from scratch in TSL. No source is pasted or translated line by line (AGENTS.md rule 2).

`docs/REALISM-PLAN.md` already ranks what to change and why. This file is the deeper companion:
how each piece works, precisely enough to reimplement, with every constant. The last section,
"What we must build", maps each piece to our code with file:line and an estimated frame cost.

Conventions used here: `sat(x)` is clamp to 0..1, `ss(a, b, x)` is smoothstep, `mix(a, b, t)` is
linear interpolation, `IGN(p)` is interleaved gradient noise `fract(52.9829189 * fract(dot(p,
(0.06711056, 0.00583715))))`, "golden angle" is 2.39996323 rad. World units: the reference
subjects are about 4 to 5 units across (the trunk is 5 x 3.6 x 4.6).

---

## 1. The frame, pass by pass

The reference uses three's classic `WebGLRenderer` and `EffectComposer`. The composer's ping-pong
buffers are RGBA half float, single sample. Three's own shadow maps are disabled; the lamps'
shadows are drawn and read by its own code.

| # | Pass | Writes | Format, size | Reads |
|---|---|---|---|---|
| 1 | Shadow layers, key lamp (perspective) | front depth, back depth, mid depth | 3 depth textures 4096 x 4096 (UnsignedInt depth), each with a 1-byte red colour attachment that is never written | scene geometry, 2 geometry passes + 1 full-screen merge |
| 2 | Shadow layers, back light (orthographic) | same three layers | 2048 x 2048 | 2 geometry passes + 1 merge |
| 3 | G-buffer | view normal (rgb), element id + baked sky visibility (a), depth | RGBA16F nearest + depth-stencil 24/8 texture, full res | scene geometry with each mesh's normal material |
| 4 | Scene colour | linear HDR colour (rgb), ambient share (a) | own RGBA16F target, MSAA x4, full res; resolved by a copy into the composer buffer | depth prepass (depth-only material), then the full flesh shading with shadow lookups |
| 5 | Screen-space GI and AO (bitmask) | colour | half-res RGBA16F x2 for gather and blur, then full res composite | colour, G-buffer depth and normals |
| 6 | Screen-space subsurface blur | colour | full-res RGBA16F temp, then composer buffer | colour, depth, G-buffer id |
| 7 | Depth of field | colour | tiles: (W/8 x H/8) RGBA16F x2; gather into composer buffer | colour, depth |
| 8 | Motes | drawn straight over the DOF output | blended into the same buffer | depth |
| 9 | OutputPass | tone mapping (Neutral, exposure) and sRGB encode | composer buffer | |
| 10 | SMAA | anti-aliased display image | composer buffer | |
| 11 | Finish | final image to screen | | aberration, softness, CDL, film look, saturation, vignette, grain |

After the frame, every 12 frames (every 3 in film capture) the autofocus reads the G-buffer depth
back to the CPU (section 13).

Geometry passes per frame: 4 shadow + 1 G-buffer + 1 prepass + 1 colour = 7. The comments note
that, at 1823 x 1025 on the owner's machine, the whole frame took 17 ms without the shadow lookups
and 25 to 28.5 ms with them: the reference does not hold 60 fps at that size, its pacer lowers the
resolution.

Renderer: `antialias: false`, pixel ratio `min(devicePixelRatio, 1.5)`, Neutral tone mapping,
exposure from settings (default 1.0). Camera: perspective, vertical fov 20 deg, near 0.1, far 80,
start position (-4.23, -1.55, -10.6) (about 11.5 units away). Orbit controls with damping 0.06,
distance 3 to 30.

---

## 2. Light rig

### 2.1 The key is a soft box sampled by four spot lights

- Four `SpotLight`s, colour fff4ea, decay 2 (inverse square), infinite distance, cone half-angle
  `keyAngle` (default 0.75 rad), penumbra 1 (the whole cone fades), all aimed at
  (0, keyTargetY, 0) (default y = 0).
- Box centre `C` = (keyX * sideGain, keyY, keyZ * frontGain), rescaled to length `keyDistance`,
  then turned about +Y by the studio yaw. Defaults: direction (-4.5, 6.2, 3.2), distance 6, so
  elevation about 48 deg, high left and a little in front in the studio's frame.
- Box frame: `U = normalize(up x C)`, `V = normalize(C x U)`. Sample i sits at
  `C + su * 0.6 * keySize * U + sv * 0.6 * keySize * V` with (su, sv) in {-1, +1}^2. keySize is a
  half-size, default 2.31, so the samples span 2.77 units and the box they stand for is
  1.2 * keySize = 2.77 from centre to rim (5.5 units wide).
- Intensity of each sample: `keyGain * keyLight * keyDistance^2 / 4`. With decay 2 this gives the
  subject's centre the irradiance of a directional light of intensity keyLight (default 5.5),
  while points nearer the box get more and the foot gets less: irradiance falls 2 to 4 times from
  crown to foot. That gradient, plus the cone falloff, is the "studio photograph" cue.

### 2.2 Back light

- One `DirectionalLight`, white, from (2.5, 3, -6) in the studio frame (behind, above, right),
  turned by the yaw. Intensity `backLight` (default 2.5) times 0.5 in the dark studio.
- It casts its own soft shadow (orthographic shadow rig, section 4). Without a shadow it lit
  camera-facing faces as much as the key did (a flat grey fill instead of a rim).

### 2.3 Floor bounce

A `HemisphereLight` with sky colour black and ground colour d8d0c4: light from below only.
Intensity 1 in the dark studio, 0 in the light studio (kept in the scene at 0 so changing palette
never recompiles). It is part of the ambient term, not of the light loop.

### 2.4 Dark studio gains

`DARK_STUDIO = { ambient 0.25, key 1.4, shadow 2.4, side 0.8, front 1, back 0.5, floor 1 }`:

- environment intensity x0.55 (the `ambient` field is declared but the code uses 0.55 directly);
- key gain x1.4;
- shadow strength `min(1, shadow * 2.4)`;
- key direction x multiplied by 0.8 (less to the side), z by 1;
- back light x0.5;
- floor bounce 1.

### 2.5 Studio yaw

Everything (key, back light, environment rotation) is laid out for a camera on +Z, then the whole
studio is turned once by `studioYaw` (default -2.76 rad, so the opening view, whose camera is on
-Z, is lit as designed). The lights then stay fixed in the world as the camera orbits: shadows
hold still on the creature. A rig that turned with the camera made every view front-lit and flat
and shadows slid over a still creature (owner complaint, logged in the source).

### 2.6 Light settings (defaults)

| setting | value | notes |
|---|---|---|
| exposure | 1.0 | |
| environment | 0.4 | IBL intensity; x0.55 dark |
| keyLight | 5.5 | irradiance at centre |
| keyX, keyY, keyZ | -4.5, 6.2, 3.2 | direction only |
| keyDistance | 6 | 3 to 12 with the grip |
| keyAngle | 0.75 rad | cone half-angle |
| keyTargetY | 0 | |
| keySize | 2.31 | half-size of the box |
| shadow | 1 | key shadow strength |
| shadowSoftness | 1 | multiplies the lamp size used for penumbrae |
| backLight | 2.5 | |
| studioYaw | -2.76 | |

The source history is worth keeping in mind: each time ambient, bounce or back light were close
to the key, the owner called the picture "flat, 3D demo". The key must carry the picture.

---

## 3. Studio environment (IBL) and backdrop

Built once into a PMREM (blur sigma 0.02) from a small scene of unlit back-faced meshes:

- Dome: sphere radius 20 (48 x 24 segments) with vertex colours `walls * (0.12 + 0.55 k)`,
  `k = ss(-0.6, 0.8, y / 20)`, walls = (0.85, 0.86, 0.88). So 0.10 at the bottom to 0.57 at the
  top, a pale cool grey.
- Key soft box: plane 14 x 10 at (-4, 11, 6) facing the origin, tint fff3e6, radiance 5. At 13.6
  units it subtends about 0.76 sr: broad satin highlights that turn with each rounded form.
- Front fill card: 16 x 6 at (2, 1, 14), tint f4f6ff (slightly cool), radiance 0.9.
- Rim strips: 3 x 14 at (7, 4, -10) radiance 2, and at (-8, 3, -9) radiance 1.2.
- `scene.environmentRotation.y = yaw`. The environment's soft box does not follow the key
  settings or the light grip: it is the studio's fixed big box.

Backdrop: a 512 x 512 canvas, radial gradient from a circle at (512 * backdropX, 30) radius 10 to
one at (512 * backdropX, 120) radius 560, from the palette's centre colour to its edge colour,
sRGB, used as `scene.background` (stretched over the screen). backdropX default 0.1: the bright
spot is near the top left, under the soft box. The page background is set to the centre colour.

---

## 4. Shadows (shadows.ts)

### 4.1 One rig per lamp, three depth layers

Each lamp (K = key, perspective; B = back light, orthographic) has one camera and three square
depth targets of the same size (key 4096, back 2048):

- front: nearest faces turned towards the lamp (normal depth render, culling back faces);
- back: nearest faces turned away from the lamp (same geometry, the material's side flipped);
- mid: written by a full-screen pass, the layer the comparisons are made against.

Depth textures are UnsignedInt depth format. front and back use nearest filtering (they are read
as raw depth); mid uses linear filtering with a less-or-equal compare function, so every lookup
is a hardware 2x2 PCF.

Drawing a layer: every visible mesh, point cloud and line is visited; a mesh that casts shadows
and has `userData.shadowMaterials` gets its front or back material (depth-only materials that
share the creature's vertex deformation); everything else is hidden. The background is removed
during the draw.

Mid layer (dual depth layers after Weiskopf and Ertl 2003, a midpoint shadow map after Woo): for
each texel, linearise both depths (a, b), take `z1 = min(a, b)`, `z2 = max(a, b)` (nearest first
whichever way it faces, so an open sheet seen from behind still shades), and write

    z = min( z1 + min( 0.5 * (z2 - z1), bias ), far )
    bias = biasTexels * 2 * half / size            (orthographic, world units)
    bias = biasTexels * 2 * half / size * z1       (perspective: half is the half-width at distance 1)

with biasTexels = 5. So the comparison surface sits halfway through the first thing the lamp
meets, never more than 5 texels behind its front. A lit face is in front of it by construction
and the far side of the same sheet is behind it: no acne at grazing angles, no light leaking under
what stands on the body, and a sheet two texels thick still shadows its own back, with no bias to
tune. Depth linearisation: orthographic `n + d (f - n)`, perspective `n f / (f - d (f - n))`; the
inverse for writing: `(z - n)/(f - n)` and `f (z - n) / (z (f - n))`.

### 4.2 Fitting the lamp camera to the subject every frame

`setShadowSubject` measures the creature once after birth: union of the world bounding boxes of
all shadow-casting meshes (instanced meshes use their instance bounding box), expressed in the
creature group's own frame (the group travels and turns), grown by `margin` 0.3 for the waves and
sway. Each frame the 8 corners are taken back to world space.

`aim(from, corners, lamp, strength)`:

1. Camera at `from` looking at the mean of the corners, up = +Y (or +Z if looking straight up or
   down, |dir.y| > 0.999).
2. In the camera's space, for each corner: `z = -p.z`; `half = max(|x|, |y|)` (orthographic) or
   `max(|x|, |y|) / max(z, 0.05)` (perspective, a slope). Keep zMin, zMax, the largest half.
3. `half *= 1.02` (a texel or two of filter at the edge).
4. Orthographic: frustum +-half. Perspective: `half = min(half, tan 72 deg)`,
   `fov = 2 atan(half)`.
5. `near = max(0.05, zMin - 0.1)`, `far = max(near + 0.5, zMax + 0.1)`.
6. Uniforms: Proj = (half, 0, near, far), Par = (size, lamp, strength, 0), merge bias as above.

The key is aimed from the box centre with `lamp = 1.2 * keySize * shadowSoftness` (the box's
half-size in world units, 2.77 by default) and strength `shadow` (dark studio: `min(1, shadow *
2.4)`). The back light is aimed from its direction at distance `8 + subject radius`, `lamp =
backAngle * shadowSoftness = 0.3` (tangent of the lamp's angular radius: a large lamp far away),
strength 1.

History: before this, a sphere of fixed radius 2.9 round the origin let the trunk's bell stick
out of the map, read as fully lit, and the map's edge drew a hard line across the throat. The
four spot lights each had their own 1024 map and the four shadows stacked in bands.

### 4.3 Reading a lamp: setup for a point

Inputs: world point `x`, world normal `n`. In the lamp's view space: `P = View * x`, `Z = -P.z`.

- uv: orthographic `0.5 + 0.5 P.xy / half`; perspective `0.5 + 0.5 P.xy / (Z * half)`.
- Texels per world unit at the point, `Tpu`: orthographic `size / (2 half)`; perspective
  `size / (2 half Z)`.
- Direction to the lamp `L`: (0, 0, 1) orthographic, `normalize(-P)` perspective.
- Normal in lamp space `nl`; `d = dot(nl, L)`. If `d < 0.15`, the normal is tilted towards the
  lamp until `d = 0.15` exactly (tangential part rescaled to 0.9887, plus 0.15 L): the receiver
  plane is never followed past 81 deg from the lamp, or its depth runs away over a penumbra.
- Slope term: `slope = (1 / max(d, 0.15) - 1) / Tpu` (world units). Flat triangles and smooth
  normals part by about a texel times the slope at grazing angles.
- The point is valid if uv is strictly inside 0..1 and near < Z < far; otherwise the lookup
  returns "fully lit".

Receiver plane depth along the lamp ray through any map uv:

- orthographic: `Z + dot((2 uv - 1) half - P.xy, N.xy) / N.z`;
- perspective: `dot(P, N) / dot(((2 uv - 1) half, -1), N)` (the ray direction at unit distance
  meets the tangent plane).

Every comparison uses this plane depth instead of the centre depth: a wide penumbra on a slope
does not shade itself.

### 4.4 Soft shadow of an area light (PCSS with a cone test)

`vis(x, n, tol, minWorld, nSearch, tapsMin, tapsMax, seed)`:

1. `tol += 1.5 * slope`. Rotation `phi = (IGN(fragCoord) + seed) * 2 pi`.
2. Blocker search radius `rs = searchWorld * Tpu` texels (searchWorld 0.22 world units).
3. For k in 0..nSearch-1: `rr = (k + 0.5) / nSearch` (linear in radius, so denser at the centre:
   what is nearest counts most), angle `k * golden + phi`, offset `rr * rs` texels. Read the raw
   front depth (linearised) `zb`. `gap = plane(uv) - tol - zb`. The lamp's cone at that blocker:
   perspective `cone = lamp * gap / max(zb, 0.1)`, orthographic `cone = lamp * gap` (world units).
   Accept the blocker if `gap > 0.004` and `rr * rs <= (cone + 0.004) * Tpu + 2` texels, that is
   if the blocker lies inside the cone joining the point to the lamp's rim. Without this test, a
   neighbour as high as the fragment a hand's width away widened every penumbra on a bumpy coat.
4. If blockers were found: mean blocker depth `zB`; penumbra half-width in world units at the
   receiver by similar triangles: perspective `w = lamp (Z - zB) / max(zB, 0.1)`, orthographic
   `w = lamp (Z - zB)`.
5. Filter radius `r = max(clamp(w, minWorld, maxWorld) * Tpu, 1)` texels, maxWorld 0.3.
6. Tap count: blockers found: `clamp(tapsMin + 0.2 r, tapsMin, tapsMax)`; none: `tapsMin / 2`.
7. For each tap: Vogel disc point `sqrt((i + 0.5)/n) * (cos, sin)(i * golden + phi + 1.9)` times
   r texels; hardware compare of the mid layer against `depth01(plane(uv) - tol)`. Average.

The result is the share of the lamp seen from the point.

### 4.5 Light that crossed a wall (`cross(extinction)`, body only)

Uses the uv and Z of the last `vis` call. Radius `crossWorld * Tpu / size` in uv (crossWorld
0.08: light that crossed a wall has spread over about its thickness). 12 Vogel taps rotated by
`(IGN + 0.47) 2 pi`. For each tap, read front `a` and back `b` (linearised), `z1 = min`,
`z2 = max`:

    thickness = max( min(Z, z2) - z1, 0 )               flesh actually crossed
    own       = 1 - ss(0.01, 0.05, Z - z2)              1 when the point is that wall's far face
    term      = exp(-thickness * extinction) * mix(across, 1, own) * ss(0.002, 0.01, Z - z1)

`across = 0.22`: light that left the first sheet and crossed air to land on something behind it
only gets 22 percent (a sheet's light on its neighbour). The last factor says nothing is crossed
if the point is the front layer itself. Average over taps, per channel. The extinction passed in
is `sigma_t * sqrt(3) * sqrt(1 - alpha)` per channel, that is the diffusion's effective transport
coefficient `sqrt(3 sigma_a sigma_t)`.

History: before, the "light crossed" was taken from the air gap behind the first back face and a
sheet 5 cm behind another got a third of the key through it ("as if light went through the
leaves").

### 4.6 Constants (SHADOW)

| name | value | meaning |
|---|---|---|
| keySize / backSize | 4096 / 2048 | map sides |
| margin | 0.3 | room round the subject box |
| biasTexels | 5 | most the mid layer sits behind the front |
| searchWorld | 0.22 | blocker search radius, world |
| search | 12 | key blocker lookups |
| maxWorld | 0.3 | widest penumbra half-width, world |
| tapsMin / tapsMax | 10 / 28 | key comparisons |
| poleSearch / poleTaps | 8 / 20 | at the lit pole, and for the back light |
| crossTaps / crossWorld | 12 / 0.08 | thickness lookups |
| across | 0.22 | share of crossed light landing across air |
| backAngle | 0.3 | tan of the back lamp's angular radius |
| backReach | 0.2 | occluders this near the pole do not hide the back light |

Measured in the source: (search 14, taps 12 to 36, poleSearch 8, poleTaps 14, crossTaps 6) gave
28.5 ms for the frame, (10, 10 to 24, 6, 10, 4) 24.9 ms, no lookups 17 ms, trunk, 1823 x 1025.
The current constants are heavier than the first set. The shadow lookups are the reference's
single most expensive feature (8 to 12 ms on its own machine).

---

## 5. Flesh material (flesh.ts)

### 5.1 Base material

`MeshPhysicalMaterial` with vertex colours, metalness 0, and per call options (defaults in
brackets): roughness [0.5], clearcoat [0.35], clearcoatRoughness [0.32], sheen [0.5] white with
sheenRoughness 0.55, specularIntensity 1, iridescence [0] with IOR 1.33 and thickness range 240
to 520 nm, side [front]. The palettes and creature builders pass lower clearcoats (0.05 to 0.18)
and roughness 0.46 to 0.72 (see REALISM-PLAN 2.6). The shader is patched with `onBeforeCompile`;
the program cache key lists every compile-time option plus the shadow constants.

Every material of an element (colour, depth prepass, front and back shadow depth, G-buffer
normal) gets the same vertex deformation (waves, sway, flap) injected after `begin_vertex`, so
shadows, AO and depth of field all follow the motion.

Options that matter for rendering:

| option | default | effect |
|---|---|---|
| mottle | 0.16 if it sways or is not instanced, else 0 | tone and roughness wander |
| speck | 0 | dark grains |
| baseOcclusion | 1 | root darkening factor painted in the vertex colour |
| gradRange | [0, 1] | where along the element base turns to tip colour |
| inner | 0 | scatter colour apart from surface colour (white skin on coloured flesh) |
| cavity | 0 | strength of the closed-form occlusion inside a bore or bell |
| deepInside | 0 | inside of a cavity takes the deep colour |
| deepTip | 0 | last fifth of the element takes the deep colour |
| lip | 0 | rounded lip pales by a gamma lift |
| heap | 0 | sphere-on-plane occlusion for beads on a heap |
| single | 1 | strength of single scattering |
| singleHead | 0.5 | radius of the head sphere, in element widths |
| singleSphere | false | read the whole element as a sphere |
| singleMax | 10 | cap of the cylinder radius, widths (thin-walled tubes) |
| msKeep | 1 | give the multiple scattering back the painted colour |
| iridescence | 0 | nacre |

### 5.2 Per-vertex data

Instanced elements (coat), using all 16 WebGL attributes:

- colour: `mix(iBase, iTip, ss(g0, g1, aGrad)) * aShade.x * mix(baseOcc, 1, ss(0, 0.75, aGrad)^1.4)`.
  aGrad is 0 at the root, 1 at the tip; aShade.x a painted shade from the profile. So the root is
  at `baseOcc` (0.3 to 0.6 in practice) of its colour, full by three quarters of the length.
- `vThin = mix(0.3, 1, aGrad) * iVisThin.z * aShade.x` (thinness).
- `vVis = mix(iVisThin.x, iVisThin.y, ss(0.1, 0.9, aGrad)) * ribbonOpen(root)`: the baked sky
  visibility at root and tip (section 7), interpolated.
- `vBounce`, `vDeep`: two colours packed in one float each (24-bit RGB in a float: b = floor(v /
  65536), g = floor(rest / 256), r = rest), divided by 255 and squared (stored square-rooted, a
  cheap gamma). vDeep is the instance's deep colour, vBounce its baked bounce light.
- `vCav = (aShade.y * |instance column 1| / |instance column 0|, aShade.z, aGrad)`: depth inside
  the cavity in inner radii (the profile stores it for a square instance, the instance's own
  length to width ratio stretches it), lip, root to tip.
- `vMot`: a 3D coordinate for noise, the local position times the instance's axis scales times
  `46 / subjectSize`, plus a per-instance offset (hash of the instance position times 37): about
  46 cycles across the subject.
- `vAxis`: the element's axis in view space.
- `vSsGeom = (min(|position.xz|, singleMax), singleHead) * scale`: the radius of the cross-section
  here and of the round head, in world units, scale taken from the instance and view matrices.

Body (not instanced): `vMot = position * 46 / size`, `vRad = aRad * |model column 0|` (radius of
curvature at the vertex), `vThin = aThin`, `vVis = ribbonOpen * (1 - aOcc) * (1 - aCoat)` (aOcc:
sky a revolved part cannot see deep in a throat, from the builder; aCoat: sky hidden by the coat
standing on the body, section 7.2), `vBounce = vDeep = 0`, `vCav = (aOcc, 0, 0)`,
`vAxis = (0, 1, 0)`.

### 5.3 Surface colour in the fragment

Order, after the vertex colour:

1. Nacre (iridescence > 0): `NV = |dot(n, v)|`; phase
   `2 pi (0.3 NV + 0.3 sin(dot(vMot, (0.5, 0.3, 0.62))) + 0.22 sin(dot(vMot, (-0.42, 0.2, 0.5)) + 2))`;
   `pearl = 0.5 + 0.5 cos(phase + (0, 2.1, 4.2))`; colour `*= mix(1, 0.7 + 0.6 pearl,
   0.17 * iridescence)` (on the body only where `ss(0.3, 0.8, vThin)`). The phase depends mostly on
   position, each scale its own colours; tied to the view angle alone they ran across the whole
   creature.
2. Mottle: a 3D value noise (hash of the cell corners, smoothstep fade, trilinear). `cloud =
   noise(vMot)`, `m = 0.65 cloud + 0.35 noise(2.7 vMot + 5.3)`; colour `*= 1 + mottle * uMottle *
   (m - 0.5)`, uMottle 0.3, so about +-2.4 percent with the default 0.16.
3. Specks (speck > 0; uSpeck is 0 by default): cells of `2.6 vMot`, one in eight cells (hash >
   0.88) holds a dark grain, a disc jittered inside the cell, radius ss(0.1, 0.24); faded out
   before it gets smaller than a pixel: `1 - ss(0.2, 0.55, |fwidth(cell coord)|)`.
4. Deep colour: `colour = mix(colour, vDeep, max(deepInside * ss(0, 1, vCav.x), deepTip *
   ss(0.8, 1, vCav.z)))`: the dark plum inside cups, the red-brown bore of straws.
5. Lip: `colour = mix(colour, colour^0.55, lip * vCav.y)`: the thin rim of a tube is lighter and
   less saturated.
6. Roughness: `roughness = clamp(r + 2.2 * mottle * uMottle * (m - 0.5), 0.05, 1)`: the highlight
   breaks up instead of running along the element.
7. Iridescence: film thickness `380 + 140 sin(dot(vMot, (0.9, 0.5, 1.1)))` nm. On the body, only
   on thin sheets (`sheet = ss(0.3, 0.8, vThin)`): roughness towards 0.3, iridescence times sheet,
   clearcoat at least 0.5 sheet, clearcoat roughness towards 0.2.

### 5.4 The light loop, rewritten

Three's light loop is patched so that, per light:

1. After the light info is computed, remember `unshadowed = light colour` (includes the spot's
   distance and cone attenuation), reset `crossed = 0`, `poleVis = 1`.
2. Key samples (spot lights): on the first sample only, work out once for the whole box:
   - `boxL` = direction to the mean of the four sample positions (the box centre);
   - `singleShared = sssSingle(boxL)` (section 6.4);
   - `keyVis = mix(1, vis_K(x, n, tol 0.0015, minWorld 0, search 12, taps 10..28, seed 0), strength)`;
   - body only: `keyCross = cross_K(sigma_t * 1.732 * sqrt(1 - alpha))`;
   - `keyPole = vis_K(pole(boxL), boxL, tol 0.03, minWorld poleBlur, search 8, taps 20..20,
     seed 0.31)` (on or off with strength, not mixed).
   Then for every sample: colour `*= keyVis`; `crossed = keyCross`; `poleVis = keyPole`;
   `singleSum += singleShared * unshadowed * poleVis`.
3. Back light (directional): `backVis = mix(1, vis_B(x, n, tol 0.003, 0, search 8, taps 20..28,
   seed 0.53), strength)`; colour `*= backVis`; `poleVis = vis_B(pole(L), L, tol backReach 0.2,
   poleBlur, 8, 20..20, seed 0.77)`: what stands nearer than 0.2 to the lit pole does not hide the
   light glowing through (a bead on the bell glows with the bell). `singleSum += sssSingle(L) *
   unshadowed * poleVis`.
4. Before the BRDF: colour `*= cavityLight(L, n)` (5.5).
5. Three's direct BRDF runs (specular, clearcoat, sheen, iridescence use the shadowed colour), then
   its Lambert diffuse is thrown away and replaced by `sssDirect(...)` (section 6.5).

So one soft shadow lookup set serves all four key samples; seeds differ per lookup so the dither
patterns do not line up. Only the shadow and the subsurface terms are per fragment; there are no
other "glow" terms (all hand-made ones were removed on 2026-12-07 at the owner's request: wrap,
leak, through lobe, back-lit glow, inner tint, rim, cloudy flesh, dimming of direct light by the
baked visibility).

### 5.5 Closed-form light inside a hollow element

For a fragment on the inner wall of a bore or bell, `h = vCav.x` inner radii below the rim, axis
`a`, light `L`, normal `n`:

    c      = max(dot(L, a), 0)
    Lp     = L - a dot(L, a)        lateral part, s2 = |Lp|^2
    wall   = 2 dot(n, Lp) c - h s2   positive where the ray towards the light clears the rim
    bottom = c - h sqrt(s2)
    k      = mix(wall, bottom, ss(0.5, 0.9, dot(n, a)))
    factor = mix(1, ss(-0.1, 0.35, k), CAVITY)

Derivation: across the bore the ray has `2 (n.Lp)/|Lp|` radii of room, and needs `h tan` to clear
the rim. One side of the wall is lit, the other and the bottom are not, at any resolution and
without a shadow-map bias at this scale.

### 5.6 After the loop: ambient, bounce, single scattering

- Sky visibility: `cavSky = 1 - CAVITY * h / sqrt(h^2 + 4)` (share of sky seen from a wall h radii
  below a rim of a cylinder: `1 - h/sqrt(h^2 + 4)`); `heapSky = mix(1, ss(-1, 0.45, dot(n,
  axis)), HEAP)` (a bead resting on a heap sees only its neighbours on the side turned towards the
  heap: the dark line under each bead); `skyVis = vVis * cavSky * heapSky`.
- `indirectDiffuse *= skyVis`; `indirectSpecular *= mix(1, skyVis, 0.85)`.
- `indirectDiffuse += vBounce * diffuseColour * uBounce` (uBounce 0.2).
- Body only, interreflection in a throat: `o = aOcc * uCavityBounce` (1), `rho = min(albedoMs *
  keep, 0.97)`, `gain = 1 / max(1 - rho o, 0.05)` per channel, applied to direct and indirect
  diffuse. In an enclosure that sees itself over a share o of its view, `E = E0 + rho o E`, so
  `E = E0 / (1 - rho o)`: a pink throat glows red-orange towards its back.
- `directDiffuse += singleSum * uSs * SINGLE` (uSs 2).
- Direct light is not dimmed by the baked visibility (removed): shadows handle it.

### 5.7 Output

- `outgoingLight = clamp(outgoingLight, 0, 2.2)` before the multisample resolve: a sub-pixel glint
  hundreds of times brighter than its neighbours still saturates the averaged pixel and blinks as
  things move.
- Alpha = ambient share: `clamp(mean(indirectDiffuse + indirectSpecular) / mean(outgoingLight),
  0, 1)` (1 if the pixel is black). The screen-space AO multiplies only this share (section 9).
- Debug modes 1 to 5 show key visibility, key at pole, back visibility, back at pole, crossed.

### 5.8 Companion materials

- Prepass: depth only, colour write off, same deformation. Also the shadow front layer.
- Away: same with the side flipped (front -> back), the shadow back layer.
- Normal (G-buffer): view-space normal in rgb, alpha = `id + 0.9 * clamp(vis, 0, 1)` where id is
  an integer 1..31 hashed from the instance position (`1 + floor(fract(sin(dot(pos, (12.9898,
  78.233, 37.719))) * 43758.5453) * 30.99)`, a flat varying), 0 for the body; vis is the baked sky
  visibility including the cavity term. The subsurface blur uses the integer part to keep light
  inside the element it entered; the GI uses the fraction so buried places are not refilled.

---

## 6. Subsurface model (flesh.ts with ssProfile.ts)

The model replaces Lambert on every material. It has three parts: multiple scattering
pre-integrated round the element (a table), single scattering along the line of sight (closed-form
geometry, 4-step quadrature), and light that crossed a wall (shadow layers, body only). Sources
cited in the code: Burley/Christensen normalised diffusion, Zhang and d'Eon 2025 (single
scattering worked out apart from the profile), Penner 2011 (pre-integrated skin), Kulla and Conty
2017.

### 6.1 Per-fragment setup

Colours:

- `fleshHue = vDeep / max channel of vDeep`; `body = albedo * mix(1, fleshHue, INNER)`: with
  `inner` set, the lit surface keeps its own (often white) colour, the light that travelled inside
  takes the deep colour.
- `C = clamp(mix(albedo, body, uSsBody), 0.004, 0.999)` (uSsBody 0: the surface colour).

Local shape: the element is read as a cylinder round its axis (shaft) blended into a sphere (round
head).

- Instanced: `(Rc, Rs) = vSsGeom` (cylinder radius, head radius, world units).
- Body: `R = clamp(vRad, 0.03, 0.6)`, flattened to 0.02 where it is a thin sheet
  (`mix(R, 0.02, ss(0.3, 0.9, vThin))`), used for both.
- `A = normalize(vAxis)`, `P = view position`, `v = normalize(view dir)`.
- `nPerp` = the normal with its axial part removed (normalised; the normal itself if degenerate).
- Cylinder axis point `Cc = P - nPerp Rc`; sphere centre `Cs = P - n Rs`.
- `head = max(ss(0.3, 0.7, dot(n, A)), SS_SPHERE)`: how far the normal turns towards the axis.
- Refracted view ray into the flesh `W = refract(-v, n, 1/1.4)` (-n if total internal reflection).
- Distance travelled inside along W, `D = exit(P, W)` (6.3).

Mean free paths per channel:

- `hue = body / max channel`; `reach = max(hue^uSsSpread, 0.04)` with uSsSpread 1.5: each colour
  travels as far as the flesh lets it through, a green animal scatters green.
- `sigma_t = 1 / max(uSsMfp * reach, 1e-4)`, uSsMfp = 0.05 world units (1.1 percent of a 4.4-unit
  subject).
- Single-scattering albedo from the painted colour by inverting Burley's fit: `at = sqrt(1 -
  alpha) = (1 - C) / (1 + 1.554 C)`, `alpha = 1 - at^2`. (Kulla and Conty's mapping gave a different
  albedo than the table's and washed saturated colours out: "jade came out grey".)
- `sigma_s = alpha sigma_t`; `mean = average of sigma_t` (for importance sampling).
- Table row per channel: `rho = clamp(radius / (uSsMfp * reach), RHO_MIN, RHO_MAX)` with radius
  `mix(Rc, Rs, head)`, `row = log(rho / 0.05) / log(40 / 0.05)`.
- `albedoMs` = the table at its last row (broad face) and normal incidence: the albedo the
  multiple scattering alone returns.
- Keep factor: `keep = mix(1, C / max(albedoMs, 0.01), uSsKeep * MS_KEEP)` (both 1 by default).
  Without its single-scattering share the multiple scattering returns only 52 percent (C = 0.3) to
  79 percent (C = 0.9) of the colour asked for; elsewhere than on fingers of known shape the single
  term cannot give it back, and everything came out dull grey. So the multiple scattering is
  brought back to the painted colour. The anemone's fingers set msKeep 0 and let the single term
  make up the difference.
- `crossTint = albedoMs * keep * uSssThrough` (uSssThrough 1): what leaves a wall's far side.

### 6.2 The pre-integrated table (ssProfile.ts)

Profile per single-scattering albedo alpha, distances r in mean free paths (l = 1):

    A(alpha) = (1 - t) / (1 + 1.554 t),  t = sqrt(1 - alpha)       Burley's multiple-scattering albedo, slab, IOR 1.4
    s        = 1.85 - A + 7 |A - 0.8|^3                            shape factor
    R(r)     = A s (e^(-s r) + e^(-s r / 3)) / (8 pi r)            normalised diffusion profile
    R1(r)    = alpha * 0.0423281 * (e^(-5.434 r) + e^(-1.8113 r)) / r   single-scattering share
    Rn(r)    = max(R(r) - R1(r), 0.15 R(r))                         multiple scattering only

The floor at 15 percent of R: near r = 0 the two fits disagree and the difference dips below zero;
clamped to 0 instead, a part thinner than about a fifth of a mean free path had no profile left
and lit its far side.

- Albedo of the multiple part: `An = integral of 2 pi r Rn(r) dr` over r from 1e-4 to 60,
  4000 log-spaced steps.
- Cylinder kernel: `K(d) = 2 * integral over z>0 of Rn(sqrt(d^2 + z^2)) dz`, what a line of
  surface parallel to the axis at chord distance d sends to a point of the ring; tabulated at 160
  log-spaced d from 1e-4 to 100, the z integral with 500 log-spaced steps from 1e-6 to 80, read
  with linear interpolation in log d. Integrated along the axis the 1/r of the profile becomes a
  logarithm: round a thin part the light evens out, where the ring alone kept a terminator at any
  size.
- Ring integral for a radius rho (mean free paths) and light at angle theta from the normal:

      value(theta, rho) = An * sum_x max(cos(theta + x), 0) K(2 rho |sin(x / 2)|) / sum_x K(2 rho |sin(x / 2)|)

  over 720 angles x in -pi..pi (`2 rho |sin(x/2)|` is the chord between two points of the ring).
  Shaded radiance is `E * value / pi`. On a broad part (rho large) it is Lambert with albedo An;
  on a part thin against the mean free path it tends to the same value whatever the angle.
- Texture: 64 (u) x 96 (v) RGBA half float, linear filtering, clamp to edge. `u = (cos theta + 1)
  / 2` (texel i at cos = 2 i / 63 - 1). 48 rows of rho, log-spaced from 0.05 to 40. Eight albedos,
  given as `sqrt(1 - alpha)` = 0.85, 0.6, 0.42, 0.3, 0.2, 0.12, 0.06, 0.02, in two blocks of four
  stacked vertically (channels r, g, b, a of block 0 then block 1). Dark channels of saturated
  colours need alpha well under 0.9, hence eight.
- Lookup per channel: `v = row * 47/48 + 0.5/48`, then block 0 at `v/2` and block 1 at
  `0.5 + v/2`; both texels read, the eight values interpolated piecewise linearly in
  `sqrt(1 - alpha)` (above 0.85 the first, below 0.02 the last). Written unrolled with ifs: some
  mobile drivers refuse a float array constructor.
- `multi(cos)` per channel with `u = (cos/2 + 0.5) * 63/64 + 0.5/64`.

Generation cost on the CPU: for each of 8 albedos, 48 rows x (720 kernel evaluations + 64 x 720
cosines), plus 160 x 500 for the kernel: tens of milliseconds at start-up. It is cached.

### 6.3 Exit distance (closed form)

From point x along unit direction dir, distance to leave the local shape:

- Cylinder (axis A through Cc, radius Rc): remove axial parts of `o = x - Cc` and dir; with
  `a2 = |dd|^2, b = o.dd, c = |o|^2 - Rc^2`, `tc = (-b + sqrt(max(b^2 - a2 c, 0))) / a2` (1000 if
  dir is along the axis).
- Sphere (Cs, Rs): `os = x - Cs`, `ts = -os.dir + sqrt(max((os.dir)^2 - |os|^2 + Rs^2, 0))`.
- `exit = clamp(mix(tc, ts, head), 0, 6 Rs)` (along the axis the cylinder never ends: the
  element does, a few radii on).

### 6.4 Single scattering along the line of sight (`sssSingle(L)`)

If `D < 1e-5` return 0. 4 steps, deterministic importance sampling of an exponential truncated to
[0, D] with the mean extinction:

    e    = 1 - exp(-mean D)
    t_i  = -ln(1 - xi_i e) / mean,  xi_i = (i + 0.5) / 4
    pdf  = mean exp(-mean t_i) / e
    x_i  = P + t_i W,  dL = exit(x_i, L)
    acc += exp(-sigma_t (t_i + dL)) / pdf
    HG   = (1 - g^2) / (4 pi (1 + g^2 - 2 g cos)^(3/2)),  cos = dot(W, L), g = uSsG = 0.5
    single = sigma_s * acc / 4 * HG * 0.94

(0.94: Fresnel transmission in and out at IOR 1.4, about 0.97 each.) The point where the light
entered for the middle sample is kept (`x_2 + dL L`), unused at present. The result is multiplied
by the unshadowed light colour and by the visibility at the lit pole, summed over lights, and added
to the direct diffuse times uSs (2) and the material's `single`.

### 6.5 Multiple scattering per light (`sssDirect`)

    ndl       = dot(n, L)
    shadowed  = light colour (after shadow and cavity) / max(unshadowed, 1e-5)    per channel
    arrives   = unshadowed * mix(poleVis, shadowed, ss(0, 0.35, ndl))
    diffuse   = arrives * multi(ndl) * keep / pi

On the lit face the soft shadow says what arrives; on the face turned away, in the element's own
shadow, what reaches it went in at the lit pole, so the visibility there is what counts.

Lit pole: `Lp` = lateral part of L, normalised; `pole = mix(Cc + Lp Rc, Cs + L Rs, head)`. Its
shadow is read with a least penumbra half-width `poleBlur = clamp(0.5 * mix(Rc, Rs, head), 0.06,
0.12)`: light that went in that far has spread over a few centimetres, its shadow cannot be
sharper (a floor of 0.03 picked out every rib and bead as dirt or a checkerboard).

Body only, crossed light (where the soft shadow says the key did not arrive directly):

    lit      = sat( sum(light colour) / max(sum(unshadowed), 1e-5) )
    diffuse += crossed * (1 - lit) * unshadowed * max(|ndl|, 0.3) * crossTint / pi

### 6.6 Global SSS uniforms

uMottle 0.3, uSpeck 0, uBounce 0.2, uCavityBounce 1, uSsKeep 1, uSssThrough 1, uSs 2 (1 before the
multiple term, then 2 against the anemone frame), uSsBody 0, uSsSpread 1.5, uSsMfp 0.05, uSsG 0.5,
uDebug 0.

---

## 7. Baked lighting at birth (bake.ts)

### 7.1 Per element (`bakeLighting`, 20 rays)

Every element is a capsule: root a, axis d (root to tip), radii r0 and r1, linear colours at base
and tip. Outputs per element, at two points (s = 0.2 near the root, s = 0.95 at the tip): sky
visibility (0..1) and bounced light (linear RGB).

Ray directions: a cosine-weighted Fibonacci hemisphere round +Y: for i of n, `u = (i + 0.5)/n`,
`phi = i * golden`, `r = sqrt(u)`, direction `(r cos phi, sqrt(1 - u), r sin phi)`. Per element the
fan is built round the element's own axis (orthonormal frame from the axis) and turned by a
per-element angle `frac(i * 0.618034) * 2 pi` so neighbours do not share one sampling pattern.

Spatial search:

- `reach_i = |d| / 2 + max(r0, r1)` round the midpoint.
- Two hash grids on midpoints: one for large elements (cell 1.2 x the largest reach), one for
  small ones (reach <= SMALL = min(0.08, largest reach), cell 2 SMALL). A creature is a few
  hundred long stems and thousands of beads; one grid sized for the stems puts hundreds of beads
  in a cell.
- How far a blocker matters: `maxD = clamp(2.5 * max(|d|, 2 max r), 0.25, 1.6)`.
- Candidates: the 40 nearest by `|mid_j - mid_i| - reach_j - reach_i` within maxD, kept sorted by
  insertion.

Near field, per ray: origin on the element's own surface (`p + dir * r(s)`), segment of length
maxD. Against each candidate capsule, closest points between the ray segment and the capsule axis
(the standard segment-segment solution with clamping of both parameters); a hit if that distance
is under the capsule's radius at u. `block = 1 - t^2` (t = fraction of maxD: near blockers shut the
light out, far ones only dim it); keep the largest and which end (u > 0.5: tip) was hit.
Ray weight `w = 0.3 + 0.7 max(0, dir.y)`: the studio's light comes mostly from above.
`open += w (1 - best)`, `sky += w`.

Far field: a coarse occupancy grid over all elements. Extent `far = clamp(0.4 * largest extent of
the midpoints, 1, 4)`, 16 steps, cell `far / 16`. Each element adds three points (t = 0.15, 0.5,
0.85 along its axis) with the colour lerped base to tip; a cell stores count and summed colour.
Each ray marches q = 2..16 cells (skipping repeats of the same cell) while transmittance > 0.04:

    a      = min(0.75, 0.25 count) * (1 - 0.5 q / 16)     few elements = mostly gaps; distance softens
    got    = trans * a * w
    colour += mean cell colour * got
    trans *= 1 - a

`farOpen += w * trans`.

Results per point:

    visibility = max(0.03, (open / sky) * (farOpen / sky))
    farBounce  = summed far colour * 0.55 * (farOpen / sky) / sky
    bounce     = sum over near hits of colour(blocker end) * visibility(blocker end) * best * w / sky + farBounce

One bounce: what a blocked ray sees is the blocker, lit by its own share of the sky. The bounce is
added to the indirect diffuse at strength 0.2 times the receiving albedo (5.6). The elements only
sway about their roots, so the bake stays valid while animated.

### 7.2 The body under the coat (`bakeSurface`, 8 rays per vertex)

- `typical` = 90th percentile of element reach; `maxD = min(2 typical, 0.5)`; one grid with cell
  `maxD + 2 typical` (27 cells per vertex); elements longer than typical in a separate list checked
  for every vertex.
- Candidates: within `maxD + reach_j` of the vertex and on the open side (`dot(mid_j - p, n) >
  -reach_j`).
- Rays round the vertex normal, binary hits (a ray leaving from under the element's own root,
  t < 0.02, is ignored).
- Memo: vertices within `0.2 typical` and with the same normal rounded to thirds share one answer
  (157 000 vertices on the trunk).
- Returns `1 - open / rays`, multiplied into the body's visibility as `(1 - aCoat)`.

---

## 8. Scene colour and G-buffer passes

G-buffer (post/gbuffer.ts): renders the whole scene with each mesh's `userData.normalMaterial`
into an RGBA16F nearest target with a depth-stencil (24/8) depth texture, clear colour 0x7777ff
alpha 1, background removed. This depth texture is the one every later pass reads (GI, SSS, DOF,
motes, autofocus).

Scene (post/scene.ts): its own MSAA x4 RGBA16F target. First a depth prepass: every mesh swapped to
its prepass material (meshes without one hidden), background removed; then the full scene with its
real materials, so the heavy flesh shader runs only on visible fragments (a coat is thousands of
overlapping elements). Both declare `gl_Position` invariant so the depths agree exactly. Then a
copy (resolve) into the composer's read buffer. Only the scene is multisampled; post buffers are
plain.

---

## 9. Screen-space GI and AO with a visibility bitmask (post/gi.ts)

After Therrien, Levesque and Gilet 2023, the successor of GTAO: instead of one horizon angle per
side, 32 angular sectors of the slice's hemisphere are marked as hidden by samples treated as
slabs of finite thickness, so light passes behind thin stems and between beads.

Uniforms (settings defaults): radius 0.89 world, thickness 0.255, ao 0.7, gi 0.25, giOcc 0.35,
contact 0.29, contactLength 0.12; 3 slices, 6 steps per side.

### 9.1 Gather (half resolution)

Skip the backdrop (output (0, 0, 0, 1)). P = view position from depth (inverse projection), N =
G-buffer normal, V = normalize(-P). Reach in uv: `(proj00, proj11) * 0.5 * radius / -P.z`. Noise
`n1 = IGN(fragCoord)`, `n2 = IGN(fragCoord.yx + 31.7)`.

Per slice s: `phi = (s + n1) pi / 3`, screen direction `omega = (cos, sin)`, `dir = (omega, 0)`,
`ortho = dir - dot(dir, V) V`, `axis = normalize(cross(dir, V))`, `projN = N - axis dot(N, axis)`,
`nAngle = sign(dot(ortho, projN)) * acos(clamp(dot(projN, V) / |projN|, 0, 1))`. A 32-bit
`occluded` mask starts empty. For each side (sign -1, +1) and step j: `t = (j + n2) / 6`, sample
uv `= uv + sign * omega * reach * (t^2 + 0.02)` (stop outside the screen). `d = P_s - P`;
front direction `d / |d|`, back direction `normalize(d - V * thickness)`; their angles to V, mapped
to 0..1 over the hemisphere by `clamp((sign * -angle - nAngle + pi/2) / pi, 0, 1)`, ordered low to
high per side. Bits of the sectors between them: start `floor(lo * 32)`, count `ceil((hi - lo) *
32)`, mask `(0xFFFFFFFF >> (32 - count)) << start`. Newly covered sectors `fresh = bits & ~occluded`:

    facing = sat(dot(N, front)) * sat(0.7 dot(N_s, -front) + 0.3)
    light += min(colour_s, 3) * popcount(fresh) / 32 * facing * (1 - t^2)
    occluded |= bits

After both sides, `visibility += 1 - popcount(occluded) / 32`. Output `(light / 3, visibility / 3)`.
Sectors are uniform in angle (no cosine weighting of sectors as in the paper). The colour read is
the full-resolution scene colour, so the bounce is of lit radiance (direct included).

### 9.2 Blur (half resolution, separable, both rgb and a)

7 taps at 2 full-res pixels apart; weight `exp(-i^2 / 6) * exp(-dz^2) * max(dot(n, n_s), 0)^4`
with `dz = (z_s - z) / (0.04 |z| + 0.01)`.

### 9.3 Composite (full resolution)

- Backdrop pixels unchanged.
- Upsample: 3 x 3 taps at 1.5 px, weight `exp(-dz^2) + 1e-4`, `dz = (z_s - z) / (0.03 |z| + 0.005)`.
- Albedo stand-in (no albedo buffer): `tint = 0.8 * mix(0.75, c / max(max channel, 0.04), 0.85)`.
- Buried: `buried = 1 - clamp(fract(gbuffer alpha) / 0.9, 0, 1)`, `open = 1 - giOcc * buried`: what
  the bake darkened is not refilled by the screen-space bounce.
- Contact shadows towards the key (key position in view space): if `ndl > 0`, 8 steps `t = (i + 0.4
  + IGN) / 8`, point `Q = P + L t len`; project to uv (stop outside); `dz = z_visible(uv) - Q.z`
  (how far the visible surface stands in front of the ray point); `hit = ss(0.1, 0.25, dz / (t
  len)) * (1 - ss(0.6, 1.0, dz / len))` (an occluder is about as thick as the ray is long:
  elements are as deep as they are wide); `contact = max(contact, hit (1 - t^2))`; finally
  `contact *= sat(4 ndl)`. `shade = sat(1 - uContact * contact)`.
- Output: `max((c * mix(1, gi.a, ao * ambientShare) + gi.rgb * tint * gi * open) * shade, 0)` where
  ambientShare is the scene colour's alpha (5.7). AO dims only the ambient light; on the key's light
  it darkened lit crowns that the key's own shadows already accounted for. Every term is kept
  within 0..1: a negative colour here is spread by the SSS blur and comes out of tone mapping as a
  bluish white with a black rim.

---

## 10. Screen-space subsurface blur (post/subsurface.ts)

Separable, after Jimenez. Full resolution, horizontal into a temp RGBA16F target, then vertical.
Defaults: radius 0.03 world (settings sssRadius), amount 0.53, maxSpread 0.029 of the image
height, tail 0.25, cross 0 (light does not jump between elements through air: 0.4 before
2026-12-07).

- Centre colour bounded at 64 (glints can overflow half float to inf, and inf x 0 is NaN).
  Backdrop and radius 0: unchanged.
- Kernel half-width in pixels: `min(radius * projScale / z, 0.029 * H)`, projScale =
  `H / 2 / tan(fov / 2)` (pixels per unit at distance 1). 13 taps, i = -6..6, x = i / 6.
- Per-channel width: `sigma = mix(0.9, (1, 0.72, 0.55), sat(1.6 (max - min) / max))` of the centre
  colour: in a coloured material its own colour travels furthest; a white one diffuses evenly (or
  its shadow edges turn pink).
- Weight per channel: `(exp(-x^2 / (0.35 sigma^2)) + tail * exp(-x^2 / (1.3 sigma^2))) * follow`,
  `follow = exp(-dz^2) * (same element id ? 1 : cross)`, `dz = (z_s - z) / (1.5 radius)`. Centre
  weight 1. A long tail lets a shadow fade into the flesh instead of ending at a soft edge.
- Highlights kept: `spec = ss(0.9, 1.6, max channel of centre)`; output
  `mix(centre, blurred, amount * (1 - spec))`.

---

## 11. Depth of field (post/dof.ts)

A gather written as a scatter over a golden-angle spiral, full resolution, 96 samples.

Lens: `coc(d) = clamp(|1/f - 1/d| * f * A * maxBlur, 0, maxBlur)` pixels, that is
`|1 - f/d| * A * maxBlur`. f = focus distance (racked, section 13), A = settings aperture (0.9) x
0.35 = 0.315, maxBlur = settings maxBlur (16) x pixel ratio. Not a physical lens: a gain on
|1 - f/d|.

Tiles (8 x 8 px): for each tile, all 64 depths read; R = largest coc among non-backdrop pixels,
G = 1 if any non-backdrop pixel. Then two separable max passes spreading R and G over `reach =
ceil(maxBlur / 8) + 1` tiles (at most 10).

Gather:

1. Tile says nothing within reach (G < 0.5): output the colour bounded at uHighlight (1.6), done.
2. Centre depth cd, own coc cs; spiral limit = maxBlur if the centre is backdrop, else the tile's
   largest coc (no disc reaching this pixel can be larger).
3. `cell = maxBlur^2 / 96` (area each sample stands for), `edge = max(1, sqrt(cell))`, centre weight
   `wc = cell / max(cs^2, cell)`.
4. For i = 1..95: `r = maxBlur sqrt(i / 96)`; stop when `r - edge >= limit`; angle `i * golden` (no
   per-pixel rotation). Sample colour bounded at 1.6, depth sd, coc ss. If the sample is behind
   the centre, `ss = min(ss, cs)` (hidden by the centre as far as the centre is sharp). Weight
   `w = ss(r - edge, r + edge, ss) * cell / max(ss^2, cell)`: it counts only if its own disc
   reaches this pixel, and shares its energy over its disc. Near field: if in front and more
   blurred, `near = ss(cs + 0.5, cs + 2, ss)`, else 0; front accumulates `w near`, the rest
   `w (1 - near)`.
5. `col = acc / tot`, then `mix(col, front / frontTot, sat(frontTot))`: a soft foreground veils what
   is behind instead of mixing half and half.

Note: colours bounded at 1.6 before blurring, "the film's blur is gentle, without specular bokeh
discs". Our AGENTS.md says the opposite (bright points must open into discs): we keep our rule.

---

## 12. Motes (post/motes.ts)

1100 instanced quads drawn after the DOF straight into its output (before tone mapping), so each
draws its own defocus disc; a gather cannot blur a speck a pixel wide (it came out as hard dots
near focus and clipped blobs away from it). Box of water half-extents (8, 5, 8), wrapping. Seeded
Park-Miller generator (seed 7, x 16807 mod 2^31 - 1): home position and 4 randoms (x, y, z, w).

Vertex:

- `flake = step(0.955, w)` (one in 22); `size = mix(0.008 + 0.034 x^4, 0.035 + 0.045 x, flake)`.
- Eddy: `ph = 2 pi y`, `sp = 0.18 + 0.32 z`; each axis a sum of two sines at different multiples of
  sp and ph (x: sin(t sp + ph) + 0.5 sin(2.3 t sp + 3.1 ph); y: sin(0.8 t sp + 1.7 ph) + 0.5
  cos(1.9 t sp + ph); z: cos(1.1 t sp + 2.3 ph) + 0.5 sin(2.7 t sp + 0.7 ph)), amplitude 0.05 +
  0.07 w.
- `p = mod(home + drift + eddy + box, 2 box) - box`.
- Fades: at the box faces over 0.8; `ss(2.9, 3.9, |p|)` (none among the coat); in front of the
  creature (z less than the camera's distance to the origin) `ss(0, 0.7, lateral - 2.7 z / range)`
  (none in the cone between lens and creature, they would read as dirt on it); `ss(0.3, 1.2, z)`.
- `pxPerUnit = proj11 * H / 2 / z`; `r = size * grow * pxPerUnit`; drawn radius `rr = max(r, 0.7)`
  (thinner than a pixel: a pixel wide and fainter, or it shimmers).
- Same lens formula as the DOF for coc; `disc = sqrt(rr^2 + coc^2)`; `sharp = rr^2 / disc^2`.
- `strength = r^2 / rr^2 * sharp^0.4` (light shared over the disc, but not strictly: a strict share
  makes every defocused mote vanish, and the far ones give the water depth).
- Glint: `turn = t (0.25 + 0.9 y) + 2 pi x`, `glint = 0.62 + 0.38 |sin turn|^3`; strength `*= glint *
  (0.4 + 0.6 z) * mix(1, 0.6, flake)`.
- `feather = max(1.1, 0.6 rr + 0.22 coc)`, quad half-size `disc + feather + 1` px; shape aspect
  `mix(mix(0.4, 1, w^2), 1, 1 - sharp)` (sharp ones are oblong flecks, defocused ones round),
  rotation `0.35 turn + ph`. Hidden ones (k <= 0.002) are moved off screen.

Fragment: rotate, divide y by aspect, `d = |q|`; `a = 1 - ss(disc - feather, disc + feather, d)`;
`a *= 0.72 + 0.28 exp(-2.5 d^2 / disc^2)` (denser heart, a glow not a cut-out); `a *= ss(0, 0.25,
sceneZ - z) * strength * k`; discard under 0.002. Tone warm (1, 0.95, 0.86) to cool (0.9, 0.96, 1)
by y. Dark backdrop: colour `0.62 tone`, additive. Pale backdrop (sum of backdrop rgb >= 0.6): a
shade of the backdrop `mix(bg, 1.3, 0.8) * tone`, one in four (`step(0.74, fract(7.31 x + z))`)
darker `0.84 bg`, alpha `0.9 a`. Premultiplied output `(col a, a pale)`, blending colour `src + dst
(1 - srcA)`, alpha untouched.

CPU per frame: time += dt; `drift -= cameraVelocity * dt`; `drift.y -= 0.012 dt` (sinking); drift
wrapped to one box. Amount up to 1 sets the instance count, above 1 the size grows.

Our `src/render/motes.ts` is already a rewrite of this (scaled by the creature's reach, per-mote
maximum disc, sharp^0.75).

---

## 13. Focus (focus.ts, post/probe.ts)

- Probe: a 1 x 1 float target; a shader reads 25 depths on a 5 x 5 grid spanning +-0.04 of the
  screen height around the point (x divided by aspect), skipping backdrop (>= 0.9999) and unwritten
  (<= 1e-4) depths, and outputs (sum of view z, count, nearest). The CPU reads it back with
  `readRenderTargetPixels` (a synchronous GPU stall) and returns `0.8 nearest + 0.2 mean`: favour
  the front of the coat, as a photographer would. Null if only backdrop.
- Surface point: the camera ray through the uv, at distance `z / dot(rayDir, cameraForward)`.
- Autofocus every 12 frames (every 3 in film capture) on the frame centre, unless the user clicked
  a point (manual focus until the next creature). Only backdrop: focus point = origin.
- Rack: `distance += (|camera - focusPoint| - distance) * min(1, 5 dt)` (exponential, 0.2 s time
  constant). Note it uses the Euclidean distance while the DOF compares with view z: a small
  inconsistency off-axis.

Ours already does better (pipeline.ts:60-96): the focus lives on the GPU in a 1 x 1 ping-pong
target as a critically damped spring, no readback (AGENTS.md forbids readback in the frame loop).

---

## 14. Light grip (lightGrip.ts)

The key in hand, to play with the subsurface scattering:

- Shift + left drag on the canvas (window capture-phase listeners, so it wins over the orbit
  controls; pointer capture keeps the drag outside the canvas): from the current box centre
  direction, `azimuth = atan2(x, z)`, `elevation = asin(y)`; `azimuth -= dx * 0.008`, `elevation =
  clamp(elevation - dy * 0.008, -35 deg, 88 deg)`; back to a direction.
- The direction is written into the settings in the studio frame (undo the yaw), with the dark
  studio's side / front scaling undone, rescaled so its largest component is 7.9 (the slider
  range); `applyLighting` sets its length to keyDistance.
- Shift + wheel: `keyDistance *= exp(delta * 0.0015)`, clamped to 3..12.
- A marker shows where the box stands: an unlit square (face fff4ea at opacity 0.07 plus white
  edges, not tone mapped, no depth write) at the box centre, looking at (0, keyTargetY, 0), side
  `max(0.15, 1.2 keySize)`; visible while dragging and 0.8 s after the last move.
- The baked bounce, environment and backdrop do not follow. Swung behind the creature, the key
  crosses thin parts and walls through the shadow layers, which the fixed back light cannot show.
- Off in the comparison shots (must stay repeatable). There is no touch equivalent.

---

## 15. Finishing chain (OutputPass, SMAA, post/finish.ts)

OutputPass: Neutral tone mapping with the renderer's exposure, then sRGB. SMAA on the display
image (the depth-aware passes work from one depth sample per pixel and leave stair-steps and stray
bright pixels on silhouettes that the multisampled colour had smoothed; these crawl as things
move).

Finish, in display space, in this order:

1. Lateral chromatic aberration: `c = uv - 0.5`, `off = c * ab * |c| * 4` (grows with the square of
   the radius); red read at `uv - off`, blue at `uv + off`. ab = 0.002 (x0.35 on dark backdrops:
   fringes show three times as much there).
2. Softness: four bilinear taps at (+-0.75, +-0.75) texels (a 4 x 4 tent, about a Gaussian of
   sigma 1 px), mixed by soften 0.4. (Declined by our owner: crisp silhouettes.)
3. ASC CDL per channel: `pow(clamp(col * slope + offset, 0, 1), power)`; defaults slope (0.976,
   0.965, 0.998), offset (-0.013, -0.002, 0.007), power (0.931, 0.935, 1.039); per-shot values
   fitted on film frames.
4. Film look, mixed by uLook (1):
   - `x = max(col * density, 0)` (density 1);
   - S-curve per channel about pivot p = 0.57 with contrast k = 1.4: below p, `p (x / p)^k`; above,
     `1 - (1 - p) ((1 - x) / (1 - p))^k`;
   - shoulder above the knee K = 0.6, roll-off R = 0.45: `t = sat((y - K) / (1 - K))`,
     `y = K + (1 - K) t (1 - 0.5 R t)` (slope 1 at the knee; 1.0 lands at 0.91);
   - black level B = -0.045: `y = B + (1 - B) y` (1.0 lands at 0.906, 0.3 near 0.20);
   - saturation by luma (Rec. 709) L: `s = mix(0.6, 1, ss(0, 0.35, L)) * mix(1, 1.2, ss(0.5, 1, L))`,
     `y = L + (y - L) s`;
   - split toning: `wh = ss(0, 1, sat(L - 0.5 balance))` (balance 0); `y += 0.035 (1 - wh)(1 - L)
     hueTint(155 deg) + 0.013 wh L hueTint(0 deg)`, where hueTint(h) is the fully saturated hue h
     with its luma removed, normalised to unit length (teal shadows, faintly warm highlights);
   - clamp 0..1.
5. Global saturation about Rec. 709 luma, 0.97.
6. Vignette: `vc = c * (aspect, 1)`, `col *= 1 - 0.22 * ss(0.25, 1.05, 1.15 |vc|)`.
7. Grain: hash of `fragCoord + fract(7.31 time) * 917`, minus 0.5, times `grain (0.4 + 0.6 (1 -
   |2 lum - 1|))` (Rec. 601 lum: strongest in the mid-tones), grain 0.041.

Halation and bloom were tried and rejected: "the film shows no glow". The look was fitted on film
frames by statistics (luma percentiles, chroma per luma band, shadow and highlight tint, clipping,
backdrop level).

---

## 16. What we must build

### 16.1 Where we stand

Our frame (REALISM-PLAN section 3): about 2.9 ms on Apple Silicon WebGL2 and 1.3 ms on WebGPU,
plus about 1 ms since the DOF moved to full resolution (DECISIONS 2026-12-10). Integrated GPUs and
mid phones are about 4 times slower: our 16.6 ms budget leaves roughly 12 ms on Apple Silicon
WebGL2 and only about 3 ms of real room on an integrated GPU for everything below. The reference
spends 25 to 28 ms at 1.9 MP on its own machine: we cannot take it whole. Tiers decide.

Costs below are estimates for Apple Silicon WebGL2 at our high-tier resolution (pixel ratio 1.5,
about 2 MP); multiply by about 4 for integrated graphics. Each must be confirmed with `npm run
bench` before and after.

| Area | Reference | Ours (file:line) | Gap |
|---|---|---|---|
| Pass structure | shadows (2 lamps x 3 layers), G-buffer, depth prepass + MSAA colour, GI, SSS blur, DOF, motes, tone map, SMAA, finish | `render/pipeline.ts:50-52` one scene pass (colour + depth); `:140-207` DOF; `:211-213` motes; `:215-252` grade, SMAA, finish | no normals or element id, no ambient-share output, no prepass |
| Key light | 4 spot samples of a 5.5-unit box 6 units away, decay 2, cone 0.75 | `render/stage.ts:18` one DirectionalLight 5.2 (7.2 night, `:120`) | no falloff crown to foot, no area-light spread in highlights |
| Back light | directional 2.5, x0.5 dark, own soft shadow (disc tan 0.3) | `render/stage.ts:21`, `:43-48` rim 2.3, PCF radius 4, 1024 | shadowed already; plain PCF, no pole read |
| Floor bounce | hemisphere black / d8d0c4, 1 dark only | `render/stage.ts:25`, `:122` hemisphere 0 / 8a8078, 0.9 night | close; colour and level differ |
| Environment | dome 0.10 to 0.57 of (0.85, 0.86, 0.88), box 14 x 10 at 13.6 units radiance 5, card 0.9, strips 2 / 1.2 | `render/stage.ts:65-83` dome 0.015 to 0.22, box at 22.6 units radiance 3.2, card 0.35, strips 2.2 / 1.4 | box a quarter of the solid angle, dome much darker |
| Shadow maps | own dual layers, mid-depth comparison, perspective key fitted to subject box, 4096 / 2048 | `render/stage.ts:37-48`, `:90-113` three's shadows, orthographic fitted to a sphere of `reach`, bias -0.0015, normalBias 0.03, 2048 / 1024 / 512 by tier (`main.ts:19-23`) | bias tuning instead of mid layer; no back layer, so no thickness |
| Soft shadow | blocker search in world units with cone test, penumbra by similar triangles, 10 to 28 taps against the tangent plane | `render/softShadow.ts:27-53` comparison-only search (8 x 4 levels), texel-space radius up to texels/128, 12 taps, constant receiver depth | penumbra too narrow, self-shading on slopes at wide penumbrae |
| Diffuse model | pre-integrated Burley minus single scattering round a cylinder (LUT), inverse albedo, keep factor | `creature/flesh.ts:51-59` closed-form normalised wrap from `path / radius` | ours is a plausible stand-in; no colour-preserving albedo inversion, no table |
| Single scattering | 4-step quadrature inside a cylinder / sphere, HG g 0.5, IOR 1.4 | none | missing (the milky glow of fingers) |
| Back transmission | shadow-gated at the element's lit pole; crossed light from layer thickness (body) | `creature/flesh.ts:61-67` view lobe `pow(., 3)` times `exp(-2 r / path)`, not shadowed at the pole | glows where nothing lights it from behind |
| Painted depth | root at 0.3 to 0.6, deep colour inside bores and at tips, lip, heap, cavity closed forms | `creature/material.ts:117-120` root shade 0.85 to 1, `:91` body 0.85 to 1, `look.inner` unused (`:18`, `:34`) | most of the reference's depth is painted and we paint little |
| Baked light | capsule rays near field + occupancy far field + one bounce of colour (0.2); body under the coat | `creature/occlusion.ts:17`, `:49-77` `r^2/d^2` sum, `exp(-0.75 sum)`; applied with floors `material.ts:90` (0.15) and `:126` (0.1) | no far field, no bounce colour, floors keep gaps lit |
| Mottle | value noise, tone +-2.4 percent, roughness +-5.3 percent, ~46 cycles | `creature/material.ts:56`, `:80-83`, `:120-121` drift and mottle | equivalent |
| Glint clamp | 2.2 linear before resolve | none | SMAA cannot hide blinking glints: add (it is not a highlight clamp before DOF, it is a bound on sub-pixel spikes) |
| Screen-space GI / AO | bitmask, half res, 3 slices x 12, ambient share only | none | missing |
| Contact shadows | 8-step march towards the key | none | missing |
| SSS blur | separable 13 taps, per element, long tail | none | missing |
| DOF | 96-sample spiral scatter-as-gather, tiles, near-field composite, colours bounded 1.6 | `render/pipeline.ts:105-109` physical thin lens (better), `:120-131` polygonal aperture, `:149-175` tiles, `:181-207` gather | ours is ahead on the lens; missing the near-field layer (foreground veil) |
| Motes | 1100, own discs | `render/motes.ts` rewrite | done |
| Focus | CPU readback every 12 frames, exponential rack | `render/pipeline.ts:60-96` GPU spring, no readback | ours is ahead |
| Finish | aberration r^2, softness, CDL, fitted film look, saturation, vignette in display space, grain | `render/pipeline.ts:218-219` vignette before tone map; `:229-231` aberration r^2 fixed 0.0048; `:235-245` film curve (shoulder `0.25 (s - 0.6)^2`, black -0.045), split tone fixed; `:246-250` grain | close; no CDL, shoulder differs, vignette in linear, aberration not scaled on dark |
| Light grip | Shift drag / wheel, marker | none | missing; needs a touch gesture too (AGENTS.md rule 6) |

### 16.2 What to build, in order, with cost

Each item names the pieces of this document it rests on.

1. **Light rig numbers and the near soft box** (sections 2, 3). Replace `stage.ts:18` by one
   `SpotLight` with decay 2 at the box centre (direction about (-4.5, 6.2, 3.2), distance about 1.4
   times the subject diameter), cone 0.75 with penumbra 1, intensity `keyLight * distance^2`;
   rebuild the environment of `stage.ts:65-83` with the reference's dome and box geometry (box at
   about 13.6 units, radiance 5), which supplies the broad highlights that the four spot samples
   gave. Keep one light sample, not four: four samples cost four turns of the full physical BRDF
   (clearcoat, sheen) per fragment for a highlight spread the environment already gives. Dark
   studio gains as in 2.4. Cost: about 0.05 ms (a spot instead of a directional). Birth: none.
2. **Painted depth** (5.2, 5.3, 5.6 closed forms). Root shade `mix(0.3..0.6 by gene, 1,
   ss(0, 0.75, t)^1.4)` in `material.ts:117-120`; deep role in cavities and tips; lip gamma lift;
   cavity `1 - h/sqrt(h^2+4)` and its key factor (5.5) once elements have bores (FORM-NOTES);
   heap term for beads; remove the floors at `material.ts:90` and `:126`. Cost: a few ALU, under
   0.05 ms.
3. **Bake upgrade** (section 7): rays round the axis with the cosine-weighted Fibonacci fan, `block
   = 1 - t^2`, upward weight `0.3 + 0.7 y`, a 16-step occupancy far field, one bounce of colour at
   0.2 into indirect diffuse; the body pass with memo. Replaces `occlusion.ts:49-77`. Cost per
   frame: 0. Birth: estimated 50 to 150 ms more, spread by the existing 4 ms budget.
4. **Glint bound and ambient share**: clamp the flesh output at about 2.2 before resolve/SMAA, and
   write the ambient share (5.7) to an extra output of the scene pass (MRT: `pass().setMRT` with
   output and a second RGBA16F holding normal and id + visibility, as the G-buffer). One MRT
   attachment instead of the reference's separate G-buffer geometry pass. Cost: about 0.2 ms (one
   extra RGBA16F write at 2 MP). To verify in r187: MRT on the WebGL2 backend, and that the normal
   output sees our deformed normals.
5. **Subsurface model** (section 6). Generate the 64 x 96 half-float table once (offline into a
   48 KB binary in `public/`, or at start-up in a worker: tens of ms); replace the wrap in
   `flesh.ts:51-59` by the table lookup with the inverse-Burley albedo and the keep factor; derive
   the per-channel mean free path from the flesh colour (reach `hue^1.5`, mfp about 1.1 percent of
   the subject) in `flesh.ts:33-41`; add single scattering (4 steps, closed-form exits) on the coat,
   where we know the radius (`material.ts:124`); delete the view lobe `flesh.ts:61-67`. Cost: 6
   texture reads per light per fragment plus about 60 ALU ops per quadrature step: about 0.2 to 0.4
   ms for two lights. Medium tier: table only. Low tier: table only, no single term.
6. **Shadows as the reference reads them** (section 4). Steps, separable:
   - a. Perspective key map fitted to the subject's box every frame (4.2) instead of
     `stage.ts:90-113`'s sphere: cost nil.
   - b. Receiver tangent plane and slope term in our filter (4.3): replaces the constant `z` in
     `softShadow.ts:31`. Cost nil, removes self-shading on slopes.
   - c. Blocker search in world units with the cone test and similar-triangle penumbra (4.4),
     search 0.22, widest 0.3. Needs raw depth reads: since raw reads of a comparison-bound depth
     texture are unreliable on our fallback (softShadow.ts:8-12), render the front layer as linear
     depth into an R16F/R32F colour target and keep the comparison layer separate. Cost: high tier
     12 search + 10 to 20 taps about 1 to 1.5 ms; medium 8 + 10 about 0.6 ms; low as today.
   - d. Back layer and mid-depth merge (4.1): one more depth-only geometry pass per lamp plus a
     full-screen merge at map size. Cost: about 0.3 to 0.5 ms at 2048 for the key, half for the
     rim. Gives bias-free shadows and the thickness for crossed light.
   - e. Shadow read at the lit pole (6.5, 8 search, 20 taps, minimum blur 0.06 to 0.12), key and
     rim: about 0.8 to 1.2 ms. High tier only; medium uses the surface visibility for the pole.
   - f. Crossed light through walls (4.5), body only: 12 taps x 2 reads, about 0.3 to 0.5 ms. High
     tier only.
   With custom shadows, three's own maps on key and rim go off (`stage.ts:33`, `:38`, `:44`) and
   the flesh lighting model applies visibility per light. To verify in r187: how
   `LightingModel.direct()` lets us tell the key from the rim (light node in the input, or two
   material-level visibility nodes the model multiplies in by light). The depth-only shadow
   materials must reuse each material's `positionNode` so they follow the motion.
7. **Finish alignment** (section 15), `pipeline.ts:215-252`: vignette after the curve in display
   space (0.22), aberration scaled by 0.35 on dark backdrops, the reference's knee shoulder and the
   per-shot CDL hook, saturation by luma with the same breakpoints. Cost: nil.
8. **Light grip** (section 14): Shift drag and Shift wheel on desktop, and for touch a two-finger
   long press then drag (or a dedicated handle that appears on long press), the soft-box marker
   unlit and outside the shadow and G-buffer passes. Writes the key direction in the studio frame.
   Cost: nil per frame; the shadow fit (6a) must follow the key, which it does every frame.
9. **Contact shadows** (9.3), 8 steps at full or half resolution, towards the key, 0.12 world
   units: about 0.2 to 0.3 ms. High and medium.
10. **Bitmask GI and AO** (9.1 to 9.3) on the ambient share only, half resolution, 3 slices x 6
    steps x 2 sides, 7-tap bilateral blur both ways, 3 x 3 depth-aware upsample. Popcount: GLSL ES
    3.0 has no bit-count built-in, so on the WebGL2 fallback use the shift-and-mask (SWAR) count
    with uint ops (check whether r187's TSL offers a count-bits node that lowers to that). Cost:
    about 0.6 to 1.0 ms. High tier only.
11. **SSS blur** (section 10), separable 13 taps, per element id, long tail, highlights kept: about
    0.6 to 0.9 ms. High tier only. Owner's bar: silhouettes must not widen (the blur already stops
    at depth edges and other elements).
12. **DOF near field** (11, step 4 and 5): add the foreground layer composite to our gather
    (`pipeline.ts:197-204`): one more accumulator, nil cost. Keep our unclamped highlights and
    physical lens.

Depth prepass (section 8) becomes worth it once items 5 and 6 make the flesh shader heavy: one
more geometry pass (about 0.3 ms) that saves shading every hidden coat fragment. Measure the
overdraw first.

### 16.3 Budget per tier (estimates, Apple Silicon WebGL2; integrated about x4)

| Tier | Items | Added | Frame (today about 3.9 ms) |
|---|---|---|---|
| low | 1, 2, 3, 4 (clamp only), 5 (table, no single), 6a, 6b, 7, 8 | about 0.3 ms | about 4.2 ms (17 ms integrated, the pacer lowers resolution) |
| medium | low + 4 (MRT), 5 full, 6c (8 / 10), 6d (key), 9, 12 | about 2 ms | about 6 ms |
| high | medium + 6c (12 / 10 to 20), 6d (rim), 6e, 6f, 10, 11, prepass | about 5 to 7 ms | about 9 to 11 ms on Apple Silicon; integrated GPUs never stay on high |

Order of work: 1, 2, 7 and 8 (numbers and painting, nothing per frame), then 3 (birth), then 5
and 6 (the material and its shadows, the heart of the look), then 4, 9, 10, 11, 12. Every render
change: `?webgl` and default backend, no console errors, bench numbers in the commit, a dated line
in DECISIONS.md for each choice someone could ask "why?" about (one light sample instead of four,
table shipped as a binary, unclamped DOF highlights kept against the reference).
