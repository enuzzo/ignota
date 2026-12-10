# Realism plan: lights, shadows, colour, richness

Studied on 2026-12-10, after the owner said the reference (drschizzo/creatures) still looks more
photographic than ours in light, shadow, palette, colour and richness. Study only: techniques
and numbers are described in our own words, no reference code is copied or translated.

Sources: reference `src/stage.ts, studio.ts, settings.ts, flesh.ts, ssProfile.ts, shadows.ts,
bake.ts, post/*, palettes.ts, shots.ts, creature/*`; ours `src/render/*, src/creature/*`;
reference captures (refshots, refforms) against ours (review/shots2, `pack-*` newest, `pal-*`,
`snow-*`, `pcss-*`).

## 1. Measurements

Subject pixels only (pixels whose colour differs from the frame border's median), display values
0..1, luma Rec. 709. "Highlight sat" is the mean HSV saturation of the brightest quarter of the
subject. "Bands" is mean subject luma (0..255) in five horizontal fifths of the subject, top to
bottom.

| | Reference | Ours |
|---|---|---|
| Light studio, subject luma p10 / p50 / p98 | 0.13 to 0.42 / 0.56 to 0.70 / 0.80 to 0.86 | 0.40 to 0.66 / 0.83 to 0.86 / 0.94 |
| Close-ups, luma p50 / p98 | 0.22 to 0.45 / 0.73 to 0.82 | 0.09 to 0.24 (dark) / 0.61 to 0.79 |
| Brightest subject value | about 0.86, never higher | 0.94 to 1.0 |
| Highlight sat, pale creatures | 0.03 to 0.11 (cream, near white) | 0.35 to 0.49 (saturated pink, orange) |
| Bands, dark studio | helix 171 / 145 / 79 / 54 / 63 (film frame: 171 / 129 / 68 / 45 / 47) | 77: 54 / 55 / 60 / 40 / 33, 4821: 56 / 53 / 53 / 56 / 35 |
| Share of dark studios | 5 of 12 palettes, default light | `night` chance 0.6 (genome.ts:162) |
| Flesh main colour, OKLCH | L 0.91 to 0.95, C 0.005 to 0.03, hue 70 to 90 (cream) in 8 of 12 | L 0.80 to 0.93, C 0.022 to 0.092, any hue (palette.ts:86-88) |
| Backdrop hue | always cool grey, hue 211 to 292, C 0.003 to 0.013 | complement of the flesh hue, C 0.006 to 0.008 (palette.ts:95-97) |

Read: in the light studio we are about one stop hot and flat (no deep tones inside the subject,
whites at paper white); in the dark studio we are about 1.5 stops dark and still flat top to
bottom; and our pale creatures are not pale in the picture, their highlights carry colour where
the reference's go to cream.

## 2. Findings, area by area

### 2.1 Key light geometry

Reference: the key is an area light, a soft box about 5.5 units wide (half size 2.31, samples at
plus or minus 0.6 of it) only 6 units from a subject 4.4 units across, high left and a little in
front (direction about (-4.5, 6.2, 3.2), elevation about 48 degrees), colour fff4ea. It is
sampled by four spot lights with inverse-square decay, a 0.75 rad cone with full penumbra aimed
at the subject's centre height. Because the lamp is that close, irradiance falls by 2 to 4 times
from the near top of the subject to its far foot, and the cone adds a further fall towards the
bottom. The per-shot tuning pushes this further (key at 3.2 units, cone 0.55 rad aimed above
centre) to match the film's top-to-foot luminance 171 to 47.

Ours: `key` is a `DirectionalLight` (stage.ts:18, position stage.ts:35). Same irradiance over the
whole creature: no gradient at all.

Visible effect: our forms are lit evenly from crown to foot (bands 54 / 55 / 60 / 40 / 33). The
reference's crowns glow and its lower parts sink into soft shade, the single strongest cue that
reads as "studio photograph".

### 2.2 Light ratios, exposure

Reference (light studio, exposure 1): key 5.5 at the subject centre, back light 2.5
(directional, white, shadowed), environment 0.4, no other ambient. Dark studio: key x1.4 (7.7),
environment x0.55, back light x0.5 (1.25), key swung a little to the side, plus a floor bounce:
a hemisphere light that is black above and warm grey (d8d0c4) below, intensity 1. Back to key:
0.45 light, 0.16 dark. Estimated key to shadow-side ambient: about 12 to 1 light, 25 to 1 dark.

Ours: key 2.3, exposure 1.35 (stage.ts:18, :30), so 3.1 effective; rim 1.5 light, 2.2 night
(stage.ts:127), so 2.0 and 3.0 effective; a hemisphere fill, white over 8a8078, 0.5 light, 0.16
night (stage.ts:23, :124) lighting every face from every side; environment 0.45 / 0.32
(stage.ts:126). Back to key: 0.65 light, 0.96 night. Key to shadow-side ambient: about 4.6 to 1
light, 9 to 1 night.

Visible effect: in the light studio the fill lifts every shadow, so the subject is a flat pale
mass (p10 0.40 to 0.66 where the reference has 0.13 to 0.42). In the dark studio the rim is as
strong as the key and carries the picture from behind: edges glow, fronts are dim (mean 55/255).
The reference learnt the same lesson ("ambient, bounce and back light each lit as much as the
key"); we have it written in REFERENCE-NOTES.md section 6 but our numbers still break it.

### 2.3 Environment (IBL)

Reference: a PMREM of a graded dome (walls 0.85 grey times 0.12 at the bottom to 0.67 at the
top), a 14 x 10 soft box at radiance 5 only 13.6 units away (about 0.76 sr), a cool front card
(f4f6ff) at 0.9, two rim strips behind at 2 and 1.2. Intensity 0.4.

Ours: dome 0.015 to 0.22 (stage.ts:73), soft box 14 x 10 at radiance 3.2 but 23 units away
(about 0.26 sr, stage.ts:83), fill card 0.35, strips 2.2 / 1.4. Intensity 0.45 / 0.32.

Visible effect: the reference's soft box is about four times larger in reflections and carries
about 4.5 times more energy: rounded elements show one broad satin highlight that turns with
the form (the anemone and straws close-ups). Ours gives small, distant glints, so a pale element
reads as chalk or plastic depending on roughness, and the missing light is made up by the
hemisphere fill, which has no direction.

### 2.4 Shadows and their softness

Reference: own dual-layer shadow maps (key 4096, back light 2048), area-light PCSS: blocker
search of 12 lookups inside a world-space radius of 0.22, penumbra half-width up to 0.3 world
units (7 percent of the subject), 10 to 28 comparisons against the receiver's tangent plane. The
back light is a disc of angular radius tan 0.3 and casts its own soft shadow. A second soft
shadow read at the element's lit pole drives the light that wraps round inside it.

Ours: one key map 2048 (main.ts:18), our comparison-only PCSS (softShadow.ts): 8 x 4 search
taps within `most` texels, 12 filter taps. `most` is texels / 128 = 16 texels (stage.ts:109),
about 0.04 world units on a 5-unit map: one seventh of the reference's widest penumbra, and the
blocker search never looks further than that. Rim shadow is plain PCF (stage.ts:42-46).

Visible effect: shadows the coat casts on the body and on other elements stay nearly hard once
the gap passes about 0.4 mm. The reference's cast shadows open into wide soft pools, the look of
a big soft box.

### 2.5 Subsurface model and its colour

Reference: Lambert is replaced by a pre-integrated diffusion profile (Burley profile with its
single-scattering share removed, integrated round a cylinder of radius rho mean free paths,
eight albedo rows in a small half-float table). Mean free path is 0.05 world units on a
4.4-unit subject (1.1 percent of its size), split per channel by the flesh's own normalised
colour raised to 1.5: a green creature scatters green, a pink one pink. The single-scattering
albedo is solved from the painted colour so the lit face keeps exactly that colour (an inverse of
the albedo fit), and what the multiple scattering loses is given back ("keep" factor). Single
scattering is added along the line of sight inside each element (4 steps, Henyey-Greenstein
g = 0.5, IOR 1.4). Light crossing a wall comes from thickness between the two shadow layers,
only where the key is blocked. A throat brightens by its own closed-form interreflection. A
separable screen-space blur (2 x 12 taps, radius 0.03, amount 0.53, wider for warm channels)
softens shadow edges inside each element only.

Ours (flesh.ts): wrap per channel from a fixed mean free path (0.11, 0.05, 0.03) world units
(flesh.ts:21), red-dominant whatever the creature, 2.7 percent of a 4-unit creature in red; the
wrap `pow((x + w) / (1 + w), 1 + w)` with w up to 1.4 (flesh.ts:39-40) is not normalised, so at
the terminator it returns 0.27 where Lambert returns 0, and adds about 30 percent of energy on a
thin element; the transmitted lobe is a view-dependent `pow(., 3)` lobe tinted by a fixed warm
colour (1, 0.6, 0.45) (flesh.ts:23, :45-50), strength 1.2 times `glow` up to 1.2 at the tips
(material.ts:125), unshadowed by the rim's own map at the far side. `palette.inner` is computed
(palette.ts:93) and copied to `look.inner` (material.ts:34) but never used in shading.

Visible effect: every creature gets orange-red terminators and orange halos on its silhouette
(the yellow-green fronds of 4821 have orange edges, the pink coat of 77 glows salmon at the
tips), colours drift warm and saturated in the shade, and thin elements lose their shading
(nearly the same brightness all round), which reads as painted clay rather than translucent
tissue.

### 2.6 Material values

Reference: roughness 0.46 to 0.72 (most 0.5 to 0.6), clearcoat 0.05 to 0.18 at roughness 0.35
to 0.6, sheen 0.05 to 0.12 white at roughness 0.55, specular 1, metalness 0; slow mottle of tone
(16 percent) and roughness (2.2 times that) at about 46 cycles over the subject; nacre has
iridescence. Root darkening per element painted in the vertex colour (`baseOcclusion` 0.3 to
0.6: roots at 30 to 60 percent of the colour, full by three quarters of the length). Hollow
elements: deep colour inside the bore, the rim's lip paled by a gamma lift.

Ours: roughness 0.62 to 0.8 body, 0.5 to 0.7 coat; clearcoat 0 to 0.2 at 0.45; sheen 0.08 at
0.7 (material.ts:68-71, :83, :121). These are already in the reference's range: material
constants are not the gap. The gap is in what is painted: our root shade is 0.85 to 1.0
(material.ts:119), the body 0.85 to 1.0 (material.ts:91), no deep colour, no cavities, no lip.

### 2.7 Ambient occlusion stack

Reference, four layers: (1) birth bake per element at root and tip, 20 cosine-weighted rays
against neighbouring capsules (near field) plus a march through a coarse occupancy grid of the
whole creature (far field: folds facing each other sink into coloured shade), with one bounce of
the neighbours' colour (strength 0.2); (2) closed forms per fragment for the inside of a bore
(share of sky seen h radii below the rim) and for beads resting on a heap; (3) screen-space
visibility-bitmask AO and one-bounce GI at half resolution (ao 0.7, gi 0.25, radius 0.89),
applied only to the ambient share of each pixel (stored in the colour's alpha); (4) screen-space
contact shadows towards the key (strength 0.29, length 0.12). Baked visibility multiplies the
indirect diffuse fully and 85 percent of the indirect specular.

Ours: birth bake from capsules, `r^2 / d^2` per capsule within half an element length,
`exp(-0.75 * sum)` (occlusion.ts:17, creature.ts:196), at root, middle and tip; applied with a
floor of 0.15 (body) and 0.1 (coat) on the ambient (material.ts:90, :126) and 15 percent on
colour. No far field, no bounce colour, no screen-space term, no contact shadows.

Visible effect: crevices between packed elements are dark only near the body; whole folds and
the space between arms do not sink; the hemisphere fill (2.2) then lifts them again. The
reference's coat has black gaps with tips standing out, which is what gives it depth.

### 2.8 Post chain

Reference order: AO and GI, subsurface blur, depth of field (colours clamped at 1.6), motes, tone
map (Neutral, exposure 1), SMAA, then in display space: radial chromatic aberration (0.002,
growing with the square of the radius, a third as much on dark backdrops), a 1 px softening
(declined for us: the owner wants crisp silhouettes), a per-channel CDL (slope 0.976 / 0.965 /
0.998, offset -0.013 / -0.002 / 0.007, power 0.931 / 0.935 / 1.039), then a fitted film look:
power S-curve of contrast 1.4 about a pivot of 0.57, a shoulder from 0.6 with roll-off 0.45 (so
input 1.0 lands at about 0.91), black level -0.045 (input 0.3 lands at 0.20, input 0.1 at 0.01),
saturation by luma (0.6 in the shadows, 1.2 in the highlights), split toning (teal shadows, hue
155, 0.035; warm highlights 0.013), global saturation 0.97, vignette 0.22, grain 0.041 strongest
in the mid-tones. No bloom, no halation (tried and rejected: "the film shows no glow").

Ours (pipeline.ts): vignette 0.28 in linear light before tone mapping (:215-220), Neutral at
exposure 1.35, SMAA, aberration 0.0024 linear in the radius whatever the backdrop (:228-229),
a soft S (slope 1.12 mixed at 35 percent, black -0.012) that keeps input 1.0 at about 1.0 and
input 0.1 at 0.06 (:232-233), saturation 0.88 to 1.1 by luma, cool darks (:234-236), grain
0.035 (:238-242).

Visible effect: our whites reach paper white and our shadows stay open, so the tonal scale is
short at both ends; the reference's print-like shoulder keeps whites cream and never clipped,
its toe crushes the deep gaps to black. On dark backdrops our colour fringes show on every
bright edge.

### 2.9 Palette roles and how colour is laid on

Reference: twelve hand-picked palettes of four roles plus a backdrop: p1 main (light palettes:
L 0.91 to 0.95, C under 0.03, cream to warm white), p2 secondary for zones and bands (C 0.02 to
0.14), p3 accent at tips (often a cool violet or blue, C 0.05 to 0.23, in small doses), p4 deep
(L 0.26 to 0.62, used inside bores, at roots, under heaps). Colours are mixed towards white a lot
(lerps of 0.25 to 0.78 towards white for bodies and bases), every element varies by only 1.5 to
3 percent, zones follow slow fbm fields, root-to-tip gradients per element. Backdrop always a
cool blue-grey of very low chroma behind a warm cream subject: temperature separation, not hue.

Ours (palette.ts): skin C up to 0.092 at any hue (:86-88), mark L - 0.14 and C up to 0.12
(:89), tip C 0.08 to 0.14 at L 0.78 to 0.88 (:90), no deep painted role (inner is light colour
only, unused), backdrop tinted by the complement of the flesh (:95-97); the pattern is mixed in
a gamma space with sharp sine bands (material.ts:41-62), so a contrast of 1 paints hard stripes
of two saturated colours (31337).

Visible effect: our "pale" creatures render as candy (pink, green, cyan, striped), the reference
renders as tissue with one accent. Without a deep role nothing inside the subject is darker than
its shading.

### 2.10 Creature richness

See FORM-NOTES.md for structure (body plans, zones, hierarchy, scale classes, carpet). For the
photographic read in particular, three things weigh most: the reference's elements end blunt
(clubs, round heads, open tubes with a dark bore and a pale lip, cups), ours end in points
(elements.ts:19, taper to 0.28 and a point): points read as thorns or plastic spikes; root
darkening and cavities (2.6); and 2 000 to 16 000 instances in several size classes with a grain
carpet under everything, where ours is one coat of one kind.

### 2.11 Motes

Reference: 1 100 motes, sizes 0.008 to 0.08 units, faint. Ours: up to 240 (main.ts:18), power
law sizes (motes.ts:48) but the near ones draw large, bright nine-sided discs on dark backdrops
(pack shots): the polygon outline reads as a lens-flare effect, not as marine snow.

## 3. Ranked interventions

Ranked by visible gain per frame millisecond. Costs are for Apple Silicon WebGL2 (our frame
today: 2.9 ms; WebGPU 1.3 ms); multiply by about 4 for an integrated Intel GPU. Every change is
checked with `?webgl` and the default backend, with `npm run bench` before and after, and with
the capture script that produced review/shots2 (same seeds 77, 4821, 482998, 31337, 1203,
90210, full and close).

Measuring tool for all items: the subject statistics of section 1 (subject mask by distance
from the border's median colour; luma percentiles; highlight saturation; five vertical bands).
Keep it in `tools/` as a small script that reads the capture folder, so every step has numbers.

### 1. Light ratios: the key carries the picture (0 ms)

Change, stage.ts: raise the key to about 5 to 5.5 and bring exposure to about 1.0 (stage.ts:18,
:30); remove the hemisphere fill from the light studio (stage.ts:23, :124) and in the dark studio
turn it into a floor bounce only (sky black, ground warm grey, about 0.8 to 1); rim to about 0.45
of the key in the light studio and 0.15 to 0.2 in the dark one, white rather than blue
(stage.ts:21, :127); in `setStudio` add a key gain for the dark studio (about 1.4) and drop the
environment there to about 0.55 of the light value.

Expected look: shadow sides fall to about a tenth of the lit side, forms model; dark-studio
subjects get bright, lit fronts with a thin rim instead of glowing edges.

Cost: none (one light term fewer in the light studio).

Verify: with the key at 0 the subject should be nearly black except for rim and environment
reflections (the reference's own test). Light studio p10 of the subject 0.13 to 0.35; dark studio
top band 140 to 180 of 255.

### 2. Scatter in the creature's own colour, energy-conserving wrap (about 0.02 ms)

Change, flesh.ts and material.ts: derive the per-channel mean free path from the flesh colour
(normalise the colour by its largest channel, raise it to about 1.5, times a base path of about
1 percent of the creature's size, so 0.04 world units, not 0.11); normalise the wrap so its
integral over the sphere equals Lambert's (divide by `1 + w` once more, or use the
pre-integrated form with a fixed normalisation); colour transmitted light with the creature's
`inner`/deep colour instead of the fixed (1, 0.6, 0.45) (flesh.ts:23), and gate it by the rim's
shadow taken at the far side of the element (a second shadow read with the element radius as
offset) instead of a pure view lobe; cut `transmit` to about 0.5 and the tip `glow` to at most
1 (material.ts:125).

Expected look: no orange edges on green, blue or pink creatures; terminators turn in the flesh's
own hue; thin elements keep a lit and a shaded side; glow through only where the rim really
crosses thin flesh.

Cost: one extra shadow lookup for the rim per fragment on thin parts, under 0.05 ms.

Verify: on 4821 the hue of silhouette pixels (outer 3 px of the subject) within 20 degrees of
the flesh's hue (today: orange against yellow-green); lit-to-shade ratio across a coat element
at least 3 on a close-up.

### 3. Key as a near soft box with real falloff (about 0.02 ms)

Change, stage.ts: replace the directional key by a `SpotLight` with decay 2 at about 1.4 to 1.8
times the subject's diameter from its centre (keep the direction (-5, 8, 5.5)), cone half angle
about 0.6 rad with full penumbra, aimed a little above the centre; set its intensity so the
centre receives the irradiance of item 1. Re-fit its perspective shadow camera to the subject in
`fitShadow` (stage.ts:95) and make softShadow.ts work in linear depth (linearise the comparison
depth with the shadow camera's near and far, or keep the steps small enough that perspective
depth is near linear over the subject). Fallback if the spot shadow misbehaves on WebGL2: keep
the directional shadow and multiply the key's colour by an analytic inverse-square and cone
factor from a virtual lamp position in the flesh lighting model.

Expected look: crowns bright, foot in soft shade, a gradient across every element, as in the
reference's frames.

Cost: same light count and map size: about 0.02 ms.

Verify: five bands top to bottom with a top to bottom ratio of 2 to 3.5 (film frame 3.6; ours
today 1.2 to 1.6).

### 4. Film curve with a shoulder and a toe, split toning (under 0.02 ms)

Change, pipeline.ts:232-236: replace the soft S by a power S-curve about a pivot near 0.57
(contrast about 1.4), a quadratic shoulder from 0.6 so that 1.0 lands near 0.9, a black offset
near -0.045; saturation by luma 0.6 in the shadows rising to 1.1 or 1.2 in the highlights; split
toning teal in the shadows (hue about 155, strength 0.03), barely warm in the highlights; move
the vignette to display space (0.2) after the curve; scale the chromatic aberration with the
square of the radius and by a third on dark backdrops (pipeline.ts:228).

Expected look: cream whites that never clip, deep gaps that go to black, mid-tones with body;
no colour fringes on dark studio edges.

Cost: arithmetic in an existing pass.

Verify: no subject pixel above 0.92; light studio p98 0.78 to 0.88, p50 0.5 to 0.7; close-up p2
under 0.05.

### 5. Palette: cream flesh, one accent, a deep role, cool grey studio (0 ms)

Change, palette.ts and genome.ts: for about 70 percent of creatures put the main flesh at L 0.90
to 0.95 and C 0.005 to 0.035, hue pulled towards cream (70 to 90) by about half; keep the
current mid-toned "deep animal" class at about 20 to 30 percent; cap the pattern colour's chroma
at about 0.08 and mix it towards the flesh; accent (tip) C 0.05 to 0.15 but in small doses (as
today); add a deep role at L 0.3 to 0.55 (C 0.03 to 0.2) for roots, cavities and the insides of
folds (see item 6); backdrop always cool grey, hue 220 to 260, C 0.003 to 0.012, whatever the
flesh (palette.ts:95-97); `night` chance 0.6 to about 0.4 (genome.ts:162); soften the bands of
the pattern (material.ts:44, wider `soft` minimum) so stripes never read as paint. Mixing towards
white is the main tool: most colours the reference paints are a role colour lerped 25 to 55
percent towards white. This changes how existing seeds look, not their genes: needs a dated line
in DECISIONS.md.

Expected look: tissue, not candy; the accent and the deep colour carry the identity; warm
subject on a cool grey, as in studio macro.

Cost: none.

Verify: highlight saturation of the subject at most 0.12 on pale creatures (reference 0.03 to
0.11, ours today 0.35 to 0.49); a contact sheet of 24 random seeds on one page.

### 6. Painted depth: root shade, deep colour, stronger baked occlusion (0 ms per frame)

Change, material.ts and occlusion.ts / creature.ts: darken each element's colour towards its
root (30 to 60 percent of its colour at the root, full by about three quarters of the length,
shared by gene so creatures differ) instead of the 0.85 floor (material.ts:119); mix in the deep
role where the baked visibility is low; apply baked visibility to ambient light with no floor
(material.ts:90, :126; today 0.15 and 0.1); raise the occlusion strength (occlusion.ts:17) and
widen the capsule reach to about one element length (creature.ts:196); add a far field: a coarse
occupancy grid (for example 24 cubed over the subject) marched along 8 to 12 directions per
sample, so folds and the space between arms sink as a whole; optionally return a little of the
neighbours' colour as one bounce (the reference uses 0.2).

Expected look: black gaps between packed elements, tips standing out of their own shade, whole
folds in soft coloured shade.

Cost: none per frame; birth work grows by roughly 20 to 60 ms, spread over frames by the
existing 4 ms budget.

Verify: close-up black share (luma under 0.05) 5 to 20 percent of the subject (reference 2 to
21, ours 0.1 to 3 on light creatures); birth time in the debug overlay stays under 250 ms total.

### 7. Environment: a big, close soft box and a lighter dome (0 ms per frame)

Change, stage.ts:70-88: bring the soft box to about 13 to 14 units at the key's side (it then
subtends about 0.7 sr), radiance about 5; lift the dome to about 0.1 at the bottom and 0.55 at the
top of a pale grey; add a dim cool front card (about 0.9, slightly blue) opposite the key; keep
the two strips behind. With item 1 removing the hemisphere fill, the environment becomes the only
ambient, and baked occlusion (item 6) gates all of it.

Expected look: one broad satin highlight that turns with each rounded form (anemone and straws
close-ups), consistent with the key's direction; no small plastic glints.

Cost: PMREM at start-up only.

Verify: on a close-up of round elements, the specular highlight covers 10 to 25 percent of each
lit head and moves with the camera.

### 8. Wide soft-box penumbrae (0.1 to 0.3 ms)

Change, softShadow.ts and stage.ts:104-111: express the blocker search radius and the widest
penumbra in world units (search about 0.2, widest half-width about 0.25 world units, so 5 to 7
percent of the subject) converted to texels per map; raise the filter to 16 taps on high and 20
on the largest penumbrae, keep 12 on medium and 8 on low; spread the search taps over two rings
so near blockers are not missed. Give the rim its own soft filter at a lower tap count (it is a
large lamp too).

Expected look: shadows of the coat on the body open into broad soft pools, contact shadows stay
crisp at the root.

Cost: about 0.1 to 0.3 ms on high (WebGL2, Apple Silicon); tiered.

Verify: on 77 close, the penumbra width of a cast shadow 1 mm from its caster against 5 mm from
it should differ at least 3 times; bench numbers per tier in the commit.

### 9. Blunt and hollow element ends (about 0 to 0.05 ms)

Change, elements.ts:17-35 and material.ts: add element profiles that end round (club with a
round head, finger with a hemispherical tip, open tube with a bore and a rounded lip, cup) and
make the tapered point a minority; carry a cavity coordinate in the geometry so the inside of a
bore takes the deep colour and a closed-form "sky seen from h radii below the rim" darkening; pale
the lip a little (gamma lift). This joins FORM-NOTES.md item 5.

Expected look: elements read as soft living tissue; dark bores with pale rims are among the
strongest realism cues of the reference (straws, trompe).

Cost: vertex count about the same; a few ALU in the fragment.

Verify: side by side close-ups of the same seed before and after; no element tip thinner than
one pixel at the default framing.

### 10. Calmer motes (0 ms, or a small saving)

Change, motes.ts:48, :88: cap a near mote's disc at about 1.5 percent of the frame height, lower
the brightness of out-of-focus discs on dark backdrops by about half, round the polygon (bokeh
of specks this faint shows no blade edges), raise the count of tiny in-focus specks instead.

Expected look: marine snow you notice second, not a flare effect.

Cost: none.

Verify: in dark-studio full shots no mote disc brighter than 0.35 display.

### 11. Contact shadows and ambient-only screen-space occlusion (0.4 to 0.8 ms, high tier)

Change, pipeline.ts and flesh: write the ambient share of each pixel to a second output (or the
alpha of the scene colour); at half resolution, march 8 to 12 steps of the depth buffer towards
the key over about 0.1 to 0.15 world units (contact shadows, applied to the key share) and run a
horizon or bitmask AO with 2 to 3 slices (applied to the ambient share only); depth-aware blur
and upsample.

Expected look: sharp dark lines where elements touch and lean on each other, which the shadow
map cannot resolve at that scale.

Cost: about 0.4 to 0.8 ms Apple Silicon WebGL2, 1.5 to 3 ms integrated: high tier only, off
below.

Verify: bench per tier; close-ups with and without; no halo around silhouettes in front of the
backdrop.

### 12. Screen-space subsurface blur inside each element (0.5 to 0.9 ms, high tier)

Change, pipeline.ts: separable two-pass blur of the lit colour, world-space radius about 0.03
units, wider for red than blue, stopped at depth edges and at element boundaries (element id in
the second output of item 11), with a weak long tail.

Expected look: shadow edges fade into the flesh, the milky look of the reference's fingers.

Cost: about 0.5 to 0.9 ms Apple Silicon WebGL2, 2 to 3 ms integrated: high tier only.

Verify: bench per tier; silhouettes stay crisp (owner's bar): compare the outer edge profile of
an element before and after, it must not widen.

## 4. Order of work

Items 1 to 5 are numbers and a few lines each, cost nothing per frame and together change most
of the picture: do them first, one commit each, with captures and section 1 statistics after
each. Item 6 next (birth work only). Items 7 and 8 complete the studio. Item 9 belongs to the
form work of FORM-NOTES.md. Items 11 and 12 come last and only on the high tier, after the bench
shows headroom on an integrated GPU.

What not to do, from the reference's own history: no hand-made glow terms (they hid the physical
ones), no studio that turns with the camera, no glossy clearcoat above about 0.2, no halation or
bloom (the film shows none), no softening of the final image (our owner wants crisp edges).
