# Marine locomotion: body waves, ribbon fins, margins, comb rows, secondary motion

2026-12-11. Study for the `swimmer` plan (body stroke and its veils), the drifters (sea angel
wings, radiolarian and siphonophore beats) and any future flatworm, nudibranch or ctenophore
plan. Written in our own words from the papers below; numbers marked "estimate" have no
primary source in this study. Complements `docs/MOTION-MATH.md` sections 2, 5 and 8 and
`docs/MOTION-PLAN.md` (M3 follow-through, M5 recoil, M10 cilia), which are not repeated here
beyond what is needed to compare with our code. `src/motion/`, `plans.ts` and `frill.ts`
belong to another session: "Apply next" is a list of proposals.

## Sources

Verified means title, venue and DOI or stable URL confirmed by search on 2026-12-11 (abstract
level).

| # | Reference | Link | Status |
|---|---|---|---|
| L1 | Lighthill 1971. Large-amplitude elongated-body theory of fish locomotion. Proc. R. Soc. B 179: 125-138 | https://doi.org/10.1098/rspb.1971.0085 | verified |
| L2 | Sfakiotakis, Lane, Davies 1999. Review of fish swimming modes for aquatic locomotion. IEEE J. Oceanic Eng. 24(2): 237-252 | https://doi.org/10.1109/48.757275 | verified; PDF copy https://ims.ut.ee/images/2/2e/Sfakiotakis%26etal19999.pdf |
| L3 | Tytell, Lauder 2004. The hydrodynamics of eel swimming: I. Wake structure. J. Exp. Biol. 207: 1825-1841 | https://doi.org/10.1242/jeb.00968 | verified; PDF https://sites.harvard.edu/glauder/files/2022/03/Tytell.Lauder.2004.pdf |
| L4 | Videler, Hess 1984. Fast continuous swimming of two pelagic predators, saithe and mackerel: a kinematic analysis. J. Exp. Biol. 109: 209-228 | https://cob.silverchair.com/jeb/article/109/1/209/4156/Fast-Continuous-Swimming-of-Two-Pelagic-Predators | verified |
| L5 | Borazjani, Sotiropoulos 2008. Numerical investigation of the hydrodynamics of carangiform swimming in the transitional and inertial flow regimes. J. Exp. Biol. 211: 1541-1558 | https://cob.silverchair.com/jeb/article-pdf/211/10/1541/1263656/1541.pdf | verified; the envelope coefficients below are the commonly used saithe/mackerel fit (anchor values A(0) = 0.02, A(0.2) = 0.01, A(1) = 0.10 confirmed in arXiv 1912.09646), not checked in L5's own text |
| L6 | Taylor, Nudds, Thomas 2003. Flying and swimming animals cruise at a Strouhal number tuned for high power efficiency. Nature 425: 707-711 | https://doi.org/10.1038/nature02000 | verified |
| L7 | Bainbridge 1958. The speed of swimming of fish as related to size and to the frequency and amplitude of the tail beat. J. Exp. Biol. 35: 109-133 | https://www.fishbase.se/references/FBRefSummary.php?id=3499 | verified citation; page range differs between indexes; the formula below is as quoted secondhand |
| L8 | Donley, Dickson 2000. Swimming kinematics of juvenile kawakawa tuna and chub mackerel. J. Exp. Biol. 203: 3103-3116 | https://www.scilit.net/publications/081f29b89f67d177531e9b4771a853a8 | verified citation; numbers not read |
| L9 | Bale, Neveln, Bhalla, MacIver, Patankar 2015. Convergent evolution of mechanically optimal locomotion in aquatic invertebrates and vertebrates. PLoS Biol. 13(4): e1002123 | https://doi.org/10.1371/journal.pbio.1002123 | verified, open access |
| L10 | Ruiz-Torres, Curet, Lauder, MacIver 2013. Kinematics of the ribbon fin in hovering and swimming of the electric ghost knifefish. J. Exp. Biol. 216: 823-834 | https://robotics.northwestern.edu/documents/publications/Ruiz13a_kinematics_ribbon_fin.pdf | verified |
| L11 | Zhou, Mittal 2018. Swimming performance and unique wake topology of the sea hare (Aplysia). Phys. Rev. Fluids 3: 033102 | https://link.aps.org/accepted/10.1103/PhysRevFluids.3.033102 | page found; title from memory |
| L12 | Zhou, Mittal 2017. Spanish dancer (Hexabranchus) hydrodynamics. Bioinspir. Biomim. | https://doi.org/10.1088/1748-3190/aa9392 | DOI from a search snippet, unverified |
| L13 | Kier, Smith, Miyan 1989. Electromyography of the fin musculature of the cuttlefish Sepia officinalis. J. Exp. Biol. 143 | (search snippet only) | unverified; EMG, no wave numbers |
| L14 | Herrera-Amaya, Byron 2023. Omnidirectional propulsion in a metachronal swimmer (ctenophore) | https://pmc.ncbi.nlm.nih.gov/articles/PMC10697607/ | cited in MOTION-MATH.md |
| L15 | Welch, Vigneron, Lousse, Parker 2006. Optical properties of the iridescent organ of the comb-jellyfish Beroe cucumis. Phys. Rev. E 73: 041916 | https://doi.org/10.1103/PhysRevE.73.041916 | verified |
| L16 | Lasseter 1987. Principles of traditional animation applied to 3D computer animation. SIGGRAPH 87, Computer Graphics 21(4): 35-44 | https://courses.cs.washington.edu/courses/cse557/08wi/projects/animator/linkedItems/lasseter.pdf | verified; DOI disputed between indexes (10.1145/37401.37407 or 37402.37407) |
| L17 | Muller, Heidelberger, Hennix, Ratcliff 2007. Position based dynamics. J. Vis. Commun. Image Represent. 18(2): 109-118 | https://doi.org/10.1016/j.jvcir.2007.01.005 | DOI from two indexes, not opened at doi.org |
| L18 | Jakobsen 2001. Advanced character physics (Verlet, constraint relaxation). GDC 2001 | (widely mirrored; no stable publisher URL) | from memory |
| L19 | Childress, Dudley 2004. Transition from ciliary to flapping mode in a swimming mollusc (Clione). J. Fluid Mech. 498 | (not searched) | from memory, unverified |

