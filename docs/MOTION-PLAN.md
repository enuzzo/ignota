# Motion plan: why our creatures move like a metronome, and what to change

Studied on 2026-12-10, after the owner said our motion is unnatural and monotonous. Study only:
the reference (drschizzo/creatures, no licence) was read for its techniques and numbers, which
are described here in our own words. No reference code is copied or translated.

Sources: reference `src/motion.ts, gaits.ts, physics.ts, waves.ts, pointer.ts, creature/spine.ts,
creature/kinds.ts`; ours `src/motion/field.ts, sway.ts, behaviour.ts, src/creature/material.ts,
src/main.ts`. Our timing baseline: `bench-out/bench.json`, seed 77, laptop, 1.3 ms a frame on
WebGPU and 2.9 ms on WebGL2 at the high tier.

Units: "element lengths" means a tip displacement divided by the element's length (0.2 is about
11 degrees of lean). Rates are radians per second unless marked Hz.

## 1. Measurements, side by side

| What | Reference | Ours |
|---|---|---|
| Ambient body waves | 6 sines (2 per axis), wavelength 0.7 to 2 creature sizes, rates 1.15 to 2.37 (periods 2.7 to 5.5 s), 0.8 percent of size per axis; pinned at an anchor (weight smoothstep of distance from the anchor); calmed to 40 percent once a swimmer's gait is running | 5 sines (field.ts:32-49), wavelength 1.4 to 3 body lengths, rates 0.5 to 1.5 and 0.8 to 2.4 (periods 2.6 to 12.6 s), peak 0.8 to 1.9 percent of size; weight 0.45 + 0.55 u along the body, never pinned (sway.ts:53) |
| Coat driving field | a separate current: 5 travelling sines across the creature, wavelength 0.53 to 0.91 creature sizes, rates 1.6 to 2.9 (periods 2.1 to 3.9 s), 0.45 element lengths, coherent: neighbours move together with a phase lag (a wind over wheat) | the same 5 body waves again, positions x 2.1, time x 1.6, plus a random offset of up to 19 world units per element (sway.ts:93): every element gets a random phase, so neighbours are uncorrelated and the coat shimmers instead of waving |
| Coat amplitude | current 0.45 + individuality 0.27 x (0.6 to 1.4) x (length ratio)^1.2 + drag 0.53 x flow + trail of the root's velocity + rock 0.12; soft saturation at 0.14 to 0.5 element lengths set by packing | eddy about 0.05 element lengths rms (0.5 x field, times flex 0.47 to 0.7, main.ts:61), whip 0.06 to 0.18 at the tail and 0.01 to 0.04 at the head (sway.ts:95), constant drag 0.12 at cruise (sway.ts:96); no saturation |
| Dominant coat rhythm | many: 5 current frequencies, 2 own frequencies per element (different for every element), gait, pulse, beat | one: the stroke whip at 0.3 to 0.7 Hz, in step for every element at the same u (sway.ts:95) |
| Per-element frequency spread | own rates (1.5 to 2.8) and (2.3 to 3.9) x 1.28, divided by sqrt(length / mean length): long elements swing slower and wider, short ones flicker | none: every element sees the same 5 frequencies x 1.6 |
| Inertia, follow-through | guides (1 element in 8) are damped springs at 0.46 Hz, damping ratio about 0.67 (about 6 percent overshoot), stepped at 60 Hz; driven by the root's own velocity through the water (trail 3.2 / size): the coat lags behind every move of the body and settles after it | no state at all: the coat is a function of time (sway.ts:85-127). A turn, a burst or a startle reaches the coat only through `flow`, set instantly from speed and yaw rate (behaviour.ts:142), the same for every element |
| Bend along the element | the lean starts at the root and reaches the tip 0.22 s later; the difference is drawn as a bow 4g(1 - g) x 1.1, so the middle leads the tip and the element arcs; rest shape is a clamped rod, chord g(3 - g) / 2, mixed 0.6 | parabola `lean t^2` (sway.ts:121) with the push seen `0.5 + 0.3 rand` s later at the tip (sway.ts:92); no bow from the lag |
| Coat on a bending body | each element tilts with the surface as the gait bends it (normal turned by the gradient of the gait), so the coat fans open on the outside of a bend and closes on the inside | elements are translated with their root and keep their rest axis (sway.ts:89, :107-109); body normals are not deformed at all (material.ts:79 sets only `positionNode`): the body's shading slides under a moving outline |
| Gaits | 9, chosen by body shape: undulate (elongated: side 3.0, up 1.2, axis 0.6), squeeze and stretch (compact: 1.3, 1.1, 2.2), lean and whip on a foot (0.4, 0, 1.45, wave climbing from the foot), jet (bell closes), screw, ciliary rowing, fin (margins ripple), rings (peristalsis down a chain), tadpole, flex, clap | 3 by gene (genome.ts:173), all on the same worm: sideways sine with an up part at 0.3 (sway.ts:56), envelope 0.22 + 0.78 u^2 (sway.ts:46) |
| Contraction | 0.3 Hz (jets 0.5 Hz); draw in over 0.24 of a cycle by a half cosine, let go over 0.51, rest 0.25; source to tips 0.6 cycle (rings 1.0); body draws in 13 percent towards its axes and every element shrinks 20 percent about its root 0.06 cycle later | similar shape (sway.ts:40), 0.15 to 0.35 Hz, squeeze 0.03 (undulate) to 0.2 (jet); the coat never shrinks or retracts |
| Effort over time | continuous: 1 + 0.26 sin(0.61 t) + 0.1 sin(1.37 t + 1.1) + 0.2 x squeeze (periods 10.3 s and 4.6 s): a few strong strokes, then coasting | discrete moods (behaviour.ts:18-24, :73-81), durations 1 to 14 s, eased over 1.1 s; within a mood every stroke is identical |
| Heading and attitude | yaw 0.2 sin(0.29 t) + 0.11 sin(0.67 t + 1.3) (periods 21.7 s and 9.4 s); bank = -1.3 x yaw rate; pitch 0.08 sin(0.41 t + 0.5) + 0.03 sin(0.97 t) (15.3 s, 6.5 s); the head recoils against each tail stroke (yaw -0.026 x side amplitude, pitch and roll at stroke phase); rises and sinks (17 s) | wander sin(0.21 t) and sin(0.083 t) (periods 30 s and 76 s) into a yaw rate, pulled back to the lens (behaviour.ts:118-123); pitch 0.16 sin(0.17 t) (37 s, :124); no recoil |
| Travel and camera | thrust from what the body does, drag along the heading tau 0.9 to 2.2 s, drag across 4 x faster (it skids in turns); the operator follows the velocity of the last 3 s and closes the gap with a 0.9 s lag, so bursts carry the animal across the frame and the camera catches up; hand-held drift 0.05 at 0.53, 0.41, 0.33 rad/s | the animal is held in the frame; travel shows only as motes and a small surge (behaviour.ts:128-134) |
| Touch | a hover or drag is a hand in the water: the coat within 0.16 of the creature's size parts round the pointer's ray (1.6 element lengths), sinks a little, and is combed the way the pointer moves (1.6 at 1.5 sizes/s); the lean limit under the hand grows 4 x; a tap sends a ring at 0.9 size/s, 0.09 size wide, rising over 0.08 s and fading with 0.5 s | tap only: a ring at 0.9 body lengths/s, 0.12 wide, fading with 0.7 s (sway.ts:98-103); shy animals change mood (behaviour.ts:60-71); no hover or drag, no local retraction |
| Hair coats | ciliary beat: power stroke 40 percent of the cycle, recovery 60 percent low over the skin, 1.1 Hz, 2.2 waves running forwards over the body (metachronal), sweep 0.3 to 0.55 element lengths | cilia sway like the rest |
| Static rest pose | meander along each element follows a slow field over the body (75 percent shared, 30 percent own): neighbours lean alike, groomed | bow direction from the element's random number (sway.ts:117-119): neighbours bow in random directions |

