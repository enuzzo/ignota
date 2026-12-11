# Terrestrial gaits: small walkers and crawlers seen through a macro lens

Study notes for land animals in Vita Ignota: insects, myriapods, caterpillars and inchworms,
snails and slugs, earthworms, spiders, tardigrades, and the procedural machinery (foot planting,
two-bone IK, body plane, step triggers) that turns those gaits into code. Written 2026-12-11.

Status of sources: "verified" means the citation (authors, year, venue) was confirmed by a web
search on 2026-12-11; numbers taken from abstracts or secondary summaries say so. "Unverified"
means cited from memory and not rechecked. "Estimate" means a number chosen for the eye, not
measured by anyone.

## 1. What the camera sees at this scale

- **Low inertia, high damping.** A 1 cm animal reaches cruising speed within one step and stops
  within one step. There is no glide and no overshoot on the body: the whole body starts and
  stops as a step function smoothed over a few tens of milliseconds. A slow ease-in (our 1.1 s
  follow constant) reads as a big animal or as an animal under water.
- **Intermittent locomotion is the norm.** Kramer and McLaughlin's survey (2001) found that
  animals moving intermittently spent about half their locomotion time paused, with a range of
  6 to 94 percent. Pauses run from milliseconds to minutes. A walker that never stops reads as a
  toy on a track.
- **Fast feet, level body.** Stride frequency rises steeply as size falls. Periplaneta (Full and
  Tu 1991) reaches about 27 Hz at top speed and gains speed mostly by longer strides, not faster
  ones; the body moves like a bouncing spring-mass, but the bounce is tiny next to the legs. An
  insect's body looks almost level while its legs blur.
- **The frame rate is a hard limit.** 27 Hz strides at 60 fps are above the 30 Hz Nyquist limit:
  the legs alias into a slow backwards wheel or random flicker. Real macro footage is usually
  shot at high speed and slowed down. We must choose on-screen stride rates, not real ones
  (section 9).
- **Sensing reads as alive more than walking does.** Antennae sweep and tap, palps flicker, front
  legs of spiders lift and touch, a snail's tentacles retract on contact. In a pause these keep
  going, which is what separates a resting animal from a frozen one.

## 2. Hexapod gaits: Wilson's continuum and Cruse's rules

### 2.1 Definitions

```
T      stride period (s), f = 1/T stride frequency (Hz)
beta   duty factor = stance time / T            (share of the cycle a foot is on the ground)
Ts     swing time = (1 - beta) T,  Tst = stance time = beta T
A      step amplitude: how far the foot travels backwards relative to the body during stance
v      body speed = A / Tst                     (a planted foot does not slide)
```

Average feet on the ground for n legs: `n beta`. Statically stable for a hexapod needs at least
three, so `beta >= 1/2`.

### 2.2 Wilson's rules (1966), paraphrased

From cockroach (Hughes 1952) and stick insect (Wendler 1964) records, Wilson proposed that one
scheme generates all insect walking gaits:

1. A wave of protractions (swings) runs from back to front on each side; no leg swings until the
   leg behind it has been placed.
2. Legs of the same segment on opposite sides alternate (about half a cycle apart).
3. Swing time is roughly constant; stance time shrinks as frequency rises.
4. The intervals hind to middle and middle to front swing stay roughly constant; the interval
   front to the next hind swing shrinks as frequency rises.

Rules 3 and 4 make the gait a continuum driven by one number. Later fly data agree on stance
(stance falls with speed in every study) and disagree on swing: Mendes et al. (2013, eLife)
found swing duration roughly flat across speed, a 2018 PNAS figure found it falling, DeAngelis
et al. (2019, eLife) again found it roughly constant next to the change in stance. For code:
hold swing time nearly fixed and let stance carry the speed.

### 2.3 Duty factor from speed

With swing time `Ts` and step amplitude `A` fixed:

```
Tst(v)  = A / v
T(v)    = Ts + A / v
beta(v) = A / (A + v Ts)
f(v)    = v / (A + v Ts)            -> 1/Ts as v grows (frequency saturates; speed then needs longer A)
```

Gait by duty factor (hexapod):

| beta | gait | legs swinging at once | ipsilateral offset (1 - beta) |
|---|---|---|---|
| 5/6 (about 0.83) | wave (metachronal, one leg at a time) | 1 | 1/6 |
| 2/3 (about 0.67) | tetrapod | 2 | 1/3 |
| 1/2 | tripod | 3 | 1/2 |
| below 1/2 | running with aerial phases (Periplaneta at top speed goes 4- and 2-legged, Full and Tu 1991) | | |

### 2.4 Phase table

