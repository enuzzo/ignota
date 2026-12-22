# Motion math: published models of invertebrate motion, as closed forms for a vertex shader

2026-12-10

Purpose: this is a reference for whoever writes motion in `src/motion/`. For nine kinds of
movement seen in soft marine animals it gives the biological mechanism in a few lines, the
model as plain formulas, the parameter ranges reported in the literature, a stateless
evaluation for the vertex shader (a function of time `t`, a phase `phi` and a coordinate `s`
along the organ, 0 at the root and 1 at the tip), what must live on the CPU per frame, and one
way to bend the motion into something impossible but still smooth. It complements
`docs/MOTION-PLAN.md` (which diagnoses our current motion and ranks changes M1 to M11) and
`src/motion/sway.ts` (which already has the current, the damped-rod gain and lag `rod()`, the
pulse shape `pulseShape()`, the stroke and its envelope, the clamped-rod bend
`t^2 (3 - t) / 2`, the tap ring and `retract`). Where this file and the plan overlap, the plan
decides what we build; this file says what nature does and with which numbers. All text is
written in our own words from the cited papers; numbers marked "estimate" were not found in a
primary source during this study and should be treated as tuning starting points.

Conventions used below:

- `t` time in seconds, `f` frequency in Hz, `omega = 2 pi f`.
- `x = fract(f t + phi)` is the position in the cycle, 0..1.
- `s` is normalised arc length along an organ (bell arc, tentacle, body), 0 at root, 1 at tip.
- `L` is the organ or body length; amplitudes are given as a fraction of `L` unless stated.
- `ss(a, b, v)` is GLSL `smoothstep`, `sat(v)` is `clamp(v, 0, 1)`.
- "ops" are rough counts of shader arithmetic per vertex, comparable to the budget arithmetic in
  MOTION-PLAN.md section 3 (60 extra ops on the coat cost about 0.1 ms laptop, 0.3 to 0.5 ms on
  a mid phone).

---

## 1. Jellyfish bell pulsation: rowing and jetting

### Mechanism

The bell is a sheet of jelly (mesoglea) lined on the inside (subumbrella) by a single ring of
circular swimming muscle. Contraction is active and quick: the muscle closes the bell and
pushes water out of it. Relaxation is passive: the elastic mesoglea springs the bell back open
and draws water in. Two modes sit at the ends of a continuum:

- Jetting (prolate, bullet shaped bells, fineness height/diameter above about 1, small
  hydromedusae such as Sarsia): the bell closes almost completely and squirts water through a
  narrowed opening. Hydromedusae have a velum, a thin muscular shelf around the inside of the
  margin that acts as a nozzle, narrowing the outlet so the jet is faster.
- Rowing (oblate, plate shaped bells, fineness below 1, most scyphozoans such as Aurelia,
  Cyanea, Chrysaora): the bell only partly closes; the flexible outer rim works like an oar,
  shedding a starting vortex ring as it sweeps in and a stopping vortex ring as it opens again.

Gemmell, Costello, Colin, Dabiri and co-workers showed that in Aurelia the stopping vortex,
formed during relaxation, sits under the bell and raises the pressure on the inside of the
subumbrella, giving a second, passive push during refilling. This "passive energy recapture"
adds about 30 percent of distance per cycle and lowers the cost of transport by an estimated
48 percent. For animation it means: the animal keeps gliding forward, and even accelerates a
little, after the bell has reopened, and a pause between pulses is cheap for it. Later work by
the same group argues that the dominant thrust is suction (low pressure pulling the animal)
rather than pushing.

Margin kinematics: the bell does not move as one piece. In Aurelia the curvature of the
exumbrella drops at a flexion point about 83 percent of the arc from the apex; the outer 17
percent is a passive flap that lags the muscular part. In a 50 cm Cyanea measured in the field
the flap lags the muscle band by about 0.9 s during contraction and 1.9 s during relaxation, so
the margin traces a loop rather than a line. Activation also travels around the margin: the
motor nerve net conducts at about 45 cm/s to 1 m/s, so on a 3 to 5 cm Aurelia the far side
starts 30 to 100 ms after the near side; that asynchrony is how jellyfish steer.

### Numbers

| Quantity | Value | Source |
|---|---|---|
| Pulse frequency, rowing scyphomedusae (several species, 3 to 20 cm) | 0.30 to 0.75 Hz, about 10 percent spread within a species | Hu et al. |
| Aurelia aurita in the lab | 0.75 +/- 0.09 Hz; a 5 cm Aurelia at 20 C about 1.2 Hz | Hu et al.; Costello et al. 2024 |
| Mature Aurelia, natural swimming (cited mean peak) | about 0.24 Hz | cited in a 2026 Aurelia study |
| Ephyrae (juveniles) | above 3 Hz | Hu et al. (citing) |
| Cyanea capillata, 50 cm bell | period 5.4 s (0.19 Hz) | Cyanea in situ study |
| Size scaling, rowing species | f = 1.1 D^-0.51 Hz, D in cm | Hu et al. |
| Size scaling, Aurelia 1.6 to 9.5 cm | f = 25 D^-0.88 Hz, D in mm | McHenry and Jed, cited by Hu et al. |
| Diameter change per pulse | Delta D about 0.25 D^0.9 cm, about 25 percent of D | Hu et al. |
| Contraction share of the cycle | rarely above 0.5; Cyanea 0.37 (2.0 s of 5.4 s) | Costello et al. 2024; Cyanea study |
| Cyanea phases | contract 2.0 s, coast ("cruise") 1.0 s, relax 2.4 s | Cyanea study |
| Flexion point (Aurelia) | 0.83 of arc from apex | Villanueva et al. |
| Flap lag (Cyanea) | 0.17 cycle in contraction, 0.35 cycle in relaxation | derived from the Cyanea timings |
| Margin to margin delay | 30 +/- 14 ms on a 3 to 4 cm Aurelia | Gemmell et al. 2015, cited |
| Swimming speed | rowers below about 1 to 2 body diameters per second | general, several sources |

Rule of thumb from these: big rowers pulse slowly and lazily; small jetters pulse fast and
close hard. A 1 m Cyanea at 0.15 Hz and a 1 cm Sarsia at 2 to 3 Hz are both right.

### Model

One cycle has three phases: contraction (fraction `c`, 0.25 to 0.4), relaxation (fraction
`r`, 0.35 to 0.5) and a dwell or coast (`d = 1 - c - r`, 0 to 0.3). A C1 smooth, branch free
pulse of contraction depth `p` (0 open, 1 fully closed):

```
x  = fract(f t + phi)
a  = sat(x / c)                      // progress of the contraction
b  = sat((x - c) / r)                // progress of the relaxation
p  = 0.5 - 0.5 cos(pi a) - (0.5 - 0.5 cos(pi b))
   = 0.5 (cos(pi b) - cos(pi a))
```

`p` rises from 0 to 1 over `c`, falls back to 0 over `r`, then holds at 0 for the dwell. Both
joins have zero slope. Our `pulseShape()` in sway.ts is the same idea built from smoothsteps
(rise to 0.28, fall to 0.8, rest 0.2): consistent with the measured shares.

Passive elastic recoil (relaxation slightly overshoots the rest shape, then settles) is a
damped spring released at `b = 0`:

```
recoil(b) = exp(-k b) (cos(w b) + (k / w) sin(w b))      // 1 at b = 0, slope 0
p_relax   = p_peak * recoil(b) ,  k about 4, w about 7 (about 10 percent undershoot)
```

Flexion wave from apex to margin: evaluate the pulse with a phase delay that grows along the
arc, and use separate delays for the two phases because the margin lags more on the way out:

```
a(s) = sat((x - Dc * s) / c)
b(s) = sat((x - c - Dr * s) / r)        // Dc about 0.05 to 0.17, Dr about 0.1 to 0.35
p(s) = 0.5 (cos(pi b(s)) - cos(pi a(s)))
```

Bell shape: treat the bell as a meridian curve parameterised by `s`, rotated around the axis.
Bending angle of the meridian relative to rest:

```
dtheta(s, t) = p(s) * Theta * w_muscle(s) + flap(s, t)
w_muscle(s)  = ss(0.1, 0.5, s) * (1 - ss(0.75, 0.9, s))         // muscle band
flap(s, t)   = ss(0.8, 1.0, s) * Theta_f * (p(s) - p_lagged(s)) // passive rim, driven by the
                                                                 // difference between now and
                                                                 // a little later
```

