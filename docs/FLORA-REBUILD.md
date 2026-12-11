# Flora rebuild, round 11 (2026-12-11)

The owner asked for a restart from scratch: "we are not making the same flower, we are not following a
pattern, do not be afraid to start over". The method, for each plant:

1. Codex describes the reference minutely in 3D, centre first, then piece by piece
   (`docs/flora-specs/<plant>.txt`, D = the flower or head diameter).
2. Each piece below says how it is rebuilt to match, and how the code checks it.
3. Description, code and render are compared; a piece that does not match is rebuilt, not tuned.
4. An independent Claude subagent and an independent Codex run judge the render against the reference
   before the owner sees it, and list what is still missing.

Units: one plant unit is the garden's world unit; D is given per plant.

## Lantern (review/flora/ref-lanterna.jpg), D = 0.9

What made round 10 read as "a fiery ball": a glowing orange boss of grains (bead emission), a warm heart
glow pouring out of every petal root, and an orange-filled throat. The reference has none of these: its
centre is a dark red cushion dusted with pale papillae, on an olive column, inside a blue flower.

| Piece | Reference (spec) | Rebuild |
| --- | --- | --- |
| Stigma crown | one low lobed cushion, 0.19 D wide, 0.08 D thick, 8 to 11 scalloped lobes below; #A32B32 base to #F98A9B top; low warm emission | lathe from the spec profile, oval 1.12:1, lobes as a radial displacement fading above the shoulder; own `crown` material, no glow but a faint warm upper half |
| Papillae | 650 to 850 tiny pink-to-white beads on top, 0.002 D; 90 to 130 coarser red grains on the underside fringe | two instanced bead sets placed on the crown's surface by its profile; pink-white tips, only a few above bloom |
| Style | olive ribbed column, 0.28 D tall, 0.04 to 0.12 D wide, #405441 to #BB7863 | ribbed lathe, opaque `style` colours in the crown material |
| Stamens | 28 hair-thin filaments (0.002 to 0.005 D), staggered heights 0.17 to 0.48 D, curving out; rose to vermilion | one sweep each along its own spline (two row heights), merged into one static-per-bloom instance set |
| Anthers | flattened capsule, 0.012 to 0.026 D long, attached underneath halfway along, each turned its own way | one capsule mesh, instanced at each filament tip, aimed across the filament |
| Petals | 7 in one imbricate whorl, narrow claw, widest at 0.67 of length, shallow U, thin (0.003 to 0.008 D), wavy margin | slab petals 4x thinner; spiral order, each petal lifted just above the ones before it (lift solver), proven by tools/petals.mjs |
| Petal light | warm throat mask gone by 0.42 of length; 500 to 800 speckles; satin blue body; light only through thin margins | gel material: heart band narrowed, body denser, rim only on margins |
| Stem, sepals | dark blue-green peduncle (#142628 to #2F514E), 5 to 7 sepals under the receptacle | dark stem, sepal ring |
| Leaves | 4 to 6 broad leaves on petioles up the stem, 125 to 150 degrees apart; dark blue-green | leaves halfway up the stem (owner, soils round 3) plus a few basal ones that never dip below the ground; `bed` radius on the root |

## Tuft (review/flora/ref-ciuffo.jpg), D = head diameter

What made round 10 "worse": every ray was a lathed flute, a tube open at both ends, so each stem read
as hollow ("holes"); and the head was a spray of thin pins, not a bowl of straps.

| Piece | Reference (spec) | Rebuild |
| --- | --- | --- |
| Throat | luminous domed floor 0.17 D, white-pink, emission peak around r 0.035 to 0.065 D; three pink tongue lobes | lathe floor plus three instanced tongues |
| Collar | flared pink receptacle with 6 to 7 scallops, rolled lip, narrow neck 0.035 D; emission rising to the lip | lathe from the spec profile, scallops above z 0.05 D; carries on from the stalk's own width |
| Rays | 36: 24 long outer, 9 short inner, 3 reflexed; an open U channel, 0.012 D wide at the root to 0.067 D at the tip, ending in a scoop with a thick cyan lip; wall 0.003 D | new `channel` geometry (shapes.ts): a thin shell swept along a curve, its section a U that deepens towards the tip, a rolled thick lip; no tube anywhere |
| Ray light | warm emission 1.8 at the root, 0.85 at 0.25, 0.22 at 0.55, near 0 at the tip; cyan only on the last 8% (lip) | new ray material with exactly that ramp |
| Stalks | long, bare, independent curves; #A28A61 root to #F494BB neck | kept sweeps, recoloured |
| Group | 6 heads of sizes 1.0, 0.72, 0.61, 0.58, 0.41, 0.3 at staggered heights | as listed |

## Maw (review/flora5/bocca-alt-b-1.jpg), D = mouth diameter with lobes

| Piece | Reference (spec) | Rebuild |
| --- | --- | --- |
| Throat | deep funnel to 0.56 D below the lip, 16 ribs, wine red #2B090C to #BD605B, no glow | inner wall from the spec profile, ribs matched to the lobes |
| Lip and lobes | 16 thick lobes per mouth that climb, swell, arch out and hook down; elliptical section; salmon root, peach-ivory hooked tip | sweep with an elliptical section from the spec stations, one per rib |
| Tube | widens continuously from an ivory foot to a salmon flare, 16 ribs running into the lobes | outer profile from the spec |
| Clump | 4 flowers: 1.72, 1.10, 1.27, 0.65 D tall | as listed |
| Rosette | 18 to 26 thick narrow felted silver-grey leaves in two ranks | kept, recoloured and thickened |