## 1. Body waves: anguilliform, carangiform, thunniform

Mechanism (L1, L2): a wave of bending runs head to tail faster than the animal moves. Each
slice of body accelerates a slice of water sideways (added mass); the momentum is shed at the
tail, so mean thrust depends on the tail's motion. Thrust needs the wave speed `V` to exceed the
swimming speed `U`; slip `U / V` is 0.6 to 0.8 in steady swimmers.

- Anguilliform (eels, lampreys, nemerteans, sea snakes): whole body flexes, more than one wave on
  the body, amplitude grows smoothly from head to tail. Speed up by raising frequency at nearly
  constant amplitude (L3).
- Subcarangiform and carangiform (trout, saithe, mackerel): about one wave or less on the body,
  amplitude small over the front half and rising sharply in the last third; a minimum near 0.2 L
  where the head's recoil and the body wave cancel (L4, L5).
- Thunniform (tuna, lamnid sharks): nearly rigid body, bending concentrated at the narrow
  caudal peduncle, a stiff high-aspect lunate tail; smaller lateral displacement along most of
  the body than mackerel at the same speed (L8).

### Math

```
h(u, t) = L A(u) sin(2 pi (u / lam - f t))         u in 0..1 head to tail, lam in body lengths
V = f lam L          U = slip V,  slip 0.6 to 0.8
St = f (2 A(1) L) / U                               Strouhal number, 0.2 to 0.4 at cruise (L6)
mean thrust (L1) = 0.5 m(L) [ (dh/dt)^2 - U^2 (dh/dx)^2 ]  evaluated at the tail, time-averaged
```

Since `U = slip f lam L`, Strouhal reduces to `St = 2 A(1) / (slip lam)`, independent of
frequency. That gives a direct rule for tail amplitude:

```
A(1) = St slip lam / 2        e.g. St 0.3, slip 0.7, lam 0.8  ->  A(1) = 0.084 L
```

