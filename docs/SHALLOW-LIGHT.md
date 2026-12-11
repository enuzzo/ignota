# Shallow-water light: pale creatures in sunlit water

Studied on 2026-12-11 after the owner said that in the pale (day) water the creatures carry
reflections that are far too strong. Question: how do pale, translucent animals (anemones,
shrimp, white nudibranchs, jellyfish, sea pens, soft corals) really look when photographed at
macro range in one to three metres of clear, sunlit water? Sources are described in our own
words; no images are kept.

## 1. What the photographs and the physics say

**Reflections are almost gone.** A reflection comes from the jump in refractive index at a
surface. In air, tissue (n about 1.36 to 1.40) sends back about 2.5 percent of the light at normal
incidence; against sea water (n 1.34) the same surface sends back about 0.02 percent, a hundred
times less. Shell, chitin and cuticle (n about 1.55) keep about 0.5 percent, a tenth of their dry
value. A wet film on an animal under water is water on water: it has no edge to reflect from.
In natural-light macro of anemones and jellyfish the "highlights" are not mirror images of the
light: they are places where the tissue is thin and full of scattered sunlight. Specular glints
appear only with a strobe close to the port, and even then small and dim.

**The light comes from above, through a window.** Seen from below, the whole sky is squeezed
into Snell's window, a cone of about 97 degrees (48.6 degrees half-angle) overhead, bright and
warm-white, fading at its rim. Outside it the surface mirrors the water below, so the rest of the
surroundings is the water column itself: blue-cyan towards the horizon, darker and bluer
downward. There are no side panels, no bright walls, nothing else to mirror.

**Colour: the sun stays nearly white in the first metres, the fill turns blue.** Pure water
absorbs per metre about 0.015 at 450 nm, 0.06 at 550 nm, 0.34 at 650 nm and 0.65 at 700 nm (Pope
and Fry 1997). Over two metres of sunlight path that leaves blue 97 percent, green 89, red 50.
A photographer white-balances on that direct sun, so lit tops look close to their real colour,
while the light that reaches the shade has travelled further, sideways through the water, and
arrives bluer. Hence pale flesh reads warm on top and blue-cyan in the shade, never grey.

**Translucent tissue glows.** Pale animals are milky: sunlight enters, scatters forward and
lights thin parts (tentacle tips, bell margins, the walls of a sea pen's polyps) from inside, so
they look brighter than their surface would. Photographers light jellyfish and nudibranchs from
above or behind for exactly that glow; the sun from above does it on its own in one to three
metres.

**Caustics dapple the subject.** A moving surface focuses the sun into a net of bright lines
that drift across everything in the top few metres (strongest under 2 m, still visible to about
10 m at midday, softer with depth). The net's cells are 5 to 20 cm wide, so in a macro frame a
few centimetres across it shows as one or two soft bright bands sliding slowly, not as a fine
net. Lines carry up to about twice the mean light; between them the light drops only a little.

**Contrast is low, but not because of haze at macro range.** Back-scatter (veiling glare) grows
with the water between lens and subject; at a working distance of about 10 cm it adds under 1
percent and colour loss on that path is negligible. The low contrast of natural-light macro
comes from the broad blue fill from all round, not from fog. So no fog layer is added.

## 2. Numbers we take

| | Before (pale studio) | Shallow water |
|---|---|---|
| Specular intensity of tissue | 1 (F0 0.04) | 0.2 (F0 0.008, grazing 0.2) |
| Wet film (clearcoat) | 0.08 to 0.2 | times 0.12 |
| Sheen | 0.08 | 0.028 |
| Light through thin flesh | 1 | 1.3 |
| Key (sun) | 5.5 | 5.0 (0.9): the water carries more of the fill |
| Environment | grey cyclorama, soft box at radiance 5, card, two rim strips | Snell's window overhead (radiance 1.9, half-angle 48.6 deg, soft rim), halo to 0.7, water column 0.2 / 0.33 / 0.4 at the horizon down to 0.022 / 0.05 / 0.075 below |
| Caustics | none | gain 0.85 in troughs to about 1.5 on lines, cell 1.6 subject reaches, drifting at 0.07 per second |

The specular is not taken to the physical 1 percent: with none at all the shapes lose their
last cue of a surface. A fifth keeps a broad, faint sheen and drops the white streaks.

The dark (night) studio and land keep the cyclorama and every old value: the switch is one
uniform (`water.shallow`, render/water.ts), and the environment is re-rendered into the same
PMREM target when the studio changes, so nothing recompiles.

## 3. Sources

- Snell's window, cone and what lies outside it: https://en.wikipedia.org/wiki/Snell%27s_window
- Light in the ocean, red lost first: https://manoa.hawaii.edu/exploringourfluidearth/physical/ocean-depths/light-ocean
- Shallow sunlight and the glow of translucent jellyfish: https://www.ikelite.com/blogs/cheat-sheets/jellyfish-underwater-photography-camera-settings-and-technique
- Sun rays and dappled light, depth limits: https://divernet.com/photography/mustards-masterclass-underwater-sunbursts-photography/
- Caustics on the sea bed: https://old.atoptics.co.uk/fz536.htm
- Pure water absorption: Pope and Fry, Applied Optics 36 (1997) 8710.