Legs numbered by segment, 1 front, 2 middle, 3 hind; L and R. Phase = time the swing starts,
as a fraction of T. The continuum (contralateral offset fixed at 1/2):

```
phase(side, seg) = (3 - seg) * (1 - beta) + (side == L ? 0.5 : 0)      mod 1
```

| leg | wave beta = 5/6 | tetrapod beta = 2/3 (canonical) | tripod beta = 1/2 |
|---|---|---|---|
| R3 | 0 | 0 | 0 |
| R2 | 1/6 | 1/3 | 1/2 |
| R1 | 2/6 | 2/3 | 0 |
| L3 | 3/6 | 2/3 | 1/2 |
| L2 | 4/6 | 0 | 0 |
| L1 | 5/6 | 1/3 | 1/2 |

The canonical tetrapod uses a contralateral offset of 2/3 (groups R3+L2, R2+L1, R1+L3); the
formula with 1/2 gives a valid tetrapod variant that always keeps four feet down. Either is
believable on screen; the formula wins because it slides smoothly through all three gaits as
beta changes. Integrate a single gait phase (as behaviour.ts already does for the stroke) and
read each leg's local phase from it, so a change of speed never makes a leg jump.

### 2.5 Cruse's coordination rules (Walknet)

Instead of a clock, each leg decides when to swing from its neighbours. The rules (Cruse 1990,
summarised in Schilling, Hoinville, Schmitz and Cruse 2013, Biol. Cybern. 107: 397-419;
"rule 1 is unequivocally demonstrated in insects, rules 2 and 3 derive from stick insect
perturbation experiments"):

1. **Inhibit while the neighbour swings.** A leg in swing delays the start of swing in the leg
   in front of it.
2. **Go when the neighbour lands.** Touchdown of a leg makes the leg in front more likely to
   start its swing soon after.
3. **Go when the neighbour is far back.** As a leg moves back in stance, the leg behind becomes
   more ready to swing.
4. **Follow the leader.** A swinging leg aims to land near where the leg in front is standing
   (middle aims at the front foot, hind at the middle foot).

Rules 1 to 3 act on the leg in front on the same side and, weaker, on the opposite leg of the
same segment. For a procedural walker this is better than a clock: it survives turns, stops,
uneven ground and a missing leg, and a wave gait at low speed and a tripod at high speed fall
out of it with no table.

A practical discrete version (stick insect thresholds are not published in usable units; these
are estimates):

```
for each leg in stance:
  err   = |foot - restWorld(leg)|           restWorld: the leg's rest point under the moving body
  want  = err / Rstep                       Rstep = step trigger radius (table 9)
  want += 0.4 if leg behind just touched down (rule 2, within 0.15 T)
  want += 0.3 * clamp(backwardness of leg in front)  (rule 3)
  block = any ipsilateral neighbour or the contralateral partner is swinging (rule 1)
  if !block and want > 1: start swing                 (largest want first, one decision per frame)
  force swing if err > 1.6 Rstep                      (never let a foot be dragged)
```

## 3. Swing trajectory and stance

During stance the foot is fixed in the world: store its world point at touchdown and never move
it. During swing, with `s = (t - t0) / Ts` in 0..1:

```
target   = restWorld(leg, at t0 + Ts) + vBody * (beta T / 2)  [+ rule 4 bias toward the leader's foot]
target.y = groundHeight(target.xz)                 (one query per step, at lift-off)
e(s)     = s*s*(3 - 2 s)                           (smoothstep; zero speed at lift-off and touchdown)
p(s)     = lerp(foot0, target, e(s)) + up * H * hump(s)
hump(s)  = sin(pi * s^0.7)                         (peak early: the foot lifts fast, lands softly)
H        = 0.15 to 0.3 x leg length (insect), 0.05 to 0.1 (millipede, tardigrade)
```

Two details sell it. Lift-off is a short backwards-and-up flick (raise the tarsus first, in the
first 10 percent of swing) and touchdown comes down nearly vertically (the last 15 percent of
swing moves less than 10 percent horizontally): replace `e(s)` by `e(clamp((s - 0.1)/0.75))`.
The target is re-aimed during the first half of swing if the body turns, and frozen after it.

## 4. Two-bone analytic IK for arthropod legs

An insect leg is coxa, femur, tibia, tarsus. Treat the coxa as a fixed yaw at the hip (it swings
the leg fore and aft), femur and tibia as the two IK bones, the tarsus as a short end segment
laid on the ground.

```
H hip (femur root), F foot target (tibia end), a femur length, b tibia length
d    = clamp(|F - H|, |a - b| + eps, a + b - eps)
e    = (F - H) / |F - H|
P    = pole direction (knee bends towards it): up for insects and spiders, up and outwards
n    = normalize(P - e (P . e))
cosA = (a^2 + d^2 - b^2) / (2 a d)                  angle at the hip between HF and the femur
K    = H + a (cosA e + sqrt(1 - cosA^2) n)           the knee
cosK = (a^2 + b^2 - d^2) / (2 a b)                   interior knee angle (for joint limits only)
```

No trigonometric calls are needed for positions (one sqrt). Clamping `d` keeps a stretched leg
straight instead of popping. Spiders and harvestmen: the knee (femur-patella joint) stands
higher than the body; put the pole well above the hip and make `a` long. Insects: the knee sits
at about body height, out to the side. Tardigrades and caterpillar prolegs have no real joints:
use a single bent tube whose tip is planted (a short two-bone with `a = b` and a soft pole).

## 5. Body height, tilt and bob from the feet

```
c      = mean of planted feet (or all feet, planted weighted 1, swinging 0.3)
height = c.y + h0                                    h0: rest clearance (0.4 to 0.8 of leg reach, insect)
pitch  = atan2(mean front feet y - mean hind feet y, front-hind spacing)
roll   = atan2(mean left feet y - mean right feet y, left-right spacing)
smooth each with exp(-dt / tau),  tau 0.06 to 0.12 s (small animals follow the ground quickly)
bob    = -B * (number of feet in swing / n)          B about 0.02 x h0 (insect), 0 for millipedes
```

A least-squares plane through all planted feet is more correct and costs no more than 30 flops
for six legs, but the two-axis version above is stable with only three feet down, which a
plane fit is not. A weaving sideways sway of the head end, phase-locked to the gait, at one or
two percent of body length, helps hexapods and is essential for centipedes (section 6).

## 6. Many legs: centipedes and millipedes

- **Metachronal leg waves.** Each leg lags its neighbour in front or behind by a fixed phase
  `dphi`; `1/dphi` legs make one wavelength. Manton (1965, J. Linn. Soc. (Zool.) 45: 251-484,
  verified as a citation, read through later papers) classed centipede orders by stepping:
  retrograde patterns (waves running against the direction of travel) in Scolopendromorpha,
  Geophilomorpha and Craterostigmorpha; direct patterns in Scutigeromorpha and Lithobiomorpha
  (as summarised by Diaz et al. 2023, J. Exp. Biol.).
- **Body undulation.** Centipedes with retrograde stepping undulate sideways, more as they go
  faster (Manton). Manton held that stepping drives the bending and the axis muscles resist it;
  Anderson, Shultz and Jayne (1995, J. Exp. Biol. 198: 1185-1195, verified) found muscle activity
  timed to the fibre shortening, so the axis bends actively, with lags along the body that
  shrink as speed rises. Direct-stepping centipedes do not undulate.
- **Millipedes** walk slowly with high duty factor, most legs down at any time, waves running
  with the direction of travel, little or no lateral bending (Manton; unverified detail).

Model (one phase `Phi` integrated as for hexapods; leg i counted from the head):

```
phase_i      = Phi - sigma * i * dphi + (side == L ? 0.5 : 0)
               sigma = +1 direct (wave runs head-ward), -1 retrograde
lateral(s,t) = Aund(v) * sin(2 pi (s / lambda_b) - Phi * 2 pi * sigma)
lambda_b     = leg wavelength in body units = segment spacing / dphi
Aund(v)      = Amax * smoothstep(0.3 vmax, vmax, v)       retrograde centipedes only
```

| quantity | centipede (Scolopendra-like) | millipede | source |
|---|---|---|---|
| leg pairs | 15 to 23 | 30 to 200+ visible | common knowledge |
| duty factor | 0.3 to 0.6 | 0.7 to 0.9 | estimate after Manton |
| legs per wave (1/dphi) | 4 to 8 | 10 to 20 | estimate |
| lateral undulation amplitude at top speed | 3 to 6 percent of length | about 0 | estimate |
| swing height | 0.15 x leg | 0.05 x leg | estimate |

## 7. Soft bodies: caterpillars, inchworms, snails, earthworms

### Caterpillar (Manduca sexta)

Crawling is a wave of segmental steps from the tail forward: the terminal prolegs step first,
then the next four proleg pairs in turn (van Griethuijsen and Trimmer 2009, J. Exp. Biol. 212:
1455; verified). Up to three abdominal segments are in swing at once, most propulsion comes
from the abdomen, and prolegs are carried forward passively (Simon, Fusillo, Colman and Trimmer
2010, J. Exp. Biol. 213: 2303; verified). Grip is released at the start of swing by a retractor
muscle pulling the crochet-bearing planta in (Mezoff et al. 2004, J. Exp. Biol. 207: 3043;
verified). Crawling and climbing use the same movements.

```
segment j (0 = tail), wave phase w_j = Phi - j * dj            dj about 0.08 to 0.12 of a cycle
lifted_j  = window(fract(w_j), 0, 0.3)                          about 3 segments lifted at once
segment advances only while lifted; planted segments are fixed in the world (anchor)
body arch over lifted segments: dy = 0.15 * seg_len * sin(pi * fract(w_j) / 0.3)
```

### Inchworm (Geometridae)

Two anchors, front (thoracic legs) and rear (two proleg pairs), alternate. Cycle: rear releases,
body arches into a loop and brings the rear up to the front, rear grips; front releases, body
extends forward, front grips. Arc length of the body is conserved: the loop height follows from
the gap `g` between the anchors, `L = arc(g, h)`; solve the arch as a sine bump of height `h`
with arc length L. Stride is about half the body length (estimate). Inchworms pause upright on
the rear anchor and wave the front end around, searching: this is their signature pause.

### Snails and slugs: pedal waves

Land snails and slugs glide on bands of muscular contraction running along the sole over mucus.
Denny (1980, Nature 285: 160-161, verified; slug Ariolimax columbianus) showed the mucus has a
yield stress: solid under small strain, flowing like a viscous liquid past yield, which gives
direct waves a net grip. Direct waves run in the direction of travel (tail to head in land
gastropods); retrograde waves run backwards. Lai, del Alamo, Rodriguez-Rodriguez and Lasheras
(2010, J. Exp. Biol. 213: 3920-3933, verified) measured the traction: the wave train runs along
the central part of the sole while the rim adheres, and the waves accelerate as they move
forward, which breaks the symmetry needed for net thrust. Our MOTION-MATH.md section 5 already
has the sole band formula.

Visible from the side: almost nothing on the shell or body; the sole edge shows faint bands and
the head end stretches, then the body catches up. Speed is steady: the tentacles, not the body,
carry the life (they extend, sway slowly, and invert on touch).

| quantity | value | source |
|---|---|---|
| waves on the sole at once | 8 to 15 | estimate (MOTION-MATH.md section 5) |
| band frequency | 0.5 to 2 Hz | estimate |
| speed | about 1 to 3 mm/s (garden snail) | unverified, common figure |
| optical tentacle retraction on touch | about 0.2 s in, 2 to 5 s out | estimate |

### Earthworm: retrograde peristalsis

Waves of contraction travel from head to tail while the worm moves forward (retrograde). Short,
fat segments are anchored by setae; long, thin segments are moving forward. Quillin (1999, J.
Exp. Biol. 202: 661-674, verified, abstract only) found crawling kinematically similar across
sizes when normalised by body length; faster worms mainly take longer strides, with higher
stride frequency and lower duty factor also contributing.

```
c_j(t)    = contraction of segment j = 0.5 + 0.5 cos(2 pi (Phi + j dj))   (wave runs tail-ward)
radius_j  = r0 (1 + 0.25 c_j)            length_j = l0 (1 - 0.3 c_j)       (volume roughly kept)
anchored  = c_j > 0.6                     anchored segments do not move in the world
```

## 8. Spiders, tardigrades, antennae

**Spiders** use mainly an alternating tetrapod: L1, R2, L3, R4 against R1, L2, R3, L4, legs
staggered in pairs along the body (Spagna et al. 2011, J. Arachnol., verified via citing
papers); most well-studied arachnids walk with gaits analogous to the insect tripod (Spagna and
Peattie 2012 review, verified as cited), and variability is high. Spiders extend two leg joints
hydraulically, without extensor muscles (Parry and Brown 1959, unverified here): the look is
fast bursts of running, abrupt stops, and long still pauses with the front legs lifted, tapping.
Pose: knees high above the body, the body slung low.

**Tardigrades** (Nirody, Duran, Johnston and Cohen 2021, PNAS 118(35): e2107289118, verified)
walk with insect-like coordination across speeds and terrains: as they speed up they slide from
five to four to three legs on the ground, with no discrete gait switch, which is exactly the
continuum of section 2.4. They need a substrate to dig their claws into (glass made them slip)
and shift to a gallop-like pattern on soft gels. The fourth pair points backwards and mostly
grips. The body is a soft bag: legs are stubby telescoping tubes, so use the soft single-tube
leg of section 4 and a body that sags between leg pairs.

**Antennae.** Insect antennae sweep rhythmically while walking, sampling the space ahead;
stick insects are the studied case (Duerr and colleagues, early 2000s, unverified detail).
Proposal for code: two hinges (scape and pedicel), the tip tracing an ellipse:

```
yaw(t)   = Y0 + Ay sin(2 pi fa t + p)
pitch(t) = P0 + Ap sin(2 pi fa t + p + pi/2)       ellipse; left and right about pi apart
fa       = 1 to 3 Hz walking, 2 to 5 Hz exploring a pause (estimate)
contact  : freeze the antenna, then flick back 15 degrees and resume after 0.2 to 0.6 s
```

## 9. Parameter table for code

On-screen values, chosen for 60 fps. Swing must span at least 4 frames to read as a lift and not
a flicker: `Ts >= 0.067 s`, hence `f <= (1 - beta) / 0.067`.

| creature | on-screen stride f (Hz) | real f (Hz) | beta | Ts (s) | step trigger Rstep (x leg reach) | swing H (x leg) | run bout (s) | pause (s) |
|---|---|---|---|---|---|---|---|---|
| beetle, walking | 1.5 to 4 | 3 to 10 (estimate) | 0.55 to 0.8 | 0.09 to 0.15 | 0.25 to 0.35 | 0.2 | 0.5 to 3 | 0.3 to 4 |
| cockroach-like runner | 4 to 7 | up to 27 (Full and Tu 1991) | 0.5 | 0.07 to 0.09 | 0.4 | 0.25 | 0.2 to 1 | 0.5 to 6 |
| spider | 3 to 6 | similar to insects (estimate) | 0.5 to 0.6 | 0.07 to 0.1 | 0.35 | 0.15 | 0.1 to 0.8 | 1 to 10 |
| centipede | 3 to 6 | high (estimate) | 0.3 to 0.6 | 0.07 to 0.1 | 0.3 | 0.15 | 0.3 to 2 | 0.5 to 5 |
| millipede | 1 to 2 | low (estimate) | 0.8 | 0.15 to 0.25 | 0.15 | 0.05 | 3 to 15 | 1 to 5 |
| tardigrade | 0.8 to 2 | about 1 to 3 (estimate) | 0.6 to 0.85 | 0.15 to 0.3 | 0.25 | 0.08 | 2 to 8 | 1 to 4 |
| caterpillar | 0.5 to 1.2 (wave) | similar | n/a | n/a | n/a | 0.15 seg | 3 to 20 | 1 to 6 |
| snail, slug | 0.5 to 2 (bands) | similar | n/a | n/a | n/a | n/a | continuous | 5 to 30 |
| earthworm | 0.3 to 1 (waves) | similar | n/a | n/a | n/a | n/a | 3 to 20 | 1 to 10 |

Bout and pause lengths: estimates shaped by Kramer and McLaughlin's 6 to 94 percent paused
range. Draw run bouts from an exponential and pauses from a lognormal (long tail: an occasional
very long freeze), so stops cannot be predicted.

Start and stop: speed follows its target with `tau_v = 0.03 to 0.08 s` (insects, spiders),
`0.3 to 1 s` (soft bodies). On a stop every swinging leg completes its swing and plants; the
body settles by 0.5 to 1 percent of height over 0.15 s. Turning in place happens in pauses:
legs step in a stamp sequence (one at a time, wave order) while the body yaws 10 to 40 degrees.

## 10. How it maps to our code

What our land animals do today:

- **There is no land animal that moves.** `LAND_FORMS` (src/genome/genome.ts:287-292) maps land
  seeds to `sporangia` ([0, 0.5)) and `flora` ([0.5, 1)); the comment at genome.ts:288-290 keeps
  [0.2, 0.5) "for the next land animals (crawler, walker)" and shows sporangia until then.
  Sporangia are `mode: 'rooted'` (src/creature/plans.ts:1997). Every other plan in `buildPlan`
  (plans.ts:2000-2013) is aquatic.
- **Motion modes have no legged gait.** `MotionMode` is `'swim' | 'jet' | 'drift' | 'rooted'`
  (plans.ts:21). `Behaviour` (src/motion/behaviour.ts:15-24) is a five-mood state machine tuned
  for water: mood durations of 1 to 14 s, a speed follow of 1.1 s (behaviour.ts:106), quadratic
  water drag (behaviour.ts:134) and travel shown as water drift (behaviour.ts:151).
- **On land the behaviour's pose is thrown away.** src/main.ts:229-231 copies `restPose` into the
  group and sets its position to zero every frame on land; main.ts:108-109 fixes the yaw at 0.5.
  The only things that still move a land subject are the shader uniforms: `sway.fieldAmp`
  (main.ts:235 scales it), the coat's current, and the tap ripple.
- **All motion is per-vertex, from uniforms, with no limb state.** `bodyPoint` (src/motion/
  sway.ts:165-188) bends a body by the ambient field, one sideways stroke wave
  (`strokeAngle`, sway.ts:155, envelope 0.22 + 0.78 u^2 at :158), a contraction pulse that
  already travels along the body (`pulseShape(fract(pulse.x - u * pulse.z))`, sway.ts:176), and
  plan motions (coil, bell). `elementPoint` (sway.ts:239-346) bends coat elements as cantilevers
  from roots fixed in creature space. Nothing knows where the ground is; nothing can be
  pinned in world space while the body moves.
- **Pieces we can reuse.** `groundHeight(surface, x, z, key)` (src/render/ground.ts:246) is a CPU
  height query, exactly what foot planting needs (note: main.ts:119 builds animal ground with
  `relief: 0.05`, and groundHeight does not take that scale, so the caller must apply it). The
  integrated-phase design of `Behaviour` (comment at behaviour.ts:10-13) is the right base for a
  gait phase. The travelling pulse in `bodyPoint` is three quarters of a peristalsis model.
  `free` (sway.ts:163, sample field `f` in src/creature/parts.ts) already means "anchored, does
  not follow the motion": a time-varying `free` per segment is an anchor.
- **Stage constraints.** The ground is fixed in the world (src/render/landStage.ts:13-14) and is
  a disc of radius `7 x reach` (landStage.ts:83); the moss cushion is laid once under the foot at
  the origin (main.ts:120-123, landStage.ts:138-144). A walker that travels leaves its moss; feet
  must stand on the moss top, not on the relief under it.

What is missing, in order of importance: a legged plan with per-leg data (hips, segment lengths,
pole); a CPU leg rig (state per leg: planted point, swing start, target); leg geometry that can
be posed per frame; a land behaviour (intermittent bouts, fast follow, turning in pauses); a
camera that follows a walker or a ground that slides under it; sensory organs with their own
motion code.

## 11. Cost on integrated GPUs and phones

- **CPU rig.** Per leg per frame: phase update, trigger test, swing curve, IK (one sqrt), about
  80 to 120 flops. 46 legs (a 23-pair centipede) is under 6000 flops: nothing. `groundHeight`
  is a noise function; call it once per step at lift-off for the target and once per leg at
  creation, never per frame per leg. The body plane uses stored planted points.
- **Getting poses to the GPU.** Two options, both cheap. (a) One `InstancedMesh` of a unit tube
  segment, 2 or 3 instances per leg, matrices written on the CPU: 46 legs x 3 = 138 matrices,
  about 9 KB a frame. (b) A `uniformArray` of vec4 (hip, knee, foot per leg) read by a leg
  vertex shader that lays a tube between the points: 138 vec4, well inside WebGL2 uniform
  limits. (a) is simplest and already matches the coat's instancing; prefer it.
- **Vertices.** A segment at 8 sides x 6 rows is 63 vertices; 138 segments about 8.7k vertices,
  drawn twice with the shadow map. Negligible next to a coat of 1000+ elements.
- **The hidden cost is the coat.** Coat elements are rooted in creature space and only follow
  `bodyPoint`; setae on a moving leg would stay behind. Either legs are bare (most arthropod
  legs read fine bare at macro distance, with a few spines baked into the leg mesh) or the leg
  instances carry their own short bristles as extra instances. Do not route leg motion through
  `elementPoint`.
- **Soft crawlers are free.** Peristalsis, pedal bands and caterpillar waves are a few uniforms
  and one more term in `bodyPoint`: under 20 shader ops per vertex.
- **Frame-rate traps.** Aliasing (section 1) is a correctness issue, not a cost: cap on-screen
  stride frequency so swing lasts at least 4 frames (table 9). Tier `low` can drop the swing hump
  resolution and the antenna motion, never the plant-and-stance logic (sliding feet are the
  first thing a viewer notices).

## 12. Apply next (ranked)

src/motion and plans.ts belong to another session: these are proposals with enough detail to
implement.

1. **A leg rig module, `src/motion/legs.ts`, with distance triggers plus Cruse rules 1 and 2.**
   State per leg: `planted: Vector3 (world)`, `swinging`, `t0`, `from`, `to`. Each frame: compute
   `restWorld` from the body pose; run the trigger loop of section 2.5 (Rstep from table 9, block
   while an ipsilateral neighbour or the contralateral partner swings, bonus when the leg behind
   just landed, force at 1.6 Rstep); advance swings with the curve of section 3; solve
   two-bone IK (section 4) with an up pole; set body height, pitch, roll from feet (section 5,
   tau 0.08 s). No clock-driven phase table at all: the wave, tetrapod and tripod emerge from
   speed. Test: at 0.2 vmax at most one leg per side swings; at vmax three legs swing (tripod).
2. **A land behaviour mode `'walk'` with intermittent locomotion and fast follow.** In
   behaviour.ts, a second mood table for land: `run` (exponential bout, mean 1.2 s), `pause`
   (lognormal, median 1.5 s, sigma 0.8), `turn` (in a pause, yaw 10 to 40 degrees by stamping),
   `startle` (run away from the touch, 0.3 to 0.8 s). Speed follows with tau 0.05 s, not 1.1 s
   (behaviour.ts:106). Target paused share about 0.5. Antennae and palps go faster in pauses.
   The animal moves in the world on a leash of 1.5 x reach around the origin, steering back
   when it reaches the edge, and main.ts stops pinning the group (main.ts:229-231) for walkers;
   the camera target follows with tau 0.6 s (the operator re-framing), so the feet stay honest.
3. **Cap on-screen stride frequency for 60 fps.** In whatever drives the rig, clamp
   `Ts >= 4 / 60 s` and `f <= (1 - beta) * 15`. Real small insects step at up to 27 Hz (Full and
   Tu 1991); shown at 60 fps that aliases. Present it as macro slow motion: a land creature's
   motion runs at a time scale `k = 0.25 to 0.5`, applied to the gait, the antennae and the
   pauses alike, so the animal stays coherent. Write a DECISIONS.md line for this.
4. **Plan data for walkers and crawlers in plans.ts.** Split LAND_FORMS [0.2, 0.5) (reserved for
   this, genome.ts:288-290) into walker [0.2, 0.35) and crawler [0.35, 0.5). Add to `Plan`:
   `legs?: { hip: [x, y, z]; side: -1 | 1; seg: number; femur: number; tibia: number; tarsus:
   number; pole: [x, y, z] }[]` and `gait?: { swing: number; amp: number; sigma: 1 | -1; undulate:
   number }`. Leg counts by family: 6 (hexapod), 8 (arachnoid, knees high), 8 stubby
   (tardigrade-like, fourth pair reversed), 2n for n in 12..23 (myriapod, undulate > 0 only when
   sigma = -1). All new fields drawn with `hash(seed, gene, field)` under new field names.
5. **Peristalsis and pedal waves in `bodyPoint` for crawlers.** Reuse the travelling pulse
   (sway.ts:176) with a sign for direction (earthworm retrograde, snail direct, caterpillar
   tail-to-head steps), add radius swell with contraction (volume kept, section 7), and derive a
   per-segment world anchor: the CPU integrates travel only while a segment is lifted, so the
   body advances in steps and the planted part does not slide over the moss. Sole bands from
   MOTION-MATH.md section 5 for gastropod-like crawlers.
6. **Antennae as an organ motion code.** A new frozen `ORGAN_MOTION` code (7, next free after
   wing = 6, sway.ts:66) for a two-hinge elliptical sweep (section 8) with its own uniform
   `(fa, Ay, Ap, contact age)`; the existing tap ripple (sway.ts:275-281) triggers the flick-back.
   This is the cheapest single change that makes a paused land animal read as alive.

## Sources

- Wilson, D.M. 1966. Insect walking. Annu. Rev. Entomol. 11: 103-122. Verified as citation
  (https://modeldb.science/citations/91286).
- Hughes, G.M. 1952. The co-ordination of insect movements. I. The walking movements of
  insects. J. Exp. Biol. 29: 267-284. Verified as citation.
- Cruse, H. 1990. What mechanisms coordinate leg movement in walking arthropods? Trends
  Neurosci. 13: 15-21. Unverified (from memory).
- Schilling, M., Hoinville, T., Schmitz, J., Cruse, H. 2013. Walknet, a bio-inspired controller
  for hexapod walking. Biol. Cybern. 107: 397-419. Verified
  (https://link.springer.com/article/10.1007/s00422-013-0563-5).
- Mendes, C.S., Bartos, I., Akay, T., Marka, S., Mann, R.S. 2013. Quantification of gait
  parameters in freely walking wild type and sensory deprived Drosophila melanogaster. eLife
  2: e00231. Verified (https://elifesciences.org/articles/00231).
- DeAngelis, B.D., Zavatone-Veth, J.A., Clark, D.A. 2019. The manifold structure of limb
  coordination in walking Drosophila. eLife 8: e46409. Verified
  (https://elifesciences.org/articles/46409).
- Full, R.J., Tu, M.S. 1991. Mechanics of a rapid running insect: two-, four- and six-legged
  locomotion. J. Exp. Biol. 156: 215-231. Verified
  (https://cob.silverchair.com/jeb/article-pdf/156/1/215/2579388/jexbio_156_1_215.pdf).
- Manton, S.M. 1965. The evolution of arthropodan locomotory mechanics, part 8: functional requirements and body design in Chilopoda. J. Linn. Soc.
  (Zool.) 45: 251-484. Verified as citation only.
- Anderson, B.D., Shultz, J.W., Jayne, B.C. 1995. Axial kinematics and muscle activity during
  terrestrial locomotion of the centipede Scolopendra heros. J. Exp. Biol. 198: 1185-1195.
  Verified as citation.
- Diaz, K. et al. 2023. J. Exp. Biol. (centipede stepping and undulation, summary of Manton).
  Verified (https://crablab.gatech.edu/pages/publications/pdf/Diaz_et_al_2023_JEB.pdf).
- van Griethuijsen, L.I., Trimmer, B.A. 2009. Kinematics of horizontal and vertical caterpillar
  crawling. J. Exp. Biol. 212: 1455. Verified
  (https://cob.silverchair.com/jeb/article-pdf/212/10/1455/1265852/1455.pdf).
- Simon, M.A., Fusillo, S.J., Colman, K., Trimmer, B.A. 2010. J. Exp. Biol. 213: 2303. Verified.
- Mezoff, S., Papastathis, N., Takesian, A., Trimmer, B.A. 2004. The biomechanical and neural
  control of hydrostatic limb movements in Manduca sexta (title unverified). J. Exp. Biol. 207: 3043. Verified as citation.
- Denny, M. 1980. The role of gastropod pedal mucus in locomotion. Nature 285: 160-161. Verified
  (https://www.nature.com/articles/285160a0).
- Lai, J.H., del Alamo, J.C., Rodriguez-Rodriguez, J., Lasheras, J.C. 2010. The mechanics of the
  adhesive locomotion of terrestrial gastropods. J. Exp. Biol. 213: 3920-3933. Verified
  (https://pmc.ncbi.nlm.nih.gov/articles/PMC6514465).
- Quillin, K.J. 1999. Kinematic scaling of locomotion by hydrostatic animals: ontogeny of
  peristaltic crawling by the earthworm Lumbricus terrestris. J. Exp. Biol. 202: 661-674.
  Verified (abstract).
- Spagna, J.C. et al. 2011. J. Arachnol. (Hololena, alternating tetrapod). Verified
  (https://doi.org/10.1636/b10-45.1). Spagna, J.C., Peattie, A.M. 2012. Terrestrial locomotion
  in arachnids. J. Insect Physiol. Verified as citation (https://pubmed.ncbi.nlm.nih.gov/22326455/).
- Parry, D.A., Brown, R.H.J. 1959. The hydraulic mechanism of the spider leg. J. Exp. Biol.
  Unverified.
- Nirody, J.A., Duran, L.A., Johnston, D., Cohen, D.J. 2021. Tardigrades exhibit robust
  interlimb coordination across walking speeds and terrains. PNAS 118(35): e2107289118.
  Verified (https://pmc.ncbi.nlm.nih.gov/articles/PMC8536314).
- Kramer, D.L., McLaughlin, R.L. 2001. The behavioral ecology of intermittent locomotion. Am.
  Zool. 41(2): 137-153. Verified (abstract, via BioOne).
- Rosen, D. 2014. Animation Bootcamp: An Indie Approach to Procedural Animation. GDC 2014.
  Verified (https://gdcvault.com/play/1020049/Animation-Bootcamp-An-Indie-Approach). Content
  (few key poses blended by a gait cycle tied to distance travelled, IK on top) from memory of
  the talk, unverified.
- Jakobsson, J., Therrien, J. 2016. Animating Rain World. GDC 2016 Animation Bootcamp. Verified
  (https://gamedeveloper.com/art/video-animating-i-rain-world-i-and-its-many-squishy-stretchy-creatures).
  Creatures are points pulled into place by code, not drawn frames; leg specifics not checked.
- Hecker, C., Raabe, B., Enslow, R.W., DeWeese, J., Maynard, J., van Prooijen, K. 2008.
  Real-time motion retargeting to highly varied user-created morphologies (Spore). ACM Trans.
  Graph. 27(3). Verified (https://chrishecker.com/Real-time_Motion_Retargeting_to_Highly_Varied_User-Created_Morphologies).
  Authored motion becomes body-dependent pose constraints solved by a robust IK at runtime: the
  model for one rig serving many generated leg layouts.
- Duerr, V. and colleagues, stick insect antennal movement (early 2000s). Unverified.
