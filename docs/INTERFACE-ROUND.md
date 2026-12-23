# Interface round: a strip at first sight, a wall when you open it

Owner's words, 2026-12-23: now that there is so much of so many kinds, think the whole interface through again. People
must have fun first, then understand easily how deep exploring, filtering and configuring go, without being
overwhelmed, with a few important things in sight at once.

Chosen the same day on a clickable prototype: **A, the strip** for the first look, **B, the wall** for opening
everything. The prototype is `review/interfaccia/mock.html` in the main checkout (gitignored): `?d=A` for the strip,
`?d=B&o` for the wall, `&s=fresh` for a tank. It fixes composition, sizes and mood, not code. Its filters do nothing.

## First sight

- The creature or the tank fills the screen. Over it: its name, one big button, the strip, two round buttons in the
  top right corner (tune, full screen), the version. Nothing else.
- The big button is the fun: **Surprise me** on a creature, **Food** in a tank. Space does the same.
- The strip has six worlds: sea, land, microscope, fresh water, reef, Ignota tanks, each with its count. Under them the
  creatures or tanks of that world as photographs with their name. One touch goes there.
- A creature in the strip is a family: touching it draws a new seed of that family, touching it again another one.
- Creatures and tanks are one place. The `Specimen / Tanks` switch goes away: the worlds do its job.

## Everything

- `All`, at the end of the strip, or pulling the strip up, opens the wall: every family and every tank on one screen,
  the present one largest, tanks double width. Escape, the cross or a choice closes it.
- The worlds at the top dim what is outside them instead of removing it, so the size of the whole stays visible.
- Filters work or do not exist. Each comes from a fact the code already holds (genome, family, tank data), never from
  a list kept by hand. A filter that would leave nothing is not offered.
- Photographs are taken by this engine with a script in `tools/`, small, loaded when they come into view. The first
  load must not grow by more than the strip that is visible.

## Tuning

One panel behind one button, the same everywhere: light and background as pictures and swatches, lens as a slider,
then sound, view, photo, link, and cross (creature) or fish (tank). The fish shelf, emptying the tank, the plate with
the name and classification, focal length and aperture, quality and the index keep working: each has a home in the
panel or behind the name. Write the list of every control of today and where it went before removing any.

## Must hold

- Full screen survives every change until Escape (`ui/travel.ts`), old links open as before, same seed same creature.
- Every keyboard shortcut of today still works. Touch and mouse are equals, targets of 44 px or more.
- 390x844 and 1440x900 are both designed, not one squeezed into the other. No explanatory text on the page.
- Interface animation costs no frame: blur over the live canvas is measured with `npm run bench` before it is kept.
- The loader belongs to `ignota-loading`.

## Tracks

| Track | Session | Owns |
|---|---|---|
| Strip, wall, tuning, filters, photographs | `ignota-nav` | `src/ui/` except `etch.ts` and `genesis.ts`, `aquarium/dock.ts`, `controls.*`, `interface.ts`, `shelf.ts`, `strip.ts`, the interface markup in `index.html` |
| Loader as contour lines | `ignota-loading` | `ui/etch.ts`, `ui/genesis.ts`, the loader block in `index.html`, `tools/etch-tanks.mjs` |

After it: the explainer page (`CREATURES-ROUND.md`).