Bainbridge's rule (L7, as quoted in later work, valid above about 5 Hz): `U = (L / 4)(3 f - 4)`,
and distance per beat 0.6 to 0.8 L for carangiform fish.

### Amplitude envelopes A(u), in body lengths (half peak to peak)

| Mode | A(u) | Head | Tail | Source |
|---|---|---|---|---|
| Carangiform (saithe/mackerel fit) | 0.02 - 0.0825 u + 0.1625 u^2 | 0.02 | 0.10, minimum 0.0095 at u = 0.25 | L4 via L5 and arXiv 1912.09646 |
| Anguilliform, quadratic (used in CFD) | 0.0367 + 0.0323 u + 0.0310 u^2 | 0.037 | 0.10 | MOTION-MATH.md; attribution to eel data not re-checked |
| Anguilliform, eel exponential | 0.069 exp(2.76 (u - 1)) | 0.004 | 0.069 | L3 (Tytell and Lauder 2004) |
| Thunniform | 0.003 + 0.09 max(0, (u - 0.55) / 0.45)^2 | about 0 | 0.09 | estimate from L2, L8 descriptions |

The two anguilliform forms disagree at the head (0.37 vs 0.06 of the tail). The eel data (L3)
favour a quiet head; the quadratic is a CFD convenience. Use the exponential.

### Wave numbers

| Quantity | Anguilliform | Carangiform | Thunniform |
|---|---|---|---|
| Wavelength lam (L) | 0.6 to 0.7 (eel 0.60) | 0.9 to 1.2 | 1.2 to 1.5 (estimate) |
| Waves on the body | 1.4 to 1.7 | 0.8 to 1.1 | 0.7 to 0.8 |
| Tail amplitude A(1) | 0.07 to 0.1 L | 0.08 to 0.1 L | 0.08 to 0.1 L |
| Slip U / V | 0.7 to 0.75 | 0.7 to 0.8 | 0.8 to 0.9 (estimate) |
| Stride (L per beat) | about 0.45 | 0.6 to 0.8 | 0.7 to 0.9 (estimate) |
| Strouhal | 0.3 | 0.25 to 0.35 | 0.25 to 0.35 |
| Head yaw recoil | small (several waves cancel) | visible, about 0.02 L | small (mass and depth at head) |
| Tail-beat frequency (eel, 21 cm, 1.4 L/s) | 3.1 Hz | (scales with speed) | (higher than mackerel at equal speed, L8) |

Frequency against speed: at fixed amplitude, `f = U / (slip lam L)`; a fish doubles its speed
mostly by doubling its frequency (L3, L7). Small animals beat faster: an eel of 21 cm at 3 Hz, a
larval fish of a few mm at 10 to 30 Hz.

## 2. Ribbon fins and margins: gymnotiform, amiiform, rajiform, cuttlefish, flatworms

Mechanism (L2, L9, L10): a long fin (anal fin of knifefish, gymnotiform; dorsal fin of bowfin,
amiiform; both, balistiform; the whole pectoral disc of rays, rajiform; the mantle fins of
cuttlefish and squid) carries a travelling wave while the body stays almost straight. Bale et
al. (L9) found 22 species in eight independent lineages, from flatworms to knifefish and
cuttlefish, converge on a specific wavelength

```
lam / mean(A) = 19.5 +/- 3.0          ("optimal specific wavelength", about 20)
```

and that speed peaks with about two waves along the fin. Knifefish hover by running two waves
toward each other from the fin's ends and meeting at a nodal point, which slides tailward as
the fish starts to swim; above about 1 body length per second they hold frequency near 10 Hz
and steer speed with amplitude (L10).

Fin wave, `x` along the fin's root, `v` across from root (0) to free edge (1):

```
theta(x, v, t) = theta_max E(x) w(v) sin(k x - omega t + phi)       fin ray angle about the root line
lam = 2 pi / k = 20 mean_edge_amplitude
E(x): tapers to 0 over the first and last 10 to 15 percent of the fin
w(v) = v (rigid rays) or v^1.5 (soft membrane, our frill's e = v^1.5)
hover: two waves, sin(k x - omega t) and sin(-k x - omega t + psi), blended by x around a node x_n
```

