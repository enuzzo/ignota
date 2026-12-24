# Nature, macro and aquarium photography: what our cameras borrow

Study note, 2026-12-24. Scope: how people who photograph small animals, jellyfish, reefs and planted
tanks for a living choose the place of the camera, the light, the plane of focus and the print, and
which of those choices were missing or wrong in our code. Companions: `underwater-look.md` (the water
itself), `small-terrain.md` (the ground).

Legend: [V] page read on 2026-12-24; [S] from the search abstract only; [J] our own judgement on our
own pictures, not a published number.

## 1. Sources

| Ref | Source | Status |
|---|---|---|
| BH1 | B&H Explora, "Effective aperture and macro". https://www.bhphotovideo.com/explora/photography/tips-and-solutions/effective-aperture-and-macro | [S] |
| UW | Underwater Photography Guide, composition for macro. https://www.uwphotographyguide.com/node/1345 | [V] |
| LR | Wikipedia, "Lead room". https://en.wikipedia.org/wiki/Lead_room | [S] |
| IK | Ikelite, jellyfish cheat sheet. https://www.ikelite.com/blogs/cheat-sheets/jellyfish-underwater-photography-camera-settings-and-technique | [V] |
| ADA | Aqua Design Amano, how to photograph a layout for the IAPLC. https://www.adana.co.jp/en/aquajournal/iaplc_howto_002/ | [V] |
| PFK | Practical Fishkeeping, contest aquascape photography. https://www.practicalfishkeeping.co.uk/features/a-guide-to-contest-aquascaping-photography/ | [V] |
| AGX | darktable manual, AgX module. https://docs.darktable.org/usermanual/5.6/en/module-reference/processing-modules/agx/ | [V] |
| AW | Alex Wild, insect photography notes, Scientific American "Compound Eye" | [S] |
| GR | PetaPixel 2025-09-19 on film grain; Wikipedia "Film grain" | [S] |
| LO | PetaPixel 2026-06-14 on longitudinal chromatic aberration | [S] |
| MF | Videomaker and Fujifilm guides on pulling focus by hand | [S] |

## 2. What they do, with the numbers they give

- **Aperture up close.** The light that reaches the sensor follows N(1 + m): at life size about two stops
  are gone. f/11 to f/16 is the usual compromise between depth and diffraction (BH1).
- **Place of the camera.** In front of the animal or at its side and at its level, never from above; the
  animal takes about two thirds of the frame and the rest is empty water, most of it on the side it
  faces (UW). The space before a gaze or a movement is called lead room or nose room (LR).
- **Translucent animals.** Jellyfish are lit from the side, from above or from behind, so that the body
  glows, at f/8 to f/22 against dark water (IK). Light from the front flattens them.
- **Insects.** Lowered angles, simple backgrounds, a background a little under the subject but not black,
  and a diffuser as large and near as it can be (AW).
- **Planted tanks.** Camera level on a tripod, lens at the middle of the glass, about 28 to 35 mm, f/5.6
  to f/13, room dark, background evenly lit, more light on the front than the eye would ask for (ADA,
  PFK).
- **Film.** The curve bends at both ends: a toe before black, a shoulder before white. Curves applied to
  each channel take colour out of the highlights on the way to white (AGX). Grain shows most in the
  shadows and middle tones (GR).
- **Focus.** One movement of the hand, on the eye, that ends where it should. Hunting to and fro is the
  mark of an autofocus that failed (MF).

## 3. What was wrong here, and what we do now

| Finding | Before | Now | Where |
|---|---|---|---|
| Shadows were cut, not printed | everything under about 8% display went to one flat black | a hyperbolic toe, density 0.018 | `pipeline.ts` `film.toe`, `curve()` |
| Lit colour filled up instead of paling | saturation times 1.2 toward white | peak 1.12 at 0.74, then 20% less by 0.93 | `pipeline.ts` `film.bleach` |
| The head looked away from the lens | about 15 degrees off, by accident of two defaults | the camera walks until the head is 17 degrees toward it, lamps on the same bracket | `main.ts` `takeStation`, `stage.ts` `lightSubject` |
| No room before the gaze | every subject centred | 26% of its width added ahead on wide screens, 5% upright; it eases across when the animal turns | `main.ts` `measureFraming`, `gazeAcross` |
| Glass lit like flesh | one rig for all | glass: key 0.78, back 1.35, key 1.35 further to the side; flesh: back 1.2 | `stage.ts` `MANNERS` |
| The shaded flank melted into black water | glow behind the lit side | the glow sits behind the shaded side: light on dark, dark on light | `stage.ts` `column()` |
| Focus hunted on every zoom | a decaying wave | one trail, 0.3 s, never more than 2.4 depths of field | `main.ts` `trail` |
| Focus fell on what passed before the eye | autofocus on the nearest surface | at the opening frame the plane is on the eye; close up the surface decides again | `main.ts` `trackedDepth` |
| Walkers small and seen from above | framed with all the ground they may walk on | the body fills the frame, the lens is at its level and goes along (0.9 s late) | `creature.ts` `Subject`, `main.ts` |

The angles, shares and gains in the table are [J], chosen on before and after sheets of the same seeds.

## 4. Weighed and left out

- **Colour fringes in front of and behind focus** (LO): real, but they vanish when a macro lens is stopped
  down, and cost taps on every pixel.
- **Diffraction at small apertures** (BH1): real, but it softens silhouettes, which must stay crisp here.
- **More blur.** The masters separate a subject with light and distance first. So do we: no aperture changed.
- **Tanks.** The tank camera already stood where ADA asks. Only the print changed for them.

## 5. Apply next

1. Bells seen from a little below, with the window of light above them.
2. A background for each land place chosen against the colour of its animal.
