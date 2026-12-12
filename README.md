# Vita Ignota

*Unknown life.* A real-time generator of impossible creatures, photographed like macro
subjects: sharp where the lens is focused, melting into bokeh everywhere else.

Live: https://enuzzo.github.io/ignota/

Every creature is born from a deterministic genome (body, covering, pattern, palette, habitat,
movement), so the same seed always gives the same animal, and every animal has a link.

- **sp. nov.** (Space): a new species
- **click or tap**: move the focus point
- **drag**: walk around the subject, **wheel or pinch**: come closer
- **lens ring**: focal length (60, 100, 180 mm macro) and aperture
- **H**: hide everything but the creature

## Field guide

The selector beside the new species button filters future draws. Choose
`aquatica`, `terrestris`, `microscopica`, `utraque` (land and water) or
`omnis` (all three). A shared seed opens directly whatever the selector says.
The URL uses `?biome=aquatic|terrestrial|micro|both|all`. A local selection
persists between visits. Check format compatibility with `node tools/biomes.mjs`.

The epithet describes anatomy, proportions or markings. For example,
*Ignota velipardalis* has spotted veils and *Ignota unciniloba* has hooked
lobes. Names can recur among similar specimens. Keep the seed when sharing.

The ten digit range from 1000000000 to 1999999999 is the microscope collection.
Its first subject is a stationary silica valve. Tilt the stage, magnify and
save a calibrated plate. The SEM readout uses a nominal 100 mm print width.
The scale bar is the size reference when the image is resized.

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
