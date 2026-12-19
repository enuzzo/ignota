# Individual fish locomotion

2026-12-19. The six large fish retain their original Pisces crosses, forms and target hues. In `shoal.ts` each chooses a foraging destination, a pace and whether to linger. Choices are keyed by the inherited motion field, journey and bout. Body length (BL) is the nominal length before ornaments and fin extensions.

The [reference aquarium](https://cda-social.github.io/aquarium/my-tank.html) and its [published movement module](https://cda-social.github.io/aquarium/assets/school-d5aLSKss.js) distinguish cruising, coasting, hovering and turning. These behavioural distinctions informed the controls. The steering, wave transport and parameter choices here are original.

## Swimming mechanics

- **Cruising.** [Di Santo et al., Fig. 3 and methods](https://par.nsf.gov/servlets/purl/10337194) studied 44 species. The pooled peak-to-peak fit `A(u)/BL = 0.05 - 0.13u + 0.28u²` explains 59% of variation. In `fishMotion.ts` each side gets half this excursion aft of 61% BL. We deliberately limit the snout to 0.01 BL peak to peak. The anterior 22% translates together on straight swims and blends into the body wave behind the gills. Wavelength interpolates between reported group medians of 1.14 and 0.75 BL.
- **Propulsion.** The [same study](https://doi.org/10.1073/pnas.2113206118) reports a median Strouhal number of 0.29 with an interquartile range of 0.24 to 0.35. Steady swimming targets 0.270 to 0.312 according to vigour. Frequency is `St * speed / 0.20` for smoothed speed in BL/s, limited to 0.58 to 3.5 Hz. Excursion falls during glides, deceleration and turns. [Red-nose tetra experiments](https://www.nature.com/articles/s42003-020-01521-z) motivate variable propulsion duty. The bout durations here are tuned for our fictional species.
- **Station holding.** [Satterfield et al.](https://doi.org/10.1111/1365-2435.14227) observed station holding in 16 of 48 reef fish species. [Di Santo et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC12280926/) observed continuous pectoral activity in hovering fish. Our animals vary in their propensity to pause. On a pause the axial wave subsides while the paired fins keep sculling.
- **Turning.** [Drucker and Lauder](https://pubmed.ncbi.nlm.nih.gov/11171296/) measured asymmetric pectoral timing and forces. [Clark and Tytell](https://pmc.ncbi.nlm.nih.gov/articles/PMC13134547/) observed snout and tail angular velocities peaking at different times and larger inside fin amplitudes during rapid turns. We commit to the more open side of a reversal, decelerate towards 0.29 BL/s and turn at a bounded angular velocity. Four successive filters delay curvature towards the tail. Peak body heading rates differ from measured snout rates.
- **Separation.** Every fish observes the previous frame before any fish moves. Relative velocity predicts a close pass up to 1.48 s ahead. Braking and small vertical and lateral corrections avoid repeated full-body turns. Added residents without velocity data count as stationary for this prediction.

## Numerical checks

For seed 4821 each of six genomes ran at 0.4, 1.0 and 1.6 BL/s for 30 s at 120 Hz. Effort was 0.7. After 2 s settling, 18 s of straight swimming preceded 10 s of sinusoidal steering. Across 64,800 CPU updates the maximum absolute error in summed length of all 32 segments was below 4e-16 BL. Straight runs gave St 0.277 to 0.310. At 1 BL/s beat rates were 1.38 to 1.55 Hz and peak-to-peak excursions were 0.01 BL at the snout and 0.20 BL at the tail.

Nine free-swimming trials used all six fish with no extra residents for 240 s each. Seeds 4821, 77 and 109 ran at 60 Hz, seeds 3150, 91783232, 8026408 and 902 at 30 Hz, and seeds 124875 and 111 at 120 Hz. Trial means were 0.33 to 0.36 BL/s during turns above 1.5 rad/s and 0.72 to 0.76 BL/s on straight runs below 0.3 rad/s excluding holds. Fish spent 4.2% to 7.1% of samples below 0.1 BL/s. Minimum centre separation was 0.388 world units. In the three 60 Hz trials all spine nodes stayed inside the side, front and back panes.

These kinematic checks exclude the smaller reef schools, which use an analytic GPU approximation. They do not establish mesh clearance for every fin or simulate wakes and fluid forces.

## Freshwater spines

The planted tanks use a third method. Every fish, including a distant one, retains a swimming phase and a sequence of turns. A separate [24-segment construction](../src/aquarium/nature/spine.ts) walks a unit tangent along the body. The instanced renderer reads positions and rotations from a pose texture. This preserves length through changes in curvature. The [stream tests](../tools/aquarium-stream.mjs) measure the school independently from the reef trials. See the [freshwater notes](AQUARIUM-NATURE.md) for the distinction between animal observations and simulation parameters.
