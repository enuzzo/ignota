# Cephalopods in the aquarium

2026-12-19

Umbra (#2000001685) travels mantle first. Its six arms trail the eyes. Velata
(#1685 and #100405) presents the rostrum and trails a set of paired leaves.
They share a pulse clock. The tissues follow that clock differently. Both are
fictional animals. A measured squid fin length, mantle diameter, or swimming
speed should only be compared with the corresponding quantity here.

## What researchers measured

| Question | Evidence | Consequence for Ignota |
| --- | --- | --- |
| What fills the quiet intervals? | [Cones et al., 2025, fig. 4](https://doi.org/10.1098/rsos.250321) instrumented five wild *Loligo forbesii* and seven laboratory animals. The field records gave 66.2 ± 9.4% for traveling fin movements, 4.2 ± 1.5% for intense jets and a mean fin rate of 1.12 ± 0.19 Hz. Resting the fins could accompany a downward glide. | Keep the small fin wave active during unhurried swimming. Let a stronger jet quiet the margins. These are telemetry classifications with several-second windows. An animation frame over a threshold cannot reproduce that time budget. |
| How fast should a fin move? | [Payne et al., 2013, equations 2 and 3, fig. 4](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0058694) measured 25 breeding *Sepia apama*, 15 to 22 cm mantle length, in a swim tunnel. Their fitted fin frequency was 0.791 + 0.052 U Hz and their propulsive jet frequency was 0.018 (exp(0.119 U) - 1) Hz for U in cm/s. At 7 cm/s those predict 1.155 Hz and about 0.023 Hz respectively. | A fin can beat many times between propulsive jets. A spawning population in a flume supplies an order of magnitude. There is no fixed centimetre calibration for an Ignota seed. |
| Is the whole fin just one sine wave? | [Bartol et al., 2018, kinematic results](https://fs.wp.odu.edu/ibartol/wp-content/uploads/sites/209/2019/02/JEB176750_POD.pdf) separated motion in 20 tail-first and 23 arms-first sequences of *Lolliguncula brevis*, 3.1 to 6.5 cm dorsal mantle length. The tail-first second mode had a wavelength of 1.22 ± 0.24 fin lengths and frequency 2.60 ± 0.20 Hz. The first mode was closer to a flap. Wave components mattered more at low speeds. [Published correction](https://doi.org/10.1242/jeb.200634). | Mix slow rolling and a smaller traveling ripple. Use the shape ratio from small brief squid and a lower cadence for a larger-looking swimmer. A mode in a statistical decomposition describes one component of the movement. |
| How much does the mantle deform? | [Thompson and Kier, 2001](https://pubmed.ncbi.nlm.nih.gov/11687387/) measured tethered *Sepioteuthis lessoniana* from hatching to nine weeks during escape jets. Average maximal diameter changes ranged from +18% and -40% in the hatchlings to +9% and -30% in the largest animals. [Bartol et al., 2001, table 2](https://fs.wp.odu.edu/ibartol/wp-content/uploads/sites/209/2015/08/swimming-2001.pdf) found refill lasted longer than contraction in pooled arms-first and tail-first swimming trials. | Prime the chamber briefly, contract and let it take longer to refill. Use less excursion in routine swimming. External diameter is distinct from cavity volume. An escape response in a tethered juvenile is an extreme case. |
| How do the arms and fins steer? | [Jastrebsky, Bartol and Krueger, 2016, table 1 and figs. 5 to 8](https://fs.wp.odu.edu/ibartol/wp-content/uploads/sites/209/2015/08/turning-performance.pdf) tracked 36 turns by 14 brief squid and 56 turns by five dwarf cuttlefish. The mean minimum ventral angle between arms and mantle was 138.9° in squid and 156.4° in cuttlefish. Mean yaw speeds were 110.3°/s and 54.8°/s. Squid outboard fins averaged 3.5 versus 2.9 beats/s inboard. Much of each turn stayed synchronized. Short departures often occurred late. | Gather the arms into a narrower bundle and let the outer edge lead briefly under steering. The measured angle is the projected arm bundle relative to the mantle. It cannot be assigned to a single arm joint. |
| How abrupt can turns be? | [Helmer et al., 2016, results and fig. 3](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2016.00660/full) filmed six *Sepia officinalis*. Of 136 short yaw events defined by a 125°/s threshold, the reported duration range was 110 to 720 ms. Peak observed velocity reached 343°/s. [Bartol et al., 2016](https://pubmed.ncbi.nlm.nih.gov/26643088/) measured swimming in both axial directions including slow station holding. | Keep the animal free to slip and to keep its head steady between turns. Reserve large yaw changes for course corrections in the tank. Sustained 343°/s would spin the animal around in little over a second. |

## From evidence to geometry

The visual reference was [Nachat's Aquarium](https://cda-social.github.io/aquarium/squid-adult-tank.html).
The useful cues were changes between hovering and powered swimming, and
a change of arm posture accompanying a jet. All geometry and motion curves
here are generated locally.

- [jet.ts](../src/motion/jet.ts) supplies a pure, reversible clock. Within a
  17-second local pattern it schedules a double stroke and two separate
  impulses. A seeded rate and a slow modulation change wall-clock timing.
  In local seconds the intake lasts 0.19, closure 0.34 to 0.446 and refill
  1.19. The normalized positive derivative of a fifth-order smooth closure
  drives thrust. Speed peaks 0.07 seconds after closure. An eased rational
  decay replaces the earlier flat speed plateau. This is a kinematic
  approximation. No fluid pressure, added mass or actual wake is solved.
- [Umbra](../src/creature/umbra.ts) retains the approved slow roll at about
  0.132 Hz. A secondary traveling wave carries 26% of the nominal margin
  amplitude, spans 1.22 fin lengths per cycle and averages 1.135 Hz on
  #2000001685. An explicit intake replaces an advance sample of the squeeze.
  At full effort the central lateral scale reaches 1.042, then 0.836.
  The keel stays deep enough to clear both margins and the eyes stay fixed.
  This lateral scale also affects the fin span. It is an artistic proxy for
  a mantle diameter.
- Short arms respond to the passing flow with up to 0.36 seconds of local
  lag, the two long arms with up to 0.61. Their base stays welded to the head.
  The free ends spread again during refill. These delays are design choices.
  A signed yaw rate in radians per second biases the two margins and brings
  the inside arms closer. The studio supplies the behavior's turn rate and
  the aquarium supplies its damped steering target. Zero steering keeps the
  free-swimming pose. The six arms stay in their own sectors. A full wrap around the
  mantle would require new collision handling.
- [Velata in the studio](../src/motion/behaviour.ts) samples the jet at the
  shoulder and at delays of 0.24 and 0.57 local seconds. The
  [shared vertex deformation](../src/motion/sway.ts) interpolates those
  samples along the trunk and each supporting rib. The
  [tank](../src/aquarium/residents.ts) uses a lighter deformation on Velata.
  Its course is constrained by the aquarium. Studio water drift and tank
  displacement use different units.

## Checks

The checks below are CPU observations on 2026-12-19. Browser appearance and
GPU frame times are separate checks.

- TypeScript and the scripts for gaze, pupil, Pisces motion and macro optics
  passed. The two Umbra scripts checked six shared rims and 720 animated
  poses including sector clearance, axial ordering and spindle depth.
- Repeating the animated checks with the second pose argument set to -2 and
  +2 rad/s gave 1,440 additional passing poses. Minimum sampled arm-sector
  clearance across all three runs exceeded 0.00044 in model units.
- At millisecond intervals over -17 through 34 seconds, 51,001 samples of
  intake, squeeze, drive and coast remained between zero and one and repeated
  after 17 local seconds. Drive exceeded 0.5 for about 0.634 seconds per
  pattern. This test checks the curves, independent of species scaling.
- Replaying 1,500 updates at 60 Hz for each of #1685, #100405 and #2000001685
  kept the studio translation within 4.8% of specimen size. Velata's eye
  stations were 0.125 and 0.165 for the two seeds, ahead of the contraction
  start at 0.24. Switching to #2020000001 and #77 cleared the veil control.
