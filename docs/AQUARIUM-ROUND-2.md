# Aquarium, second round

Owner's brief, 2026-12-22. Four problems, split between sessions that run at the same time.

| Track | Goal | Owns |
| --- | --- | --- |
| `nav` | Obvious moves between one specimen, the tanks, tank to tank, and natural to Ignota | `src/aquarium/{controls,atlas,catalog,plates,view}.*`, `controls.css`, `atlas.css`, `#tank-entry` in `index.html` and its rules in `ui.css` |
| `loading` | A loading screen that is minimal and feels magical | `#genesis` (markup, style, script) in `index.html`, `src/ui/genesis.ts` |
| `fish-look` | Believable skin, livery, eyes and fins, on natural and Ignota fish | `src/aquarium/{fish,anatomy,livery,integument,species,light}.ts`, `src/aquarium/nature/{tetra,nocturne}.ts` |
| `fish-motion` | Natural strokes, fins and turns, schools that are not in unison | `src/aquarium/{swimVertex,fishMotion,shoal,school}.ts`, `src/aquarium/nature/{stream,stroke,spine}.ts` |

The fifth track, `tank-light`, started once the fish had landed, because light has to be judged on the
new fish. It owns the light, water, glass and scenery files of `src/aquarium/`, plus `src/render/` where the
aquarium needs it. The result is described in [Light, water and room](AQUARIUM.md#light-water-and-room).

## What was seen on 2026-12-22

- Navigation: the way in is a small box at the left edge. The way between natural and Ignota is a
  small "Terra / Ignota" filter inside the gallery, absent from the tank itself. In the tank,
  eleven icons of equal weight share one bar, two of them are eyes, a leaf opens an index, and on a
  phone the name of the tank disappears. The gallery is headed "SCEGLI", which is review jargon.
- Appearance: the fish are drawn with an unlit material and painted light. Bodies read as flat
  cut-outs with one even tone, scales as a drawn pattern, livery edges as vector shapes. Eyes are a
  black disc in a pale ring with no cornea, depth or socket. Fins are grey film with straight cuts,
  and join the body at a visible seam.
- Motion: every fish runs the same travelling wave with similar tempo, neighbours keep matching
  headings and spacing, and the pod turns as one.
- Light and water: an even pale panel behind the planted tanks, no visible volume of water, the back as
  crisp as the front. Corallium stood before a flat blue wall, its corals looked moulded, Nemea was too
  dark to read, and the glass was a thin green line on pure black.

## Rules for every track

1. Edit only the files of your track. If you need a change elsewhere, message the session that owns
   the file. `docs/DECISIONS.md` is shared: append one dated entry, rebase, never rewrite others.
2. Work in your own worktree. After each verified step: commit, `git fetch`, rebase on
   `origin/main`, re-check, `git push origin HEAD:main`. Never force push. The push deploys Pages.
3. Confirm the deploy: `curl -s https://enuzzo.github.io/ignota/version.txt` shows your commit.
4. Every choice of look goes to the owner on a SCEGLI page.
5. Benches share one GPU. Run `npm run bench` only while holding the lock directory
   `/tmp/ignota-bench.lock` (`mkdir` to take it, `rmdir` when finished, also on failure).

## Version stamp

`YYYYMMDD-HHMM hash` at the bottom right of every screen: time (Europe/Rome) and short hash of the
commit that was built. `dev` replaces the hash when the page comes from the dev server or from
uncommitted files. The same text is at `version.txt`. Source: `tools/version.mjs`.