`Theta` is chosen so the rim moves inwards by `Delta D / 2` (12 percent of the radius for
rowers, 30 to 45 percent for jetters). `p_lagged` is `p` evaluated 0.05 cycle later; the
difference makes the flap swing outwards as the bell closes and fold in as it reopens, which is
what is filmed. Steering: add `+ eps * cos(theta_azimuth - theta_turn)` to the phase, with
`eps` up to 0.1 cycle, so one side of the margin leads.

Velum (hydromedusae only): a ring at `s = 1` pointing inwards, whose inner radius shrinks with
`p` (estimate: aperture radius 0.5 to 0.7 of the bell opening at rest, down to 0.3 to 0.4 at
peak contraction).

Body travel: with dwell, speed is not proportional to `p`. A usable closed form for forward
speed is the derivative of the contraction plus a second, smaller and later bump:

```
v(x) = V * ( max(dp/dx, 0) + 0.3 * bump((x - c - 0.6 r) / (0.4 r)) ) ,  bump(u) = exp(-u^2)
```

The second bump is the stopping vortex push. Position is the integral of `v`, which the CPU
accumulates once per frame (the jellyfish's travel, not per vertex).

### What is built (2026-12-22, `src/motion/bell.ts`, checked by `tools/bell-motion.mjs`)

One record per animal (`Bell`, stepped on the CPU at a fixed rate) and one function per vertex
(`bellPoint`). A tank can keep one record per medusa and pass its five vec4 as instance data.

| Trait | Law in the code | Measured |
|---|---|---|
| Rower or jetter | eased between fineness 0.36 and 0.72 | cubomedusae 0.75 to 1.3 jet and row together (Colin 2013) |
| Rate | 1.1 D^-0.51 Hz, siblings spread by 11 percent; jetters up to 2.7 times that | rowers as Hu 2018. Box jellies of a few cm beat at 2 to 3 Hz: ours stay near 1 Hz on purpose, faster read as nervous on screen |
| Closing share | 0.20 at 3 cm to 0.37 at 50 cm; jetters 0.27 | Aurelia 3 cm about 0.2 (read off a plot, Gemmell 2013), Cyanea 0.37 |
| Opening, then rest | 0.38 to 0.44 of the cycle, elastic with a slight overshoot, the rest is a glide | Aurelia opens for 0.38 and pauses for 0.42 to 0.50 |
| Lip | no muscle beyond 0.72 of the arc; it lags 0.11 cycle (rower) or 0.05 (jetter): out while the bell closes, under it after | flexion at 0.83 of the arc (Villanueva 2014), lag 0.17 cycle in Cyanea |
| Speed | quadratic drag; thrust from the closing speed of the bell, plus for rowers a second push once it has opened | slowest 0.1 to 0.2 of fastest and 32 percent of the way in the pause (Gemmell 2013); ours 0.2 and 40 percent |
| Turning | the inner side leads by up to 0.09 cycle and closes harder; only a stroke turns the bell | inner side first, turn in degrees = 109.5 lag - 2.5 (Costello 2024) |
| Uneven beat | eight pacemakers, each with its own uneven clock: the first to fire starts the stroke and leads it; bouts of 5 to 13 beats, then a long glide | rhopalia work this way; no paper gave the spread of the intervals. Free Aurelia 0.24 +/- 0.11 Hz |
| Velum | a shelf that narrows the mouth while the bell closes, on box, crystal, plate and hat | closes to about a fifth in Nemopsis; ours far less |
| Upside down | 0.9 Hz at 9 cm, slower with size, closing for 0.4 of the cycle, never travels | Cassiopea 0.9 +/- 0.1 Hz, power stroke about 40 percent |

The meridian keeps its length, so a flat bell grows taller as it closes. A thread repeats what its
root did, later and weaker towards the tip; the water draws it out in the glide.

Read in full: Gemmell 2013, Costello 2024, Hu 2018, Villanueva 2014, Colin 2013, Nemopsis, free
Aurelia 2026. Read in part: Cyanea (text, not all figures), Sarsia, Cassiopea.
Not read: Gemmell 2015 (J R Soc Interface, access refused); no kinematics found for Aequorea.

### Shader cost and state

Per vertex: one `fract`, two `sat`, two `cos` (four with the flexion lags), a few
smoothsteps: about 20 to 30 ops. CPU: only the pulse clock (`pulseClock` in behaviour.ts
already integrates `rate`, so a change of rate never makes the bell jump) and the forward
position.

### Impossible but smooth

Let the flexion delay `Dc` exceed one cycle at the margin so two contraction rings run down the
bell at once, like a jellyfish wearing its own echo.

Sources:
[Gemmell et al. 2013, PNAS, passive energy recapture](https://pmc.ncbi.nlm.nih.gov/articles/PMC3816424) ·
[Gemmell et al. 2015, Nature Communications, suction-based propulsion](https://www.nature.com/articles/ncomms9790) ·
[Hu et al. 2018, rowing jellyfish scaling (PDF)](https://hu.gatech.edu/wp-content/uploads/2018/08/Hu18-jellyfish.pdf) ·
[Costello et al. 2024, turning kinematics of Aurelia](https://par.nsf.gov/servlets/purl/10502582) ·
[Villanueva, Vlachos, Priya 2014, flexible margin kinematics of Aurelia and Robojelly](https://pmc.ncbi.nlm.nih.gov/articles/PMC4048192) ·
[Cyanea capillata bell kinematics from in situ imaging](https://pmc.ncbi.nlm.nih.gov/articles/PMC4277286) ·
[From single neurons to behaviour in Aurelia (nerve net speeds)](https://arxiv.org/pdf/1907.05060) ·
[Colin et al. 2013, cubomedusae and propulsive modes](https://www.whoi.edu/science/AOPE/people/kyoung/Colin_ETAL_POne_2013.pdf) ·
[Katija et al. 2015, ontogeny of Sarsia propulsion](https://docs.rwu.edu/fcas_fp/753) ·
[Sarsia swimming, J Exp Biol 218, 2333](https://journals.biologists.com/jeb/article/218/15/2333) ·
[Nemopsis velum and jet, J Exp Biol 209, 2025](https://journals.biologists.com/jeb/article/209/11/2025) ·
[Cassiopea pulsing, J Exp Biol 215, 2369](https://journals.biologists.com/jeb/article/215/14/2369) ·
[Cassiopea rate against size](https://pmc.ncbi.nlm.nih.gov/articles/PMC9992524) ·
[Free-swimming Aurelia 2026](https://doi.org/10.3390/biomimetics11110810)

---

## 2. Metachronal waves: comb plates and cilia

### Mechanism

A comb jelly (ctenophore) swims with eight rows of comb plates (ctenes), each plate a paddle of
thousands of fused cilia, up to about 0.5 mm long on a 1 cm animal. Every plate beats with a
fast, stiff power stroke (the plate swings through a wide arc, almost straight) and a slow
recovery stroke (the plate returns bent, curled close to the body, the bend travelling from
base to tip). Plates in a row do not beat together: each one starts a fixed fraction of a cycle
after its neighbour, so a wave of beating runs along the row. In ctenophores the wave runs
opposite to the power stroke (antiplectic); the wave runs from the aboral end towards the
mouth while the plates push water aborally, and the animal swims mouth first. Neighbouring
plates are coupled mainly by the water each one moves (and in comb plates by the plates
themselves touching), not by a clock. Waves at right angles to the stroke are diaplectic
(laeoplectic or dexioplectic, to the left or right). Reversing the beat direction makes the
animal back away. The diffraction of light by the plates is what makes the rainbow ripples.

Sabellid fan worms carry a crown of feathery radioles; each radiole has two rows of pinnules,
and the pinnules are lined with lateral cilia that beat metachronally and drive water between
the pinnules, while frontal cilia carry trapped particles down a groove to the mouth. The crown
itself is almost still while feeding; the motion is the shimmer of the cilia and a slow sway of
the radioles in the current.

### Numbers

| Quantity | Value | Source |
|---|---|---|
| Pleurobrachia comb plate beat frequency | about 2 to 20 Hz | Barlow and Sleigh comparison |
| Bolinopsis, recorded range | 0 to 34.5 Hz | Herrera-Amaya and Byron 2023 |
| Other ctenophores (resting beat) | Beroe 14 to 15 Hz, Leucothea 5 to 13 Hz, Martensia about 7 Hz | Marinkovic, Berger, Jekely 2020 |
| Metachronal wave speed (Pleurobrachia) | about 20 mm/s at low frequency to 80 mm/s at high, nearly linear in f | Sleigh 1968 |
| Minimum delay between neighbouring plates | about 5 ms | Sleigh 1968 |
| Phase lag between neighbours | 13 percent of a cycle (representative); falls as frequency rises | Herrera-Amaya and Byron; Sleigh 1968 |
| Stroke amplitude | about 112 degrees | Herrera-Amaya and Byron |
| Temporal asymmetry Ta = (tr - tp) / (tr + tp) | 0.3, so power about 35 percent, recovery 65 percent of the cycle (ratio about 1 : 1.9) | Herrera-Amaya and Byron |
| Plates per row, Bolinopsis | 7 to 10 | Herrera-Amaya and Byron |
| Rows | 8 | all ctenophores |
| Top speed | about 2.7 body lengths per second | Herrera-Amaya and Byron |
| At low frequency | plates rest between beats; rest is lost as frequency rises | Barlow and Sleigh |
| Fan worm feeding current | best at 1 to 3 cm/s; crown withdrawn above about 8.7 cm/s | Bispira volutacornis study |
| Ordinary motile cilia (larvae, molluscs) | 5 to 15 Hz | Marinkovic et al. |

A phase lag of 0.1 to 0.15 cycle means 7 to 10 plates per wavelength, so a row of 8 to 10
plates shows about one wave at a time. That is the look.

### Model

Index the plate (or cilium) by its position `i` along the row, or by continuous `s` with
`n` plates per row:

```
phi_i = omega t - k i                // k = 2 pi * lag, lag 0.1 to 0.15 (cycles per plate)
x_i   = fract(f t - lag * i + phi0)
```

Antiplectic means the wave travels opposite to the stroke: if the power stroke pushes towards
increasing `i`, the wave must travel towards decreasing `i`, so use `+ lag * i` with that
sign convention. Symplectic is the opposite sign.

Beat shape of one plate, power share `cp` about 0.35:

```
up  = sat(x / cp)                                // power stroke progress
dn  = sat((x - cp) / (1 - cp))                    // recovery progress
ang = Phi * ( ss(0, 1, up) - ss(0, 1, dn) ) - Phi / 2      // plate angle, Phi about 112 deg
curl(s_plate) = kappa_r * sin(pi * dn) * ss(dn - 0.3, dn, s_plate)
```

During the power stroke the plate rotates as a stiff paddle about its root (`curl` is 0).
During recovery the angle swings back while a bend (`curl`) travels from root to tip: the
`ss(dn - 0.3, dn, s_plate)` term is a front that moves up the plate as `dn` goes 0 to 1.
For a hair or cilium coat use the same function with `s_plate` = height on the element; this
is M10 of MOTION-PLAN.md with measured shares (power 0.35 to 0.4).

Coupling frequency and lag: both Sleigh and the later work report the lag per plate shrinking
as frequency rises while wave speed rises. Keep the wave speed `c_w = f * wavelength` roughly
proportional to `f` but let the lag drop from 0.15 to 0.08 between the lowest and highest
cadence; the wave then gets longer when the animal hurries.

### Shader cost and state

About 15 to 25 ops per vertex (one `fract`, two smoothsteps, one sine, a rotation). No CPU
state beyond a cadence phase (integrate `f` on the CPU like `strokePhase`, so a change of
cadence does not jump the whole row).

### Impossible but smooth

Let the lag change sign slowly along the row (`lag(i) = lag0 * cos(0.3 i + 0.2 t)`), so two
waves are born in the middle of a row and run apart, a comb row that breathes outwards.

Sources:
[Barlow and Sleigh, water propulsion by comb plates, J. Exp. Biol. 183](https://cob.silverchair.com/jeb/article/183/1/149/6601/WATER-PROPULSION-SPEEDS-AND-POWER-OUTPUT-BY-COMB) ·
[Sleigh 1968, metachronal co-ordination in Pleurobrachia](https://scilit.net/publications/dd0e75327472fc09c9f45852af52d00f) ·
[Herrera-Amaya and Byron 2023, omnidirectional propulsion in a metachronal swimmer](https://pmc.ncbi.nlm.nih.gov/articles/PMC10697607/) ·
[Marinkovic, Berger, Jekely 2020, neuronal coordination of motile cilia](https://pmc.ncbi.nlm.nih.gov/articles/PMC7017327) ·
[Tamm 2014, cilia and the life of ctenophores](https://zendy.io/title/10.1111/ivb.12042) ·
[Bispira volutacornis feeding biology](https://cambridge.org/core/journals/journal-of-the-marine-biological-association-of-the-united-kingdom/article/abs/aspects-of-the-feeding-biology-of-the-fanworm-bispira-volutacornis-polychaeta-sabellidae/DE17D35F38CD99AF25C9E4693FC9F713) ·
[Riisgaard and Larsen, fan worm pinnule cilia (PDF)](https://www.sdu.dk/-/media/files/forskning/mrc/riisgaard-and-larsen-2026.pdf)

---

## 3. Tentacle sway in waves: a cantilever in oscillatory flow

### Mechanism

An anemone tentacle, a sea grass blade, a kelp stipe or a sea pen polyp is a slender beam
clamped at its base and loaded along its length by moving water. Under waves the water near
the bottom moves back and forth with the wave period. Three effects decide the motion:

- Drag and inertia of the water on the organ, written with the Morison equation.
- Stiffness of the organ against bending.
- The size of the water's excursion compared with the organ's length.

Koehl showed for anemones, and later work for kelp and sea grass, that flexible organs
"reconfigure": they bend with the flow and so feel much less force than a rigid organ would.
If the water's excursion is short compared with the organ, a flexible organ simply moves with
the water and barely bends; if it is long, the organ is pushed over and lies streamlined for
most of the cycle, flipping over each time the flow reverses. Field work on Aiptasia found
tentacles bent over by the current and fluttering at the wave frequency, whatever their length;
coral tentacles in waves move at the wave frequency with a lag of nearly a quarter cycle, a lag
the authors attribute to elasticity.

### Model

Morison force per unit length on a cylinder of diameter `D` (blade width `b` for flat organs),
water velocity `U(t)` relative to the organ:

```
F = 0.5 rho Cd D |u| u  +  rho Cm (pi D^2 / 4) du/dt
```

Dimensionless numbers:

```
KC = Uw Tw / D                      Keulegan-Carpenter: excursion over width
Ca = rho D Uw^2 L^3 / (E I)          Cauchy: drag over stiffness
Lr = L / Aw = L omega / Uw           organ length over water excursion (Aw = Uw / omega)
Cd = max(10 KC^(-1/3), 1.95)         flat blades in waves (Luhar and Nepf fit)
```

Reconfiguration as an "effective length" (the length of a rigid organ with the same drag):

```
large excursion (Lr << 1, Ca >> 1):  le / L ~ Ca^(-1/3)
small excursion (Lr >> 1, Ca >> 1):  le / L ~ (Ca Lr)^(-1/4)
measured, foam blades:               le / L = 0.70 (Ca Lr)^(-0.21)
```

For a shader, `le / L` is a good handle on how much the organ gives: near 1 it is a stiff rod
that tilts, near 0.2 it is a ribbon that goes wherever the water goes.

Shape: the static shape of a cantilever under a point load at the tip is

```
y(s) = s^2 (3 - s) / 2         (tip deflection normalised to 1)
```

and under a uniform load (drag spread along the organ, closer to the truth for a tentacle)

```
y(s) = s^2 (6 - 4 s + s^2) / 3
```

The first vibration mode of a uniform cantilever, `beta1 L = 1.8751`:

```
phi1(s) = cosh(b s) - cos(b s) - 0.7341 (sinh(b s) - sin(b s)),  b = 1.8751,
phi1(1) = 2.0   (normalise by dividing by 2)
```

`s^2 (3 - s) / 2` (already used in sway.ts) stays within a few percent of the normalised mode
and costs three multiplies; there is no reason to evaluate the hyperbolic form in a shader.
The natural frequency of the first mode is `f1 = (1.8751^2 / 2 pi) sqrt(E I / (m L^4))`,
with `m` the mass per length including added water; in practice tune `f1` per organ as in
MOTION-PLAN.md M2 (0.46 Hz scaled by `sqrt(meanLength / length)`) and reuse `rod()`.

Phase of tip against base: in the drag dominated regime the steady response to a sinusoidal
flow is that of a damped oscillator, so the tip lags the water by
`atan2(2 z r, 1 - r^2)`, `r = f_wave / f1`. Soft organs (r above 1) lag by close to half a
cycle in their middle and move with the water at the tip; organs near resonance lag by a
quarter cycle (the coral observation). Waves in nature are slow compared with tentacle modes,
so `r` is usually below 1 and the lag is small, but near the bed the surge is strong.

A cheap stateless tentacle, combining the above, `U(t)` the local water velocity built from
the current and wave terms already in `sway.current`:

```
push(t)     = sum_k gain_k * U_k * sin(omega_k t - lag_k + phase_k)       // rod() per term
lay(t)      = push / (1 + |push| / limit)                                // reconfiguration
bend(s, t)  = lay(t - tau s) * s^2 (3 - s) / 2                           // tip sees it later
```

`tau s` is the travel of the bend from base to tip (sway.ts uses about 0.2 to 0.5 s scaled by
length). `limit` plays the role of `le / L`: smaller for softer, longer organs.

### Numbers

| Quantity | Value | Source |
|---|---|---|
| Swell and wave periods at shallow reefs | 5 to 15 s (0.07 to 0.2 Hz) | general oceanography (estimate for our use) |
| Lab waves in flexible blade studies | 1.1 to 2.0 s, Uw 5 to 21 cm/s, KC 3.7 to 21 | Luhar and Nepf 2016 |
| Cauchy numbers tested | 0.02 to 1200 | Luhar and Nepf 2016 |
| Soft blade tip excursion | about 1.3 times the water's orbital excursion; upper part moves passively with the water | Luhar and Nepf 2016 |
| Stiff short blade | moves less than 10 percent of the water excursion | Luhar and Nepf 2016 |
| Coral tentacle lag behind the wave | nearly 1/4 cycle | Technion and Tel Aviv study |
| Aiptasia tentacle flutter | at the wave frequency, independent of tentacle length | Aiptasia field study |
| Benthic current speeds where suspension feeders feed | 1 to 10 cm/s typical, fan worms best at 1 to 3 cm/s | Bispira study; estimate |

### Shader cost and state

Per term about 15 ops with `rod()`; the existing four term current is already paid for. CPU:
the current's strength and direction (M9 in the plan), nothing per organ. Transients (a gust,
the animal turning) need the M3 spring on the CPU.

### Impossible but smooth

Let `tau` grow with time of day of the creature (a slow sine), so the bend sometimes takes
longer to reach the tip than a whole wave period and the tentacle carries two opposite curves
at once, like a whip that has forgotten which way it was cracked.

Sources:
[Luhar and Nepf 2016, wave-induced dynamics of flexible blades (arXiv)](https://ar5iv.labs.arxiv.org/html/1510.01237) ·
[Luhar and Nepf, MIT record](https://dspace.mit.edu/handle/1721.1/114150) ·
[Aiptasia tentacles in wavy flow, SICB abstract](https://sicb.org/?p=21087) ·
[Patterns of tentacle movement in coral, Technion](https://www.technion.ac.il/en/blog/2020/07/patterns-of-tentacle-movement-in-coral/) ·
[Flow and the reaction of benthic Cnidaria (Koehl and others, cited)](https://rd.springer.com/chapter/10.1007/978-1-4757-9724-4_2) ·
[Koehl lab, biomechanics of hydrostatic skeletons](https://ib.berkeley.edu/labs/koehl/resint/hydro.html)

---

## 4. Retraction and re-expansion of polyps and anemones

### Mechanism

Anemones, hydroids and coral polyps have no hard skeleton; they are a fluid filled bag
(hydrostatic skeleton) wrapped in circular and longitudinal muscle. Closing the mouth and
contracting circular muscle makes the body long and thin; contracting the longitudinal and
retractor muscles shortens it while water is pushed out through the mouth. Withdrawal is fast
because muscle can contract quickly and water can leave quickly. Re-expansion is slow because
the cavity must be refilled, mostly by cilia pumping water in through the mouth grooves
(siphonoglyphs), and the muscles relax slowly. Batham and Pantin describe Metridium's muscles as
extremely slow and its column changes as large (natural contractions above 30 percent of body
length), both extension and retraction involving a rise in cavity pressure; refilling after
the animal has emptied itself takes hours. In Calliactis the sphincter that closes over the
crown usually begins to relax within two minutes. Mushroom coral (Fungia) tentacles touched
withdraw quickly and are fully out again after 15 to 20 minutes. Hydra shows the same split:
fast global contraction bursts driven by one neural circuit and slow elongation driven by
another.

Order: a touched tentacle shortens first, then neighbouring tentacles, then the whole crown
folds inwards as the oral disc closes and the column shortens, with the sphincter drawing the
column top over the crown last. Re-expansion runs in reverse: the column rises, the disc opens,
the tentacles lengthen, the tips last.

### Numbers

| Quantity | Value | Source |
|---|---|---|
| Local tentacle withdrawal | under a second (estimate; filmed as a flick) | observation, estimate |
| Whole crown withdrawal | 0.5 to 3 s (estimate) | estimate |
| Sphincter relaxation start (Calliactis) | under 2 min | Calliactis study |
| Full re-expansion after touch (Fungia) | 15 to 20 min | coral photobehaviour paper |
| Refill after emptying (Metridium) | hours, about 14 cc per hour | Batham and Pantin, cited |
| Column length change | above 30 percent of length | Batham and Pantin |

For a screen we compress the slow side: withdraw in 0.3 to 1 s, reopen over 5 to 30 s. The
ratio (reopening 10 to 50 times slower than withdrawal) is what the eye reads as "animal", not
the absolute time.

### Model

Withdrawal level `w` (0 open, 1 fully withdrawn) responds to a stimulus `S(t)` (0 or 1, set by
a touch) with two time constants. As a first order filter, stepped on the CPU:

```
tau(t) = S > w ? tau_in : tau_out          // tau_in 0.15 to 0.5 s, tau_out 5 to 30 s
w     += (S - w) * (1 - exp(-dt / tau))
```

Stateless version for a single touch at time `t0` holding for `h` seconds:

```
age   = t - t0
w(t)  = (1 - exp(-age / tau_in))                           for age < h
      = w(h) * exp(-(age - h) / tau_out)                   after
```

A critically damped spring towards the target gives the slow side a sigmoid start instead of
an immediate creep, which looks more like re-inflation:

```
e(age) = (1 + age / tau) exp(-age / tau)           // 1 at release, slope 0, no overshoot
w      = w_release * e(age - h)
```

Order along an organ and across the crown, as delays added to `age`:

```
age_local = age - d_touch / v_spread - (1 - s) * delay_in      // withdrawing: tip first
age_open  = age - s * delay_out                                // reopening: tip last
```

`v_spread` about 0.5 creature sizes per second (M8 of the plan), `delay_in` 0.05 to 0.15 s,
`delay_out` 1 to 5 s. Shape: the organ shortens towards its root (`length * (1 - 0.6 w)` as in
`elementPoint`), curls inwards (`curl = 0.3 to 0.6 rad * w * s`), and thickens to keep its
volume (`radius / sqrt(1 - 0.6 w)`, since a hydrostat conserves volume).

### Shader cost and state

Shader: 5 to 10 ops (one or two `exp`, a few multiplies) on top of `retract`. CPU: `w` per
creature (already `sway.retract`), plus the touch point and age (already `tapPoint` and `tap`).
Per organ state is not needed if the order is written as delays.

### Impossible but smooth

Make volume conservation run backwards: the organ swells as it shortens far beyond what a
bag of water could do, and the tip blooms into a bead that slowly drains back when it reopens.

Sources:
[Batham and Pantin 1950, muscular and hydrostatic action in Metridium](https://www.sciencegate.app/document/10.1242/jeb.27.3.264) ·
[The mechanism of opening and closing of Calliactis parasitica](https://plymsea.ac.uk/id/eprint/1378/1/The_mechanism_of_opening_and_closing_of_Calliactis_parasitica.pdf) ·
[Photobehaviour of stony corals, J. Exp. Biol. 206](https://cob.silverchair.com/jeb/article/206/22/4041/14111/Photobehavior-of-stony-corals-responses-to-light) ·
[Yamamoto and Yuste 2020, whole-body imaging of Hydra](https://www.eneuro.org/content/7/4/ENEURO.0539-19.2020.full) ·
[Koehl lab, hydrostatic skeletons](https://ib.berkeley.edu/labs/koehl/resint/hydro.html)

---

## 5. Nudibranchs and flatworms: pedal waves and margin undulation

### Mechanism

Crawling: a sea slug or snail glides on its foot by waves of muscular contraction that run
along the sole, over a layer of mucus that behaves as a solid where the foot is still and as a
liquid where it moves. In terrestrial gastropods the waves run from tail to head, the same way
as the animal moves; crawling speed grows with wave frequency and wave speed. Many small
marine slugs and flatworms instead glide on cilia, and then nothing visible moves on the body
at all: the animal slides like a drop. For us: a ciliary glider has no visible gait; a
muscular crawler shows faint bands on the sole only.

Swimming: polyclad flatworms (Pseudoceros, Pseudobiceros) swim by sending waves along the thin
margins of the body, the two sides usually in phase, like a ray's wing. Bale and co-workers
found that animals that swim with a ribbon fin, from flatworms to knifefish and cuttlefish,
converge on a wavelength about 20 times the mean amplitude ("optimal specific wavelength",
19.5 +/- 3.0 over 22 species): bigger amplitude, longer waves, fewer waves on the fin. The
smallest animal in that sample was a flatworm with a fin about 2 cm long. The Spanish dancer
(Hexabranchus) swims by large in phase waves running down its broad red mantle combined with
dorso-ventral bending of the whole body; simulations give about 1.33 body lengths per cycle.
Its relative Aplysia (sea hare) flaps two wing-like parapodia; Zhou and Mittal modelled that
as a travelling wave with a wavelength of about half the body length and angles up to 75 to
165 degrees.

### Model

Margin wave, `x` arc length along the margin, `y` lateral or vertical displacement of the edge:

```
y(x, t) = A(x) sin(k x - omega t + phi)       k = 2 pi / lambda
A(x)    = A0 * w(x)                           w tapers to 0 at both ends of the margin
lambda  = 20 * mean(A)                         (Bale et al.)
```

Across the margin (from the body to the edge, `v` in 0..1) the displacement grows smoothly from
nothing: use the Aplysia style weighting

```
across(v) = 0.5 (1 + tanh((v - v0) / K))       v0 about 0.3, K about 0.15
```

or, cheaper, `ss(0.1, 0.9, v)` or `v^2`. The edge then carries the full wave and the body none.
Displacement direction is the margin's normal out of the body plane (a flatworm) or a rotation
about the body edge (a parapodium: `angle = psi0 * across(v) * sin(...)`).

Pedal waves on a sole: bands of contraction travelling at speed `c` along the foot,

```
band(x, t) = ss(0.6, 1.0, 0.5 + 0.5 sin(2 pi (x / lambda_p - f_p t)))
```

used to darken or slightly shorten the sole surface (a few percent). Estimates for the eye:
8 to 15 bands on the foot, `f_p` 0.5 to 2 Hz.

### Numbers

| Quantity | Value | Source |
|---|---|---|
| Specific wavelength lambda / mean amplitude | 19.5 +/- 3.0 | Bale et al. 2015 |
| Waves on a flatworm margin | about 1 to 2 (a wavelength 0.5 to 1 of the margin length) | follows from the ratio; estimate |
| Flatworm margin beat | 1 to 3 Hz (estimate) | estimate |
| Spanish dancer travel | about 1.33 body lengths per cycle (simulation) | Zhou and Mittal, cited |
| Aplysia parapodia | lambda / L about 0.5 baseline (0.5 to 2 studied), amplitude 75 to 165 degrees | Zhou and Mittal 2018 |
| Ribbon fin robot | 3 to 4 Hz, peak angle 20 to 30 degrees, 2 waves on the fin | Bale et al. 2015 |
| Gastropod pedal waves | crawling speed proportional to wave frequency and wave speed; waves run tail to head in land snails and slugs | Lai et al. 2010 and cited classic work |

### Shader cost and state

About 10 to 15 ops (one sine, a smoothstep or tanh, a multiply along a normal). CPU: the
phase, integrated so the wave rate can change smoothly with the animal's effort.

### Impossible but smooth

Run the two margins with a slowly drifting phase difference (0 to pi over 20 s), so the animal
alternates between flying like a ray and rolling like a screw without ever stopping.

Sources:
[Bale et al. 2015, convergent evolution of mechanically optimal locomotion](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4412495/) ·
[Zhou and Mittal 2018, swimming of Aplysia (Phys. Rev. Fluids)](https://link.aps.org/accepted/10.1103/PhysRevFluids.3.033102) ·
[Zhou and Mittal, swimming in marine invertebrates](https://bohrium.dp.tech/paper/arxiv/812645313977253890) ·
[Spanish dancer hydrodynamics, APS abstract](https://archive.aps.org/dfd/2016/l19/2) ·
[Lai et al. 2010, mechanics of adhesive locomotion of gastropods](https://cob.silverchair.com/jeb/article-split/213/22/3920/33478/The-mechanics-of-the-adhesive-locomotion-of)

---

## 6. Crinoid arm beating and sea pens

### Mechanism

Feather stars (comatulid crinoids such as Antedon and Florometra) swim in short bursts with
their 10 or more feathery arms. Each arm makes a power stroke with the arm stretched out and the
pinnules spread (maximum drag), then a recovery stroke with the arm flexed towards the mouth
and the pinnules folded (minimum drag). Within each ray of Antedon the two arms beat out of
phase (one strokes while its mate recovers), which the classic nerve experiments explained by
reciprocal inhibition through the nerve ring linking the rays. In Florometra the arms work in
three groups that stroke roughly together, so at any moment about a third of the arms are in
power, a third in recovery and a third in between; vertical swimming lifts the animal tens of
centimetres, horizontal swimming reaches about 7 cm/s, and more than about four minutes of
swimming is followed by a refractory pause of 5 to 17 minutes. Swimming is mostly an escape.
At rest a feather star holds its arms in a fan or bowl across the current, pinnules spread, and
the pinnules' tube feet flick food into grooves.

Sea pens (pennatulaceans) are colonies anchored by a bulb in soft sediment; a central stalk
carries leaf-like rows of feeding polyps. They inflate by pumping water through specialised
polyps (siphonozooids) and can deflate and withdraw into the sediment within seconds to
minutes, then re-inflate slowly. Between those events they bend in the current like the
cantilever of section 3, with the leaves held across the flow.

### Model

Crinoid, arm `j` of `N`, group `g(j)` of `G` (2 in Antedon by pairs, 3 in Florometra):

```
x_j   = fract(f t + g(j) / G + small_jitter_j)
power = sat(x_j / cp)                     // cp about 0.35 to 0.45 (estimate)
recov = sat((x_j - cp) / (1 - cp))
sweep = Theta * (ss(0, 1, power) - ss(0, 1, recov))           // aboral sweep, Theta 60 to 90 deg
flex  = sin(pi * recov) * kappa_r * s                          // arm curls orally in recovery
pinnule_spread = 1 - 0.7 * sin(pi * recov)                     // folded in recovery
```

Arm bending along `s` uses the cantilever shape of section 3 for `sweep` and a uniform curl
for `flex` (curvature constant along the arm, so the arm forms an arc whose angle is
`kappa_r s`).

Sea pen inflation: a slow scalar `v` (0 deflated, 1 inflated) driven like section 4
(`tau_in` a few seconds, `tau_out` tens of seconds to minutes), scaling the stalk radius by
`sqrt(v)` and its length by `0.5 + 0.5 v`; leaves fold against the stalk as `v` drops. An
optional peristaltic wave of inflation climbing the stalk: `radius *= 1 + 0.06 sin(2 pi (s /
0.4 - 0.1 t))` (estimate).

### Numbers

| Quantity | Value | Source |
|---|---|---|
| Arm groups | 3 groups (Florometra); pairs alternate within each ray (Antedon) | Shaw and Fontaine 1990; Moore 1924 |
| Horizontal swimming speed | about 6.8 cm/s | Shaw and Fontaine 1990 |
| Vertical rise per bout | about 29 cm mean | Shaw and Fontaine 1990 |
| Bout limit and refractory pause | about 4 min, then 5 to 17 min | Shaw and Fontaine 1990 |
| Stroke frequency | about 1/3 Hz | secondary page, 2019 |
| Sea pen deflation | seconds to minutes; re-inflation slower (estimate) | estimate |

### What is built (2026-12-22, `src/motion/arms.ts`, checked by `tools/arms-motion.mjs`)

Four vec4 per animal (`Arms`) and one function per vertex (`armPoint`). Each vertex knows the root of
its arm, its set and its place along the arm.

| Trait | In the code | Published |
|---|---|---|
| Feather star | three sets a third of a cycle apart, 3 s a cycle: a third pushing stretched, a third returning folded towards the mouth, a third waiting | three groups in sequence (Shaw and Fontaine 1990, abstract); 1 s apart and 3 s a cycle from one secondary page only |
| Bout | 10 to 19 s, then 14 to 32 s adrift | bouts of 10 to 30 s; real rests are minutes long, shortened for the viewer |
| Speed | mean near 0.3 spans a second at full effort | 6.8 cm/s (abstract); a robot reached 0.15 to 0.19 body lengths a second |
| Between bouts | sinks with arms spread, turns over slowly, arms open and curl in a wave round the crown | "parachuting" (secondary page); the slow wave is ours |
| Swimming anemone | all tentacles together, the margin first, tips late; 1.2 strokes a second at the start, slower as it tires; the return takes back 80 percent of the push | Boloceroides, Josephson and March 1966 (abstract) |

Arms with no swimming relative (*Pentremites*, *Scyphocrinites* on its float) only open and close. That
the let-go sea lily, *Marsupites*-like cup and *Roveacrinus*-like fist row weakly is an invention.

### Shader cost and state

Crinoid arm: 15 to 25 ops. CPU: one phase for the swim bout and the bout and refractory timer
(a state machine in behaviour.ts, since bouts are events). Sea pen: a scalar like `retract`.

### Impossible but smooth

Give the arms a group count that is not a divisor of their number (7 arms, 3 groups) so the
power stroke walks around the crown in a slow spiral, a feather star that rows in a circle.

Sources:
[Shaw and Fontaine 1990, locomotion of Florometra serratissima](https://www.sciencegate.app/document/10.1139/z90-135) ·
[Moore 1924, the nervous mechanism of coordination in Antedon](https://rupress.org/jgp/article/6/3/281/31114/THE-NERVOUS-MECHANISM-OF-COORDINATION-IN-THE) ·
[Feather star swimming notes (secondary)](https://themarinedetective.com/tag/echinoderm/) ·
[Feather star arm regeneration and swimming, Frontiers 2022](https://www.frontiersin.org/journals/marine-science/articles/10.3389/fmars.2021.783759/full) ·
[Feather star strokes, secondary](https://themarinedetective.com/2019/05/27/phenomenal-feather-stars/) ·
[Josephson and March 1966, Boloceroides (abstract)](https://journals.biologists.com/jeb/article/44/3/493)

---

## 7. Siphonophore and salp jetting

### Mechanism

Physonect siphonophores such as Nanomia have a column of swimming bells (nectophores) near the
top of the colony. Each nectophore is a small jellyfish-like jet: a fast contraction squirts a
narrow jet, then elastic recoil refills it. During ordinary forward swimming the nectophores
fire asynchronously, each on its own rhythm, giving a smooth push; for escape (including
swimming backwards) they fire together. Young nectophores near the tip are mainly for
steering and older ones near the base for thrust; nectophore groups on the two sides are not
coordinated but pulse at similar rates, so the colony goes straight.

Salps are barrel shaped tunicates ringed by muscle bands. One pulse: the front (oral) siphon
closes, the muscle bands contract and squeeze water out through the back (atrial) siphon, then
the body springs open and refills through the front. Solitary salps pulse alone; aggregate
salps form chains (tens to hundreds of individuals, up to metres long) in which every zooid
pulses on its own and asynchronously, which smooths the chain's speed. Fast species have more
muscle, pulse faster and form linear chains; slow ones form whorls or clusters.

### Numbers

| Quantity | Value | Source |
|---|---|---|
| Nanomia nectophore pulse | about 3 Hz | APS abstract on Nanomia |
| Nanomia reverse swimming cycle | jet 0.14 s, refill 0.23 s, total 0.37 s (about 2.7 Hz) | Sutherland et al. 2019 |
| Nanomia jet to refill ratio, forward | about 1 : 1 | Sutherland et al., J. Exp. Biol. 2019 |
| Peak jet speed | about 1 m/s (about 300 nectophore lengths per second) | Sutherland et al. 2019 |
| Nectophore size | about 3.6 mm wide | Sutherland et al. 2019 |
| Solitary Cyclosalpa | about 0.7 Hz, 4.8 cm/s | MIT salp page |
| Salps generally | 0.5 to 2 Hz (estimate); faster in linear chain species | Sutherland and Madin 2010 (qualitative) |

### Model

One nectophore or zooid `i`: the bell pulse of section 1 with no dwell and a short contraction
(`c` 0.35 to 0.5, `r` the rest), and a squeeze that runs along the body for salps (a peristalsis
from oral to atrial end, lag 0.1 to 0.2 cycle over the body):

```
x_i  = fract(f_i t + phi_i - lag_body * s)
p_i  = 0.5 (cos(pi sat((x_i - c) / r)) - cos(pi sat(x_i / c)))
r_i(s) = R(s) * (1 - squeeze * p_i)          // radius of the barrel at s
```

Asynchronous chains: `phi_i = hash(seed, i)`, `f_i = f * (1 + 0.08 (hash2(seed, i) - 0.5))`.
Synchronous escape: blend `phi_i` towards 0 and `f_i` towards a common faster `f` over half a
second (a uniform `sync` 0..1, `phi_i * (1 - sync)`). Because `f_i` differs per zooid, the blend
must be done on accumulated phases, not on `f_i t` (see section 10).

Chain shape: zooids are linked; let the chain's centre line carry the snake wave of section 8
at a very low amplitude, driven by the sum of the zooids' thrust, or simply a slow wave of 0.05
chain lengths at 0.1 Hz (estimate).

### Shader cost and state

About 15 ops per vertex. CPU: one accumulated phase per zooid only if `f_i` changes; with
constant per zooid rates the phase is `f_i t + phi_i` and needs no state. Instanced chains get
`f_i`, `phi_i` from the instance id hash in the shader.

### Impossible but smooth

Let the phase lag along the chain be a slow travelling wave of synchrony itself: zones of
the chain fall into step and out of it, so a ripple of unison runs down a colony that
otherwise murmurs.

Sources:
[Sutherland et al. 2019, maneuvering performance of Nanomia bijuga (Biomimetics)](https://www.mdpi.com/2313-7673/4/3/62) ·
[Costello et al. 2015, multi-jet propulsion in Nanomia (Nature Communications)](https://www.nature.com/articles/ncomms9158) ·
[Individual nectophore kinematics in Nanomia, APS abstract](https://meetings-archive.aps.org/dfd/2016/d19/9) ·
[Nectophore coordination in physonect siphonophores](https://par.nsf.gov/biblio/10452282) ·
[Sutherland and Madin 2010, comparative jet wake structure of salps](https://pubmed.ncbi.nlm.nih.gov/20709925/) ·
[MIT Experimental Hydrodynamics Laboratory, salps](https://www.mit.edu/~ehl/salps.html) ·
[WHOI, the rhythm of salps](https://whoi.edu/multimedia/the-rhythm-of-salps)

---

## 8. Snake-like undulation

### Mechanism

An eel, a sea snake, a nemertean or a polychaete swims by passing a wave of bending from head
to tail, faster than the body moves forward. Lighthill's elongated body theory explains the
thrust: each slice of the body pushes sideways on a slice of water (the added mass); as the
wave reaches the tail, that sideways momentum is shed into the wake, and the mean thrust
depends only on the motion at the tail:

```
w      = dh/dt + U dh/dx                          (lateral velocity of the water slice)
Thrust = 0.5 m(L) * mean( (dh/dt)^2 - U^2 (dh/dx)^2 )  at the tail
```

Thrust is positive only if the wave travels backwards faster than the animal swims (`V > U`),
which is why the ratio `U / V` (slip) is near 0.7 in eels. Anguilliform swimmers have more than
one wave on the body and an amplitude that grows smoothly from head to tail; carangiform fish
have a long wave and amplitude concentrated near the tail.

Serpenoid curve: Hirose showed that a snake's body in lateral undulation is well described by a
curvature that varies sinusoidally with arc length, which is what a chain of muscles
contracting and relaxing in sequence produces.

### Numbers (American eel, Tytell and Lauder 2004, about 21 cm, 1.4 body lengths per second)

| Quantity | Value |
|---|---|
| Tail beat amplitude (half peak to peak) | 0.069 L |
| Tail beat frequency | 3.1 Hz |
| Body wavelength | 0.60 L (about 1.65 waves on the body) |
| Body wave speed | 1.88 L/s |
| Slip U / V | 0.73 |
| Stride (distance per beat) | 0.45 L |
| Strouhal number f (2 A) / U | 0.31 |
| Amplitude envelope | A e^(alpha (s - 1)), alpha = 2.76 |

Other envelopes in use: anguilliform quadratic `A(s) = 0.0367 + 0.0323 s + 0.0310 s^2` (tail
0.1 L), carangiform `A(s) = 0.02 - 0.0825 s + 0.1625 s^2` (head 0.02, minimum near 0.2,
tail 0.1). Most fish swim at Strouhal 0.2 to 0.4; carangiform wavelengths exceed one body
length. Eels speed up by raising frequency with tail amplitude roughly constant.

Our `strokeEnvelope(u) = 0.22 + 0.78 u^2` (sway.ts) is close to the carangiform shape scaled
to 1 at the tail; for an eel-like creature use `exp(2.76 (u - 1))` (head 0.06 of tail).

### Model

Lateral displacement (cheap, the form used now in sway.ts):

```
h(s, t) = A L e^(alpha (s - 1)) sin(2 pi (s L / lambda - f t))
```

This stretches the body slightly when the amplitude is large (points move only sideways).
Curvature form (serpenoid), inextensible by construction:

```
kappa(s, t) = K(s) sin(2 pi (s / lam - f t))           lam in body lengths
theta(s, t) = theta0 + integral_0^s kappa ds
```

With constant `K` the angle is closed form:

```
theta(s, t) = theta0 - (K lam / 2 pi) [cos(2 pi (s / lam - f t)) - cos(2 pi f t)]
```

Positions need `x = integral cos(theta) ds`, `y = integral sin(theta) ds`, which has no
elementary closed form (it is a Bessel series). Three ways to evaluate:

1. Small angle with arc length correction (closed form, good to about 30 degrees of peak
   angle). With `g = 2 pi (s / lam - f t)`, `a = K lam / 2 pi` (peak angle) and the body's mean
   heading removed:

   ```
   theta ~ -a cos(g) + a cos(g0)
   y(s)  ~ integral theta ds = -(a lam / 2 pi) sin(g) + a cos(g0) s + C
   x(s)  ~ s - 0.5 integral theta^2 ds
         ~ s (1 - a^2 / 4) - (a^2 lam / 16 pi) sin(2 g)      (cross terms with cos(g0) dropped)
   ```

   The `x` term pulls the tail forward twice per wave as the body bends: the small "breathing"
   along the axis that makes a real undulation read as inextensible. About 25 ops.

2. Lateral displacement plus normal fix: keep `h(s, t)` but move each point back along the axis
   by `0.5 * integral (dh/ds)^2 ds`, closed form as above when the envelope is constant per
   segment. Same cost as 1.

3. Exact: integrate `theta` on the CPU into a spine of 32 to 64 samples per frame (a prefix sum,
   under 0.01 ms), upload as a uniform array, and let the shader read and interpolate two samples
   by `s`. Needed for large amplitudes (sea snakes, coiling worms) or when curvature varies in
   ways without a closed angle integral. This is per frame state, but small and O(spine length).

Head recoil: the reaction of the shed momentum yaws the head against the tail; MOTION-PLAN.md
M5 covers it (`yaw -0.03 x reach x sin(phase + 0.4)`). Forward speed for travel: `U = slip *
lam * f * L`, slip 0.6 to 0.8.

### Shader cost and state

Displacement: about 12 ops; serpenoid small angle: about 25. Exact spine: 2 uniform array
reads and a mix per vertex, plus a CPU prefix sum. The phase must be integrated on the CPU
(already `strokePhase`).

### Impossible but smooth

Make the wavelength depend on `s` (`lam(s) = lam0 (1 + 0.8 s)`) so waves stretch as they travel
and the tail swings in slow wide arcs while the head shivers, a body that plays its own
glissando.

Sources:
[Tytell and Lauder 2004, the hydrodynamics of eel swimming (PDF)](https://sites.harvard.edu/glauder/files/2022/03/Tytell.Lauder.2004.pdf) ·
[Tytell 2004, effect of swimming speed in eels (PDF)](https://sites.harvard.edu/glauder/files/2022/03/Tytell.2004.pdf) ·
[Lauder and Tytell 2006, hydrodynamics of undulatory propulsion (PDF)](https://sites.harvard.edu/glauder/files/2022/03/Lauder.Tytell.2006.pdf) ·
[Flow transitions and mapping for undulating swimmers (envelopes)](https://arxiv.org/pdf/1912.09646) ·
[Hirose, serpenoid curve (Trans. SICE)](https://www.jstage.jst.go.jp/article/sicetr1965/10/4/10_4_513/_article) ·
[Kern and Koumoutsakos 2006, anguilliform swimming simulation (PDF)](https://cse-lab.seas.harvard.edu/files/cse-lab/files/kern2006b.pdf)

---

## 9. Spiral coiling and uncoiling

### Mechanism

Three biological cases, three mechanisms, one geometry:

- Fern croziers (circinate vernation) uncoil by growth: cells on the inner face of the coil
  elongate more than those on the outer face, so the curl straightens from the base outward over
  days. The coiled part is close to a logarithmic spiral.
- Octopus arms reach by sending a bend from the base to the tip: the part behind the bend is
  stiffened and straight, the bend travels outwards, and the speed of the bend point follows a
  bell-shaped profile (it accelerates, peaks, slows) that is invariant once normalised by
  distance and duration. Yekutieli and co-workers reproduced it with a stiffening wave of muscle
  activation moving at constant speed. A passive whip reproduces the travelling bend but not the
  bell-shaped speed, so it is controlled, not just thrown. Grasping goes the other way: the arm
  curls from the tip inwards into a tapered spiral; soft robots built on the logarithmic spiral
  (SpiRobs) reproduce the wrap around objects of very different sizes.
- Seahorse tails, proboscis worms and many tendrils curl into tapered coils whose segments get
  smaller towards the tip, so the coil is again close to a logarithmic spiral: equal bending per
  segment and segments shrinking by a constant ratio give exactly that.

Geometry: a logarithmic spiral `r = a e^(b phi)` has curvature inversely proportional to the
arc length measured from its centre:

```
sigma = r sqrt(1 + b^2) / b          arc length from the centre to radius r
kappa = 1 / (r sqrt(1 + b^2))        curvature at radius r
=> kappa(sigma) = 1 / (b sigma)
```

So an organ of length `L` coiled tip inwards, with `sigma = L + s0 - s * L` the distance from
the spiral centre (`s0` a small core length so the tip curvature stays finite), has

```
kappa(s) = 1 / (b (s0 + L (1 - s)))
```

Tighter spirals have small `b` (0.1 to 0.3 for croziers and curled arms, estimate from photos);
`b = 0.306` is the golden spiral.

### Model: an unrolling front, closed form

Let a front `s_f(t)` move from base (0) to tip (1). Behind the front the organ is straight;
beyond it the organ is still coiled:

```
kappa(s, t) = kappa_coil(s) * ss(s_f(t) - w, s_f(t) + w, s)        w about 0.05
```

The angle integral of the smoothed version has no elementary closed form, but the sharp front
(`w -> 0`) gives a closed form position that is good enough once vertices are blended over a
couple of samples:

```
for s <= s_f:  P(s) = base + L s * dir0                             (straight)
for s >  s_f:  sigma_f = s0 + L (1 - s_f) ,  sigma = s0 + L (1 - s)
               r(sigma) = sigma * b / sqrt(1 + b^2)
               phi(sigma) = ln(r(sigma) / r(sigma_f)) / b           (0 at the front, negative inward)
               spiral point in its own frame: Q(sigma) = r(sigma) (cos phi, sin phi)
               P(s) = P(s_f) + R * (Q(sigma) - Q(sigma_f))
```

`R` rotates the spiral's frame so that its tangent at the front equals `dir0` (the tangent of a
log spiral makes a constant angle `atan(1 / b)` with the radius, so `R` is a fixed rotation by
`pi / 2 - atan(1 / b)` relative to the radial direction at the front: a constant per organ).
Cost: one `ln`, one `sin`, one `cos`, one `sqrt` (constant), about 25 ops.

Front motion:
- Fern uncoiling: `s_f = ease(t / T)`, `T` days in nature; seconds on screen.
- Octopus reach (bend propagating out): minimum jerk progress gives the bell-shaped bend speed:

  ```
  tau   = sat((t - t0) / T)                     T about 1 to 2 s on screen (estimate)
  s_b   = 10 tau^3 - 15 tau^4 + 6 tau^5         bend position, speed peaks at tau = 0.5
  theta(s, t) = Theta * ss(s_b - w, s_b + w, s)  angle: the bend is a localised curvature bump
  ```

  The arm is then two straight parts joined by an arc of angle `Theta` at `s_b`: closed form
  (straight to `s_b - w`, an arc of radius `2 w L / Theta`, straight after).
- Coiling for a grasp: the same front run backwards (from tip to base), with `s_f` decreasing,
  so the tip wraps first.

Recoiling with a tremor or a pulse (seahorse tail tightening): modulate `b` slowly (`b * (1 +
0.1 sin(omega t))`) so the whole coil breathes, a closed form change.

Alternative curvature profiles when a log spiral is too tight at the tip:
- Euler spiral (clothoid), `kappa(s) = k0 + k1 s`: angle `k0 s + 0.5 k1 s^2`, positions are
  Fresnel integrals (no elementary form; use the CPU spine of section 8, option 3).
- Constant curvature (a circular coil): exact closed form, `P = centre + rho (sin(s/rho), 1 -
  cos(s/rho))`; cheapest, good for small curls.

### Shader cost and state

Sharp front log spiral: about 25 to 35 ops. Octopus bend: about 20 ops. CPU: the front's start
time `t0` and duration `T` per event (a reach, a grasp, an uncoil), or a 32 to 64 sample spine
uniform when curvature profiles need numerical integration.

### Impossible but smooth

Run two fronts at once from both ends, so the organ unrolls from the base while the tip winds
itself up tighter, and the coil seems to slide along the arm like a bead of fluid.

Sources:
[Gutfreund et al. 1998, patterns of arm muscle activation in octopus reaching](https://pubmed.ncbi.nlm.nih.gov/9671683/) ·
[Yekutieli, Hochner, Flash and others, dynamic model of the octopus arm](https://cris.huji.ac.il/en/publications/dynamic-model-of-the-octopus-arm-i-biomechanics-of-the-octopus-re/) ·
[Zhang et al. 2025, octopus-like reaching and whipping (arXiv)](https://arxiv.org/html/2510.25520) ·
[Wang, Freris, Wei, SpiRobs: logarithmic spiral-shaped robots (arXiv)](https://www.arxiv.org/abs/2303.09861) ·
[An octopus-analog muscular hydrostat: coiling into a helix then a spiral](https://arxiv.org/pdf/2304.08413) ·
[Porter et al. 2015, why the seahorse tail is square (UCSD)](https://today.ucsd.edu/story/why_the_seahorses_tail_is_square_and_how_it_could_be_an_inspiration) ·
[Circinate vernation (Botanical Society of America image collection)](https://cms.botany.org/media/medium/CA06-010.html) ·
[Crozier, Britannica](https://www.britannica.com/science/crosier-fern-leaf)

---

## 10. Combining motions on one creature

Every motion above is a periodic or eased function of a phase. Putting several on one animal
(a bell that pulses, a fringe of comb rows, trailing tentacles in a swell) is where monotony
or chaos comes from. Rules that keep it alive and deterministic:

1. Phases from a hash, never from a stream. Per instance or per organ phase
   `phi_i = hash(seed, organId, field)`, as AGENTS.md rule 7 requires. In the shader, fold a
   second random out of an existing one (`fract(rand * 91.7 + 0.31)` as sway.ts does) instead of
   adding attributes.

2. Integrate phase on the CPU whenever a rate changes. `sin(omega(t) * t)` jumps when `omega`
   changes because the whole past is rescaled; `phase += omega * dt` does not. behaviour.ts
   already does this for `strokePhase` and `pulseClock`; any new rhythm whose rate follows mood
   or effort must be a CPU phase passed as a uniform. Per instance rhythms with constant rates
   can stay as `f_i t + phi_i` in the shader. Use a fixed step (1/60 s) with interpolation for any
   integrated state so `?bench` stills are repeatable.

3. Choose frequency ratios that do not lock. Two rhythms at `f1` and `f2` beat at `|f1 - f2|`,
   and simple ratios (1:2, 2:3) make the combined motion repeat every few cycles, which the eye
   finds quickly. Prefer ratios near irrational numbers: golden ratio 1.618, `sqrt(2)` 1.414,
   `sqrt(3)` 1.732, `e / 2` 1.359. Keep the beat either fast (above about 1 Hz, it reads as
   texture) or very slow (below about 0.05 Hz, it reads as a change of mood), not in between
   (0.1 to 0.5 Hz beats read as a mechanical wobble). The sum of all rhythms should not repeat
   within the time a viewer watches (one minute or more): with three incommensurate rates this
   is automatic.

4. Spread rates per organ by size, not at random: longer organs slower, as
   `f ~ f0 sqrt(meanLength / length)` (MOTION-PLAN.md M1, M2), and bigger bells slower as
   `f ~ D^-0.5` (section 1). Add a small hash jitter (plus or minus 5 to 10 percent) on top.

5. Couple neighbours through shared fields, not through shared phases. A shared current or a
   metachronal phase gradient makes neighbours similar; a per element random phase makes them
   independent. The right mix (75 percent shared, 25 percent own, as in sway.ts) is what reads
   as water rather than shimmer.

6. Let slow rhythms modulate fast ones. Effort (MOTION-PLAN.md M5) should scale the amplitude
   and rate of pulses and strokes; a pulse should briefly retract cilia and tentacles (M7); a
   jellyfish's comb-like fringe should beat faster during its dwell. Modulating amplitude is
   free of phase jumps; modulating rate needs the CPU phase of rule 2.

7. One clock. All shader motion is a function of `sway.time` and a few CPU phases, all derived
   from the same frame time; nothing reads the wall clock inside a pass. A paused or benched
   frame is then exactly reproducible from the seed and the time.

8. Budget. A coat vertex is evaluated about 1.7 million times a frame (three passes). Prefer
   one rhythm per organ evaluated well (with `rod()` lag and an asymmetric shape) over several
   cheap sines stacked.

Sources: this section is engineering practice; the size scalings come from Hu et al. (section 1)
and MOTION-PLAN.md.

---

## 11. Summary table

| # | Motion | Model | Frequency range | Key ratio | Shader cost (ops/vertex) | CPU state |
|---|---|---|---|---|---|---|
| 1 | Jellyfish bell | asymmetric pulse (contract, relax, dwell), flexion lag along arc, passive flap past 0.83 of arc | 0.15 to 1.2 Hz adults, above 3 Hz juveniles; f ~ D^-0.5 | contraction 0.25 to 0.4 of cycle; Delta D about 0.25 D; flap lag 0.17 (contract) and 0.35 (relax) cycle | 20 to 30 | pulse clock, forward position |
| 2 | Comb plates, cilia | metachronal phase phi_i = omega t - k i, stiff power stroke, curling recovery | 2 to 34 Hz comb plates; 5 to 15 Hz cilia | power : recovery about 1 : 1.9 (Ta 0.3); lag 0.1 to 0.15 cycle per plate; amplitude about 112 deg | 15 to 25 | cadence phase |
| 3 | Tentacle in waves | Morison drag, cantilever s^2 (3 - s) / 2, damped rod gain and lag, saturation as reconfiguration | waves 0.07 to 0.2 Hz (5 to 15 s); lab 0.5 to 0.9 Hz | le / L ~ (Ca Lr)^-1/4; tip lag up to 1/4 cycle near resonance | about 15 per current term | current strength and direction, transient spring |
| 4 | Retraction | two time constant filter, critically damped reopening, delays along organ and crown | event driven | reopening 10 to 50 times slower than withdrawal | 5 to 10 | retract level, touch point and age |
| 5 | Margin undulation, pedal waves | y = A sin(k x - omega t), tanh weight across the margin | 1 to 3 Hz margins (estimate); 0.5 to 2 Hz pedal bands (estimate) | wavelength about 20 x mean amplitude | 10 to 15 | phase |
| 6 | Crinoid arms, sea pens | grouped phases (2 or 3 groups), power and recovery with arm curl; slow inflation scalar | about 1/3 Hz arms; bouts under 4 min | 1/3 of arms in power at any time (3 groups) | 15 to 25 | bout timer, inflation level |
| 7 | Siphonophore, salp jets | per zooid pulse, peristaltic squeeze, hash phases, sync blend | Nanomia about 3 Hz; salps 0.5 to 2 Hz | jet : refill about 1 : 1 (forward) to 1 : 1.6 (reverse) | about 15 | none with constant rates; sync uniform |
| 8 | Undulation | lateral sine with exponential envelope, or serpenoid curvature with small angle closed form | eel 3 Hz at 1.4 L/s | amplitude 0.07 L at tail, wavelength 0.6 L, St about 0.3, slip about 0.73, alpha about 2.8 | 12 (lateral) to 25 (serpenoid) | stroke phase; optional 32 to 64 sample spine |
| 9 | Spiral coil and uncoil | log spiral kappa = 1 / (b sigma) behind a moving front; octopus bend with minimum jerk front | event driven, 1 to 2 s reaches on screen | b about 0.1 to 0.3 (0.306 golden); bend speed bell shaped | 20 to 35 | front start time and duration |
