# Vita Ignota

*Unknown life.* A real-time generator of impossible creatures, photographed like macro
subjects: sharp where the lens is focused, melting into bokeh everywhere else.

Live: https://enuzzo.github.io/ignota/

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

Choosing a habitat from the icon strip or the lens sheet draws
a specimen immediately and sets the filter for future draws. Choose
`aquatica`, `terrestris`, `microscopica`, `utraque` (land and water) or
`omnis` (all three). A shared seed opens directly whatever the selector says.
The URL uses `?biome=aquatic|terrestrial|micro|both|all`. A local selection
persists between visits. Hover or hold an icon for its label. Use the branch
icon to limit the next draws to one family. Choose **All families** to clear
that restriction. Try [Cephalopoda](https://enuzzo.github.io/ignota/?biome=aquatic&family=cephalopods#2000001685).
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

The microscope keeps the original silica valves (1000000000 to 1999999999).
A fictional grazer now travels above each valve. Living specimens use
2100000000 to 2109999999, with three dark-field forms,
[Corona](https://enuzzo.github.io/ignota/?biome=micro&family=corona#2100000000),
[Lancea](https://enuzzo.github.io/ignota/?biome=micro&family=lance#2100000002)
and [Lobata](https://enuzzo.github.io/ignota/?biome=micro&family=lobe#2100000003).

The six false-colour families in 2120000000 to 2129999999 are fictional.
[Phagi](https://enuzzo.github.io/ignota/?biome=micro&family=phage#2120000000),
[Catena](https://enuzzo.github.io/ignota/?biome=micro&family=chain#2120000001)
and [Bacilli](https://enuzzo.github.io/ignota/?biome=micro&family=rod#2120000085)
rest on a porous membrane.
[Capsida](https://enuzzo.github.io/ignota/?biome=micro&family=capsid#2120000004)
and [Fusiformia](https://enuzzo.github.io/ignota/?biome=micro&family=spindle#2120000006)
drift in suspension, while [Spirilla](https://enuzzo.github.io/ignota/?biome=micro&family=helix#2120000022)
roll slowly. Time slows further under magnification. The scale bar switches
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