Flatworms (polyclads such as Pseudobiceros, Pseudoceros) swim by the same wave on both body
margins, usually in phase, like a small ray (L9 includes a polyclad). The Spanish dancer
(Hexabranchus) combines broad mantle waves with dorsoventral bending of the whole body; CFD
says body bending adds stability and the combined gait is efficient (L12). Aplysia flaps
parapodia with a travelling wave of about half a body length (L11, MOTION-MATH.md section 5).

| Quantity | Value | Source |
|---|---|---|
| lam / mean edge amplitude | 19.5 +/- 3 | L9 |
| Waves along the fin at best speed | about 2 | L9 |
| Knifefish fin frequency | rises with speed at low speed, about 10 Hz above 1 L/s | L10 |
| Fin ray peak angle (robot, fish range) | 20 to 30 degrees | L9 (robot), MOTION-MATH.md |
| Cuttlefish fin frequency | 1 to 4 Hz slow swimming (estimate; L13 has EMG only) | estimate |
| Flatworm margin | 1 to 2 waves, 1 to 3 Hz | estimate (MOTION-MATH.md) |
| Sea angel (Clione) wings | figure-of-eight, about 1 to 3 Hz | L19; sources opened in [soft-bodies.md](soft-bodies.md) |

Pedal waves of crawling slugs (bands travelling along the sole) are in MOTION-MATH.md section
5; we have no crawler on stage since the nudibranch plan was dropped (DECISIONS.md, 2026-12-11).

## 3. Ctenophore comb rows and their light

Numbers (L14, MOTION-MATH.md section 2): 8 rows of 7 to 10 plates (Bolinopsis), plate beat 2 to
20 Hz typical (0 to 34 Hz recorded), neighbour lag about 0.13 cycle (so about one wave per row),
power stroke 35 percent and recovery 65 percent of the cycle, stroke arc about 112 degrees,
antiplectic (the wave runs opposite to the power stroke).

The colour (L15): each plate is tens of thousands of tightly packed cilia; the regular packing
makes a weakly contrasting periodic refractive structure, so the plate diffracts and reflects
a narrow band whose colour shifts with the angle between light, plate and eye. As the plate
sweeps through its arc, the band runs through the spectrum; the metachronal wave carries those
bands along the row. Comb rows are not bioluminescent; the structure is transparent at the
animal's own luminescence wavelength (L15).

Render model (our own, cheap):

```
g      = dot(H, plate_normal)                         H: half vector light-eye
hue    = fract(d_eff * sqrt(1 - g^2) + 0.15 beatAngle) d_eff about 1.5 to 3 (tuning)
irid   = 0.5 + 0.5 cos(2 pi (hue + vec3(0, 0.33, 0.67)))
weight = pow(max(g, 0), 8) * ss(0.2, 0.6, powerStrokeShare)   strongest on the sweeping plates
color += irid * weight * k                                    additive, k small, never on the body
```

The ctenophore family was retired on 2026-12-11 along with comb motion code 5 (DECISIONS.md;
sway.ts:62). The beat shape survives as `beatShape` (sway.ts:143-146) and drives crinoid arms
(power 0.35, plans.ts:1059), the radiolarian's spines (2.2 Hz, power 0.5, plans.ts:1679) and the
siphonophore (0.5 Hz, power 0.4, plans.ts:1794). Keep this section for M10 (cilia coats) or a
return of the comb jelly.

## 4. Secondary motion for real time

Principles (L16): follow-through and overlapping action (appendages keep moving after the body
stops and settle with a lag), drag (a limb starts after the part it hangs from), squash and
stretch kept at constant volume. For soft membranes and strings the cheap, proven real-time
tools are:

- Closed-form steady response of a damped oscillator to each sine of a periodic drive (gain and
  phase lag per frequency). We already do this per element (`rod`, sway.ts:123-127).
