# What makes a school look alive

Research notes, 2026-12-19. The aquarium contains imaginary species. These observations
give us comparisons for their movements. The design suggestions and checks below are
proposals. The cited experiments measured living fish under different conditions, and
none of the papers validates the aquarium simulation. BL means one body length.

## How the tanks school now, 2026-12-22

Every tank, the reef included, runs `nature/stream.ts`. The older `school.ts` solver only appears with
`?species=pelagic`; `shoal.ts` moves the six large reef fish.

The previous solver gave each pod a shared bearing that flipped at the glass, so a pod was a parade: median
polarisation 0.97, above 0.8 for 93% of the time, speeds of neighbours correlated at 0.7. It has been replaced:

- **No shared bearing.** A pod owns only a place where it lives, and a clock for the next move. Each fish decides
  for itself ([manners.ts](../src/aquarium/nature/manners.ts)): roam, hover and look around, peck and back off,
  chase, stray and come back, rest on the bottom. Every draw is keyed by seed, fish and decision number.
- **News travels from fish to fish.** When the shoal leaves for another place, one leader goes first. The others
  follow when a neighbour they are watching has left, after a personal hesitation, or much later on their own. The
  short polarised moments come from this, and stragglers with it.
- **A startle is a wave.** One fish bolts. Those that see it react after 45 ms plus a latency that grows with
  distance, some do not react, and each relay is weaker.
- **Manners by species** live in `gaits.ts`: nine modes, and the same bodies at night are slower, pause longer and
  turn wider.

`node tools/aquarium-motion.mjs` simulates all tanks, at the default population and at 300, and fails outside these ranges:

| Measure | Before (Ryuboku, 44 rummy-nose) | Now | Accepted |
| --- | --- | --- | --- |
| Median polarisation | 0.97 | 0.26 | 0.1 to 0.85 |
| Time above 0.8 | 93% | 20% | under 55% |
| Neighbour spacing, coefficient of variation | 0.10 | 0.41 | over 0.2 |
| Speed correlation with the nearest neighbour | 0.70 | 0.20 | under 0.42 |
| Tail phase locking with the nearest neighbour | 0.76 | 0.33 | under 0.68 |
| Nearest neighbour, body lengths | 1.07 | 0.98 | 0.7 to 3 |