Counting the rhythms a single coat element shows: reference about 19 sources (6 ambient, gait,
pulse, 5 current, 3 own with frequencies unique to that element, beat, 2 effort modulations,
filtered through a resonant spring); ours 12 sources but only two frequency sets, the second a
copy of the first sped up 1.6 x, and the visible part dominated by one stroke frequency in step
along the body.

## 2. Diagnosis

1. Monotonous: the coat's motion is one rhythm. The whip (0.06 to 0.18 element lengths) is two
   to four times the water's eddy (0.05 rms), and it beats at the stroke rate, in step for every
   element at the same place along the body. The eye locks onto that period within seconds.
2. Unnatural: the coat has no mass. Nothing lags, overshoots or settles. When the animal turns,
   bolts or stops, the coat does not swing out and come back; it changes pose instantly.
3. Unnatural: the water has no structure. The eddy's random phase per element turns the current
   into a shimmer of independent wobbles: real water moves neighbours together, a gust rolls
   across a coat as a visible wave.
4. Unnatural: coat and body disagree. The body bends but its coat does not fan or close, and the
   body's light does not follow its bend.
5. Monotonous: every creature moves the same way (a sideways wag), turns so slowly (30 s and 76 s
   periods) that it reads as static, and nothing in the head counters the tail.