- Time-delayed sampling ("follow the leader"): a point at distance `s` along a string takes the
  root's motion from `s / c` seconds ago. Closed form when the root motion is closed form;
  exactly what a string in a stream looks like for small amplitude.
- A few CPU springs (critically or under-damped, fixed 1/60 s step) for transients that no
  closed form knows about: turns, bursts, touches (MOTION-PLAN.md M3).
- Verlet chains with distance constraints (L18) or position-based dynamics (L17) when real
  collision or large deformation is needed: per-vertex state, GPU compute or CPU work per
  strand. Not available on our WebGL2 fallback (no compute), so only for a handful of strands
  on the CPU.
- Membranes between rays: displacement along the sheet's normal only (our frills already move
  only across their plane, frill.ts:5-8), so a wave can never tear or pass the sheet through
  itself. Drag on a membrane grows with the square of the relative speed; a free edge in a
  stream flutters at a frequency set by flow speed over chord (Strouhal-like, estimate 0.2 to
  0.3 U / chord).

## 5. How it maps to our code

Swimmer body stroke (line numbers on 2026-12-11):

1. Wave form. `strokeAngle(u) = u * waves * 2 pi - phase` (sway.ts:155): a travelling wave
   head (u = 0) to tail, the right direction. Displacement is lateral only, along `SIDE`,
   plus a 0.3 vertical component a quarter cycle off (sway.ts:175): the body traces an ellipse
   at each section, a Spanish dancer touch rather than a fish. Lateral-only displacement
   stretches the body by about `0.5 (2 pi A / lam)^2`: under 1 percent at today's amplitude,
   about 2 to 4 percent at fish amplitude.
2. Wavelength. `move.waves` in 0.6 to 1.8 (genome.ts:406): lam 0.56 to 1.67 L, covering
   anguilliform to thunniform. Good range.
3. Envelope. `strokeEnvelope(u) = 0.22 + 0.78 u^2` (sway.ts:158) for every wave count. It
   is a carangiform shape without the minimum at 0.25 L (head 0.22 of the tail vs 0.2). Paired
   with 1.8 waves it makes an eel with a fish's envelope; with 0.6 waves a tuna that bends from
   the neck. The envelope should follow the wave count.
4. Amplitude. `strokeReach = reach * vigor * size * 0.05` with `size = 0.85 L` (behaviour.ts:99,
   :116): tail amplitude 0.015 to 0.043 L at cruise, 0.019 to 0.054 L in a burst. Fish: 0.07 to
   0.10 L. Ours is 2 to 6 times smaller: a calm choice, but it is what makes the motion read as
   a wag.
5. Frequency. `strokePhase += dt * rate * 2 pi * 0.7` (behaviour.ts:112): 0.21 to 0.49 Hz at
   cruise, 0.4 to 0.93 Hz in a burst. Slow for any real swimmer under 30 cm, again a calm
   choice; acceptable if amplitude and speed agree with it.
6. Speed is not tied to the wave. `cruise = size * 0.14 * (0.6 + 0.6 vigor)` (behaviour.ts:131),
   0.096 to 0.143 L/s, independent of frequency and wavelength; thrust scales with `rate /
   move.rate` (behaviour.ts:127), so two genomes with rates 0.3 and 0.7 cruise at the same speed.
   Slip `U / (f lam L)` comes out 0.3 to 0.5 (literature 0.6 to 0.8), stride 0.2 to 0.68 L per
   beat, Strouhal 0.07 to 0.29 (median about 0.17; literature 0.2 to 0.4). The motes then show
   only a quarter of the travel (`waterDrift * 0.25`, main.ts:238), so the visible slip is near
   0.1: the body waves strongly while the water barely passes, a treadmill look. The 0.25 may be
   deliberate (motes are near the lens); if so, the body wave should slow to match, not the
   other way round.
7. No head recoil (MOTION-PLAN.md M5, not built): the head moves with the envelope only.
8. The coat's `whip` (sway.ts:273) is the stroke's derivative without a damped lag; M3 plans the
   fix.

Veils and frills:

