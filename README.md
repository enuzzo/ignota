# Vita Ignota

[![A violet jellyfish under the surface of a dark sea, before the words Vita Ignota](public/share.jpg)](https://enuzzo.github.io/ignota/)

*Unknown life.* A real-time generator of impossible creatures, photographed like macro
subjects: sharp where the lens is focused, melting into bokeh everywhere else.

Live: https://enuzzo.github.io/ignota/

[How a creature is made](https://enuzzo.github.io/ignota/how/): from a number to a living shell, how the fish swim and
who decides in a school. The guide in the top bar shows everything one can do, and does it.

[Aquarium](https://enuzzo.github.io/ignota/?aquarium&gallery) |
[Orbit](https://enuzzo.github.io/ignota/?aquarium&scape=ryuboku&view=orbit&bg=midnight) |
[Free camera](https://enuzzo.github.io/ignota/?aquarium&scape=iwagumi&view=free) |
[Backdrops](https://enuzzo.github.io/ignota/?aquarium&scape=ryuboku&screens) |
[Swim in Ryuboku](https://enuzzo.github.io/ignota/?aquarium&scape=ryuboku&pov) |
[Field plates](https://enuzzo.github.io/ignota/?aquarium&atlas) |
[Controls and simulation notes](docs/AQUARIUM.md)

Every creature is born from a deterministic genome (body, covering, pattern, palette, habitat,
movement), so the same seed always gives the same animal, and every animal has a link.

- **sp. nov.** (Space): a new species
- **click or tap**: move the focus point
- **drag**: walk around the subject, **wheel or pinch**: come closer
- **lens ring**: focal length (60, 100, 180 mm macro) and aperture
- **H**: hide everything but the creature

## Field guide

The two doors at the top open every kind of creature and every tank. The drawer at the bottom holds the
families of the world on screen, and **All**, on its line or beside the big button when it is closed, opens
everything together. The big button draws another creature from the same world, and the address keeps that
world in `?biome=aquatic|terrestrial|micro|both|all` and `&family=`. A shared seed opens directly whatever
the address says about the rest.
Try [Cephalopoda](https://enuzzo.github.io/ignota/?biome=aquatic&family=cephalopods#2000001685).
Check format compatibility with `node tools/biomes.mjs`.

The epithet describes anatomy, proportions or markings. For example,
*Ignota velipardalis* has spotted veils and *Ignota unciniloba* has hooked
lobes. Names can recur among similar specimens. Keep the seed when sharing.

Open [Umbra](https://enuzzo.github.io/ignota/?biome=aquatic#2000001685) or
[the spotted veil](https://enuzzo.github.io/ignota/?biome=aquatic#100405).
Zoom toward the eye to see the pupil change with the passing light. Tap the
animal for a brief startle response. A second tap repositions macro focus.

Pisces occupies seeds 2020000000 through 2029999999. Watch the dorsal sail of
[*Ignota velidorsa*](https://enuzzo.github.io/ignota/?biome=aquatic&family=pisces#2020000041),
the broad wings of [*I. alipinna*](https://enuzzo.github.io/ignota/?biome=aquatic&family=pisces#2020000043),
the undulating crest of [*I. taeniura*](https://enuzzo.github.io/ignota/?biome=aquatic&family=pisces#2020000021)
and the round flanks of [*I. lunipinnis*](https://enuzzo.github.io/ignota/?biome=aquatic&family=pisces#2020000006).
Each fin grows out of a fold in the same skin. All four links keep the
Pisces filter active for the next draw.

The microscope forms its image from the optical path and dye of living cells,
with a real technique for each family.

- Interference contrast: [Lancea](https://enuzzo.github.io/ignota/?biome=micro&family=lance#2100009706),
  [Fluentia](https://enuzzo.github.io/ignota/?biome=micro&family=flow#2130019476), [Buccina](https://enuzzo.github.io/ignota/?biome=micro&family=horn#2130010683).
- Phase contrast: [Corona](https://enuzzo.github.io/ignota/?biome=micro&family=corona#2100000000), [Campanella](https://enuzzo.github.io/ignota/?biome=micro&family=stalk#2130015568).
- Dark field: [silica valves](https://enuzzo.github.io/ignota/?biome=micro&family=valve#1000004821), [Lobata](https://enuzzo.github.io/ignota/?biome=micro&family=lobe#2100000003),
  [Spirilla](https://enuzzo.github.io/ignota/?biome=micro&family=helix#2120000022), [Globatoria](https://enuzzo.github.io/ignota/?biome=micro&family=globe#2130005798),
  [Rotatoria](https://enuzzo.github.io/ignota/?biome=micro&family=rotor#2130021430).
- Fluorescence and confocal: [Bacilli](https://enuzzo.github.io/ignota/?biome=micro&family=rod#2120000085), [Catena](https://enuzzo.github.io/ignota/?biome=micro&family=chain#2120000001),
  [Mitotica](https://enuzzo.github.io/ignota/?biome=micro&family=mitosis#2130007752).
- Tomography, rebuilt from frozen instants: [Phagi](https://enuzzo.github.io/ignota/?biome=micro&family=phage#2120011660),
  [Capsida](https://enuzzo.github.io/ignota/?biome=micro&family=capsid#2120000004), [Fusiformia](https://enuzzo.github.io/ignota/?biome=micro&family=spindle#2120000006).

Valves use 1000000000 to 1999999999. The other ranges start at 2100000000,
2120000000 and 2130000000, ten million seeds each. The scale bar switches
between micrometres and nanometres. Magnification assumes a 100 mm print width.

## Run

```bash
npm install
npm run dev
```

`npm run dev` also listens on the local network, so a phone on the same Wi-Fi can open it.
`npm run build` type-checks and builds to `dist/`. `npm run bench` measures frame times in
headless Chrome. Add `?debug` for the frame counter and the tuning panel, `?webgl` to force
the WebGL2 fallback.

## Credits

Made by [Netmilk Studio](https://netmilk.ch). In the spirit of the Voynich manuscript and of
Luigi Serafini's Codex Seraphinianus. Declared inspiration for the idea of macro-shot
procedural creatures: [drschizzo/creatures](https://github.com/drschizzo/creatures); all code
here is written from scratch.

## Licence

MIT, see [LICENSE](LICENSE).