6. Lifeless: no breathing in the coat (no retraction with the pulse), no response where it was
   touched, no gusts or changes in the water.

## 3. Ranked changes

Budget: 16.6 ms on integrated graphics and mid phones. Our coat draws about 1 500 main elements
(255 vertices each) plus up to 2 600 buds (66 each), about 0.56 million vertices, three times a
frame (colour, key shadow, rim shadow). Every added operation in the coat vertex shader is paid
about 1.7 million times a frame: 60 extra operations cost about 0.1 ms on a laptop GPU and 0.3
to 0.5 ms on a mid phone. Estimates below follow that rule; each change is measured with
`npm run bench` before and after, on both backends.

Shared verification tool (build it with M1): `tools/motion-probe.mjs`, headless, opens a seed
with `?bench`, reads a CPU mirror of 64 sample elements (tip offset in element lengths) every
frame for 60 s, and writes: rms lean in degrees, number of spectral peaks above 10 percent of the
largest, correlation of lean between neighbours (within 2 spacings) and between far elements
(half a creature apart), and a 10 fps strip of frames for the owner. Targets are given per item.

### M1. A coherent current with per-element voices (biggest effect, nearly free)

What: in `sway.ts` replace the eddy (line 93) by two terms.
- Current: 4 to 5 travelling sines with their own directions, wave numbers 2 pi / (0.5 to 0.9
  creature sizes) and rates 1.6 to 2.9, drawn per creature from `move.field` (new field names in
  `drawWaves` or a sibling `drawCurrent`, so existing draws are untouched). Evaluated at the
  root, no random offset. Amplitude 0.3 to 0.45 element lengths times `habitat.current`.
- Individuality: two sines per element with phases from its random number and rates
  (1.9 to 3.6) and (2.9 to 5.0) divided by sqrt(length / mean length), amplitude 0.6 of the
  current times (length ratio)^1.2. Needs a second random per instance: fold it from `params.w`
  with a hash in the shader rather than adding an attribute.
- Soft saturation: lean = push / (1 + |push| / limit), limit 0.14 to 0.5 element lengths from
  the spacing over the length, computed at birth (spacing is known in `coat()`), packed into the
  unused w of `iAlong` or a spare channel.
- Rest bow (sway.ts:117-119): direction from a slow field of the root position (3 nested sines
  of the root scaled to 7 / creature size), 75 percent shared, 25 percent own.
- Lower the whip (sway.ts:95) to a third once M3 gives it a proper lag.

Look: gusts of motion roll across the coat as waves half a creature long; inside a wave every
element is a little off its neighbours; long elements sway slower and wider than short ones;
the coat stops looking like a pulse in step with the tail.

Cost: about 30 more operations per coat vertex (two more sines than today, one division):
under 0.1 ms laptop, about 0.2 ms phone.

Verify: probe shows rms lean 8 to 20 degrees (today about 3 plus the whip), at least 5 spectral
peaks, neighbour correlation above 0.8 and far correlation below 0.3. Watch 20 s at f/8 on both
backends: no element crosses its neighbour more than today (count crossings in 10 frames of the
strip at 4x).

### M2. Elements answer like damped rods (resonance and lag, closed form)

