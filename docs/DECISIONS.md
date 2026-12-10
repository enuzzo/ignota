# Decisions

One dated line per technical choice, with its reason. Newest last.

- 2026-12-10: three.js r187 WebGPURenderer + TSL, not the classic WebGLRenderer. Checked on the
  r187 sources that the WebGL2 fallback holds MRT, half-float targets, depth sampling in post
  passes and instancing; one code path for both backends.
- 2026-12-10: no MSAA on off-screen targets (unsupported with shared depth on the fallback);
  FXAA on the tone-mapped image instead.
- 2026-12-10: autofocus on the GPU (1x1 ping-pong target read by the DOF), no readback: depth
  readback is not reliable on the fallback and a sync read stalls the pipeline.
- 2026-12-10: custom depth of field, not three's `dof()` node: it has no aperture shape and
  no highlight weighting.
- 2026-12-10: coat sway in the vertex shader only (no CPU spring per element), to keep phones
  at 60 fps. The reference spends 1 to 6.5 ms per frame on CPU coat physics.
- 2026-12-10: gene values are `hash(seed, gene, field)`, never a sequential stream, so new
  fields never change existing creatures.
- 2026-12-10: pacing by missed display slots (lesson from the reference: GPU times mislead),
  lowering resolution, then quality tier. Frame cadence is never raised.
- 2026-12-10: world unit = 10 mm. A creature is about 40 mm across, a plausible macro subject,
  so real lens formulas give real macro blur.
- 2026-12-10: tap moves the AF point on the frame (as on a camera) instead of locking a world
  point: it needs no readback and stays valid while the animal swims.
- 2026-12-10: playwright-core as a dev dependency for `npm run bench` (headless Chrome with a
  real GPU, clean profile handling).
- 2026-12-10: GitHub Pages workflow active from day one at the owner's request (the first
  brief asked to prepare it without enabling it; the owner then asked for a live address).