9. Swimmer veils (plans.ts:142-188) are frills whose root points carry their own `u`, so the
   sheet strokes with the spine through `bodyPoint` (material.ts:301). Their pleats are static
   in space: the pleat phase only breathes by `0.25 sin(0.6 time + 0.37 phase)` (material.ts:297).
   Nothing travels along a veil. In every ribbon-finned animal the fin's wave is the gait.
10. The pleats already have the right proportions for a ribbon fin. Pleat wavelength is the
    mean width times 2.2 to 3.8 (plans.ts:183), edge amplitude is `swing` 0.1 to 0.2 of the
    width (plans.ts:184, frill.ts:79 with `e = v^1.5` reaching 1 at the edge), so lam / edge
    amplitude is 11 to 38, median about 20: Bale's optimal ratio by coincidence. Turning the
    pleats into a travelling wave needs no geometry change. Closed frills are already scaled to a
    whole number of pleats (frill.ts:63-66), so a travelling phase stays seamless round a collar.
    The normal formula uses `cos(phase)` of the same phase (material.ts:300), so it stays right.
11. Minimum pleat count is 3 (plans.ts:183); Bale's best is about 2 waves along the fin. Minor.
12. Pleat depth `deep` wanders randomly along the strip (frill.ts:60), with no envelope rising
    toward the trailing end. Real fins taper at both ends (E(x) above): the open-strip `fade`
    over the first and last 8 percent (frill.ts:74) does that already.
13. Veils do not trail under drag or turns: `sway.flow` does not reach the frill material. On a
    burst a real veil streams back and its edge flutters.

Drifters:

14. Sea angel wings (`ORGAN_MOTION.wing`, sway.ts:309) are a figure of eight (up and down, fore
    and aft at twice the rate), 0.9 to 1.7 Hz (plans.ts:1873). In line with Clione's flapping
    as recalled (L19, unverified).
15. `beatShape` (sway.ts:143-146) is a cosine power stroke and cosine recovery with power share
    as a uniform: matches L14's asymmetry. The recovery has no bend travelling up the organ
    (MOTION-MATH.md section 2 `curl` term), so a beating organ returns stiff.

## 6. Cost on integrated GPUs and phones

Budget rule (MOTION-PLAN.md section 3): coat about 0.56 M vertices, three passes; 60 ops per
coat vertex cost about 0.1 ms laptop iGPU, 0.3 to 0.5 ms mid phone. Frills are tiny: 150 rows
by 13 vertices per veil (plans.ts:166, frill.ts:41), at most 4 veils, about 8 k vertices.

| Change | Where | Ops per vertex | Vertices | Cost |
|---|---|---|---|---|
| Travelling pleats | frill positionNode | 2 (one mul-add on the phase) | about 8 k | nil |
| Fin envelope and drag streaming on veils | frill positionNode | about 8 | about 8 k | nil |
| Envelope by wave count | `strokeEnvelope` | about 8 (one exp, a smoothstep, a mix) | body plus every coat root and whip (two calls per coat vertex) | about 0.03 ms laptop, 0.08 ms phone |
| Inextensible correction (small-angle serpenoid shift along the axis) | `bodyPoint` | about 10 | body plus coat roots | about 0.02 ms laptop |
| Speed from the wave, recoil | behaviour.ts | 0 | CPU O(1) | nil |
| Comb iridescence | fragment shader of plate organs | about 15 per fragment | plates only | small, but fragments of large plates at macro zoom add up: cap with the tier |

Cheap: CPU-side gait numbers, anything on frills, anything on motes. Dear: any new sine or exp
in `elementPoint`, and anything in `bodyPoint` (it runs for every coat root too).

## 7. Apply next (ranked proposals for the motion session)

### A1. Make the veils swim: a travelling wave along every frill (biggest visual gain, free)

In `frillMaterial` (material.ts:297), replace the breathing phase by a travelling one driven by
the integrated stroke phase, so the fin keeps pace with moods without pops:

```
phase = fold.y - sway.stroke.x * m_fin + 0.15 sin(0.6 time + 0.37 fold.y)
m_fin = 2 to 3 for swimmer veils (fin wave at 2 to 3 times the body stroke: 0.4 to 1.5 Hz at cruise)
m_fin = 1 for trumpet skirts (plans.ts:732), or a slow separate clock
```