What: every driving term in M1 is a sum of sines, so the steady response of a damped spring has a
closed form per frequency: gain 1 / sqrt((1 - r^2)^2 + (2 z r)^2) and phase lag
atan2(2 z r, 1 - r^2), with r = omega / omega0. Give each element omega0 = 2 pi x 0.46 Hz x
sqrt(mean length / length) (long elements are softer) and damping z = 0.55 to 0.7 (gene field
`move.limp`, new). Apply gain and lag per sine in the shader. Then draw the bend travelling up
the element: evaluate each sine at height t with an extra delay t x 0.22 s x (length / mean), and
add the difference between root and tip lean as a bow 4 t (1 - t) across the element. Replace the
parabola (sway.ts:121) by the clamped rod shape t (3 - t) / 2 mixed with t at 0.6.

Look: elements arc through the water (the middle leads, the tip follows); some sizes resonate
with the current and swing visibly more than their neighbours; no element moves like a stick
turning on its root.

Cost: per sine one sqrt, one atan2 and a few multiplies, about 15 operations x 7 sines: about
0.15 ms laptop, 0.4 ms phone. If the phone tier needs it back, compute gain and phase only for
the 3 strongest sines and let the rest pass unfiltered at the low tier.

Verify: probe shows the tip lagging the root by 0.15 to 0.3 s (cross-correlation peak); in the
strip, elements show an S or C curve in at least a third of frames.

### M3. Follow-through: the coat lags the body's turns, bursts and strokes

What, in two parts.
- Periodic part (the stroke): the root's velocity from the stroke is the time derivative of
  `strokeAngle`, known in closed form. The coat's drag is minus that velocity times 3 / body
  length, passed through the same closed-form spring as M2 at the stroke frequency. This replaces
  the hand-tuned whip (sway.ts:95) with a physically lagged one.
