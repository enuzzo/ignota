# Micro motion and electron imaging

2026-12-12. The instrument and the subject have different clocks. A conventional
SEM specimen is stationary. In the first study the user turns the stage and the
detector has scan noise. A swimming animation would undermine that photograph.

## References and limits

- [Purcell, Life at low Reynolds number (1977), p. 5](https://gwern.net/doc/science/physics/1977-purcell.pdf#page=3).
  The discussion of reciprocal motion rules out a single symmetric hinge as a
  propulsion mechanism in an unbounded Newtonian fluid in the Stokes limit.
- [Lauga and Powers (2009)](https://arxiv.org/abs/0812.2887), review abstract.
  Resistance matrices and flagellar propulsion are the starting point for a
  live instrument. No empirical swimming speed has been fitted here.
- [Coscinodiscus valve tomography (2022), Fig. 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC9418519/).
  The foramen, areola and cribrum are distinct layers. The local target is an
  imagined intact valve with worn apertures, processes and debris. A shadowed
  screen under the actual openings represents the finer perforations. False
  colour, nominal beam voltage and instrument response are artistic choices.

## Live observation, proposed

For a 10 micrometre subject at 100 micrometres per second in water, taking
density 1000 kg/m3 and dynamic viscosity 0.001 Pa s as illustrative inputs,
Re = rho U L / mu = 0.001. Integrate pose from the instantaneous swimming
velocity. Do not coast when the motor stops. For a helix use the centreline
(x, r cos(kx - wt), r sin(kx - wt)) with a short root taper. Oppose the
body roll to the flagellum. For cilia sample one asymmetric closed beat,
extended during the power stroke and folded during recovery, at phase
wt - k s along the surface. Never drive both halves by reversing one pose.

A run ends with probability 1 - exp(-dt / meanRun). A tumble changes heading
before the next run. Brownian displacement per axis has standard deviation
sqrt(2 D dt). Key each sample by seed, fixed time index and coordinate, and
interpolate fixed steps to avoid a refresh-rate dependent walk. Both are CPU
pose changes. Cilia need only a phase offset per instance. Neither is active
on the dry valve. A crawling cell would need a contact-constrained changing
outline, and an eight-legged walker needs planted contacts, not a swimming rig.

## Apply next

1. Review the SEM valve before expanding the plan table.
2. Capture an actual live sequence and calibrate body lengths per second and
   beat phase against it before implementing a wet preparation.
3. Check silhouettes from three angles and bench each geometry on both backends.