- 2026-12-10: next genome design follows docs/BIOLOGY-NOTES.md (diploid chromosomes, meiosis, Hox axis, Turing patterns): the owner asked for mechanisms that are biologically real, not only good-looking.
- 2026-12-10: depth of field moved to full resolution with no sharp/blur mix: the half-resolution blur mixed over the sharp picture showed slightly blurred edges twice (owner: "astigmatism"). Costs about 1 ms more on WebGL2, still far inside the budget.
- 2026-12-10: autofocus follows the mean of a wider patch, with a dead band and a softer spring: following the nearest tip made the focus pump as tips waved through the point.
- 2026-12-10: widest bokeh disc capped at 3% of the frame height (owner: macro bokeh, "not exaggerated"). Default stop stays f/8 (owner's choice).
- 2026-12-10: owner's order for phase 2: real genetics first (diploid, meiosis, Hox), names as a Latin binomial over the seed ("Ignota lucens, sp. 4821"); body plans to cover ground-rooted plants, jellyfish and anemones as well as swimmers.
- 2026-12-10: realism pass after studying the reference's close-ups (it has no micro detail: it holds up through full shapes, matte flesh, soft light and occlusion). Matte flesh (roughness about 0.6, thin soft clearcoat), a studio environment built to match the lights instead of RoomEnvironment, neutral tone mapping, a shadowed rim, slow colour and roughness drift, darker roots.
- 2026-12-10: coat elements got correct normals (profile slope scaled by each instance's radius over length), a swell and bow of their own, 14 sides, and arms 1.7x fuller: thin sticks read as turned objects. This changes how existing seeds look (their genes are untouched).
- 2026-12-10: film finish: slight lateral colour fringing, a soft S-curve, saturation thinning in the shadows, cool darks.
- 2026-12-10: flesh lighting model replaces Lambert with a closed-form pre-integrated wrap per colour channel, driven by each fragment's real radius (element radius, body radius), plus back light crossing thin parts by exp(-2r / path). Chosen over a lookup table: no texture, same look, works on both backends.
- 2026-12-10: close up, the picture behaves like a focus stack: closer than the framing distance the circle of confusion shrinks as zoom^1.6, and the autofocus dead band is a fifth of the real depth of field. Owner: close up we went soft instead of microscope-sharp (a single macro frame at 2:1 keeps under a millimetre sharp, a fixed 1.2 mm dead band left it out of focus).
- 2026-12-10: ambient occlusion baked at birth from element capsules (root, middle, tip of each element; every body vertex), spread over frames at 4 ms a frame so birth never stutters: 50 to 200 ms of work in total on Apple Silicon. Applied to ambient light and, lightly, to colour.
- 2026-12-10: key shadow uses our own percentage-closer soft shadow filter: the blocker search asks comparison questions at four depth offsets instead of reading raw depth (the map is bound for comparison on both backends). About 0.2 ms.
- 2026-12-10: palettes dressed like a photo set, not a colour wheel: pale quiet flesh, a second colour for the pattern, a small saturated accent (tips at most a third of an element), a warm deep colour inside; hues warped towards real pigments (cream to orange and rose wide, olive and mint narrow, violet and blue thin); neutral studio backdrops, pale grey or charcoal. Tinted backdrops and saturated flesh read as generated. Existing seeds change colour, their genes do not.
- 2026-12-10: particles modelled as marine snow (owner: backdrop and particles must be photographic, not generative): steep power-law sizes in world units, loose layers, forward-scattering brightness, half the count. Backdrop gets slow out-of-focus patches and light from above.
- 2026-12-10: SMAA replaces FXAA: it follows thin edges instead of smearing them. Under 0.1 ms more on WebGL2.
- 2026-12-10: interface is a viewfinder (owner chose 'Mirino' with the paper frame of 'Tavola' only for stills and settings): corner marks, readout, name in Instrument Serif, four actions on the right, one lens line; a tap on it raises a paper mount with focal, aperture and habitat; stills are saved as a printed plate (paper, plate number, italic caption in Newsreader, shooting data). Fonts from Google Fonts, system serif and monospace as fallback.
- 2026-12-10: realism plan items 1, 2, 4, 5 (docs/REALISM-PLAN.md, from measuring the reference): key carries the picture (5.2, exposure 1, no fill in the pale studio, floor bounce only in the dark one, thin white rim); scatter path and through-colour from each creature's own flesh, energy-normalised wrap; film curve with toe and shoulder (white lands near 0.9), split toning; cream flesh for most creatures, cool grey studio whatever the animal. Existing seeds change look, not genes. Spot key with falloff (item 3) left for later: the soft shadow filter works in directional depth.
- 2026-12-10: motes rebuilt after the owner found them cheap (all alike, hexagonal): technique studied from the reference, written our own way: 1100 specks, steep size law with one flake in twenty, round soft discs with a denser heart (never the diaphragm polygon), sharp ones oblong and turning with glints, light share softened so far ones still read, none inside the animal or between it and the lens, additive on dark backdrops and a shade of the backdrop on pale ones. Backdrop: a smooth paper lit from above, no moving noise. UI: sp. nov. as a solid mono button, name no longer clipped.
- 2026-12-10: owner: too many particles, backdrop too grey, wants deep ocean blue: dark water is now deep blue (OKLCH hue 238 to 252) and pale water a cool blue-grey; motes halved. Motion plan M1 and M2 (docs/MOTION-PLAN.md): a coherent current of four long travelling waves drawn per creature from its seed, two own voices per element with rates by length, each sine passed through a damped rod response (gain and lag), the bend climbing root to tip, soft limit on the lean, whip at a third.
- 2026-12-10: framing: lens.fill 0.86 to 1.2 (the reference fills about 1.3 to 1.6 times more of the frame, docs/reference-notes/app.md); backdrop top darker in both waters. Proper fix (frame the projected box of body and coat) comes with the creature rebuild.
- 2026-12-10: construction draws are keyed by stable identity, never by a shared stream: scatter candidate i draws from unitAt(creature key, i, slot), each accepted element's jitter, size class, kind choice and rank from unitAt(key, candidate id, field). Dart throwing still depends on candidate order, so the candidate sequence and the fitting rules are part of the format: changing the builder changes coats (as earlier render passes changed looks), never genes. "Same seed, same creature" holds at the genome level and for a given builder version.
- 2026-12-10: new gene `organs` (drawn from its own name, appended; no existing field moved): 2 to 4 element kinds per creature, read as units against frozen pools and zone layouts in creature/coat.ts, so the gene never indexes a list that may grow. The first slot keeps the cover gene's family (tentacle to finger, club to knob, cilia to bristle, frond to frond); the second leans to hollow mouths (straw, cup, trumpet). Crosses inherit or blend it like the other genes.
- 2026-12-10: element library of our own (elements.ts): profiles in radii that may fold over a lip and down a bore, per-vertex `form` (painted shade, cavity depth, lip, gradient), normals taken in the squeezed unit space so the shader's radius / length correction stays exact. Straw, cup, ruffled trumpet, finger in three proportions, spine thinning only in its last part, knob in two proportions, bead, drum, paddle, bristle, rod, plus the earlier tentacle, cilia, frond; each with a light mesh for the medium and low tiers.
- 2026-12-10: coat placement is an area-weighted dart throw over the body with spacing per zone, five relaxation rounds and measured gap and nearest per point (width = min(fill x gap, 0.92 x nearest)), replacing the golden-angle lattice whose spiral rows read as machined. Tier thinning keeps working through a stable random rank per element (instances sorted by it).
- 2026-12-10: no physics: crossings are removed at construction (the smaller element leans aside up to 0.56 rad, else is cut shorter, else removed; then anything that moved and still crosses is removed), with a wider berth near the tips for the sway. Rigid kinds carry a stiffness the shader uses to stop bending.
- 2026-12-10: the carpet of grains (sized to the free room left by the coat's lower parts and their sway) is grown after birth in the same time-sliced work as the occlusion, which follows it: the main build stays at 30 to 50 ms on Apple Silicon.
- 2026-12-10: instance data in one interleaved buffer (WebGPU allows eight vertex buffers per draw; separate attributes took ten).
