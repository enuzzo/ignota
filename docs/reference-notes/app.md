# Reference study: the application shell

Study notes on the application layer of the reference (drschizzo/creatures, no licence): start-up,
frame loop, camera and framing, pointer and touch, frame pacing, settings, palettes, choosing and
changing creatures, and what the interface offers. Written so that we can rebuild the behaviour in
our own code. Nothing here is to be copied: describe, then rewrite.

Files read line by line: `src/main.ts`, `src/ui.ts`, `src/ui.css`, `src/settings.ts`,
`src/pacing.ts`, `src/shots.ts`, `src/gui.ts`, `src/palettes.ts`, `src/compare.ts`,
`src/pointer.ts`, `index.html`. To answer the framing and camera questions the camera parts of
`src/stage.ts`, `src/motion.ts` (operator), `src/focus.ts`, the start of `src/lightGrip.ts`, and
the normalisation and palette choice in `src/creature/index.ts` were also read; they are cited
where used.

The reference renders with plain `WebGLRenderer` and an EffectComposer chain, not WebGPU/TSL.

---

## 1. Start-up

1. `index.html` paints a loading screen at once (pure CSS, see section 10) over a page whose
   background is a light grey (#d8d9db). A `#hud` line sits bottom left (monospace 12 px), used
   only in comparison mode.
2. Module evaluation (`stage.ts`) creates the renderer (no MSAA, high-performance power
   preference, Neutral tone mapping, exposure 1, three's shadow maps off: shadows are their own),
   the scene with a generated studio environment (intensity 0.55 at creation), the camera and
   OrbitControls, four spot lights forming a soft-box key, one directional back light, a
   hemisphere floor bounce at 0, and a 512 x 512 canvas texture as the scene background.
3. `main.ts` copies the default creature parameters, then reads the URL hash (section 9) to
   override them. If the hash names a comparison shot (`#ref=<name>`), the shot's parameters,
   render overrides and camera are applied, auto-rotate is forced off and motion is pinned (gait
   amplitude 0.67, travel 0, gait kind "auto", wander 0, motes 0).
4. A `FramePacer` is created with the base pixel ratio and a callback that sets the renderer's
   pixel ratio to base ratio times scale and resizes everything. Adaptive resolution is off in
   comparison mode.
5. The locomotion rig is created (it carries the creature and drives the operator, section 3.5).
6. The lil-gui panel is built (hidden unless comparison mode), then the HTML interface (not in
   comparison mode). Keyboard handlers, the pointer handlers and the light grip are installed.
7. Two nested `requestAnimationFrame` calls let the loading screen be painted before the page
   stalls on building the first creature; then `resize()`, `regenerate()` (synchronous build) and
   the first frame are scheduled.
8. At the fourth drawn frame (shaders compiled, coat moving) the loader gets its `done` class
   (fades over 1.2 s after 0.2 s delay), is removed from the DOM after 1.4 s, and the interface
   is revealed (its intro state is dropped on the next animation frame so the elements slide in).

Default creature (the owner's pick, from `creature/types.ts`): seed 972549910, composed
("hybride") on a spiral body with fur, drums (stacked discs) and straws (tubes), palette corail,
density 1.45, element size 1.5, lumpiness 1.75, variety 1. The first visit therefore always shows
the same creature until the user asks for another.

## 2. Frame loop

Per display refresh:

1. Always reschedule. If an offline film recording is active, do nothing else.
2. Ask the pacer for a time step (section 5). A negative answer means "skip this refresh"
   (not this frame's slot, or the GPU still has two frames in flight): return.
3. If animation is on: advance the wave clock by dt, update the pointer "hand" in creature space,
   step the coat physics (its cost is smoothed into an exponential average, 0.95 / 0.05).
4. Locomotion update (with dt, or 0 when paused): attitude, travel, operator offset, motes.
5. Advance the finish pass's own clock (grain), update OrbitControls with dt (damping).
6. Ease the depth-of-field focus distance towards the focus point (rack focus, section 4).
7. Apply all settings to lights and passes every frame, plus a mesh level-of-detail choice
   (below). Update the light grip marker. Render the composer.
8. Every 12th frame, autofocus: read the depth under the frame centre from the G-buffer just
   drawn (a GPU readback; we must not do this, see our constraints).
9. Fourth frame: lift the loader (above). Then tell the pacer the frame was submitted (it inserts
   a GPU fence and flushes).

Level of detail per element kind: the pixels per world unit at the creature's nearest part are
computed as canvas CSS height times base ratio divided by (2 tan(fov/2) times the near distance),
where near distance is camera-to-target distance minus 1.5 (at least 1). The base ratio is used,
not the adaptive one, so a lighter mesh never buys resolution that calls the heavy mesh back. A
kind switches to its light mesh when its median element width drops below 32 px, and back to the
full mesh above 40 px (hysteresis).

The offline film recorder (`film` object, used by a tools script) bypasses the loop: fixed pixel
ratio 1 and fixed size, then for each frame it advances waves, physics and locomotion in two
equal sub-steps, racks focus, renders, and autofocuses every third frame.

## 3. Camera and framing

### 3.1 Lens and camera

- Vertical field of view 20 degrees (a long lens: about 68 mm equivalent on a 24 mm sensor
  height). Near 0.1, far 80. The stage comment says it outright: long lens, close, shot like
  macro photography with the subject filling the frame.
- Opening position (-4.23, -1.55, -10.6), looking at the origin (OrbitControls' default target).
  Distance 11.52. The camera is on the minus Z side, a little to minus X, and BELOW the subject:
  elevation about -7.7 degrees, so the creature is seen slightly from underneath, which makes it
  loom. Azimuth is atan2(-4.23, -10.6), about -158 degrees; the studio is turned by
  `studioYaw` -2.76 rad so that its key and back light are laid out for this view.
- The camera never changes focal length in normal use. Zoom is a dolly (OrbitControls distance).
- Comparison shots use their own cameras, also 20 degrees: straws at (0.13, 2.29, 4.97) aimed
  at (0.13, 0.05, 0.2), distance about 4.97, from above; anemone at (-0.9, 1.9, 6.4) aimed at
  (-0.35, 0.7, 0), a close-up on one bud with the creature running out of frame right and below.

### 3.2 How big the creature is in the frame (the key point)

Every creature is normalised to a fixed world size after it is built
(`creature/index.ts`, around line 350):

- Take the axis-aligned bounding box of the whole group, body AND every element mesh (the coat).
- Its largest dimension (a ribbon is measured folded) is scaled to 4.4 times `fit`. `fit` is 1
  by default, 0.8 for the straws specimen (a small creature), 0.88 when a trunk is added (the
  trunk reaches out of the body's frame).
- The group is translated so the bounding box CENTRE sits at the origin, where the camera aims.

With a 20 degree vertical field at 11.52 the visible frame is 4.06 units high, and 7.22 wide at
16:9. So the creature's largest dimension is 108 percent of the frame height (it touches or
spills over top and bottom if it stands up) and 61 percent of the width if it lies across. With
fit 0.88 it is 95 percent of the height. The coats are dense and long (element size 1.5, density
1.45), so the bounding box is filled with matter: the silhouette is close to the box. The result
is a subject that occupies most of the frame, edges cropped at times, like a macro plate.

There is no per-creature camera distance: the world size is normalised instead, and the camera
stays where it is. A new creature appears at exactly the same scale in frame as the last one.

### 3.3 Orbit limits and controls

- OrbitControls with damping on, damping factor 0.06.
- minDistance 3, maxDistance 30 (absolute, world units). From the opening 11.52 that is a zoom
  range of 3.8x closer to 2.6x further.
- No polar or azimuth limits (defaults: full sphere, poles excluded by OrbitControls). Pan is
  left at OrbitControls' default (enabled: right drag, or two-finger drag on touch). Rotate and
  zoom speed at defaults (1).
- Auto-rotate exists (speed 0.35, about one turn every 171 s at 60 fps) but is off by default;
  the panel can turn it on. It is forced off in comparison shots.
- The orbit target never moves: it stays at the origin, and the creature is kept near it by the
  treadmill rig (below).

### 3.4 Focus

- Autofocus point: whatever surface is under the frame centre, read every 12 frames from the
  G-buffer depth (a 1 pixel readback through a depth probe). If only backdrop is there, the focus
  point goes back to the origin.
- A click (pointer up within 4 px of where it went down) focuses on the surface under the
  pointer and switches to manual focus; a new creature resets to auto with focus point at the
  origin.
- Rack focus: the focus distance eases towards camera-to-focus-point distance at a rate of
  5 per second (each frame moves min(1, 5 dt) of the remaining gap). Starts at the camera's
  distance from the origin.
- Depth of field strength: shader aperture uniform = `aperture` setting times 0.35 (default 0.9,
  so 0.315); maximum blur radius = `maxBlur` (16 px) times the current pixel ratio. This is a
  slider-driven blur, not a physical lens: we already do better on this axis.

### 3.5 Automatic camera moves: the operator and the treadmill

There is no scripted camera path. What moves is the creature, filmed by a simulated operator:

- The world is a treadmill. The creature swims (thrust against drag, see the motion notes), but
  instead of leaving the lights and shadow maps, its rig is placed at an offset `ahead`: how far
  it has got ahead of the camera's aim. The water and the motes move the other way.
- Each frame the operator's settled velocity eases towards the creature's velocity with a time
  constant of 3 s. The camera velocity is that settled velocity plus `ahead` divided by the lag
  (0.9 s by default, panel range 0.1 to 3). `ahead` grows by creature velocity times dt and
  shrinks by camera velocity times dt. So every surge or turn lets the creature drift off-centre
  in the frame, and the operator catches up over about a second.
- On a new creature there is no catching up: the operator starts already matching its velocity,
  and the creature enters already swimming at 0.8 of its cruising speed.
- A hand-held wobble is added to the rig position: amplitude 0.05 times wander (0.68 default)
  times "moving" (0 to 1), so about 0.034 units, as three slow sines (0.53, 0.41, 0.33 rad/s
  with fixed phases) on x, y and z, plus a small vertical bob at twice the stroke phase
  (0.045 times the recoil).
- Defaults: travel (cruise) 0.82 units/s, cruise reference 0.45, wander 0.68, gait amplitude
  0.35, cadence 0.48 strides/s, contraction 1 at 0.3 cycles/s, motes 0.81. The gait, contraction
  and flaps fade in over the creature's first 2.5 s (smoothstep).

Note the important side effect: the creature is never perfectly centred, which reads as life and
as a camera operator; but the excursions are small against a 4.06-unit frame.

## 4. Pointer and touch

- Pointer down records the position. Pointer up: if the pointer moved 4 px or less and a creature
  exists, focus at that point (normalised by window size, y flipped). If that hit a surface and
  the "hand" is allowed (not comparison mode), a tap is placed: the focus point is converted into
  creature-local space and a tap age is reset to 0; the physics spreads a ring of pressure over
  the coat from there.
- The hand: pointer move and pointer down set a normalised device position and mark the pointer
  as present. A mouse stays present until it leaves the canvas; a finger (or pen) is present only
  while touching (pointer up or cancel clears it for non-mouse pointers).
- Each animated frame, if the pointer is present: cast a ray from the camera through the pointer,
  move it into the creature's local space, and take as the hand the point on the ray nearest to
  the creature's centre (the origin of its space). Its velocity is the change since last frame
  divided by dt and by creature size, smoothed with a 0.08 s time constant. When the pointer is
  absent the velocity decays with a 0.1 s time constant. The coat parts around the hand and is
  combed in the direction it moves.
- Hover strokes the coat with a mouse; with touch, stroking happens while the finger drags, and
  that drag also orbits the camera (OrbitControls takes the same events), so on touch stroking
  and orbiting are the same gesture.
- Drag: orbit. Wheel or pinch: zoom (dolly). Right drag or two-finger drag: pan (default).
- Shift plus drag swings the key light around the creature (0.008 rad per pixel, elevation
  limited to -35 to 88 degrees); Shift plus wheel moves it nearer or further. A faint frame of
  the soft box shows while it moves and lingers 0.8 s. Desktop only in practice (no touch
  equivalent).
- Keyboard: Space new creature; Left and Right arrows step the body through the catalogue (and
  lock it); Up and Down step the palette (auto first, then the list); Enter applies pending
  changes; Escape closes an open popover, else drops pending changes; H hides the whole
  interface (and the panel and HUD); C cycles the comparison wipe (comparison mode only). Keys are
  ignored when focus is in an input or select, or with Meta, Ctrl or Alt held.

## 5. Frame pacing and quality

The reference has no quality tiers. It has one adaptive knob (resolution) and one last resort
(cadence, i.e. fewer frames per second). Rationale recorded in the file: handing the GPU more
frames than it can draw shows up as a stutter, not a lower rate (measured: eleven frames at 8 to
17 ms, then one of 95 ms); GPU timings mislead because the GPU lowers its clock when it has spare
time (the same frame took 13 ms back to back and 25 ms with pauses).

- Base pixel ratio: min(devicePixelRatio, 1.5).
- Display period: the gaps between rAF callbacks are kept (last 90); the period is the 10th
  percentile gap, at least 4 ms.
- Cadence: frames are drawn every `cadence` refreshes. The base cadence is
  max(1, round(16.67 / period)), i.e. never more than 60 fps (on a 120 Hz display the base
  cadence is 2). A refresh is skipped if less than (cadence - 0.5) periods passed since the last
  drawn frame.
- GPU back-pressure: after each frame a fence is inserted and flushed. A frame is allowed only if
  fewer than two fences are still pending (one in flight is normal). If two are pending the
  refresh is skipped and counted as a miss (once per stall), unless inside the grace window.
- Time step: from the display timestamps between drawn frames, clamped to 0 to 0.05 s; 1/60 for
  the first frame. An fps estimate is smoothed at 0.05.
- Judgement every 30 drawn frames: miss rate = misses / frames.
  - Above 0.1: if the last step up was a try, double the wait before the next try (cap 60 s).
    One notch lighter; a second notch if the rate is above 0.5.
  - Otherwise accumulate clean seconds (frames times cadence times period) if the rate is exactly
    0, else reset them. When clean time reaches the wait (starts at 2 s), try one notch heavier.
- A notch lighter: resolution scale minus 0.05 down to a floor of max(0.6, min(1, 1/base
  ratio)), i.e. never below one device pixel per CSS pixel unless that would be under 0.6. Only
  at the floor does the cadence increase, up to four times the base (15 fps on 60 Hz). A notch
  heavier: first bring the cadence back towards the base, then the scale up by 0.05 to 1.
- A new creature: the wait resets to 2 s, and misses are not counted for 1.5 s (shader compiles,
  uploads).
- Comparison shots and the panel's "adaptive resolution" switch can turn scaling off (scale reset
  to 1).

## 6. Settings, defaults and ranges

Two layers: the `render` object (lighting, passes, lens, grade), and the creature, wave and
motion parameters. All live, edited by the lil-gui panel (hidden unless `?advanced` is in the
URL query, then toggled by an icon). Defaults below are the shipped ones, with the panel range.

Creature (rebuild on change): seed 0 to 1e9 step 1; variety 0 to 1 (per-seed spread of the three
following); density 0.5 to 1.8 (default 1.45); element length 0.5 to 1.8 (1.5); lumpiness 0 to
2.5 (1.75). With variety, each seed scales density by 0.8 to 1.12, element length by 0.72 to 1.18
and lumpiness by 0.45 to 1.35 (lerped from 1 by variety, clamped to the ranges), from its own
random stream.

Waves: animate (on); wave amplitude 0 to 3; wave speed 0 to 3; current 0 to 1.5; stiffness 0.3 to
3 Hz; damping 0.8 to 0.995.

Motion: gait kind (its body's, from its shape, jet, screw, cilia, fin, rings, tadpole, flex,
clap); contraction 0 to 2.5 (1); contraction rate 0 to 1 per s (0.3); gait 0 to 2.5 (0.35);
cadence 0 to 1 beats/s (0.48); swim speed 0 to 2 (0.82); wander 0 to 2.5 (0.68); camera lag 0.1
to 3 s (0.9); motes 0 to 2 (0.81); coat drag 0 to 1; coat suppleness 0.3 to 2.5; trail 0 to 8;
stalk bend 0 to 1; suppleness 0 to 2.5; stalk independence 0 to 2; contact cushion 0 to 1.

Lighting: exposure 0.3 to 2 (1); key light 0 to 12 (5.5); studio rotation -pi to pi (-2.76);
key left/right -8 to 8 (-4.5); key height 0 to 10 (6.2); key behind/front -8 to 8 (3.2); key
distance 2 to 12 (6); soft box half-size 0 to 4 (2.31); shadows 0 to 1 (1); shadow softness 0 to
2 (1); back light 0 to 8 (2.5); environment 0 to 2 (0.4). Not in the panel: key cone half-angle
0.75 rad, key aim height 0. Each of the four key samples sits at plus or minus 0.6 soft-box size
from the centre; intensity is key light times distance squared over 4 so that illuminance at the
subject does not change with distance. Back light from (2.5, 3, -6) in the studio frame.

Dark studio (dark palettes): environment times 0.55, ambient share 0.25, key gain 1.4, shadow
gain 2.4 (capped at 1), key x times 0.8, key z times 1, back light times 0.5, floor bounce 1.

Material (subsurface): mean free path 0.005 to 0.3; depth colour 0 to 6; single scattering 0 to
4; forward scattering g -0.5 to 0.95; light through walls 0 to 4; bounces in a throat 0 to 1.5;
soft shadow edges (sssAmount) 0 to 1 (0.53); soft edge width (sssRadius) 0 to 0.15 (0.03); skin
mottling 0 to 2; organic irregularity 0 to 2.

Shade: occlusion 0 to 1.5 (0.7); screen bounce 0 to 3 (0.25); bounce reach 0.05 to 1.5 (0.89);
baked bounce 0 to 3; contact shadows 0 to 1 (0.29); contact reach 0.02 to 0.4 (0.12). Not in the
panel: GI thickness 0.255, GI occlusion 0.35.

Optics: aperture 0 to 4 (0.9); max blur 2 to 32 px (16); grain 0 to 0.12 (0.041); vignette 0 to
1 (0.22); chromatic aberration 0 to 0.006 (0.002); auto-rotate (off). Backdrop bright spot x 0.1
(not in the panel).

Grade: a per-channel slope, offset and power (defaults slope 0.976 / 0.965 / 0.998, offset -0.013
/ -0.002 / 0.007, power 0.931 / 0.935 / 1.039), saturation 0.5 to 1.5 (0.97). Film look on (1):
density 0.7 to 1.3 (1); contrast 0.8 to 1.8 (1.4); pivot 0.3 to 0.75 (0.57); highlight knee 0.4
to 0.9 (0.6); roll-off 0 to 1 (0.45); black level -0.08 to 0.08 (-0.045); shadow saturation 0 to
1.5 (0.6); highlight saturation 0 to 1.5 (1.2); shadow tint hue 0 to 360 (155) and amount 0 to
0.1 (0.035); highlight tint hue (0) and amount (0.013); tint balance -1 to 1 (0); softness 0 to 1
(0.4).

Diagnostic switches: adaptive resolution, depth prepass, GI, subsurface blur, depth of field,
SMAA, finish (grain, vignette, grade), cast shadows. Plus an "Export PNG (x2)" button.

The comment history in `settings.ts` matters more than the values: the owner of the reference
pushed repeatedly for less ambient light and a dominant, close key with near full shadows
("too flat, 3D demo look"), then backed off when frills burned out. A key from the side and a
little in front, high, so forms turn from a lit flank to a dark one; the back light casts its own
shadow, otherwise it becomes a flat front fill. We have already adopted this logic in our stage.

## 7. Palettes and how they are assigned

Twelve palettes, each with four generic roles (p1 main light colour, p2 secondary for bands and
zones, p3 saturated accent and tips, p4 deep colour) plus a backdrop centre and edge. Authored in
sRGB. Values (p1, p2, p3, p4, backdrop centre, backdrop edge):

| name | p1 | p2 | p3 | p4 | bg | bgEdge | dark |
|---|---|---|---|---|---|---|---|
| lavande | #ebe9e6 | #dde8d8 | #b0add3 | #4a3352 | #dcdee0 | #b3b7bc | no |
| corail | #ff9e66 | #f2674f | #ffd6a6 | #2c3242 | #16181c | #040507 | yes |
| orange | #f18d36 | #5f9482 | #ffd49c | #2a2622 | #c9cfd2 | #9ea6a8 | no |
| pastel | #efeaf2 | #78c9a2 | #a487dd | #e3d76e | #141618 | #030405 | yes |
| cobalt | #f3efe9 | #b4d487 | #1d3fd8 | #0c1a5e | #e3e5e7 | #bec2c7 | no |
| citron | #f2de6e | #c4ecd0 | #f6f0cf | #c98a2b | #2c2b32 | #1a1a20 | yes |
| lagon | #f1e8d2 | #6fcfc0 | #e7b955 | #b85a43 | #2c2c33 | #1a1b21 | yes |
| jade | #b9dba6 | #9ccf95 | #dcefcd | #5e9468 | #444b4e | #2b2f32 | yes |
| corolle | #f6dea4 | #f2837a | #a878cf | #c4303c | #d9dcde | #aeb3b8 | no |
| nacre | #f1e7d6 | #6f8c2c | #f0d9de | #2a2632 | #d6dbdc | #aab1b3 | no |
| calice | #f1e6d3 | #f3b4a8 | #8f68cc | #e2452a | #d2d6d7 | #a9afb1 | no |
| peche | #f5ece2 | #f2b199 | #7458c6 | #c4523f | #dfe0e2 | #b8bcc0 | no |

Observations: seven light studios (pale grey backdrops between #c9cfd2 and #e3e5e7) and five dark
ones; the flesh is almost always a pale cream or a single warm colour, with one saturated accent
used sparingly at tips; the backdrop is always a desaturated neutral, slightly cool on the light
side, nearly black on the dark side. An unknown name falls back to lavande.

Assignment, all from seeded streams so a link always rebuilds the same colours:

- Each film specimen has a preferred list, duplicates acting as weights: anemone cobalt x2,
  lavande; straws orange x2, peche, cobalt; helix pastel x2, lavande; pompom cobalt x2, peche;
  dendrite corail x2, pastel; medusa lavande, pastel, peche, corail; urchin citron x2, corail,
  pastel, peche; chenille lagon x2, pastel, citron, orange; arche jade x2, lavande, citron;
  volants corolle x2, peche, lavande; ecailles nacre x2, peche, cobalt, calice, jade; trompe
  calice x2, peche, corolle.
- A composed creature pools the lists of the specimens its body and each element come from
  ("takes after either parent").
- With palette "auto", a stream seeded from seed XOR 0x5bd1e995 first picks the archetype (if
  auto) and then the palette from the preferred pool.
- With variety above 0, a separate stream (seed XOR 0x1b873593) replaces it with any palette at
  random with probability 0.35 times variety (so 35 percent of the time at the default).
- An explicit palette (link or menu) wins and is remembered across new creatures ("paletteChosen")
  until set back to "Matched".
- Backdrop painting: a 512 px canvas filled with a radial gradient whose inner circle is at
  (512 x backdropX, 30) radius 10, outer at (same x, 120) radius 560, from centre colour to edge
  colour: brightest near the top, towards the left by default (x 0.1). The page background is
  set to the centre colour too (so the veil and any gap match). The interface switches to its
  dark theme on dark palettes. The motes are tinted with the backdrop colour.
- When a composition is rebuilt without the palette being touched, the palette in use is pinned
  so the change is the only thing that shows.

## 8. Choosing a new creature, and the transition

New creature (Space or the "New" button):

1. Pending dock changes are folded in first (without building).
2. A new seed: uniform integer below 1e9 (Math.random, not reproducible, but everything after is
   derived from the seed).
3. A stream from seed XOR 0x2545f491 draws: the body (unless locked) uniformly from 13 bodies;
   the elements (unless locked) by count 1 with probability 0.15, 2 with 0.6, 3 with 0.25 (max 3),
   distinct kinds uniformly from 12; and, when the body is not locked, a trunk: hollow with
   probability 0.12, solid 0.08, none 0.8; the body count goes back to "drawn".
4. Palette back to auto unless one was chosen; variety set to 1.
5. Rebuild behind the veil.

Bodies (13): cluster (buds 3 to 10), lobes (arms 1 to 7), globes (balls 1 to 6), pebble
(swellings 1 to 5), chain (balls 2 to 7), serpent (bends 1 to 5), spiral (turns 1 to 3), arch,
star (arms 3 to 10), coral (branches 2 to 7), club, trunk, sheet (lobes 3 to 8). Elements (12):
tubes, cups, cup heap, ball stalks, stacked discs, frills, fingers, beads, spines, fur, rods,
scales. Layouts (6) for two or more element kinds: crowns, patches, bands, sides, ends, parts;
"auto" lets each creature draw one that suits its body.

Transition (the veil): building is synchronous and stalls the page for a moment, so the change is
hidden rather than animated.

- The veil is a full-screen layer painted in the current page background colour (the old
  backdrop). It fades in over 0.22 s; the code waits 240 ms, then two animation frames so it is
  fully painted, then builds the creature, then waits two more frames (the first frame of a new
  creature is slow), then fades the veil out over 0.7 s.
- A "growing" indicator (a 120 x 1 px thread with a moving highlight, 1.8 s loop, and a short
  status label) fades in only after 0.5 s of veil, so quick builds never show it. It is animated
  with transform and opacity only, so the compositor keeps it moving while the main thread is
  stalled.
- Builds are serialised: a request during a build sets a pending flag, and the loop builds again
  once with the latest parameters.
- Old creature: removed from the rig and disposed after the new one is attached. Backdrop
  repainted, focus reset to auto, pacer told "new load", title animates in (rise from 6 px with a
  3 px blur over 1.1 s, the meta line 0.12 s later).
- The new creature enters already swimming at 0.8 of its cruise speed, its gait growing in over
  2.5 s; the operator starts matched to it, so there is no jump of the camera.

Pending changes ("draft"): any dock edit (body, count, trunk, layout, elements, sizes, shares,
palette) is gathered in a draft instead of rebuilding, shown in the dock with an Apply button
(Enter) and a discard cross (Escape). If the edits come back to what is built, the draft is
dropped. Locks toggle immediately (they never rebuild). Applying folds locks, sizes, shares and
palette into the parameters and rebuilds.

## 9. Links

The URL hash is rewritten (replaceState, no history entries) after every build:
`seed`, then either the composition (`body`, `el` comma list, optional `layout`, `n` body count
when asked for, `trunk` hollow or solid, `sz` per-element size ranges like `straws:0.6-1.4`, `sh`
share factors like `fur:2`) or `type` for a named specimen; `palette` unless auto; `v` variety if
above 0; `lock` listing locked parts. Restoring reads all of these; links from before traits
existed have no `v` and rebuild with variety 0. In comparison mode the hash keeps naming the shot.
Element size sliders span 0.3 to 2 in steps of 0.05; share factors step through 0.25, 0.33, 0.5,
0.67, 1, 1.5, 2, 3, 4.

## 10. What the interface offers (features only, not the look)

- Name of the creature: a composed creature is named from its parts ("Spiral of Fur, Stacked
  discs & Tubes"); a film specimen by its name. A meta line: "Specimen no. <seed>" and the
  palette name. A small brand line above.
- A dock: the body (opens a catalogue with a short hint per body, plus "Random"), its lock, a
  count chip (minus, number, plus; the number back to auto on click; limits from the body), a
  trunk chip (add a hollow trunk; switch hollow and solid; remove); the elements as chips (click
  to replace and to set its size range min and max and its share of the body; cross to remove;
  plus to add up to three), with a lock; the layout picker (disabled with one element kind,
  options that do not fit greyed); the palette picker (swatch discs; "Matched" for auto); Apply
  and discard when changes are pending; "New".
- Corner tools: save a still (PNG at twice the base pixel ratio, named after the seed), advanced
  settings (only with `?advanced`), help card (a short paragraph and the gesture and key list),
  and a specimens list (hidden by a flag at the owner's request).
- A one-line hint near the bottom ("hover to stroke, click to focus") that leaves after 9 s or at
  the first pointer down; hidden on narrow screens.
- Everything fades out after 3.2 s without pointer movement (except an open card), and comes
  back on any pointer move, pointer down or key. It does not fade while a popover is open or the
  pointer is over the dock or tools. A click outside closes any popover.
- Narrow screens (640 px and below): the dock moves up, the tools go to the bottom centre, labels
  shrink or disappear. Reduced motion: transitions almost instant, the loader and thread static.
- Loading screen: a CSS-only drawing of a breathing body ringed by 36 swaying stalks (lengths
  32 to 59 px, each phase-shifted by 0.23 s), slowly turning (60 s per turn), with the brand,
  a title, a progress thread and a status line.
- Comparison mode (`#ref=<shot>`): fixed creature and camera, viewport forced to 16:9 at window
  width, the film frame laid over the render and revealed by a vertical wipe (panel slider, and C
  cycles wipe, reference only, render only), a HUD line with seed, type, palette, instance count
  and build time, adaptive resolution off. Dev helpers in the console: capture a frame to disk
  through the dev server, measure how much of the body the coat hides, film recording.

Many of these are explanatory text, which our rules forbid (help card, hint, labels like "Body",
"Elements", hints in the catalogue). Features worth keeping are the behaviours, not the words.

---

## What we must build

Our code read: `src/main.ts`, `src/render/lens.ts`, `src/render/pacer.ts` (plus the definitions
they depend on: `src/creature/creature.ts:165`, `src/creature/shape.ts:85-88`,
`src/motion/behaviour.ts:134`).

### A. Why the reference creature is large and ours looks small

The reference normalises the creature's world size to the frame; we size the frame to a
conservative bounding sphere. Concretely:

1. What is measured. The reference measures the axis-aligned box of body plus coat and makes its
   longest side 4.4 units, centred on the box centre. We measure `reach`
   (`src/creature/creature.ts:165`): a sphere around the CENTROID OF THE SPINE that holds the
   surface with a 1.15 margin on the body radius (`src/creature/shape.ts:85-88`), plus 0.45 of the
   element length. For a curled or tapered body the spine centroid is off the visual centre, so
   this sphere is much larger than half the visible extent; the margins add more. Nothing aims
   the camera at the visual centre either: the orbit target is the group origin.
2. How much of the frame. We fill 86 percent of the frame's short side with the sphere's
   DIAMETER (`src/render/lens.ts:30`, `src/render/lens.ts:54-57`). The reference fills 108
   percent of the frame height with the box's LONGEST SIDE. For a body of visible length D seen
   side on, our frame height is 2 reach / 0.86, at least 1.16 D and typically 1.3 to 1.5 D once the
   centroid offset and margins count; the reference's is 0.92 D (1.05 D with a trunk). So the
   reference subject is 1.3 to 1.6 times larger linearly, 1.6 to 2.6 times larger in area.
3. Landscape. A sphere fitted to the short side leaves the long axis of an elongated animal at
   only 37 to 48 percent of a 16:9 width. The reference's long side spans 61 percent of the width
   and may crop top and bottom when the creature stands up; macro plates crop.
4. Thin bodies. Our bodies are elongated with a sparse coat, so the area inside the sphere is
   mostly backdrop. The reference's coats (element size 1.5, density 1.45) fill their box.
5. Viewpoint. The reference looks slightly up at the creature (elevation -7.7 degrees), which
   makes it loom; our default direction (0.25, 0.12, 1) looks slightly down
   (`src/main.ts:86`).
6. Not a cause: focal length. Our 100 mm on a 24 mm short side gives a vertical field of about 7
   degrees against the reference's 20; perspective is flatter, but framing is set by distance, so
   this changes depth and bokeh, not size.

What to build:

- A framing measure that matches what the eye sees: the bounding box of body plus elements (or
  their projected extent from the current view), centred on its own centre; set the orbit target
  to that centre (or translate the group so it sits at the origin, as the reference does).
- Frame the longest projected side, not a sphere: aim for the longest side at about 1.0 to 1.1 of
  the frame's short side (reference: 1.08), allowing crop, and check the long side against the
  long edge of the frame so a lying animal spans about 60 to 75 percent of the width. Replace
  `lens.fill` 0.86 of a sphere diameter (`src/render/lens.ts:30`) with that rule in
  `framingDistance` (`src/render/lens.ts:54-57`) and `placeCamera` (`src/main.ts:82-90`).
- Keep `reach` for shadow fitting, motes and touch radius; do not use it for framing.
- Default view from slightly below and three-quarter (`src/main.ts:86`), and decide in
  `docs/DECISIONS.md`.
- Measure: a screenshot test of the share of frame pixels covered by the creature (alpha or depth
  mask) at the default view, across a few dozen seeds. Target roughly 35 to 55 percent of the
  frame at 16:9, against what we have now.

### B. Camera behaviour

- Orbit limits: ours are relative to framing (min max(0.4 framing, ...), max 2.4 framing,
  `src/main.ts:88-89`), which is better than the reference's absolute 3 to 30 and should stay;
  recheck the minimum once framing is tighter. We disable pan (`src/main.ts:189`), the reference
  allows it; keeping pan off is right for touch (two fingers pinch), but then the target must be
  the visual centre (above). Consider polar limits so the camera never goes under the floor
  bounce or straight overhead; the reference has none.
- Operator: the reference keeps the target fixed and lets the creature lead in the frame with a
  0.9 s lag, operator velocity settling over 3 s, plus a hand-held wobble of about 0.034 units.
  We only add a small surge and swell offset (`src/motion/behaviour.ts:134`). Build the operator
  model in `src/motion/` (creature drifts off centre on surges and turns, camera catches up over
  about a second), scaled to our reach, and a hand-held wobble scaled to the frame. Starting a new
  creature matched to the operator, already moving.
- Auto camera moves: the reference has only an optional slow auto-rotate (off). Nothing to copy;
  if we want idle drift, base it on the operator, not a turntable.
- Focus: we already focus by tap on the GPU and never read back (`src/main.ts:95-106`); the
  reference's rack focus rate (5 per second) and "autofocus on frame centre" are behaviours to
  match on the GPU side.

### C. Pacing and quality

- Our pacer (`src/render/pacer.ts`) already takes the reference's key lesson (miss rate, not GPU
  time; doubling retry wait). Differences: we detect a miss from the callback gap (more than 1.45
  slots, `src/render/pacer.ts:57`) because WebGPU has no fence we can poll; the reference also
  refuses to submit with two frames in flight, which prevents the queue-fill stutter. Find an
  equivalent for WebGPU (for example `device.queue.onSubmittedWorkDone()` tracked as a promise
  count, and skip a refresh while two are outstanding) and keep the gap test as a fallback on
  WebGL2.
- Judging window: 45 frames, threshold 0.12, step down 0.1, step up 0.05, retry 3 s up to 90 s
  (`src/render/pacer.ts:59-109`), against 30 frames, 0.1, 0.05 both ways, 2 s up to 60 s. Ours is
  fine; the floor 0.6 is passed in at `src/main.ts:200` and does not honour the reference's
  "never under one device pixel per CSS pixel when the base ratio is above 1" rule; consider it.
- Tiers only ever go down: `heavier()` raises the scale but never the tier
  (`src/render/pacer.ts:101-109`). A bad first second (shader compile outside grace) can lock a
  good machine into `medium` for the session. Add a careful step back up a tier after a long
  clean spell, with the same doubling wait.
- Grace: we give 1200 ms per new creature (`src/render/pacer.ts:36-38`, called at
  `src/main.ts:78`); the reference gives 1500 ms and also resets the retry wait. Do both.
- The reference's last resort, a lower cadence (down to 15 fps), is forbidden by our
  constraints: our floor is a lower tier and resolution, never frame rate.
- Base pixel ratio: reference min(dpr, 1.5) for everything; ours 1.5, 1.5, 1.15 by tier
  (`src/main.ts:19-23`, `src/main.ts:37`). Keep.
- Level of detail by on-screen element size (reference: light mesh under 32 px, back over 40 px,
  measured at the base ratio) is worth building once framing is tight, because close-ups will
  be the norm.

### D. New creature and transition

- We swap creatures instantly (`src/main.ts:51-79`): remove, build, add in one frame. Build the
  equivalent of the veil: cover in the old backdrop colour (fast fade in), build, wait two frames,
  uncover (slower fade out), with a progress mark that only appears if the build lasts more than
  half a second, animated on the compositor. Or, better than the reference, a cross-dissolve if
  we can build off the frame loop.
- Serialise builds (latest request wins) and keep the operator matched on entry.
- Palette assignment: our genome already derives colours from the seed; note the reference's
  weighting idea (a preferred palette per family, 35 percent stray) and its palette set as a
  calibration of what reads well: pale cream flesh, one accent, neutral backdrop, five of twelve
  dark.

### E. Interface features to consider (in our own vocabulary and look)

- Idle fade of all controls after about 3 s without input, back on any input.
- Keyboard: Space new species, H hide everything, arrows to step what we expose.
- Still export at twice the base resolution (we export a composed plate already,
  `src/main.ts:108-125`).
- Locks (keep this part, draw the rest) map naturally onto our genome crosses; decide whether we
  want them.
- No help card, no hint line, no labels that explain (our constraint 5).