[Swanson et al. 2026](https://doi.org/10.1242/jeb.251441) measured five tetras: mean polarisation from about 0.4 to 0.8
(read from their figure 3), nearest neighbour roughly 1.2 to 1.8 BL, and very different shares of time motionless.
[Miller and Gerlai 2012](https://doi.org/10.1371/journal.pone.0048865) report that zebrafish shoal more and school less
as they get used to a tank, and that larger groups are less polarised. Our tanks sit at the loose, habituated end, with
spacing slightly tighter than the measured fish. The synchrony limits and all behaviour timings are our own choices. Groups under eight fish may average up to 4 BL apart, since one straying animal moves their mean a lot (2.2 to 3.4 over five seeds).

A nine-second stretch of [neon tetras in an aquarium](https://commons.wikimedia.org/wiki/File:Neon_tetra_(Paracheirodon_innesi)_in_an_aquarium.webm)
shows the same picture by eye: most fish hold their spot for seconds, each with its own heading and a slight
head-down tilt, while single fish cross at speed. Hovering tetras now keep such a tilt.

- **Business between two, and the night** (2026-12-24): cleaning, breathing at the surface, parades, borders, about-turns that run
  through a shoal and water that opens round something large are in `nature/rites.ts`; contact is in `nature/bodies.ts`. Sources in
  `docs/library/fish-behaviour.md`, checks in `tools/aquarium-contact.mjs` and `tools/aquarium-habits.mjs`.

## Who lives where, 2026-12-22

The owner asked for more realism in the tank as a whole. Measured over a minute, in seven tanks with five seeds each:

| | Before | Now |
| --- | --- | --- |
| Fish in the emptier end third, 1.5 s after loading | 18% on average, 0% at worst | 26%, 13% at worst |
| The same, averaged over the minute | 19%, 3% at worst | 25%, 14% at worst |
| Time with one end almost bare (under 6% of the fish) | 16%, 79% at worst | 6%, 42% at worst |
| Hatchetfish: spread in height and pitch | 0.03 units, 1.1 degrees | 0.13 units, 4.4 degrees |
| Chromis whose nearest neighbour is a chromis | 71% | 79% |

- **Cause.** Every pod scored the same water on its own, so all chose the same open corner, already at the first frame. Now the largest shoal chooses first, and a place loses value with the share of the fish already there.
- **Core and stragglers.** Places inside a shoal are drawn densest at the middle. About one fish in eight, the least sociable, keeps well outside.
- **Hatchetfish** hang in companies of one to five with gaps between them, each at its own slowly drifting depth, see-sawing a few degrees and looking around. They still rise to the surface to snap.
- **Clownfish** live in companies of two to four at fixed anemones and soft corals of the reef and never move house. The positions repeat those in `coral.ts`: move both together.
- The motion check guards these figures. The company of each species is judged at the stocked number only: at 300 fish, about three times that, the crowd itself mixes them.
- The shares and sizes are chosen by eye, not measured on animals.

## Shape in three dimensions

[Ko et al., Scientific Reports, 2025](https://www.nature.com/articles/s41598-025-06150-2)
tracked giant danios in a circulating channel. In their ten-hour experiment at 2.4 BL/s,
the mean height of a school of six after acclimation was about 1.2 BL from highest to
lowest nose. About a quarter of nearby pairs were within 0.25 BL vertically. Their
vertical separation distribution peaked near half a BL, with the fish ahead usually
lower. A planar diamond appeared in fewer than one frame in a thousand. In separate
trials from 1.6 to 5.6 BL/s, faster flow stretched the school along its direction of
travel. See figures 3 through 6. A fish holding station in a channel swims relative to
the water even when it barely moves on camera.

[Escobedo et al., PLOS Computational Biology, 2026](https://doi.org/10.1371/journal.pcbi.1014544)
reconstructed interactions of pairs of rummy-nose tetras in a bowl. Neighbours often
swam at almost the same depth. Their model separated horizontal acceleration along
and across the heading from vertical damping, depth preference and vertical attraction.
Real fish also coordinated with a virtual partner, with some differences in speed and
responsiveness. See figures 1 and 2 and the model reconstruction. These were pairs,
with different lighting, boundaries and flow conditions from the danio experiment.

**Use in the reef.** Let each species have a preferred height band. Keep modest
separation above and below, with slower changes in pitch than yaw. For a fast group
in open water, allow the leading fish to descend and the trailing group to stretch.
Leave room for small, quiet pairs to level out. A vertical offset works as a weak bias.
Making it a fixed slot would prevent individuals from overtaking and changing roles.
In the scene, Y is vertical. Z is distance towards the viewing pane.

## Which fish responds to which

[Pita et al., PeerJ, 2015](https://doi.org/10.7717/peerj.1113) measured five adult
zebrafish and nine golden shiners. The full horizontal blind sector at the rear was
about 21 and 25 degrees respectively. Total horizontal coverage was about 339 and
335 degrees. These are measurements with the eyes in the resting position. They
describe what could be seen, and give no direct measure of attention.

[Wu et al., Communications Biology, 2024](https://www.nature.com/articles/s42003-024-07322-y)
used two views of a pair of goldfish in a flow tank to reconstruct body pose, gaze
and the image of the other fish on the retina. During following, neighbours tended
to occupy central parts of the retinal view. The very small sample and filtered
leader-follower configurations limit generalization. This illustrates why head
direction alone is only an estimate of gaze.

[Strandburg-Peshkin et al., Current Biology, 2013](https://doi.org/10.1016/j.cub.2013.07.059)
tracked groups of 70 golden shiners during events initiated by trained fish. A model
using apparent angular area on the retina explained the spread of responses best
among their alternatives. Both visual and Voronoi models outperformed fixed-radius
and fixed-neighbour-count models. See figure 1. This experiment concerned transmission
of a cue in a group with informed individuals.

[Jiang et al., PLOS Computational Biology, 2017](https://doi.org/10.1371/journal.pcbi.1005822)
used delayed heading correlations in groups of two and five rummy-nose tetras during
U-turns. Usually only one or two neighbours at a time strongly influenced a fish.
Distance rank alone did poorly at identifying them. The analysis infers influence
from trajectories. It does not measure the fish's visual field or neural delay.

**Use in the reef.** Test all nearby bodies for collision risk. Separately rank
potential turn cues by apparent side area, range, bearing and occlusion. For a cheap
estimate, project a body onto a plane perpendicular to the sightline and divide its
area by squared distance. Cap this estimate at close range. Reduce the score behind
an intervening, nearer fish with a similar bearing and elevation. Retain one or two
salient neighbours briefly to avoid switching focus every frame. This approximates
visual attention without reconstructing a retina. It is reasonable to downweight
turn cues from behind while still sensing fish at the flanks.

## Braking, steering and passing on a turn

[Katz et al., PNAS, 2011](https://doi.org/10.1073/pnas.1107583108) found golden
shiner pairs often held a distance of 1.5 to 2 BL, rarely below 1 or above 4 BL.
The focal fish braked behind a close neighbour and accelerated ahead of one too
close behind. At longer range these responses reversed. Sideways displacement drove
turning. Speed changes travelled both ways, while directional changes tended to
travel from front to rear. The study found no clear evidence for direct copying of
body orientation in this species. See figures 1 and 2 and the correlation analysis.

[Calovi et al., PLOS Computational Biology, 2018](https://doi.org/10.1371/journal.pcbi.1005933)
found evidence for both alignment and attraction in rummy-nose tetras in shallow
circular tanks. Alignment mattered most for neighbours ahead and to the side.
Attraction mattered relatively more at longer range. The interval between kicks
averaged roughly half a second in these trials with one or two fish. A kick changes
speed and heading, then the fish coasts. A kick interval is a different measurement
from a tail-beat period or an interval between successive fish turning.

[Lecheval et al., Proceedings B, 2018](https://doi.org/10.1098/rspb.2018.0251)
observed spontaneous collective reversals in rummy-nose tetras in a ring. The group
slowed before turning, reached minimum speed near the midpoint, then accelerated.
Initiators commonly came from the front. Turns then progressed roughly linearly
towards the rear, with average intervals of 0.28 s between successive fish in groups
of five and 0.19 s in groups of twenty. Faster groups tended to have shorter intervals.
See figures 1 and 3 and supplementary figure S9. These are event-level intervals in a
two-direction arena. Using them as a fixed neural response latency for all cruise
corrections would conflate different processes.

**Use in the reef.** Resolve longitudinal error through speed and lateral error through
yaw. Let the speed of a nearby follower affect the fish in front. Allow a tetra-like
species stronger explicit alignment and intermittent propulsion. Give individuals
independent kick timing. On a reversal, the first fish to turn can be whichever
approaches the margin first. Brake and progressively let the others commit, then
reaccelerate as they align. Avoid applying the same turn phase to every fish.

## Checks on simulated trajectories

1. Record positions and velocities in world space at fixed time intervals. Include
   offscreen individuals. Repeat a seed with the same population at different zoom
   levels to detect motion coupled to the lens or render quality.
2. For each species and speed band, compare nearest-neighbour distance in BL, vertical
   extent and mean heading agreement. For mixed sizes, state whether BL uses the
   focal fish or the pair mean. Plot neighbours in body coordinates to reveal rigid
   slots, intersections and artificial lines invisible in a head-on view.
3. For each collective reversal, define the travel axis before braking. Sort the first
   sustained reversals of the velocity component along that axis. Measure the
   intervals, position of the initiator, group-speed minimum and time to recover.
   Exclude isolated tail flicks and very low-speed heading noise.
4. Review a side view and a view from above for boundary clipping, collisions and
   prolonged parallel motion at identical spacing. Compare distributions across
   repeated runs. The numerical results above are study-specific reference points,
   so a different species or group size can reasonably occupy a different range.