- Transient part (turns, bursts, startles, gusts): a damped spring on the CPU, in
  `behaviour.ts`, for the whole body: state = coat deflection in creature space (3 values) and
  angular swing (3 values), driven by the creature's linear acceleration and its angular velocity
  (yaw rate, pitch rate, bank rate), natural frequency 0.46 to 0.8 Hz, damping 0.6, stepped at a
  fixed 1/60 s with interpolation (the reference's way to stay smooth at any frame rate). Upload
  as two uniforms; per element the push is the linear part plus (angular swing x root position),
  so elements far from the axis swing more on a turn. If a single global spring reads too uniform,
  step up to 16 to 32 guide springs on the CPU (positions on a coarse lattice of the body, each
  driven by its root's velocity), uniform array, each element blending its 3 nearest guides from
  indices fixed at birth: per-frame CPU cost under 0.05 ms, no per-element CPU work, so
  DECISIONS.md's "sway in the vertex shader only" still holds.

Look: on a startle the coat streams out against the turn and rebounds once as the animal
straightens; on a burst it is combed back and stands up again while the animal coasts; when it
stops, it sways forward and settles over about 1.5 s.

Cost: CPU O(1) (6 values) or O(32); GPU about 10 operations per vertex.

Verify: script a startle (`behaviour.touch` at a fixed point) in the probe: lean peaks 0.2 to
0.4 s after the turn's peak, one overshoot of 5 to 15 percent, settled within 2.5 s.

### M4. Coat and body follow the body's bend

What: in `sway.ts` give the element its axis now, not at rest: axisNow = normalize(bodyPoint(root
+ axis x h) - bodyPoint(root)) with h a tenth of the element's length, or the analytic gradient
of the stroke (cheaper: one cosine). Use it in place of `axis` from line 107 on. For the body
(material.ts:79), set `normalNode` from the deformed surface: either finite differences of
`bodyPoint` along u and around (two more evaluations, on about 7 400 body vertices only), or the
analytic transform n - J^T n of the stroke.

Look: the coat opens like a fan on the outside of each bend and closes on the inside, so the
undulation reads in the coat and not only in the outline; the body's highlights move with its
bends.

Cost: coat: one more stroke evaluation per vertex, about 15 operations (0.05 ms laptop, 0.15
phone); body: negligible.

Verify: still frames at the extreme of a stroke: spacing between tips on the outside of the bend
at least 1.3 x the inside's; body highlight shifts with the bend (compare two frames half a
stroke apart).

### M5. Attitude, effort and the camera: break the clock

What, all in `behaviour.ts`, CPU only.
- Effort: multiply the mood's rate and reach targets by 1 + 0.25 sin(0.61 t + a) + 0.1
  sin(1.37 t + b) (a, b from `move.field`), so strokes are never identical even within a mood.
  Keep the moods (the reference has none and they are a strength of ours), but draw their
  durations from a wider, skewed distribution (a few long cruises, many short drifts).
- Heading: replace lines 118-124 by yaw 0.2 sin(0.29 t) + 0.11 sin(0.67 t + c) scaled by
  `restless`, bank = -1.3 x yaw rate, pitch 0.08 sin(0.41 t) + 0.03 sin(0.97 t), and a rise and
  sink of 0.2 body lengths at 0.37 rad/s.
- Recoil: the head counters the tail. Yaw -0.03 x stroke reach x sin(stroke phase + 0.4), a
  small pitch and roll at stroke phase, and a vertical bob at twice the stroke rate.
- Camera operator: let the animal get ahead of the aim by integrating its velocity, while the
  aim follows the velocity of the last 3 s and closes the gap with 0.9 s of lag; add a hand-held
  drift of 0.05 at 0.53, 0.41, 0.33 rad/s. Bound the offset to 8 percent of the frame so the
  subject never leaves the depth of field (the autofocus already follows the frame).

Look: the animal changes its mind; its turns have a beginning and an end; the head and tail
argue; bursts carry it across the frame and the camera catches up.

Cost: none on the GPU.

Verify: yaw trace over 60 s with at least 4 turns; screen offset of the subject 3 to 8 percent
of the frame during bursts; no frame where the subject's centre leaves the focus patch.

### M6. One gait per body plan

What: tie the gait to the body plan of FORM-NOTES.md instead of a free gene.
- Swimmer (today's tube): undulate as now, with M4 and M5.
- Rooted plans (column anemone, frond, trumpet on a foot): pin the deformation at the foot with a
  weight attribute (0 at the foot, smoothstep of height x 0.7 + 0.3 height), no travel, and a
  slow compression wave that climbs from the foot (side 0.4, along the stalk 1.45, one wave per
  3 s); the crown sweeps widest. A startle retracts instead of bolting (see M7).
- Bell (jellyfish): jet: the margin closes towards the axis with the pulse (bell weight from
  the rim's distance along the axis), thrust while it closes, coast while it reopens, tentacles
  trailing in the flow (M3), elevation tilted 0.85 rad upwards.
- Globes and clusters: ciliary rowing (M10), the body barely moving, a slow roll of 0.2 rad per
  body length travelled.
Implementation: generalise `sway.stroke` into gait uniforms (axis, side, up, amplitudes on the
three, wave vector, envelope mode), a `pin` vertex and instance attribute from the plan builder,
and a `gait` field chosen from the plan in `behaviour.ts`. Keep `move.gait` for swimmers.

Look: anemones and plants sway from a fixed foot like seaweed, jellyfish pulse and glide,
urchins roll slowly with their coat rippling: five different ways of being alive.

Cost: same as today's stroke.

Verify: per plan, a 10 s strip; the foot of a rooted plan moves less than 1 percent of its
height; a bell's rim closes by 10 to 15 percent of its radius each pulse.

### M7. Breathing: the coat retracts with the pulse

What: in `elementPoint`, scale the element about its root by 1 - 0.2 x pulse seen 0.06 cycle
later than its root (pulseShape is already there); let the source of the pulse be the plan's
mouth or crown (rooted plans, bells) rather than always the head; pulse lag from source to tips
0.6 cycle. For crowns (anemone tentacles) add a slower curl inwards, 0.15 rad at the tip, at
half the pulse rate.

Look: the animal breathes: its coat draws in and opens a moment after the body does.

Cost: 3 operations.

Verify: element length over time in the probe dips 15 to 25 percent once per pulse, 0.2 s after
the body radius dips.

### M8. Touch that the coat feels where it is touched

What (touch and mouse equal, AGENTS.md rule 6):
- Brush: a drag that starts on the creature (the tap's hit test in main.ts:96-105 says when)
  becomes a hand in the water instead of an orbit; a mouse hover does the same with a lower
  strength. Uniforms: the pointer's ray in creature space, its velocity in creature sizes per
  second, strength. In the shader: distance from the root to the ray; inside 0.16 of the creature
  size the coat facing the ray (dot of the normal and the ray below 0.35) is pushed away from the
  ray by 1.6 element lengths x (1 - d^2 / r^2)^2, sunk along the ray by 0.35 of that, and combed
  along the pointer's velocity by 1.6 at 1.5 sizes per second; the saturation limit of M1 grows
  by 4 x under the hand so the parting can be deep. Eased in and out over about 0.15 s.
- Retraction: a tap or a brush also retracts the elements near it: scale to 0.5 within 0.2 s,
  spreading to neighbours as a ring at 0.5 creature size per second, recovering over 2 to 4 s
  (longer for `shy`). Uniforms: point, age.
- Tap ring: keep, with the reference's tuning: 0.9 size/s, width 0.09 size, rise over 0.08 s,
  fade with 0.5 s, gone by 1.6 s.

Look: a finger parts the coat like a hand in an anemone; the touched spot shrinks and slowly
opens again; a shy animal also bolts.

Cost: about 20 operations per coat vertex while active (branch skipped otherwise is not
guaranteed on GPUs: budget it as always on).

Verify: on a phone (or `--touch` emulation) and with a mouse: drag over the coat parts it, the
orbit still works when the drag starts on the backdrop; no console errors on both backends.

### M9. Water that changes: gusts and a wandering current

What: in `behaviour.ts`, drive the current's strength and direction by a slow random process
(Ornstein-Uhlenbeck, time constant 6 s, deviation 35 percent of `habitat.current`) plus a gust
every 8 to 20 s (rise 1.5 s, hold 1 to 3 s, decay 3 s, direction turned up to 40 degrees). Feed
`fieldAmp`, the M1 current amplitude and direction, and the motes' drift. Seeded from
`move.field` and the clock so a still is repeatable in `?bench`.

Look: every few seconds a gust rolls across the coat, bends it one way, and it springs back
(through M2 and M3); between gusts the water is calm. This is the strongest cure for "always the
same".

Cost: CPU O(1).

Verify: probe shows the rms lean varying by at least 2 x between calm and gust windows of 5 s.

### M10. Ciliary beat for hair coats

What: for `cilia` covers and the `down` understory, add a beat in `elementPoint`: sweep along the
skin against the heading by 0.3 to 0.5 element lengths, power stroke over 0.4 of the cycle,
recovery over 0.6 low over the skin (lean towards the normal reduced by 0.35 x sin of the
recovery phase), 1.1 Hz times the cadence, phase falling 2.2 waves along the body so the waves
run forwards (metachronal). Scale by how much the skin faces sideways to the heading (nothing at
the poles).

Look: shimmering waves run over furred creatures, like a comb jelly's rows.

Cost: about 15 operations.

Verify: strip at 30 fps shows bands of beating moving forwards at about 2 waves per body length.

### M11. Small fixes found on the way

- `sway.ts:92` delays the field by up to 0.8 s at the tip but the field is evaluated at 1.6 x
  time, so the effective lag is 1.3 s of the slow waves: halve it once M2 provides lag.
- `behaviour.ts:142` sets the flow's z from the yaw rate x 0.5 without lag: move into the M3
  spring.
- `behaviour.ts:139` fades the ambient field over 2.5 s at birth; do the same for the coat's
  current (the reference eases it in with a smoothstep over 2.5 s so a new creature does not
  start mid-gust).

## 4. Order of work

1. M1 and M11 (one session, the probe tool with it). Expected: most of "monotonous" goes.
2. M2 and M3 periodic part, then M3 transient. Expected: most of "unnatural" goes.
3. M5 (CPU only, quick), M9 (CPU only).
4. M4, M7, M10.
5. M6 and M8 together with the body plans of FORM-NOTES.md (they need the plan's pin and zones).

After each step: `npm run typecheck`, `npm run build`, run on both backends (`?webgl`), bench
numbers in the commit message, a dated line in DECISIONS.md, and a short strip of frames for the
owner, shown on a page where he can compare before and after.