`fold.y` increases from the head end of each veil (set.from < set.to, plans.ts:162), so
subtracting a growing phase sends the wave tailward, as in a forward-swimming ribbon fin.
Optionally run the two flank veils with a slowly drifting phase offset (MOTION-MATH.md section
5, "impossible but smooth"). Look: ripples run down each veil, light slides along the pleats,
the sheets read as the animal's own propulsors instead of frozen ruffles. Cost: nil (8 k
vertices). Bench anyway, both backends.

### A2. Tie travel to the body wave (CPU only)

Set the cruise speed from the wave: `U = slip * f_stroke * L / move.waves` with slip 0.7 and
`f_stroke = rate * 0.7` (behaviour.ts:112, :131), keep the quadratic drag model for the
transients. Then pick the tail amplitude from Strouhal rather than a free 0.05:
`A(1) = St * slip * lam / 2` with St 0.25 (calm) to 0.35 (burst), giving 0.05 to 0.1 L. If the
owner prefers the calm small amplitude, keep it and accept St about 0.15; but make the motes show
the full travel or slow the stroke so that slip lands at 0.6 to 0.8 (today the visible slip is
about 0.1 because of main.ts:238). Look: the water passes at the speed the body wave implies;
the animal swims instead of wagging on a treadmill. Cost: none.

### A3. Envelope from the wave count (one function)

Replace `strokeEnvelope` (sway.ts:158) by a blend driven by a uniform `w = ss(0.9, 1.5, waves)`:

```
caran(u) = (0.02 - 0.0825 u + 0.1625 u^2) / 0.1          head 0.2, minimum 0.095 at u 0.25, tail 1
angu(u)  = exp(2.76 (u - 1))                              eel, head 0.06, tail 1
thunn(u) = 0.03 + 0.97 max(0, (u - 0.55) / 0.45)^2        for waves below about 0.8
env(u)   = mix(mix(thunn, caran, ss(0.6, 0.9, waves)), angu, w)
```

Look: long-waved creatures bend at the peduncle with a stiff fore-body; many-waved ones flex
along their whole length with a quiet head. Cost: about 8 ops in two calls per coat vertex.

### A4. Veils stream and flutter under drag and turns

In the frill shader, add to the folded point a displacement along the strip's plane normal
`S` and back along the body: `-sway.flow * k_d * along.y^2` (free edge only), and raise the pleat
amplitude by `1 + 0.5 |flow| / cruise` so the edge flutters harder in a burst. When M3's CPU
spring lands, feed its deflection here too. Look: veils comb back on bursts and startles and
swing out on turns, then settle. Cost: about 8 ops on 8 k vertices: nil.

### A5. Head recoil and inextensible bending (after A2 raises the amplitude)

Recoil as MOTION-PLAN.md M5 (yaw `-0.03 * reach * sin(phase + 0.4)` on the CPU). Inextensible
correction in `bodyPoint`: pull each point back along the axis by
`(a^2 lam / 16 pi) sin(2 g)` with `a` the local peak angle (MOTION-MATH.md section 8, option 1).
Only worth it once the tail amplitude passes about 0.05 L (stretch above 1 percent). Cost:
CPU nil; about 10 ops in `bodyPoint`.

### A6. Bend travelling up beating organs on recovery

Add the recovery curl of the beat (MOTION-MATH.md section 2: a bend front `ss(dn - 0.3, dn, t)`
travelling root to tip during recovery) to `own` for `isBeat` and `isFlick` organs
(sway.ts:304-305). Look: crinoid arms and radiolarian spines return curled and limp, then
stiffen into the power stroke; the asymmetric whip of a real cilium or arm. Cost: about 10 ops
per coat vertex, always paid: about 0.02 ms laptop, 0.06 ms phone.

Order: A1 (minutes, largest gain), A2 and A3 together (they define the swimmer's gait), A4, then
A5 and A6. Verify each with a strip of frames over three strokes at a swimmer seed with veils
(`?veli=prima` gives the no-veil comparison), on both backends, with bench numbers.
