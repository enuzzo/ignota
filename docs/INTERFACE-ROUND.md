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

## Every control of today and its new home

Written before anything was removed. "Panel" is the tuning panel. Ids kept are named, the tests lean on them.

### On a creature

| Today | New home |
|---|---|
| `Specimen / Aquariums` switch (`#to-specimen`, `#enter-tank`) | The six worlds of the strip |
| Random, `#new`, Space | The big button, `#new`, Space. It draws from every creature family but the one in view |
| Five habitats (`#biome`), Families panel (`#families`) | The strip (a world, then a family) and the wall. A link with `biome` and `family` still narrows what Space draws, until a tile is touched. The saved habitat is no longer read: nothing on screen would show it |
| `Cephalopoda`, which drew an Umbra or a Velata | The two families themselves. Links with `family=cephalopods` still open |
| Name, record with three tabs (`#tag`, `#record`) | The name, above the strip. The record opens over it |
| Readout: number, habitat, filter | The record (Specimen, Habitat); the strip lights world and family |
| Readout: magnification, effective aperture (`#lensline`), scale bar (`#scale`) | Panel. The saved plate prints them as before |
| Cross, `#cross`, X | Panel, X |
| Save plate, `#still`, S | Panel (Photo), S |
| Full screen, `#full`, Enter | Second corner button, Enter |
| Copy link, `#link`, L and C | Panel, L and C |
| Add to aquarium, `#stock-tank` | Panel, on water animals |
| Lens button and paper sheet: focal length, aperture, habitat | Panel: two sliders. F, `[` and `]` as before |
| Wheel over the lens button | Wheel over the aperture slider |
| Hide the interface, H | H, and Hide in the panel, so that a finger can do it too |
| Tap to focus, drag, wheel, pinch, `?debug`, `?fps` | Unchanged |

### In a tank

| Today | New home |
|---|---|
| Row of tanks (`#dock`) with three shores | The strip: fresh water, reef, Ignota tanks |
| Tank name | The name, above the strip |
| Food, `#feed` | The big button, and Space when nobody is being piloted |
| Fish shelf, `#fish-control`: add, remove, empty, undo, own community, a stranger | Panel (Fish). The shelf stands in the place of the strip and has a cross |
| Views and backgrounds, `#camera-menu`: front, orbit, free, fish; sensitivity | Panel (View). Keys 0 R O V F as before |
| Backgrounds, comparison page (`#backdrops`) | Panel: swatches, and the comparison beside them |
| Zoom, + and - | Panel: the lens slider. Keys, wheel and pinch as before |
| Light, `#lamp`: one button through three lights | Panel: three photographs of this tank |
| Sound, `#sound` | Panel |
| Natural history, `#index-control`, I | Panel, I |
| Tour, another arrangement, quality with its reading | Panel, under More |
| Copy link, full screen | Panel, corner button |
| Whole tank, `#whole` | Appears beside the corner buttons when the camera has moved |
| Followed animal: name, fish view, school (`#animal`) | Unchanged, at the top. Its reset and view buttons are gone: the corner stays on screen underwater |
| Gallery page, `?gallery` | The wall. `?atlas` and `?screens` open the pages they always did |
| Controls that leave after a while | Unchanged, but the two doors stay, except in a film, a dive or full screen |

New in both: `All` at the end of the strip, or pulling the strip up, opens the wall. New in a tank: Photo.

## Must hold

- Full screen survives every change until Escape (`ui/travel.ts`), old links open as before, same seed same creature.
- Every keyboard shortcut of today still works. Touch and mouse are equals, targets of 44 px or more.
- 390x844 and 1440x900 are both designed, not one squeezed into the other. No explanatory text on the page.
- Interface animation costs no frame: blur over the live canvas is measured with `npm run bench` before it is kept.
- The loader belongs to `ignota-loading`.

## The doors and the drawer (2026-12-23, evening)

Owner: people do not understand how to pass from the single creature to the tanks. They need something always at the top
that shows where one can go, a graphic menu that lets them see it beforehand, and the species below in a drawer that closes.
Chosen on `review/navigazione/`: **four doors** for the menu, the drawer **open** on arrival.

- At the top left of every screen, **Creatures** and **Tanks** (`src/ui/doors.ts`). The present side has an orange ring.
  Each opens a menu of four cards: Surprise me, and its three kinds with their count. A card goes somewhere at once, to
  one nobody on this screen has met yet while there is one. Escape, a touch outside or the door itself close the menu.
- A kind is drawn as a group of outlines, with the lines of the loader (owner: "a bit of a tease, without revealing at
  once, and one understands that they are groups and not single things"). `tools/etch-kinds.mjs` makes them:
  `public/wall/kind-*.bin`, a tall and a wide one per kind, fetched when the menu opens, never at the first load.
- The strip is now the drawer (`src/ui/strip.ts`, `src/ui/drawer.ts`): the photographs of the present kind only, under a line
  with its name, its count, `All` and an arrow. The line or a pull downwards folds it: the tops of the photographs stay in
  sight, the name and the big button come down, and the creature takes the room. Folded stays folded on the next screens
  (`localStorage` `ignota.drawer`) until it is opened by hand or a kind is chosen above.
- Since 2026-12-25 a closed drawer leaves no line at all: `All` moves up beside the big button, and the picture takes the height
  (`docs/DECISIONS.md`, "The window").
- What moved: the six worlds of the strip are the six cards of the menu (and still the words of the wall). `All` and the pull
  upwards still open the wall. The bar with a followed animal stands under the doors, and on a phone so does `#whole`.

## Tracks

| Track | Session | Owns |
|---|---|---|
| Strip, wall, tuning, filters, photographs | `ignota-nav` | `src/ui/` except `etch.ts` and `genesis.ts`, `aquarium/dock.ts`, `controls.*`, `interface.ts`, `shelf.ts`, `strip.ts`, the interface markup in `index.html` |
| Loader as contour lines | `ignota-loading` | `ui/etch.ts`, `ui/genesis.ts`, the loader block in `index.html`, `tools/etch-tanks.mjs` |

After it: the explainer page (`CREATURES-ROUND.md`).
