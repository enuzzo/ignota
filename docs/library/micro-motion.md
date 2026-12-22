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

## 2026-12-12 | The new slides

The SEM treatment passed visual review in T03. All new slides are invented
false-colour reconstructions. The time scale, magnification and stains are
art direction. The moving subjects are not recordings from an electron
microscope. The model does not estimate swimming speed or diffusion.

- The [RCSB illustration of T4](https://pdb101.rcsb.org/sci-art/goodsell-gallery/bacteriophage-t4-infection)
  suggests the relationship between a faceted head, a narrow stem and splayed
  fibres. Our interpretation has a tilted lantern, a spiral collar and soft feet.
- The [RCSB adenovirus model](https://pdb101.rcsb.org/motm/132) shows the
  striking separation between the tiled shell and its long vertex fibres.
  Here each tile becomes a scalloped cup. The twelve pentagons carry buds.
- [Spindle-shaped archaeal viruses](https://pmc.ncbi.nlm.nih.gov/articles/PMC9018610/)
  suggested another silhouette. The coloured bead rows and curling plumes
  on one or both poles belong to the fiction.
- [OpenStax on cell shapes and arrangements](https://openstax.org/books/microbiology/pages/3-3-unique-characteristics-of-prokaryotic-cells)
  informs the three bacterial silhouettes. Give spherical daughters pleated
  openings, let a bent rod trail uneven threads and roll a ridged helix.
- [Bacterial adhesion at the single-cell level](https://pubmed.ncbi.nlm.nih.gov/30008468/)
  distinguishes free cells from attached cells. A porous film with contact
  shade makes support legible. Flecks at different depths give free specimens
  parallax. Assignment of a particular fictional family to a slide is artistic.

## 2026-12-22 | The living microscope

This section replaces the still slides above. Sources marked (summary) were read only as abstracts or
search summaries, not in full: check them before leaning on a number. Every body, colour and rhythm on
screen is still invented; the sources gave us the mechanisms.

### How the picture forms

Bodies write optical path and dye into a field, and a technique turns that field into light
(`src/micro/optics.ts`). Interference contrast reads the slope of the path, so a cell looks like relief
lit from one side ([Evident on DIC](https://evidentscientific.com/en/microscope-resource/knowledge-hub/techniques/dic/dicintro),
[arXiv 2212.11827](https://arxiv.org/abs/2212.11827), summary). Phase contrast shows halos. Dark field shows
edges and small grains on black. Fluorescence and confocal show only what is dyed.

Electron microscopes see fixed or frozen matter, never a living scene. The three virus families therefore
use the look of cryo-tomography: grey density, low dose grain, false colour. Each is a sequence rebuilt from
frozen instants, which is how T7 infection was worked out
([Hu 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3873743/), summary). It is not a film of a virus.

### What moves, and where it comes from

- Contractile vacuoles fill from radial arms, round up and empty:
  [Allen lab films](https://www6.pbrc.hawaii.edu/allen/ch09/video/vid-1),
  [JEB 201:2647](https://cob.silverchair.com/jeb/article/201/18/2647/7766/) (summary).
- The long neck of Lacrymaria folds and unfolds: [Flaum and Prakash 2024](https://doi.org/10.1126/science.adk5511) (summary).
- Bacteria run and tumble, and the bundle of flagella comes apart in a tumble:
  [Turner, Ryu and Berg 2000](https://pmc.ncbi.nlm.nih.gov/articles/PMC101988/) (summary).
- The sheath of a T4-like tail shortens and drives the tube through the wall:
  [Hu 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4568249/) (summary).
- Diatoms glide, stop and reverse along the raphe:
  [PMC11420354](https://pmc.ncbi.nlm.nih.gov/articles/PMC11420354/),
  [PMC11962607](https://pmc.ncbi.nlm.nih.gov/articles/PMC11962607/) (summary).
- The stalk of Vorticella coils in milliseconds and unwinds slowly:
  [PMC2877353](https://pmc.ncbi.nlm.nih.gov/articles/PMC2877353/),
  [PMC6189993](https://pmc.ncbi.nlm.nih.gov/articles/PMC6189993/) (summary).
- An amoeba streams forward along its axis and turns back at the tip, like a fountain:
  [Dembo 1989](https://pmc.ncbi.nlm.nih.gov/articles/PMC1330573/),
  [Grebecki 1987](https://link.springer.com/doi/10.1007/BF01272894) (summary).
- The beat travels over Volvox as a wave, and the colony spins as it swims:
  [Brumley 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4528573/),
  [PMC5070036](https://pmc.ncbi.nlm.nih.gov/articles/PMC5070036/) (summary).
- Division: chromosomes congress, wait on the plate and part, then the ring closes:
  [PMC8406420](https://pmc.ncbi.nlm.nih.gov/articles/PMC8406420/),
  [PMC5130098](https://pmc.ncbi.nlm.nih.gov/articles/PMC5130098/),
  [RPE1 atlas](https://pmc.ncbi.nlm.nih.gov/articles/PMC12935310/) (summary). In life this takes the best part
  of an hour. Here it takes 46 to 52 seconds, and 13 in the cleaving egg: a time lapse.

- Rotifers: the jaws grind by fits with rests, the stomach is kneaded, the bladder fills slowly and empties at once,
  flame cells flicker, and the wheels are crowds of cilia that travel. Anatomy from
  [Invertebrate Anatomy OnLine](https://lanwebs.lander.edu/faculty/rsfox/invertebrates/bdelloidea.html) and the
  [Quekett pages](https://www.quekett.org/starting/microscopic-life/bdelloid-rotifers); look from micrographs of
  Philodina, Brachionus and Stephanoceros on Wikimedia Commons. The rates are judged by eye, not measured.

The stentors, trumpets, small green colonies and cleaving eggs follow general natural history
knowledge. No source was opened for them in this round.
