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
- 2026-12-10: owner: the front must always be sharp, the far side may fall soft. Autofocus samples a 7x7 patch and focuses on the mean of the shallowest depth band that holds a fifth of the hits, so a lone tip pointing at the lens cannot steal the focus. Camera orbits slowly by itself (stops on touch, comes back after 3 s). 'sp. nov.' text replaced by a new-creature icon (owner: unreadable).
- 2026-12-10: no root where the body is thinner than 0.3 of the unit spacing, and elements shrink with the body's local radius (never wider than 1.5 x it), spacing tightening a quarter: on needle tails elements were wider than the body and hung past the tip, attached to nothing (owner: "two dangling bits" at the tail).
- 2026-12-10: tentacles end round at two fifths of their root width, stretch 5 to 9 widths (was a point at 6 to 12): no organ ends in a point by default (FORM-NOTES). Crossing test keeps a berth near the tips that grows with the shorter element's length and suppleness. The dart throw stops once fewer than 10 of 1024 candidates land (deterministic), keeping the main build at 30 to 55 ms.
- 2026-12-10: owner: the blur looked like a doubled image. The fixed gather kernel laid wide blur down as ~40 distinct copies; it now turns by a per-pixel angle (interleaved gradient noise) and a 3x3 pass smooths the grain only where both pixels are blurred, so sharp pixels are untouched.
- 2026-12-10: new gene `plan` (drawn from its own name, appended; no existing field moved): a `form` unit read against frozen thresholds (PLAN_FORMS: swimmer below 0.2, tube anemone, bell, trumpet, urchin, rooted frond in sixteenths up to 1) and nine proportion units each plan reads its own way. A later plan takes its range by splitting an existing slice, so only the seeds in that slice change plan. A cross inherits the form of one parent whole (a blended unit would land on a third plan); the proportions may blend.
- 2026-12-10: the body is a list of parts behind one interface (tube along a polyline with parallel-transport frames, surface of revolution whose profile may fold over a lip and run down an inner wall, metaball cluster ray-marched from a centre, the swimmer's spine tube). Each answers the same flat sample (point, normal, contraction centre, u and around directions with their metric, thickness, place along the creature, freedom) and a signed distance. One area table over all parts drives one scatter; roots inside a neighbouring part are refused, and sown organs are shortened (or dropped below 0.3 of their length) where they would grow into another part or, on a cluster, across a valley of their own. Body mesh: every part's grid merged into one draw, with a `part` attribute (freedom, thickness).
- 2026-12-10: studio rebuilt on the reference's measured rig (study in docs/reference-notes/rendering.md, our own code): key is a warm spot (fff4ea) at the reference's direction and 6 units scaled by the subject, intensity 5.5 x d^2 so the subject always sees the same light; one sample instead of the reference's four (the environment's soft box gives the broad highlight); back light directional 2.5 from behind-right; dark studio scales key 1.4, back 0.5, environment 0.55 and lights the floor bounce. Penumbra 0.98, not 1: three r187's cone falloff degenerates at exactly 1 and the spot goes almost dark.
- 2026-12-10: studio environment for reflections built in PMREM from a dome graded by height, a large warm soft box top-left, a cool card in front and two strips behind, at environmentIntensity 0.4. Backdrop is a two-circle radial gradient (light off the top-left) blended in sRGB like a painted card, colours still from the palette.
- 2026-12-10: soft shadows are our own PCSS in world units with comparisons only (raw depth is not dependably readable from a compare-bound map on both backends): blocker search inside the cone to the lamp's rim, gap from a few comparison levels, penumbra by similar triangles, every tap compared against the receiver's tangent plane from screen derivatives, with a tolerance growing with the slope (grazing tubes otherwise showed crosshatch acne). Shadow frusta fitted to the subject's sphere every rig change.
- 2026-12-10: finish is a film print after the tone map: aberration, ASC CDL, power S-curve with a knee shoulder and a black level, saturation by luma with split toning (cool shadows, faint warm highlights), vignette in display space, grain weighted to the mid-tones. Numbers fitted from the reference; its "soften" blur is left out (owner wants crisp edges) and highlights stay unclamped before the depth of field, so bright points still open into discs.
- 2026-12-10: crevices darkened in screen space before the depth of field (our own depth-only occlusion, 10 turned taps, reach 2.5% of the subject distance, range-checked, normal from depth derivatives with a 0.3 rise threshold and a near cut so mesh facets do not band): the reference's gaps go nearly black, ours stayed at 6 to 11% of white in close-ups; now 4 to 9%. The creature's baked occlusion stays: it knows the coat, this knows the frame. Shadow normal bias raised to 0.04 against stripes inside bores.
- 2026-12-10: owner found the shadow hard and suddenly shiny, with no gradients: three light variants (A as built, B softer penumbrae and half the studio reflection, C as B with the key closer so it falls off across the animal) switchable live with a round button behind ?luce, so the owner can compare them on the same scene online. Temporary: the chosen one becomes the default and the switch goes.
- 2026-12-10: five body plans beside the swimmer (tube anemone, bell, trumpet with frilled collars, urchin of bulbs, rooted frond on a pebble), each a function from the genome to parts, zones, rings of organs and frills. Every plan-specific draw is keyed `unitAt(planKey, index, slot)` from the creature key, so a plan never reads a shared stream. Rings (whorls, lappets, marginal tentacles, rim fringes, tip knobs) are placed by count round a profile row rather than scattered, because a real margin is regular. Frills are flat strips pleated in the vertex shader (one draw, pleat phase breathes with time) instead of baked folds, so their wave can move.
- 2026-12-10: motion follows the plan: the swimmer keeps the genome's gait, the bell always jets, trumpet and urchin drift without a stroke, tube and frond are rooted (no stroke, no travel, no swell, crown tilted 0.32 rad towards the lens). Freedom per vertex (0 at a foot or pebble) multiplies drift, stroke and contraction. Touched, a sessile animal draws in (sway.retract: flesh contracts, supple organs shorten to two fifths) and opens again over about three seconds, instead of bolting.
- 2026-12-10: framing on the real volume: the creature is recentred on the box of body, organ tips and frills, and the camera distance comes from a few hundred of those points projected on the camera's axes at birth, so the long side spans about 1.05 of the frame's short side but stays inside 92% of the width and 88% of the height. The old reach (spine plus a share of organ length) framed long bells and tall anemones badly.
- 2026-12-10: owner: specks, woven textures and a textured sea. Found by elimination (no shadows: clean; no AO: specks stay; key off: specks go): the soft shadow's penumbra estimate changed from pixel to pixel, and a pixel whose disc fell to a texel came out black beside soft grey ones. Now the receiver plane comes from the surface normal in the lamp's frame (as the reference does; screen derivatives jumped per 2x2 block), bounded to 76 degrees, the disc never narrower than 0.12 subject units and widening with the share of blockers found, 32 comparisons instead of 16 (search 8 x 3 levels instead of 10 x 5). Grain: the sin() hash lost precision on large pixel and frame numbers and lined up into diagonal stripes on the dark water; replaced by a hash without sine on wrapped coordinates, grain 0.014 in the mid-tones only, dither one 8-bit step. Owner chose light A for now; the ?luce switch stays until the choice is final.
- 2026-12-10: owner found the motion too fast close up and the organs frozen. The current is now a slow swell (waves of five to eight seconds, stronger, three quarters shared so neighbours sway together), the bend climbs root to tip in about half a second, supple organs give 1.4 times more and long ones carry a slow wave to their tip; body drift and stroke are calmer, and at macro framing the camera orbit, the swell and the turns scale down with the zoom (the animal stays near its birth pose). Straws, cups, trumpets, rods, paddles and lappets are supple now; only beads, drums and grains stay rigid.
- 2026-12-10: organs read as grown: a fillet flares each supple organ's root into the skin, the coat is combed along one smooth flow field over the body (keyed by the creature) instead of along u or the bare normal, sizes swell and thin in patches a few organs across, and the carpet gathers in patches with bare smooth skin between, denser at a patch's heart (a smooth keyed field, not per-grain noise).
- 2026-12-10: render cost follows the tier again (creature session measured the high-tier rebuild at about twice phase 2, and low slower than medium): soft shadow lookups and comparisons per tier, key 8/32 high, 6/16 medium, 4/8 low, back 6/16, 4/8, 3/4; crevice occlusion 10, 6, none. The tier is read from the shadow map size main.ts already passes (2048, 1024, 512). The least penumbra keeps fewer comparisons from turning into specks (checked at pixel level on medium and low, both backends).
- 2026-12-10: owner and creature session: everything still read as a weave at macro range. Bisected: the crevice occlusion and the soft shadows each turn their few taps per pixel, and left unfiltered that grain is a fabric. A bilateral denoise now runs on the HDR colour before the depth of field (Gaussian of about 1.6 px, 7 taps, two passes), mixing only pixels within 2.5 pixel footprints of depth, so silhouettes and gaps stay sharp: the job the reference's subsurface blur does. Checked same-page A/B at 14 zoom steps, both backends, high and low. Low-poly facets on the grains remain (mesh, creature side).
- 2026-12-10: the spiral plan, after the reference's default hybrid (spiral body, fur, drums, straws): a tapering tube coiled one to three turns round a rising axis, coated by two or three organs in zones laid as bands along the tube, sides (top and outside of the coil against underside and inside) or patches, each zone its own size and colour role. It took a fifth of all seeds by splitting slices (the first half of the swimmer's, the last eighth of every other plan's), so only seeds in those slices changed plan. Colour roles: a tone above 1 runs from the mark to the accent (tip) colour, so a zone can be main, second or accent, and a zone may draw its organs' roles from a short list (mixed greens, reds and pinks in one band).
- 2026-12-10: macro facets: full detail (high tier only) has at least 22 sides per element, 1.4 times the rings, beads of 24 by 14, and a smoother swimmer body (220 by 72). About +1 ms at high on the bench under load; medium and low draw the light geometry and are unchanged.
- 2026-12-10: owner, seed 691529: a dark square grid fixed to the screen, "a veil, not on the object". Three screen-locked sources, isolated with the scene frozen and each term switched off: (1) the crevice occlusion took its normal from screen derivatives, which come per 2x2 block: now from the nearer neighbour on each axis, and the occlusion is blurred in its own wider bilateral pass (sigma 3.2 px) before it multiplies the colour; (2) the key light shaded its own surface in fine diagonal bands at macro range: normalBias 0.04 to 0.1, contact shadows kept; (3) the depth of field smoothed its turned-kernel grain only where the pixel itself was blurred, so a sharp pixel under a soft foreground edge kept a checkerboard: the smoothing now follows the share of light the gather brought in.
- 2026-12-10: land habitat hook in stage.ts: `setHabitat(kind, { rig, backdrop, cover })`. Land numbers and backdrop live in render/land.ts (terrestrial session) and are passed in, so stage.ts never imports them and the two sessions never edit the same lines. `cover` widens both shadow frusta to hold the ground under the subject (default 2.5 reaches); water keeps 1.12, so the aquatic look and cost are unchanged.
- 2026-12-10: owner, seed 702377: the patterns read as printed stripes (even concentric bands on a bell, like a decal). The pattern generator is now a livery generator after real marine animals (catalogue in docs/LIVERIES.md): seven families (rimmed mantle, broken lines, ocellate spots and warts, labyrinth, chromatophore speckle, glass with canals, mottle) chosen by a unit against frozen thresholds (LIVERY_FORMS), plus four organ treatments (tipped, pale subapical ring, irregular bands, clear core, TRIM_FORMS). New pattern fields appended (livery, grain, warp, rim, roles, trim, speck, lines); `kind` and `frequency` stay drawn but are no longer read. A cross takes its family and organ treatment whole from one parent.
- 2026-12-10: liveries are laid in body coordinates: rest position for noise (never slides), the angle round each part (lines run along tubes and down a bell's radii), and the ratio of distance from the part's axis to its thickness as a margin measure (near 3 at a bell's rim or a disc's edge, 1 on tubes), read from existing attributes, so no geometry changed. Irregularity comes from slow fields at the body's scale: phase warp, breathing widths, forks (a line splits where one field rises), ends (cut where another falls); spots and labyrinths are level sets of one warped noise band. One shader with a uniform branch per family: two to four noise lookups per fragment for the active family only; organs read the livery at their root in the vertex stage. Mark colour role darker and a little richer (lightness minus 0.2 or 0.26, chroma to 0.1), new pale role (opaque white pigment). `?livery=` and `?trim=` force a family for review pages.
- 2026-12-10: alien flora (owner's own Midjourney plants, studied in docs/ALIEN-FLORA.md, images kept out of the repo) is a plan kind, `flora`, for land seeds only: by agreement with the terrestrial session it takes the land plan table's form units 0.5 to 1 (pending that table), and where the unit falls inside the flora slice (`planPlace`) picks the family from a frozen list: gel lantern, glowing tuft, carnivorous jaw, desert maw. Aquatic seeds never change plan for it.
- 2026-12-10: a flora seed builds a garden (flora/garden.ts), not a body with a coat: a few plants of one family on a wide patch of ground that melts into the backdrop, shown through the same Creature interface so framing, focus, plate and behaviour need no change. Each kind of plant part is one instanced mesh for the whole garden whose matrices are written on the CPU each frame from a few joint angles (petals breathing over about ten seconds, cups tracking, jaws opening over seconds and snapping in a quarter second): a few hundred matrices, no skinning, no physics, and no change to the shared coat shaders.
- 2026-12-10: flora glow is emissive and unclamped (hearts up to 3.5, spores 7, beads 7 times white) so out of focus it opens into discs; one shared material per role (gel, wax, meat, horn, leaf, stalk, bead, ground) on FleshMaterial, so a new garden changes uniforms only and compiles nothing.
- 2026-12-10: real families inside the plans (study in docs/FAUNA-NOTES.md). Six units appended to the plan gene (`family`, `whorl`, `gap`, `rise`, `curve`, `oddity`), drawn by name, so no existing field moved. Each plan reads `family` against its own frozen table: tube anemone classic (below 0.2, the plan as first built, unchanged), plumose Metridium, bubble tip Entacmaea, Cerianthus, Urticina; spiral shell, ammonite, fan worm crown, serpulid; rooted frond classic (below 0.5, unchanged), sea pen, crinoid. A cross takes family and oddity whole from the parent that gives the form. Old seeds keep their plan kind; tube and frond seeds above the classic slice, and every spiral seed, change shape (the spiral was introduced the same day).
- 2026-12-10: anemone crowns are set in cycles, not in rows by circumference: 6, 6, 12, 24, 48, 96, 192 tentacles (Urticina 10, 10, 20, 40, 80), the first cycles innermost, most upright and longest, each later one further out and about 0.8 as long. Cerianthus has its two whorls instead: long marginal tentacles in two staggered rows and short labial ones standing round the mouth. Real families have a smooth disc, a bare column (Urticina's warts in vertical rows, Cerianthus's felt tube) and no ring of cups round the mouth.
- 2026-12-10: the spiral is Raup's coiling model (whorl expansion W, distance D, translation T per radius, generating curve) evaluated along a tube, sized to a fixed span. Ranges per family from the literature: shell W 1.7 to 3, T 1.2 to 3.8; ammonite W 1.75 to 3, T near 0, ribbed; crown W 1.06 to 1.28 with the coil rising (negative T) on a stalk; serpulid W 1.2 to 1.65, D above 0.5 (an open coil) with a funnel of radioles and an operculum at the mouth. D is held at or above 0.6/W (shell) and 0.8/W (ammonite) so whorls barely embrace: organs on a hidden inner whorl would grow through the outer one. Coils keep `selfRoom` so organs stop short of the next whorl.
- 2026-12-10: alterations are deterministic, from the `oddity` unit against frozen tables, below 0.5 the animal stays true (bell below 0.6): anemones fused cycles, a doubled crown half way down the column, mixed tips, an inverted crown hanging like a skirt; bells a second inner ring, mixed tips, turned over and resting on the apex (Cassiopea does); spirals branching (a half-size coil budding the other way), twin (a mirror coil beside it), reversed (widening towards the apex), mixed; nudibranchs two-headed, mixed cerata, branched cerata, coiled body; sea pens and crinoids doubled, mixed, branching arms.
- 2026-12-10: new plan, the nudibranch (aeolid with cerata in transverse rows, dorid with a warty mantle and a gill rosette, polyclad flatworm with a frilled margin). It took the last two fifths of the swimmer's slice (0.16 to 0.2) and the last third of the urchin's (0.7733 to 0.82): only those seeds change plan. Three new organ shapes: flask (bubble-tip tentacle), ceras (spindle with a pale cnidosac knob), plume (pinnate radiole: a core with two rows of pinnules in one plane, radius 1 being the pinnules' reach).
- 2026-12-10: fan worm radioles, sea pen leaves, gill rosettes and arm tips are placed as rows (rings of one at chosen u and angle) rather than sown: a sown coat of long feathers came out as fine hair, and real crowns are regular.
- 2026-12-10: motion from published models (docs/MOTION-MATH.md), all pure functions of time in the vertex shader. Per organ, one float in the instance buffer's spare slot (iMotion, frozen codes): 1 metachronal beat across a ring, 2 flick in its own plane, 3 cantilever in oscillating flow with a feeding curl, 4 sway along the body. The beat is a power stroke over 0.3 to 0.5 of the cycle and a slower recovery, phase lagging by ring angle and by place along the body. Per plan (setMotion, uniforms): the bell's margin swings in harder than its apex and the bell lengthens, with a slow wave round the rim; coils wind and unwind about their axis, more towards the apex; a flat body's margin carries a travelling wave growing to the edge. Feeding: every 22 to 40 s a sector of an anemone's crown curls in within about 2 s and opens over about 15 s, the curl running round the disc. Touched, a rooted animal now reopens with a 1.6 s time constant (was 1.1).
- 2026-12-10: aperture ring rebuilt on the photographer's terms (owner, seed 516688: "f/22 should give almost infinite depth of field, but the back is still blurred; even at f/8 the centre stays blurred"). A literal thin lens at 1:2 keeps a few millimetres sharp even at f/22, so the ring barely showed. The circle of confusion keeps the thin lens's shape in depth, blur (d - s) / d, but its amplitude is set by one target: the blur one subject radius behind the focus at the framing distance, 1.6 px per 1000 px of frame height at f/8, times (8 / N)^2 (every stop doubles it: f/22 0.2, f/2.8 13). Same day, owner on seed 647558 ("at f/8 I expect almost everything in focus"): 1.0 px at f/8, times (8 / N)^2.25 (f/22 0.1, f/2.8 10.6). Nearer than framing it grows as 1 / (s - f) like a real lens, and the focus stack (zoom^1.6) tames it. The blur is scaled to the animal's radius, so small and large species read the same at the same stop. Roundness of the opening now fades over two stops. Autofocus patch widened from 18% to 30% of the frame height so it finds the front of the mass, not a stalk. Checked before and after on 516688, 691529, 204817 at six stops, framed and close up, both backends.
- 2026-12-10: land creatures. The habitat gene gains appended fields `land`, `surface`, `air`; a seed is terrestrial only above 999999 (the new seven-digit range: `newSeed` now draws up to 9999999) and when `land` < 0.4, so every seed shared before land existed stays aquatic forever. Land plans read the same `form` unit against their own table, LAND_FORMS ([0, 0.5) the first land plan's, the rooted tube and frond standing in until it lands; [0.5, 1) the flora gardens, placed inside the slice by `planPlace(plan, habitat)`), through `planOf(genome)`.
- 2026-12-10: land stage in our own files (render/ground.ts, land.ts, landStage.ts) on the studio's `setHabitat` hook: a procedural ground of six surfaces (relief in the geometry, fine detail as a normal from a three-point slope of the same height function, never from screen derivatives), a contact darkening under the foot, a haze from behind the animal to the ground's far edge matched to a far-floor backdrop, shadow cover 1.6 reaches (enough for the ground round the foot, keeps the contact shadow crisp). Land creatures stand upright, turned 0.5 rad to the lens; the camera stays above the ground. Three land rigs shown to the owner on a SCEGLI page (overcast, low sun, flash).
- 2026-12-11: close zoom reads as a real macro lens (owner: "when you zoom in very close the f must change and be more like macro"). Replaces the focus stack of 2026-12-10 (zoom^1.6 on the blur), which made a close look relatively deeper than the framed one. Past the framing distance the amplitude follows magnification m = f / (s - f) as the thin lens does (m / m0, so the sharp depth shrinks as N (1 + m) / m^2) and, over two doublings of m past framing (eased), slides 60% of the way in log space from the photographer's ring toward the literal lens, (f / N) m on the sensor. At 2.3:1 and f/8 a sub-millimetre plane stays sharp and the rest melts into discs; at and beyond framing nothing changes (f/8 still nearly all sharp). From 1:1 the lens line reads the magnification and the working aperture N (1 + m), as a macro body does (100 mm · f/8 · 2.3:1 · eff. f/26). Autofocus dead band follows the thinner depth by itself (a fifth of it). Checked old against new on 647558 and 117 at three zooms, same frozen pose, both backends.
- 2026-12-11: five real-animal families replaced by invented ones (owner: real species out, interesting forms in). Spiral `crown` becomes `knot` (a beaded tube on a (p, q) torus knot, organs only on the side facing away from its torus, a Hopf-linked twin when doubled); frond `seapen` becomes `basket` (a basket star: five dichotomous arms of 3 to 4 forks ending in log-spiral tendrils that curl and uncurl); the nudibranch plan (`aeolid`, `dorid`, `flatworm`) becomes the `drifter` plan with `ctenophore` (comb rows that beat and run rainbow light, Beroe without tentacles), `salp` (chain, wheel, double, helix or ring of barrels, jet mode) and `angel` (a sea angel with flapping wings). Bounds in PLAN_FORMS and in every family and oddity table are unchanged, only labels moved; `ceras` and the margin ripple went with the nudibranchs. Bodies gain a seventh vertex buffer, `aux` (glow, curl weight, curl pivot), for tendril curl and inner glow; organ motions gain `comb` (5) and `wing` (6); tone 3 marks a lantern organ that glows unclamped. Drifters always wear the glass livery. Bench on ctenophore 237 (505 organs, the heaviest): 59.9 fps on every tier and both backends, p95 under 15.3 ms.
- 2026-12-11: owner: "the texture, more realistic, of everything". Surfaces read as smooth clay at macro range. Four changes, all on the existing materials (creature/micro.ts, material.ts): (1) micro-relief, a height field over rest coordinates (never slides) from value noise whose gradient is computed in closed form with the value, so the normal is bent without screen derivatives (those come per 2x2 block and read as a grid at macro range): soft rounded tubercles about 1.1 to 2 percent of the reach on a gently undulating skin, shallow round pores from a second turned octave, organs at half the slope with few pores plus transverse contraction rings on supple organs spaced by their thickness; each octave fades out under about two pixels, so full frame stays clean and the relief appears as the lens closes in; per creature from existing genes (grain sets the size, warp the depth, speck the pores, glass liveries almost smooth); (2) a wet film over it: clearcoat 0.08 to 0.2 at roughness 0.3 to 0.5, thinning in slow patches, its normal following only a third of the relief (the film fills the pits), so highlights break on the tops instead of running like plastic; (3) cavity: pigment pools in the hollows (a little darker, more saturated) and they lose sky, tops are paler; (4) thickness: tops wrap light further and glow more from behind, hollows less. Cost behind a uniform branch, no recompile per creature or tier: two noise octaves on high, one on medium, none on low (tier read from the density setDensity already receives). `?pelle=prima` draws the old surfaces for review pages. Flora: wax bloom, leaf side veins and mottle, gel film breakup. Iridescence left to the comb plates (diffraction colours, plans session). The wet film stays faint under the current soft studio: a small bright source would make it read, a stage choice.
- 2026-12-11: round ends stay round at macro distance on every tier (owner: the tips of organs and ring elements showed square, faceted shapes). Two causes. The medium and low tiers draw the light element meshes, also in close-ups, and those had 7 to 9 sides and 4 to 6 rings (grains 7 x 4, beads 9 x 6, knobs 8 sides): at 2:1 they read as boxes. And the per-element swell (two sine waves along the length, up to 12 percent of the radius) ran across beads, grains and knob balls as lumps. Fix at the source: a lathe row may now have its own side count (rows zipped by angle, no cracks), so only the round end pays for sides: 16 at light detail, 30 at full, shafts unchanged; cap profiles take at least 5 (light) or 9 (full) steps per quarter turn; beads 32 x 18 / 18 x 10, grains 24 x 13 / 14 x 8, drums and paddle discs take the round-end sides all round. A row shrunk to a pole takes the mean normal of its ring (the axis), no star of tilted normals at the tip. Plume pinnules get a closed root and a long rounded point instead of a 5-sided cut end. The swell fades over the last three radii and is off for rigid organs. Shown to the owner as before/after on review/scegli-punte.html.
- 2026-12-11: light element meshes only where their facets cannot show (owner, after the round-ends fix: still square on 702377 and 647558 at the medium and low tiers, fine at high). Even with 16-sided ends the light meshes kept their 7 to 10 sided shafts, and a striped coat (647558's banded straws) or a large bead (18 sides) showed the polygon at macro. The choice between full and light was made by tier only. Now each kind switches to its full mesh when its large elements (90th percentile radius) stand more than 7 pixels in radius on screen, back below 5 (hysteresis), checked every frame from the subject's pixel size; far away the tier's light mesh stays. A close look on any tier is as round as the high tier, which the owner approved. Shown as before/after on review/scegli-punte.html (four failing pairs, two passing ones as a check).
- 2026-12-11: drifter families revised on the owner's review (Nodo, Cesto, Angelo kept; Ctenoforo, Salpa dropped). The ctenophore slice ([0, 0.45) of the drifter family unit) is now `radiolarian`: a cage of tube bars on the dual of a twice divided icosahedron (12 pentagonal, 30 hexagonal pores) round a glowing capsule, twenty barbed spines by Muller's law; altered, a nested inner dodecahedral cage, a bell cage with horn and lantern feet, a spindle with a golden-angle spiral of spines, forked spines. The salp slice ([0.45, 0.8)) is now `siphonophore`: float, two (doubled four) rows of swimming bells that pulse one after another (own `g` per bell, jet mode), a stem of groups each with a bract, a feeding polyp and a fishing tentacle ending in a lure; altered, lantern clusters, two side stems, a coiled stem. Bounds unchanged. The comb plate motion (code 5, now retired, never reused) and its diffraction colours went with the ctenophore. Same day: the serpulid operculum (seed 5699597) passed through its own coiled tube; it is now no wider than the tube, shorter, and its axis turns towards the surface normal until a rod of its length clears every part (`clearAxis`). Sea angel wings keep the body colour on altered animals (a darker role read as a black disc). Bench on radiolarian 234 (181 parts, 403 organs, the heaviest): 59.9 fps on every tier and both backends (WebGL2 high by lowering resolution to 0.6, as the default seed 4821 also did in the same loaded session).
- 2026-12-11: owner: in the pale (day) water the creatures' reflections were far too strong. Studied shallow-water macro of pale, translucent animals (docs/SHALLOW-LIGHT.md): tissue against sea water reflects about a hundredth of what it does in air, the light comes from Snell's window overhead with a blue-cyan water column round it, thin flesh glows with forward-scattered sun, and caustics drift over everything in the top metres. The pale aquatic studio becomes shallow water (render/water.ts, one uniform `water.shallow`): specular intensity 0.2, wet film times 0.12, sheen times 0.35, light through thin flesh times 1.3, key 0.9; the environment is re-rendered into the same PMREM target as a water dome (Snell's window at radiance 1.9 with a soft halo, sea 0.2 / 0.33 / 0.4 at the horizon down to 0.022 / 0.05 / 0.075 below, no panels), so nothing recompiles; the key carries caustic dapples (gain 0.85 to about 1.5, cell 1.6 subject reaches, two Perlin lookups per lit fragment). The specular is held at a fifth, not the physical hundredth, so shapes keep a faint broad sheen. No fog: at a 10 cm working distance back-scatter is under 1 percent. Night studio and land are unchanged (cyclorama and every old value). `?acqua=prima` and `window.__acqua(0|1)` switch it on a frozen pose for review/scegli-acqua.html.
- 2026-12-11: owner, seed 5699597 framed at f/8: the soft far side shimmered like heat haze. Cause in the depth of field since 2026-12-10, not in the lens: (1) a pixel joined the gather only above 1.5 px of blur, a hard switch (both the gather and the smoothing after it), and at f/8 the far side of an animal sits right at that size, so as it sways or the focus settles, patches flipped between crisp and soft from frame to frame; (2) the tiles that size the kernel read one pixel in four, so a thin organ slipped between their samples on one frame and hit them the next, flipping its block too. Now the gather is eased in from 0.5 to 1.5 px (own blur, or a larger disc nearby) and mixed with the pixel as drawn by that share, the tiles read every pixel, and the kernel is never smaller than the pixel's own blur. Measured on a frozen pose with the blur stepped by 1%: the largest jump of a pixel between steps fell from about 80 levels to 2 to 6. Micro-relief added the same day made the flips easier to see.
- 2026-12-11: liveries after the owner's review (review/scegli-livree.html): ocellate (eyes and warts) and glass left the gene's pool. Their LIVERY_FORMS slices were relabelled, never moved: ocellate's [0.33, 0.49) split at 0.4 into maze and chromatophore, glass's [0.74, 0.86) split at 0.78 and 0.81 into rimmed, lined and mottle, so each of the five families holds about a fifth of the unit. Glass stays a shader family only a plan can wear (Plan.livery, via planLivery): radiolarian, siphonophore and sea angel keep their clear body as their own look. The five kept families were rebuilt so pigment reads grown in living tissue, not printed (owner's standing complaint): marks are made of granules and discrete cells (a jittered lattice of balls in rest space, visited eight at a time, sliced by the skin into discs of every size), edges dissolve into the granules over a width of their own, widths breathe, rims thin before they break, lines taper to a point and break into dashes and dots, maze walls change thickness and carry tubercles on the ridges, chromatophores are cells that swell from specks to discs where a slow field opens them, mottle is layered (deep cloud, rimmed blotches, overlapping smaller blotches, spots), and margins carry less pigment. Same day (owner, seed 20): the skin's relief lies lower under dense pigment, organs wear the skin's livery at their base and some of its pigment along their length, and the tubercles are smaller, softer and on a turned lattice (on the model's axes value-noise peaks embossed crosses). Cost: the chromatophore family is the dearest (16 cell visits); bench in the commit.
- 2026-12-11: flora rebuilt for credibility (owner: the gardens were "cheap, not believable, not real"). No seed reached flora in earlier checks only because they tried short seeds: land, and so flora, lives on seven-digit seeds above AQUATIC_SEEDS (planOf was right; 1000071 lantern, 1000018 tuft, 1000003 jaw, 1000010 maw). Why they read cheap, and the fix (docs/ALIEN-FLORA.md): (1) framing took every plant of the garden, so the subject was small; now the frame holds the hero plant only (`heroOutline`, measured from the posed instances near the middle, leaves excepted) and companions stand 1.4 to 3 units behind and aside, in the blur; (2) glowing families were lit by the overcast day rig; a garden now asks the land stage for its light and ground (`gardenStage`): night rig N (faint cold moon, round bokeh discs in the backdrop) for lanterns and tufts, the close flash rig C for jaws, the low sun rig B on sand for maws; (3) every petal, leaf and lobe was a zero-thickness sheet that folded like paper; now a `slab`, the sheet thickened as a half-ellipse that rounds over at every margin, built as one ring per row so the rim is smooth-shaded, three variants per kind with their own irregular margins and lopsided outlines; (4) facets: stamen beads (6 rows) and tubes (8 sides) replaced by smooth Catmull-Rom tubes and separate icosphere anthers and grains, pitchers and cups by `smoothLathe` with geometric ribs; (5) materials: frost of tiny glittering beads, veins and self-glow in the gel, wet glands inside jaws, finer low-contrast veins outside, chalky bloom on succulent leaves, per-instance tone. Jaws are now heads in profile (lobes above and below, the mouth three-quarters to the lens) like the owner's reference. Bench, seeds 1000071 / 1000018 / 1000003 / 1000010: 59.9 fps on every tier and both backends, worst p95 31 ms on WebGPU medium for the tuft (pacer holds 60). Review: review/scegli-flora.html.
- 2026-12-11: flora, second round on the owner's review (lantern and tuft "better but not enough", trap "worse", maw "much better, but the spikes look set down"). Ground first: the land ground's absolute relief made "a moss of warts"; a garden now brings its own cover (src/flora/carpet.ts): a carpet of moss shoots (a thread of a stem with a spiral of lance leaflets, three variants, about 30 000 instances in cushions, denser at the middle), stones and grit, spore stalks, and a collar of heaped, crumbly soil round every stem's foot; the bed under it keeps 5 percent of its relief and of its fine shading (`gardenStage.relief`, `detail`) and sits just under the soil line (`sink`); the plants' glow pools on the tips of the shoots round their feet (`flora.pool`, read in garden space through the inverse model matrix, so instancing is included). Stems swell where they enter the soil. Lantern: broad round petals with a slow margin wave (`ripple`), taller stem so the bloom stands clear of the moss. Tuft: a moss hummock with yellow-green and red cushions, strap tips gathering cyan light (`flora.tipGlow`), white-pink hot centres, teal bokeh discs; backdrop discs whose cell sits low enough for the ground's edge to cut them stay dark. Trap redesigned as a Venus flytrap rosette (Dionaea): 4 to 6 winged petioles lying low, a bare midrib, two lobes hinged on it opening like a book, 13 cilia per margin a quarter of the lobe's reach, 3 trigger hairs per lobe, green outside and red (or green-gold) inside; the hero's hinge runs across the view so its open trap faces the lens, and it holds open for a long breath. Maw: hooks are broad at the root, sunk into the rolled lip and tapering to the hook, their uv turned so the root carries the lip's flush; throat teeth flare and run down into the wall; bare desert keeps its relief, stones and grit, and a dusk haze backdrop. Every family resets `gardenStage` (a garden's backdrop no longer leaks into the next). Review: review/scegli-flora-2.html.
- 2026-12-11: flora, third round on the owner's review (trap "horrible, remove it for now"; lantern, tuft and maw "better but not enough"). The trap left the pool: FLORA_FAMILIES keeps eight slots and its quarter [0.5, 0.75) now goes to lantern and tuft, so former trap seeds become those (same seed, same plant from now on); `jaws` stays built but unreachable. Lantern: six petals as the reference, a raspberry boss with 28 stamens, spore dots drawn as beads, three foliage leaves from the upper stem lit teal (leafGlow), flower higher. Tuft: heads rebuilt as small flasks of clear gel open at a truncated top (calyxMaterial), tallest half mature pale blue and open, lower half young orange and half shut, far less emission (they read burnt); a lumpy moss cushion and red-capped sprouts (carpet `sprouts`); seedBeads removed. Maw, on a Fable plan: a garden-only `crust` surface (dried mud, worley cracks, no sine ripples; not appended to SURFACES so no animal's surface moves), broken crust plates (carpet `plates`), rig D (dusk, soft pink key, no hard shadows) with blurred rock masses in the backdrop, a lower camera (gardenStage.view), and tentacles by role (risers, reachers, droopers) kept to the far side of the lip so the mouth shows. Bokeh disc cells now fade out lower, so the night discs sit above the horizon.
- 2026-12-11: owner's choice on the land page (scegli-terra): light B (low sun from behind) and plan A (stalked sporangia), and "one soil, the moss under the sporangia, for all". The sporangia plan (plans.ts `sporangia`) takes LAND_FORMS [0, 0.2) for good; [0.2, 0.5), the stand-ins' old slice, shows sporangia until the next land animals split it (seeds there will change then, said here so nobody is surprised). Animals on land stand in one moss (render/moss.ts): the flora's carpet of instanced shoots with dew drops on a share of the tips, over the moss bed with a trace of its relief; the stand's surface gene is no longer read (`?suolo=` still forces one). B's backdrop turned green-gold with warm discs, and the haze is the backdrop node itself, so the far ground melts into what lies behind it with no horizon line. No ground library: a search for MIT moss and sand at 1:1 macro found nothing fine enough (CC0 scans are 4x to 16x too coarse per texel; the best moss and fur demos are non-commercial or unlicensed), so the detail stays our own TSL and instancing. Sand for a desert stays out until it can be made as fine as the moss (grain glints and ripples, own TSL).
- 2026-12-11: flora, fourth round (owner: all three "better but not enough"; new method). For each species Codex (netmilk-camera-oscura) generated a specimen sheet from the owner's reference (poses, sides, parts, soil), kept in review/specimen/ (local), and critiqued our renders against reference and sheet before the owner saw them. Lantern: petals in two whorls of three, the inner ones more upright and higher, so petals rest on each other instead of passing through; pale clear stem; dense foliage in two rings at the foot. Tuft: a night-forest backdrop (LandRig `forest`, `mid`: dark ground to emerald to teal, soft trunks, a second slower layer of small discs, a very slow drift), a lower camera, two more heads. Maw: slender ivory neck in place of the heavy calyx, one continuous stalk, short dense teeth, a tuft of narrow grey-green leaves, stones and grit on the crust, far blue cliffs, near red rocks and a blurred shrub that slide at different speeds as the camera turns (parallax from camera azimuth), tentacles kept out of the mouth. With a forest or rocks the far ground fogs into the backdrop's own gradient (landHazeNode: gradient only, because the full backdrop on every fogged moss fragment halved the WebGL frame rate).
- 2026-12-11: flora, fifth round (owner: tuft background "fake, Photoshop circles, must be a real forest", horizon must be organic; tuft colours unlike the reference; maw outgrowths unreadable, stalk breaks, "propose another if needed"). Backdrops are now photographs: Codex-generated, fully out-of-focus plates bundled in src/flora/plates (forest for the tuft, the same turned night-blue for the lantern, a dusk canyon for the maw; LandRig `plate`, `plateLift`), cover-fitted, drifting very slowly and shifting a little with the camera's azimuth; the far ground fogs into the plate (one texture tap, cheap on WebGL). A painted backdrop could not give leaves, trunks, light through foliage and occluded cat's-eye discs. Tuft recoloured to the reference (magenta hearts, periwinkle mature heads, coral young ones, pale stalks, softer rims). Lantern: bigger raspberry boss with more, finer grains, inner whorl opened so the centre shows, petals slightly cupped. The maw's form is the owner's choice between the current plant and two Codex specimens (stone jaw, trumpet anemone) on review/scegli-flora-5.html; not rebuilt until then.
- 2026-12-11: flora, sixth round (owner on round 5: lantern petals still read as through each other, leaves lost in a brownish moss; tuft shape, direction and colours unlike the reference, stalks not joining the heads; maw replaced by the "trumpet anemone" Codex specimen he chose). Lantern: one imbricate whorl of six broad petals (each a hair higher than the last, its leading edge rolled up over its neighbour), longer and more numerous stamens, teal moss with only a faint orange pool, paler blue leaves. Tuft: heads face the sky as goblets (axis mostly up), the stalk swells into a small receptacle at the head's centre, slimmer rays pink-white at the heart turning cyan at the tips. The maw family now builds the trumpet anemone: three to five ribbed waxy tubes per clump (a lathe that runs on past the rim into a closed funnel), a ring of blunt tentacles curling outwards and down, a wine-red throat (wax `throat` uniform), a felted rosette; the hooked pitcher and its teeth are gone. The land camera's zoom is reset for each new subject: the anemone's nearest-distance clamp was carrying over and pushing the next garden back until its carpet showed as a disc.
- 2026-12-11: lantern, centre fix (owner circled the front petal crossing the orange centre, "it was better before"). Cause: petals were posed from the flower's axis, so their roots rose through the pollen boss and their pale margins cut across it as a crease, the boss reading as drawn over a petal that should hide it. Petals now spring from a ring under the boss's rim (outer 0.085, inner 0.07, outer roots a hair lower), so the boss truly sits on top; checked front, both sides and from above, on both backends. The round 5 corolla (two whorls of three, its stamens) is back; round 6 keeps only the teal moss and the paler leaves.
- 2026-12-11: tuft and anemone, round 7. Tuft (owner: "flowers totally disconnected from the stem", "rigid like fireworks"): the head used to slide with its sway while the stalk stayed still, so it floated off it; now the stalk runs into the head along the head's own axis and swells into a fleshy receptacle of the same gel (merged with the stalk, no collar), and the head only turns on it. Rays are soft filaments that bow and droop, with varied length, thickness and roll so they cross, ending in a swollen round bulb; pink-white along the filament, cyan on the bulb (calyx tint gathered towards the tip). Kept the bulbs the owner asked for over Codex's flat paddles. Anemone (owner: too little like the specimen in colour, sheen, shape, curl): trumpet profile slim at the foot and flaring at the top, bowed outwards (tentacle ring follows the bow), wet glossy wax (`gloss` uniform: clear coat, less bloom, more light through), pink in place of mauve, longer outward-curling tentacles. An ivory-to-coral grade tried from Codex's notes turned leathery under the dusk light and was dropped.
- 2026-12-11: tuft junction, round 8 (owner: "the flowers are still disconnected from their stems"). At normal viewing distance the thin, unlit stalk ended in a small dull knob and the glowing fan burst from one point: two breaks, of form and of light. The receptacle is now a calyx that starts down the stalk at the stalk's own width (overlapping it) and widens like a goblet's foot to where the rays leave, its uv carrying on from the stalk's top; the stalk's upper part and the calyx glow in the heart's colour (`stalkHeart` uniform), so stalk, calyx and the rays' feet read as one. Checked at the default camera, orbited left, right and from above, on both backends.
- 2026-12-11: marine fauna raised toward the owner's 39 underwater Midjourney references (refs/midjourney/scelti, private). Gap list, ranked: no bioluminescent points; flesh reading as opaque clay; no deep-water blue animal (refs are cobalt with a coral flush); plain veils without fin rays; no eye; identical stick-on organs. First round closes the first three, all in materials and palette, no geometry: (1) photophores (creature/photophores.ts), fine unclamped points of pale gold-white light on skin, organs and frills, one at most per cell of a rest-space lattice about 2 percent of the animal, grown to a pixel and dimmed by area when far so they glitter instead of flicker; new appended gene `pattern.stars` (below 0.4 none, about three animals in five carry them), brighter in dark water. (2) The abyssal look (palette.ts `abyssPalette`): new appended gene `palette.abyss`, under ABYSS_SHARE 0.5 in dark water and ABYSS_DAY 0.22 in pale water an aquatic animal (never land) wears cobalt flesh, navy pigment, a coral accent (icy blue for the faintest-glowing third), coral inner light, ice-white pigment, and ultramarine water. (3) Frosted tissue for those animals only (material.ts `frosted`, `look.frost`): pale light at grazing edges and thin margins, a coral flush on the underside of the body and on the first fifth of each organ (after a Codex review: coral on the body, blue on the appendages). Old seeds keep their genes; their new fields are hash-drawn, so nothing moved. `?fauna=prima` draws the round off, and `__ignota.fauna(on)` switches it on a frozen pose for review pages.
- 2026-12-11: flora round 8. Lantern (owner: "petals must not interpenetrate, solve it for real and forever"; centre "a ball of lava, a sun"; anthers floating; leaves square). Petals: the outer whorl is now a shallow cup and the inner a deeper bowl, so their margins part where they overlap instead of rising into each other; each bloom's inner whorl is lifted by the deepest overlap found on a grid of vertex columns plus 8 mm, at five phases of the breathing. `tools/petals.mjs` proves it triangle against triangle (`src/flora/clash.ts`) over 48 lantern seeds and 10 phases and runs in `npm run build`, which fails on any crossing (also passed on 96 seeds x 12 phases from 1001000). Centre: a pale green column crowned by a low dome of fine glistening grains that only glow faintly (`pollen` material), a sixth of the bloom across. Stamens are one tube each, the filament swelling into its anther at the bowed tip (the old anther sat on the unbowed axis, off the tip). Leaves: rounder, smoother, 11 to 14 at the foot, alternating lighter and darker (`leafDark`). Tuft (owner: "wider calyxes, like champagne flutes; remember the transparency"): each ray is a hollow fluted glass flute on a fine foot, its body taking almost no colour so the dark shows through, lit on the edges, the rim and from the heart. Anemone: companions dropped (far behind they blurred into a "reflection, a duplicate"); saturated rose over an ivory foot with pink stripes on the ribs, sharper clear coat, tentacles rose at the foot fading to ivory, deeper ribs.
- 2026-12-11: swimmer veils (owner's deep-sea references: the animals read through layered, trailing fin sheets, ours were bodies covered in stick-on organs). Swimmers now grow veils as frills along the spine: a dorsal crest, paired flank veils, sometimes a keel (about four swimmers in five, keyed on the plan key, so no gene moves; `?veli=prima` draws them without, until the owner has chosen). FrillSpec gained per-point `gs` and `centres` so a sheet strokes with the body under it. After a Codex critique of the first pass (sheets lost among the organs, tongue-like tips, taut single flaps): the free edge is cut into two to six uneven lobes, a veil is at least 1.5 organ lengths tall and at most 2.3 body radii, coiled or twisted spines carry narrower ones, and the coat leaves a bare corridor along each root. Work split with the other fauna session (review/fauna-split.md): it owns skin, colour, photophores and the frill material (translucent sheets, fin rays); this side owns plans, elements, frills, stage and water.
- 2026-12-11: land soils and polish (owner: soils still "cheap and CG": moss of warts, ugly maw soil without stones, no foreground blur, lantern moss too brown, leaves blending into the moss). Codex specimen sheets of the three target soils (review/specimen/suolo-*, local) set the look: feathery dark green moss with pale tips and dark humus between cushions, half-sunk stones with contact shade, leaf litter and twigs; desert silt with angular mixed stones and crust only in patches. The ground cover now has its own materials (src/render/soil.ts), shared by every garden and the animals' moss, with two looks picked from the floor (forest moss, desert): cool teal-leaning green moss, dark at the foot, lit through at the tips, wet and dry patches; the glow a plant pours on the floor is its light times the moss's green, so a blue lantern turns it teal, never orange. carpet.ts: noise cushions in place of products of sines (which drew parallel dark stripes), bare humus between them, twice the stones, sunk, with a flat soft contact shade each, angular broken rock on the desert, litter (curled leaf fragments, twigs), crust plates only in two patches with their own colour, moss climbing round a rosette's leaves. The bed (ground.ts) takes the same colours, fibrous moss shading instead of round scales, a desert of silt and grains with cracks only where crust is, and low specular on moss and silt (a full Fresnel sheen at grazing angles drew a grey band behind the subject). Foreground (src/render/fringe.ts): with a 100 mm lens shot from the ground the near floor lies under the frame, so a low bank of the same cover is laid halfway to the subject with its crest just in the frame, sliding sideways by the arc a world-fixed bank would travel (a three-copy strip), and the depth of field melts it; the near plane comes in to it on land. Bokeh: discs towards the frame's edges are clipped by the lens barrel into cat's eyes (one circle test per tap; the blades' polygon, under 7% off a circle, cost an arctangent per tap and half the WebGL fallback's frame rate, so it went), and plates gain lens-drawn discs of the diaphragm's shape only where the plate has a point brighter than what surrounds it, tinted by it (a smooth dusk sky opens none).
- 2026-12-11: Soils, round 2 (owner: lantern "worse", tuft and desert "better but not enough"). The glow a plant pours on the moss is its heart's colour, saturated and compressed (a strong pool tints, never burns white), so the lantern's floor is warm-lit again and its pale leaves stand apart; yellow-olive moss is pulled towards emerald in soil.ts (Flora also set emerald moss for the tuft). Plates are drawn softer far behind the focus (a blurred mip level and a ring of taps), lens discs with soft edges. Desert after Codex critique (4/10 to 6/10): neutral brown silt, ferrous, quartz and cool dark stones, chips, flakes and elongated rock sunk deeper with fragments round the larger ones, grit in patches, gravel and specks in the floor's colour, thin half-dark cracks, the last sun ten degrees up so every grain has a lit side. The floor's slow masks are read once per pixel, not three times (they doubled the fallback's frame time).
- 2026-12-11: velifer, a veiled swimmer written from scratch for the deep-water references (plans.ts). The owner asked for a new creature closer to the reference than veils added to the organ-coated swimmer. It takes [0.2, 0.5) of the swimmer's slice by planPlace (sp. 69, 172, 199, 419, 435). A bare tube body with a wedge head, brow and two eyes, no coat; 3 or 4 pairs of veils built as ribbons: a frill rooted along the flank from the shoulder to the tail that then runs on free behind the animal, hanging from its upper edge, so the frill's pleats ripple down its length. Three rounds of adversarial review (a Claude subagent and Codex, each against the reference) rejected the first two builds (stiff fans from the neck, closed teardrop outline, bird head on a thin neck); the ribbons, the cone head without a neck and the fuller trunk answer them. Still open, in the other session's files: translucent sheets, coral on the lower layers, a dark eye (asked for as ring tone 4). Review switch ?velifer=prima, temporary. Bench sp. 69: 59.9 fps on every tier and both backends.
- 2026-12-11: Deep-sea round 2 (owner on round 1: the angel "better but not enough", medusa pretty but unlike its reference, wants a species close to reference 36 and medusae that are only livery and transparency). The veiled drifter takes the first half of the angel's slice of `plan.family` ([0.8, 0.9)): a cobalt cephalopod-like animal with a continuous downcurved rostrum, an eye, and twelve to eighteen leaf veils rooted in one zone behind the eye, each a pair of frills sharing a curved midrib, so the blade faces the side and sweeps back within about 20 degrees of the axis (a frill rooted round the body could not sweep back: the strip folds only across its root). New plan livery `leopard` (never drawn by the gene): white spots on the blue back, cobalt spots where the flesh pales below; its palette is a held ultramarine (`vivid`). Abyssal sea angels wear it too, with a faint cool gut. Two medusae in five (keyed on the plan key, no gene moved) carry no coat on the umbrella, only livery and clear tissue. Clear tissue (`Plan.clear`): the water's colour shows where a surface faces the eye; frills are drawn transparent (depth still written, so the depth of field stays on the veil), milky at the root and deepening to cobalt at the tip on clear animals, with fine rays root to tip on every frill. A Claude subagent and Codex compared each step with reference 36 before the owner saw it; both named the bird-like head, the bottlebrush of veils, the missing cobalt spots and the inverted veil gradient, all fixed here. Review switch `?fauna2=prima`.
- 2026-12-11: study library (docs/library/, INDEX.md first): seven referenced files on jellyfish and marine locomotion, small land gaits, the underwater look, the water behind the subject, suspended particles and small terrain, each with sources, math, numbers, how it maps to our code, cost and a ranked apply list. Proposals for files other sessions own were sent to them, not applied. First applied items, in the motes (render/motes.ts), after an adversarial Claude review and a Codex review: (1) on pale water a dark fleck now really covers what is behind it (alpha holds what the motes leave of the picture, composite scene * alpha + colour; the motes scene has a black background so the pass clears to alpha 1 whatever the renderer's own clear, which three r187 leaves at 0 and only an RTT reset happened to set to 1); lit motes still only add light, as forward scatter does. (2) One stir for the water in place of three unrelated drifts: five transverse plane waves (c . k = 0) applied one after another, each a shear of unit Jacobian, so the water keeps volume exactly and motes never bunch or thin; wavelengths 1.5 to 4 and speeds 0.02 to 0.055 per second in the animal's scale; sinking grows as the square root of size (dust hangs, flakes fall), flakes rock on a small circle. (3) The animal displaces the water where it really is: motes move out so the volume is kept (r' cubed = r cubed + R cubed, R = 1.2 reach), a surge pushes the near ones as a sphere pushes still fluid (potential-flow dipole over 0.7 s, velocity capped at half a reach per second and reset with each new animal), none is ever let back inside, and the no-mote cone between lens and animal follows the animal.
- 2026-12-11: Deep-sea round 2, second pass, after a second adversarial review (a Claude subagent and Codex, each against references 36 and 38). Veiled drifter: veils root at the neck and make the bulk of the animal, the trunk behind them is short (no tail spike), a shoulder rises behind the eye, veil lengths vary from about 0.4 to 0.85 of the body. Clear tissue loses its relief (membrane, not hide); clear veils are milky at the root and up to 60% see-through. White spots denser and smaller, cobalt spots larger and commoner on the pale flank. Smooth medusae drop ribs and lappets and carry eight to sixteen long fine tentacles. Ring elements gain tone 4, an eye (near-black glossy globe, pale iris ring, no livery or light), worn by the veiled drifter and offered to velifer. Abyssal accent leans pink-magenta and abyssal opaque sheets blush towards the free edge (owner on sp. 4). Both reviewers also read reference 38 as an umbrella-octopus-like animal, not a medusa: a species of its own, for a later round.
- 2026-12-11: Flora round 11 rebuilds the lantern and the tuft from scratch on Codex 3D descriptions of the references (docs/flora-specs/, plan in docs/FLORA-REBUILD.md). Lantern: seven petals 0.36 D wide, rolled 0.4 rad about their length (contorted aestivation), the widest that tools/petals.mjs proves free of crossings over 48 seeds and 10 phases; broader petals, and an imbricate solver that closed later petals, both crossed. Its centre is a lobed cushion of about 1100 papillae on a pale ribbed column, lit by a fake key term because the night rig lights from behind. Tuft: rays are open U channels (shapes.ts channel()) with rolled cyan lips; round 10's lathed flutes were tubes open at both ends and read as holes.
- 2026-12-11: velifer eyes wear ring tone 4 (the dark glossy eye the skin session added) and the plan sets clear 0.4, so its veils are see-through and the layers read through one another, as in the reference. Bench sp. 69: 59.9 fps on every tier and both backends (the pacer takes high to 0.8 resolution on WebGPU, 0.6 on WebGL2).
- 2026-12-11: Veils swim (research library, docs/library/marine-locomotion.md A1): every frill's pleats travel tailward at 2.5 times the body's stroke phase, over a slower breathing of 0.15. Animals that do not stroke keep only the breathing. Two operations per vertex.
- 2026-12-11: motion, from the research library (docs/library/jellyfish-swimming.md J1, marine-locomotion.md A2). Bells now travel along their own axis, apex first: the heading, the water going by and the coat's drag came from creature +X, so a medusa slid sideways; they also lose the side to side stroke. An undulating swimmer's cruise follows its body wave (U = 0.7 * frequency * wavelength) and its tail swings 0.05 to 0.1 body lengths (Strouhal 0.3, slip 0.7) instead of 0.015 to 0.043: it no longer wags on a treadmill. CPU only (behaviour.ts). Not taken yet: tentacles answering each pulse (J2), deeper squeeze for oblate bells (J4), land gaits. Bench sp. 4: 59.9 fps on every tier and both backends.
- 2026-12-11: Soils, round 3 (owner, on round 2: desert stones "fake Euclidean 3D", floor "flat and uniform, random colours"; the tuft's moss "no transition, pink for no reason"; the lantern's low leaves "sink into the ground"). The method is new: before the owner sees a step, an independent Claude subagent and Codex compare it adversarially with the references, and Codex generates photographic target studies (desert floor, pebble specimens). The desert floor was rebuilt instead of patched. One height function (src/render/terrain.ts) gives swells, heaps of clods, scoured hollows and crumbs. The ground mesh, the stones, the grit and the clods all read it, so nothing floats. The floor casts shadows on itself under the low sun, and its colour follows its shape (pale crowns, dark hollows, gravel lying in the hollows) instead of scattered specks. Stones are weathered pebbles and worn broken rock: icospheres with merged vertices (smooth shading, where the old flat-shaded clipped icosahedra read as polygons), plane cuts meeting in rounded shoulders, and lumps at three scales. They are smaller, lie nearly flat on their largest face, and gather in gravel-lag patches. Each mineral has its own skin (vesicular basalt, granular quartzite, blotched sandstone) and a pitted normal, with silt on top. Polygon crust plates became crumbly clods heaped at the foot. Moss lies in zones of gold-olive and emerald with soft borders where each shoot draws its own threshold. Only true greens warm, and the far bed settles to one tone (its foreshortened cushions drew horizontal stripes). A glow on the moss now comes back in the moss's own colour, tinted by the heart, so it no longer paints the moss pink. Lying leaves: carpet `Root.bed` presses the moss into a low mat under a rosette, set by the Flora session. Library fix: desert rock was inferred from `stoneSize` above 1, which gave desert stones to the moss of large animals and to the forest foreground; it is now an explicit `rock` option.
- 2026-12-11: curler, in the coiled shell's slot of the spiral plan (plans.ts; sp. 14, 17, 19). The references show animals, never bare coils, and both critics faulted the spirals for having no head, no taper and organs scattered like pegs. The coil is now worn as a tail: a bare body with a skull, a neck, a mouth seam, brows and two dark eyes, tapering into a spiral tail; organs in order (one lobed crest from the nape, a pectoral fan and a few flank fins rooted on oblique lines, two rows of beads along each flank). Two rounds of adversarial review (Claude subagent and Codex): still no on the head (no jaw volume, eye not sunk) and on fins that read as cut sheets. The ammonite, knot and serpulid families are untouched. Review switch ?curler=prima, temporary. Bench sp. 14: 59.9 fps on every tier and both backends, frame 3.3 ms (WebGPU high), 4.3 ms (WebGL2 high).
- 2026-12-12: Keep the old draw as "both" by default. "All" reserves one draw in three for microscopy and preserves the old water to land ratio otherwise. A linked biome overrides the saved filter for that visit only. Ten digit seeds 1000000000 through 1999999999 are reserved for microscopy because the existing decoder accepts even manually entered nine digit seeds.
- 2026-12-12: Place the filter beside the draw action. A linked specimen always takes precedence. The compact dark style is the default after independent review. The paper variant is available via `?finder=tag`. The name is a descriptive epithet chosen from the built family and its traits, with a compound based on plan and livery for other bodies. Display names can repeat. Only the numeric seeds identify a specimen or hybrid.
- 2026-12-12: A separate orthographic SEM stage for the valve avoids the macro light rig, bokeh and marine snow. A chamber is real geometry down to a second, procedural sieve. Stage tilt is limited to the detector side. One radius measures half the seed's nominal diameter of 38 to 60 micrometres. The scale bar follows field width. Magnification assumes a 100 mm wide print. This synthetic image is not a physical electron transport simulation.
- 2026-12-12: Fit both sides of the optical axis using the actual portrait film gate. Zoom scales field width relative to focus extension, so a short specimen can fill the finder. A brief damped focus pull follows a tap or substantial reframing. The autofocus patch shrinks with the field. A bounded two-frequency drift replaces continuous rotation. SEM uses a short detector blur instead. Both pulls respect reduced motion.
- 2026-12-12: Correct the attachment of veils by arc length. Give the inset eyes a radial iris, pupil and corneal return. Retain them at reduced density. Smooth bells vary transmission with thickness and pulse, and use supple oral filaments. Umbra is a preview only via `?umbra`, so the ordinary link for 1685 stays veiled. See FAUNA-NOTES and REFERENCE-MATCH for the remaining gaps.
- 2026-12-12: The spotlight, PCSS penumbrae and contact occlusion requested in REALISM-PLAN were already present. Reuse depth-gated colour taps for high-tier channel-dependent diffusion without an additional render target. This approximates the redder spread inside tissue. It has no material ID mask and cannot distinguish two touching surfaces at the same depth.
- 2026-12-12: Replace the separate anemone fingers with a shared throat, wall and sixteen hooked lobes per bloom. Give the throat priority in the focus patch. V6 carries rose pigment through the lobe, softens leaf undersides, adds felt and varies the axes of the outer flowers. The desert has sharper fragments and contact at the buried foot. See flora-specs/trumpet-review.md.
- 2026-12-12: The motion study uses relative width over a pulse and apex travel. Feed full relative drift to the marine snow, and share the shallow-water caustic field. A broad blue return under the upper water surface gives dark water depth without drawing bokeh circles. See library/jellyfish-swimming.md.
- 2026-12-12: Project a near eye or a front hook shoulder in camera space, and shift the film gate toward it as the user zooms in. A tap overrides the automatic target. Shrink the focus tolerance for small subjects and cap extreme CoC slope to keep a band of detail visible. On a narrow export split the specimen and optical data across two lines. Copy the SEM scale at shutter time.

### 2026-12-12 | Remote review

Serve a separate /scegli/ reader with an authenticated AES-GCM snapshot of 39 review boards.
The owner authorized the public encrypted release. Keep the key, source pages and original
assets out of Git. Pin the archive checksum in the Pages job. The reader uses a scriptless
frame, decrypts media on demand and keeps responses in browser storage under stable board
and question codes. Only manual copy exports votes. The 151 lined plate in V04 was missing,
so it uses the labelled before shot from V05. Remove the workflow step when retiring the archive.

### 2026-12-12 | Board T03 owner decisions

Keep graphite as the default finder. The SEM instrument is approved for future microscopic
families. Retain the eye, anemone, smooth medusa and Umbra. Approval of those directions
predates T04 and does not constitute acceptance of the revised models.

- T04.01 gives Umbra its own aquatic seed block 2000000000 through 2009999999.
  The preview link with ?umbra remains available. The original #1685 is still veiled.
  Six arm bases divide one open rim. Each inherits the parent's longitudinal markings,
  motion centre and thickness at the seam. The mantle has paired fins and recessed orbits.
- T04.02 keeps the fused corolla, with pale hanging lobes bending about their stationary
  bases. The distal tips transmit at most 22 percent of the background. The rosette has
  19 longer outer leaves and 15 shorter, steeper inner leaves.
- T04.03 rotates iris coordinates on a sphere under a fixed corneal reflection. Use short
  turns and longer fixations. The timing and angles are art direction. The FAO cuttlefish
  account describes a transparent membrane and eyelid fold, which do not imply a regular
  blink. No eyelid animation. See [FAO, p. 57](https://tile.loc.gov/storage-services/master/gdc/gdcebookspublic/20/21/76/31/00/v1/2021763100v1/2021763100v1.pdf#page=71)
  and [cephalopod visual behaviour](https://pmc.ncbi.nlm.nih.gov/articles/PMC10664291/).

T04 is served on the private review host only. The public release is the encrypted
39-board snapshot. The public Pages reader workflow is still pending authorization.

### 2026-12-12 | T05 Umbra

The owner kept T04 and requested a slower wave through the animal, lateral recessed
eyes, brighter photophores and a pale oral disk fading into dark searching tips.
Loft the tail, mantle and fin margins as one section at each axial station. Bend
the centre as the margins lift and roll the animal on the same phase. Hold the
orbits clear of the moving edge. Use rest coordinates for the luminous skin.
The six arms explore separate sectors around a curved axis. They probe at
different rates without selecting individual particles. Preserve T04 for comparison.

### 2026-12-12 | T06 Umbra

Keep T05's free edge and phase. Give the mantle a rounded spindle whose width
is measured in body radii. Blend the midline's 10 percent recoil into the full
lateral wave across the shoulders and preserve tail flexion. A slightly paler
dorsal band keeps that volume visible as the specular highlight moves.

### 2026-12-12 | T07 Umbra and optics

The owner selected T06 Fuso and wanted the spindle to stand proud of both sides
of the wave. Stretch the mantle toward the tail and deepen the section around
43 percent of its length. Keep the taper near the sockets and both free edges.
Use a cooler, softer layer of marine snow in Umbra's far water.

Use the radius of the defocus disc in the macro blend. The former literal
endpoint supplied a diameter to the radius-based gather. Keep the existing
framed aperture response. Ease operator motion quadratically at high zoom,
honour reduced motion for idle orbit and track the projected eye outside the
framing distance even after the film shift reaches zero.

### 2026-12-12 | Umbra T07 Mantello selected

The owner selected T07 and left further emphasis optional. Keep the current
section as the approved baseline. In profile the spindle already clears both
moving margins, and a deeper section would risk rounding the taper again.

### 2026-12-12 | V1 private field test

The owner kept T07's mantle and asked for a small reduction of the eyes and
orbital bulge. Set the two eye dimensions to 0.32 body radii from 0.34. Ease
the surrounding tissue and retain the gaze, orbit coordinates and fin wave.

A habitat change draws immediately, including the selector on the paper mount.
The viewfinder stores the next draw filter. The mount shows the current habitat.
An explicit seed still wins on navigation. Keep the field test on the private
review host, with the earlier studios available for comparison.

On approach, spend shader work where the estimated pixel footprint resolves
the surface. Medium gains the pore band, high also gains finer pigment grain.
Low keeps the existing fallback. Keep patterns in rest space. The macro pass
reduces colour smoothing near focus and compresses small blur discs while
preserving the large discs. This is an artistic focus-stack approximation.
Slow the controls as magnification rises. Preserve a second tap's screen
position through a further approach. Leave room for the moving mantle in
portrait framing. SEM uses its own orthographic zoom up to 12x.

### 2026-12-12 | V1 pupil and iris

Use an original, restrained fold for Umbra and a circular pupil for the other
eyed animals. The narrow bright margin follows the pupil. The outer limbus
stays fixed. Sample finer filament and pigment fields only on eyes large enough
to resolve them. Keep the corneal highlight driven by the rig.

The light and pupil share a simulated passing shadow. The response is faster
on constriction than dilation. A tap on the animal adds brief startle dilation.
These are art-directed responses with a shared drive for both eyes. They do
not simulate independent retinal irradiance or claim measured species timing.

- [Gery Parent, Sepia officinalis macro](https://commons.wikimedia.org/wiki/File:Sepia_officinalis_Linnaeus,_1758.jpg)
- [Douglas et al., pupillary response](https://openaccess.city.ac.uk/id/eprint/2029/)
- [The W-shaped pupil in cuttlefish](https://www.sciencedirect.com/science/article/pii/S0042698913000539)

### 2026-12-12 | GitHub Actions runtime

Both jobs passed on 83b449a. Pages reported forced Node 24 execution of older
Node 20 actions. Use releases declaring Node 24 in CI and Pages, including the
nested artifact upload. Retain Node 22 for the application build and preserve
the existing deployment permissions and archive checksum.

### 2026-12-12 | First light and habitat selection

- The inline helix is available before the application module. A successful first frame dismisses it. There is no estimated percentage or artificial delay. A held touch previews a habitat label. The branch button scopes subsequent draws by family, keeping the filter in the URL and the genotype in the fragment. A cross still uses the two parents.
- Preserve every older microscope ID. The new 2100000000 through 2109999999 namespace uses three living forms and a dark-field interpretation. Legacy valves stay rigid with a small moving visitor. This is a fictional composite. A real SEM would not film this swimming scene. The phase lag along the fringe is inspired by [Paramecium imaging](https://pubmed.ncbi.nlm.nih.gov/3356046/). The frequency and pigmentation are artistic choices.
- Keep land vegetation and stones in world space. Folded blades and fractured rocks sit at multiple radii, with the existing photographic plates at infinity. Remove the camera-attached bank and painted highlight discs.
- Model the stigma as a continuous surface carrying tapered papillae. A common exclusion test keeps their envelopes separate, including the shoulder. The tissue shading and irregular sheen take cues from [stigma micrographs](https://pmc.ncbi.nlm.nih.gov/articles/PMC9894414/).
- Construct ribbon fins in smooth spine coordinates. Protect clearance on the inside of a bend and slow the travelling pleat relative to the body. See [ribbon-fin propulsion](https://pubmed.ncbi.nlm.nih.gov/18931321/) for the motion principle. These fictional swimmers use a deliberately slower cadence. The curler keeps its round pupil, with a more recessed socket and a wider gaze.

### 2026-12-12 | A close approach to a lantern

- Use the top of the first bloom's stigma as the default macro target. Transform its point through the same frame as the rigid crown, then subtract the garden centre. The existing manual focus path still owns a tap or click.
- Cull dense moss with conservative bounds per patch. Test the bounds at full density and preserve each original shoot rank for tint and tier selection. Keep the three original batches for the smaller dew beds because their droplet positions depend on the sequence of shoot tips.
- Skip plant relief noise before the macro blend becomes visible. Keep the pigment, membrane and wet highlights active at every distance.
- For WebGL2 high on lantern and tuft only, use 1536 shadow texels and 32 aperture samples. Keep the full disc radius, surface layers and specimen density. Select these settings on specimen, tier and lens changes. The 48 sample trial reached 95 percent of nominal resolution and the 32 sample trial reached full resolution in the paced test.

### 2026-12-12 | Gaze through a turn

- Use the change of sign of voluntary steering to cue a binocular glance before
  the slower heading reverses. During fixation subtract a share of integrated
  yaw from the eye bearing, scaled by the same pose blend as the camera.
  Release part of the remaining lead gradually before resuming smaller searches.
  Hash the pause and direction per specimen and event without consuming a mood draw.
- The existing eye is a rigid sphere in a recessed socket. Its horizontal basis
  is the surface normal crossed with body up, so positive bearing needs negative
  shader pan on both sides. Both Umbra normals point partly towards positive Z.
  A side test based on Z would be wrong. Keep sockets, pupil response, corneal
  reflections and focus independent of the gaze. No new shader or pass.
- A tap interrupts the glance, even on a drifting animal that cannot bolt.
  Compensate the actual turn, attenuate the reflex near the edge of the orbit
  and allow the escape to settle before the next search. Keep the touch impulse
  out of the voluntary cue. Leave the original swim and steering equations intact.
- The sequence follows [Easter et al., 1974](https://doi.org/10.1007/BF00696524).
  [Dowell et al., Fig. 3](https://zfin.org/ZDB-FIG-241018-34) distinguishes
  gaze shifts from gaze maintenance. [Kohashi and Oda, Fig. 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC6671347/#F1)
  shows a body escape after stimulation. It does not measure eye anticipation.
  The timing, shared binocular drive and touch response here are artistic choices.
  Only heading is compensated. Roll, pitch and the operator's motion remain visible.

### 2026-12-12 | Wings grown from the curler's flanks

- The old fans began inside the trunk. From the side they presented a narrow
  edge, with a straight line between two differently lit materials. Keep the
  same seeded three or four pairs, but pull a broad shoulder and a tapering
  series of lobes out of the existing skin grid. The first lobe now occupies
  about a fifth of the spine. A shallow web carries the pigment and the two
  bead rows onto the wings. Reserve the pale border for the free margin.
- The [wing-like extensions of Clione](https://inverts.wallawalla.edu/Mollusca/Gastropoda/Opisthobranchia/Order_Gymnosomata/Clione_limacina.html)
  informed the continuous root. The [musculature study](https://doi.org/10.1111/ivb.12103)
  informed the change from a thick base to a thin blade. The scallops and
  the swimming rhythm belong to this creature.
- Resolve both tangents over each fold. Preserve enough cross section between
  the two faces for the largest stroke after touch. The bead rows remain on
  the shoulder while the lip flexes with a delay on the existing swim clock.
  The curler material reuses four otherwise idle vertex channels. It adds no
  mesh, render pass or frame readback. The back crest keeps its own sheet.

### 2026-12-12 | Keep marine bodies and fitted organs intact

- Many radial bodies contract towards points on the vertical axis. A shared
  tendril transform evaluated the angle of those points even at zero curl
  weight. [WGSL atan2](https://www.w3.org/TR/WGSL/#atan2-builtin) allows
  unbounded error at the origin. A nonfinite angle can propagate through a
  zero weight into the vertex position. Supply a positive horizontal axis
  before evaluating the angle at exactly (0, 0). Use the same rule for bell
  motion and frill colour, leaving every nonzero direction unbiased.
- Density used to remove individual wings, horns and rim tentacles as if
  they were grains. Keep eyes first, followed by the organs that survived
  fitting in the plan's rings. Apply the existing density fraction to the
  scattered remainder. Preserve the light mesh switch, resolution control,
  seed mapping and collision pass. No extra draw call or device check.
- Chrome on an M1 laptop prompted this investigation. The tier loss was
  reproduced on the published build. The angle defect was isolated with a
  shader probe. The original laptop's driver behaviour remains unverified.

### 2026-12-12 | Recover 60 Hz under sustained GPU load

- On Chrome a steady 30 fps stream could teach the old controller a 33 ms
  refresh interval during startup. It then treated the overload as normal.
  Judge delivered time against 1000 / 60 ms in 400 ms windows. Require
  repeated slow intervals. Ignore pauses and shader warmup. Keep simulation
  time tied to the display timestamps, with the existing 50 ms step limit.
- Reduce resolution first. Preserve the scale through tier changes to avoid
  the old 78 percent pixel increase on the high to medium transition. Try
  resolution recovery after three clean seconds. Require nine clean seconds
  at full resolution before trying a higher tier. Undo a failed trial in
  one resize, back off and respect the initial device ceiling and tier lock.
- The surface of a distant anemone could spend millions of triangles on
  round grains and beads. Use the existing light spheres until the batch's
  90th percentile radius exceeds 12 or 16 drawing pixels respectively.
  These limits correspond to about 0.3 px radial error at the sampled ring.
  Restore the dense sphere for macro work. Use two pixels of hysteresis.
  Keep eye batches on their existing path, with no change to instance
  counts or fitting. Rigid coat elements can bypass the bending equations.
- Fullscreen colour passes need no separate depth attachments. The low
  tier already gives crevice occlusion zero taps, so initialize its map
  and two filters to white at one texel and stop updating them. The scene
  keeps its depth buffer, full-resolution lens gather and GPU autofocus.
- Geometry disposal alone left draw objects registered with shared
  materials. Release outgoing geometry and coat meshes immediately after
  the replacement's first frame. Keep one detached mesh per shared skin
  or frill material, at most five. This prevents shader recompilation
  when alternating body types. Reuse the two static reflection scenes.
  Skip scatter work on plans with no eligible zones.
- Use `?fps` for the existing frame readout without the tuning panel.
  It measures the local browser only. No telemetry is sent.

### 2026-12-12 | Filter hair tips on the moving animal

- On 9761212 the pale tips of the cilia broke into dots, particularly in
  portrait. A minimum radius at the root cannot protect a taper. In the
  last tenth of its length a typical strand was under half a drawing
  pixel wide on the phone view. A pixel may miss it entirely before
  depth of field or SMAA gets a chance to filter it.
- Give cilia their own shared material. Expand only across the projected
  hair in the camera pass, by up to 0.95 drawing pixels per side. Keep
  the original shadow positions. Interpolate signed distance across the
  hair and unexpanded radius. Subtract two smooth edge responses to
  approximate pixel coverage. The general filtering principle is
  described in [Fast Prefiltered Lines](https://developer.nvidia.com/gpugems/gpugems2/part-iii-high-quality-rendering/chapter-22-fast-prefiltered-lines).
  Here the input is a bent three-dimensional surface with a varying
  radius. Fade the filter out on wide sections and end-on views.
- Use eight sides on light cilia. Four could lose nearly a third of
  their width as the section rotated. Compensate the faintest tips
  below 0.48 px radius for the second filtering by the lens and SMAA.
  Keep depth testing and writing. Reject nearly empty margins to avoid
  giving invisible pixels to the focus and depth passes. No history
  buffer, extra scene pass or motion change.

### 2026-12-12 | Give microscope families their own anatomy and support

- Reserve 2120000000 through 2129999999. A draw in Microscopica gives
  62% to the six new families, 28% to the three older plankton families
  and 10% to silica. This keeps the ten forms close in frequency. The
  two older ranges keep their shapes, epithets and palettes. A hybrid
  involving a new microscopic plan carries its donor's family table.
- Use one indexed surface collection per new specimen, with four OKLCH
  pigment stops and the genome's full hue range. Bake crease shading
  once from three pairs of axial depths. An oblique projection on the
  film adds contact shading without a shadow pass every frame.
- Place the rods, chains and phages on the porous film. Suspended
  particles drift gently and the spiral cell rolls. Give older plankton
  32% of their previous body speed, preserving half speed in the cilia.
  Integrate time at the inverse square root of zoom above 1x. Freeze
  the clock during reduced motion instead of resetting the specimen.
- A close-up of a bent chain could land in empty space. Ease towards a
  fixed interior point under zoom and reserve the portrait tool strip
  when framing the slide. Use 1, 2 or 5 times a power of ten for the
  scale bar. Sizes are illustrative. See [visual sources](library/micro-motion.md).

### 2026-12-12 | Pisces, one skin from the snout to the fork

- Reserve 2020000000 to 2029999999. Read the four quarters of plan.family
  as sail, wing, ribbon and moon in that order. Give Pisces a 7% chance
  on ordinary aquatic draws after the Umbra draw. Preserve existing links,
  including the family table used by a hybrid. A fish inherits lateral
  swimming with its body plan.
- [Procedural Fish Modeling](https://graphics.csie.ntust.edu.tw/pub/ProceduralFish/index.html)
  suggested separating the outline controls. The
  [sailfin tang](https://www.georgiaaquarium.org/animal/sailfin-tang/)
  informed the deep dorsal and anal profiles. Generate both contours,
  the lateral spread and the tail from the genome. No fitted images,
  reference meshes or external code are needed.
- Sweep one closed section down the body. A broad fold lifts from
  each shoulder, tapers to a fluted edge and falls back into the same
  flank. Vary the thickness, colour and amplitude of the stroke across
  that fold. The early fork doubled back on itself. Shear it by height
  and weld the leading pole, longitude seam and trailing lips before
  calculating normals. Only the eyes need separate geometry.
- The snout points along +X. Drive the wave along Z, with a small lift
  on Y and a cubic increase in amplitude towards the tail. Delay the
  bank as the fish steers. A touch on the +Z flank turns the head away
  with positive yaw. Reserve more space for mobile framing and leave
  the tap focus and macro controls intact.

### 2026-12-12 | A quieter ciliary wave

- Reduce the shared angular rate of the plankton fringe by 20%. The
  beat of 2102206390 now takes 2.06 s at default zoom, up from 1.65 s.
  Apply the same ratio to Corona, Lancea, Lobata, their hybrids and
  the tiny grazer on silica. Keep strand length, amplitude, neighbour
  lag and attachment to the moving surface intact. The body, inclusions,
  magnification and reduced motion retain their existing clocks.

### 2026-12-13 | A seekable movement study

- Keep the [20 second lab](library/procedural-motion.md) outside the production
  entry point. Sample world-space footholds, delayed plant motion and four
  independent tracks at the same time so a backward seek reproduces the pose.
  Test a broad gust on peripheral vegetation first. Keep the approved cilia,
  fish and jellyfish clocks intact. A walk on unknown ground still needs real
  surface contacts, and the paired beat belongs to a free swimmer.

### 2026-12-13 | Let the specimen name open its field label

- Bind each coined epithet to its naming cue in the same branch. The name
  can repeat while the specimen number, cross or filament count changes.
  For Fusiformia, the mesh and name now read the same tuft rule. One tail
  means a filament bundle at one pole. Two tails means a bundle at each pole.
- Use the specimen's own collection and habitat, even when a shared link
  disagrees with the draw filter. Keep both parent numbers in link order.
  These are fictional collection names. The genus is always Ignota.
- Keep the note off the image until the visitor opens the name. Use Italian
  on Italian browsers and English elsewhere. Dismissing it on the image
  leaves manual focus alone. Exported plates keep their existing caption.
- Run `node tools/specimen-labels.mjs` for the previous name digest, all
  33 leaf families, 392 crosses, the spindle threshold and strand counts.
  For the browser check, open #2120000032 and reveal the label. Seek to
  #2120000017 without reloading. The count changes from five to seven and
  the name stays the same. #2120000020 has five filaments at each end.

### 2026-12-13 | Separate plate names from the fictional Systema

- Keep every plate title, seed, cross and exported image caption. This
  supersedes the single-genus rule in the previous entry. In Nomen, Ignota
  is the common series name. In Systema, each of the 33 leaf families has
  a distinct coined genus. The two names share the same descriptive epithet.
  This lets several families share an order without making one genus belong
  to dozens of families. Cephalopoda remains a draw filter.
- Borrow the ranks Regnum, Classis, Ordo, Genus and Species from Linnaeus's
  [Systema naturae](https://www.biodiversitylibrary.org/bibliography/542).
  Insert the project's existing Familia and use a two-word species name,
  following the [binomial convention](https://code.iczn.org/chapter-2-the-number-of-words-in-the-scientific-names-of-animals/article-5-principle-of-binominal-nomenclature/).
  The three realms, placements and Latin-inspired words are an artistic key
  to forms. Mark the species as fictional. The short glosses describe the
  image behind each genus. No author, discovery date or type status is implied.
- Forma reports structure, counts, habitual motion and viewing technique.
  Counts follow the full body plan regardless of camera angle or density.
  Keep the notes in sync with the builders. The spindle and its record share
  both tuft and relief counts. Parent families refer to the two original
  seeds in link order, independently of the current draw or preview filter.
- Use three tabs inside the existing field label to preserve the viewfinder.
  Opening the name starts at Nomen. Changing the linked seed with the label
  open keeps the selected tab for comparison. No per-frame label updates.
- Run `node tools/specimen-labels.mjs` to check the name digest, unique
  ancestry, bilingual counts, parent order and constructed spindle anatomy.
  In the browser compare #2120000032 and #2120000017. Both are Fusigemma
  unicaudata. The first has five filaments and 14 ribs of 16 beads each.
  #2120000000x2120000006 shows Phagi and Fusiformia as its parents.

### 2026-12-15 | Terrestrial camera and the random draw

- The owner selected A (orange arrows only) for Random and B (slow
  background) for terrestrial motion in the side-by-side review.
- The same photo used to fold into eight alternating sectors. Near the
  opening view, a small turn could sweep a bright patch across most of
  the frame. Split photographic framing from camera motion. The inverse
  lens projection still controls magnification and film shift. One full
  orbit now moves through one continuous strip. Blend the outer eighths
  once at load time to keep a single texture lookup in both sky and haze.
  The plate follows 14% of the change in camera elevation. The floor fade
  still uses the actual world ray. Leave the 3D understory, orbit controls
  and automatic drift alone.
- Put the random draw first in the finder and before the filters in tab
  order. On the owner's review, use upright shuffle arrows with only
  their strokes in the recording accent. Keep the tile dark with a thin
  neutral border. Show Random and Space on hover or keyboard focus.
  The habitat and family filters still apply to every draw.

### 2026-12-19 | Pages release checks

Pages rebuilds the site and adds the encrypted review plates on the runner.
Fetch the complete history and run Gitleaks on all refs and the assembled
dist directory immediately before upload. Pin the scanner and verify its
archive checksum. Any scan failure or finding stops the deployment.

### 2026-12-19 | Aquarium, anatomy and schools

- Keep the standalone specimen at the original URL. Add a lazy aquarium renderer
  under `?aquarium`, with a portable brood seed and up to six explicit resident
  genomes. Loading someone else's tank does not replace the local collection.
- Start from four documented external anatomies. The owner's first macro review
  showed that stretching a flank to make every fin produced poor silhouettes.
  Loft the flank independently, hinge paired fins behind the operculum and
  preserve the orbit, shoulder and tail stalk across mesh densities.
- Give six individual fish articulated spines. Simulate up to 294 small fish
  with local attention, anticipation and three batched draws. Preserve movement
  through zoom and quality changes. Use high-tier reflection passes only for
  the large fish and residents. Keep the smear-free macro pipeline.

### 2026-12-19 | Freshwater aquascapes and swimming

- Make Iwagumi the first tank. Give Ryuboku, Sanzon and the reef separate local
  populations. Preserve legacy reef links. Render gallery and field plates with
  the production camera and link back to the same live subjects.
- Start each freshwater layout with a single identifiable species. Give every
  tetra an arc-length spine and batch the poses into a texture. The same animal
  participates in the school, tracking view and first-person navigation.
- Let the eye follow a fish before taking control. Map propulsion to WASD,
  arrows or the left thumb and gaze to the mouse or right thumb. Resolve
  contact against the terrain and occupied hardscape before moving the eye.
- Record the [implementation, sources and checks](AQUARIUM.md), including the
  differences between measured tank behaviour and live animal studies.

### 2026-12-20 | Entering a tank and photographing it

- Keep Aquariums next to the specimen even for a terrestrial species. Entering a
  layout and adding the current genome are separate actions.
- Draw a rotating helix on a worker while the renderer starts. The dial advances
  at initialization milestones and completes with the first rendered frame.
  Fall back to the main thread and respect reduced motion.
- Separate four cameras. Keep the front lens for macro photography, expose
  an exterior orbit, and allow a free dive even in an empty tank. A pointer
  at the edge used to keep steering. Integrate drag displacement instead.
  Isolate the horizon from the animal's roll and remember the subject on exit.
- Keep the lamp independent of the backing. Compare seven screens against
  a single paused simulation. Refresh reflected plates only on a screen
  change and compute the wetted ray length to the nearest glass boundary.
- Break the flat sand edge with clusters of irregular graded pebbles,
  occlusion under each deposit and a separate layer of fine grains. Keep
  the open river course visible from the top as well as through the front.

### 2026-12-20 | Circulation, glass and grazing animals

- Keep 25.6 mm of air between the mean water level and the polished rim of the 12 mm panes. Use one surface slope field for reflected views and refracted light. The [ADA tank](https://www.adana.co.jp/en/contents/products/na_tank/detail01.html), [surface skimmer](https://www.adana.co.jp/en/contents/products/na_filter/detail02.html) and [glass pipes](https://www.adana.co.jp/en/contents/products/na_filter/detail04.html) informed the proportions of the custom tank.
- Share local water velocities between particles, rooted plants, moss and tentacles. Vary the leverage, phase and delay by tissue to preserve attachment points and avoid a uniform sway.
- Keep shrimp and snails specific to the three freshwater tanks. Let the population controls and index follow an individual. Both silhouettes remain provisional pending the [photographic anatomy pass](AQUARIUM-GRAZERS.md).

### 2026-12-20 | Macro view of freshwater grazers

- Rebuild the [two grazers](AQUARIUM-GRAZERS.md) against live views and the shell aperture. Use a two-link solve for the walking pairs. Keep the shell rigid while the foot moves. A tracked pinch now leads towards the head without losing the individual.
- Use angular fibres in the iris and fine growth ridges following the scale curves on both fish materials. Fade these marks with the pixel footprint. The [reflecting zebrafish iris study](https://pmc.ncbi.nlm.nih.gov/articles/PMC6097150/) and [ichthyology manual](https://www.chikyu.ac.jp/CAPABILITY/img/books/LaboratoryManualOnFundamental_Ichthyology.pdf#page=20) are comparative references. The shaders approximate their appearance.

### 2026-12-20 | Local FLiTo transfer study

- Keep the default aquarium and the two unmodified models available alongside the experiment. Treat the reconstructed back of each animal as an estimate. Use the two projected depth fields for small changes to the shell and carapace only, and blend donor pigment before applying the tank light.
- Keep FLiTo outputs and derivatives in the local review directory. The stock production build excludes the transfer module and both atlases. The study preserves the two mesh resolutions, articulated limbs, continuous foot, and existing draw batches. See [study notes](AQUARIUM-GRAZERS.md).

### 2026-12-20 | Continuous orbit and freshwater nocturnes

- Keep yaw unwrapped and fit a swept cylinder so the corners never drive the zoom during a horizontal turn. Ease the entry distance, damp angular velocity in seconds and reserve the front pose for explicit reset. Prepare both faces of the water and the reflection pass under the splash to avoid first-use stalls.
- Give each freshwater composition an optional `alien` variant and an independent storage key. Keep the source genome stable and change only the expression of fin geometry and pigment in the tank. Use two shared draws for moving calyces and depth-tested haloes, keeping light local without a full-frame bloom pass.

### 2026-12-21 | Mixed shoals and nocturnal anatomy

- Preserve the original genome and the first fish of each layout. Assign secondary species to stable slots and independent pods so changing the count preserves the tracked fish. Share separation and obstacle avoidance across species.
- Skin all small fish from 24 equal-length segments. Retain the previous activation toward the tail and give the pectoral blades an independent recovery stroke. Use the same pose across mesh densities.
- Keep the daylight relief and anatomy separate from the nocturnal forms. Build mineral blades into the existing rock geometry before the habitat bake. Use the existing plant draw for the new whorls. Widen the initial tracking frame for long fins.
- Chromium on M4 Max, auto quality, 300 fish, 2304x1440. Both the rotating Nemea tank and the reef ran at high tier, scale 1, 60 mean fps, 0% late frames, worst frame 16.8 ms on WebGPU and WebGL2. M2 and mobile hardware remain unmeasured.

### 2026-12-21 | Measured tail strokes and fin sockets

- Base the instanced spine on complete angle profiles with variable active time. Avoid abrupt restarts and separate propulsion from steering. Keep the large reef fish on the continuous solver and animate ray opening around anatomical roots in both paths. See [recordings and limits](AQUARIUM-SWIMMING.md).
- Increase initial populations to 36, 48, 60 and 42 for Sanzon, Ryuboku, Iwagumi and reef respectively. Preserve explicit counts. The freshwater tests compare positions at 30 and 60 Hz for the first two seconds and run each layout at default and maximum population for a minute.
- Before and after, the 300-fish rotating alien Ryuboku and reef benches on M4 Max averaged 60 fps at 2304x1440, high tier, scale 1. Both WebGPU and WebGL2 reported 0% late, worst 16.8 ms, zero errors. No M2 or phone measurement.
- Wrap the large-fish pectoral phase every 100 cycles so the median fins complete 63 cycles at the same instant. The anatomy regression crosses a wrap on all six large fish.

### 2026-12-21 | Continuous four-part swimming and clear glass

- Replace the segmented burst playback with the four local motions from the official Godot tutorial in Three.js TSL. The owner found the repeated straight resets abrupt even when measured tail amplitudes were plausible. Preserve independent fin control, ramp changes in effort, integrate phase and filter steering. Keep the previous rig only for offline trace comparisons.
- Remove the fixed side photographs and immersed vertical mirrors. They projected the planted bank onto the glass at oblique angles. Vertical panes now share the selected colour, while the water surface retains its reflection.
- On M4 Max before and after, 300 fish at 2304x1440, auto quality high at scale 1, 60 mean fps and 0% late on WebGPU and WebGL2 in both the rotating Nemea tank and reef. Worst frame 16.8 ms. Mobile and M2 devices remain untested.

### 2026-12-21 | A longer delay along the spine and submerged foliage

- Keep frequency, snout translation and pivot unchanged. Increase the longitudinal delay from 1 to 1.65 radians per body length, start the bend just behind the gills and increase full wave displacement from 0.174 to 0.19. The comparison uses the same model, clock and heading to isolate the change.
- Replace bells, buds and their halo sprites in all three nocturnal tanks. Shape the light along submerged ribbons, plates and branching axes. Give Vespera continuous dorsal and anal membranes to remove the radial outline even on the fish.
- On M4 Max before and after, 300 fish at 2304x1440 high and scale 1 gave 60 mean fps, 0% late and 16.8 ms worst on WebGPU and WebGL2 in rotating Nemea and the reef. M2 and physical mobile devices remain untested.

### 2026-12-21 | Mixed schools and fish portraits

- Start Iwagumi at 96 fish, Ryuboku at 84, Sanzon at 72 and Corallium at 90. Keep Sanzon more open and reserve room for larger angelfish in Ryuboku. Preserve explicit counts and saved community choices. Nocturnal variants retain their own lineages.
- Use one instanced batch per school profile. Stable slots preserve phase and individual identity during population edits. Species-specific depth and rowing profiles allow surface, midwater and bottom fish to share a solver. Sample terrain at both ends as well as the centre to protect fish crossing steep slopes.
- Reduce rigid head motion, increase phase delay through the trunk and compensate projected length during flexion. Recess the orbital rim into the cheek at each mesh density so the eye follows the tapered head in oblique views.
- M4 Max, 300 fish at 2304x1440 high, scale 1, rotating Ryuboku, Nemea and Corallium. WebGPU and WebGL2 each measured 60 mean fps, 59.9 median fps, 0% late and 16.8 ms at the 99th percentile. Earlier Nemea and Corallium runs measured 60 mean fps, 0% late and the same 99th percentile. Physical mobile and M2 performance remain unverified.

### 2026-12-22 | A version on every screen, and fish motion apart from fish looks

- Stamp the commit time and hash in the markup, above the loading screen and inside the modal
  gallery, so the owner can tell which build is live from any device. Use commit time rather than
  build time: the same commit always has the same name.
- Move the vertex motion of the fish from `fish.ts` to `swimVertex.ts`, unchanged, so appearance and
  movement can be worked on separately. See [the round plan](AQUARIUM-ROUND-2.md).

### 2026-12-22 | The loading screen is a lens finding focus

- Replace the helix, dial and captions with one idea: an animal seen only by its own lights, comb
  rows beating in the dark, out of focus until the parts arrive. Each real startup stage pulls the
  focus closer. A stalled load leaves it where it is. No text while loading, only the version stamp.
- Hand over with the same focus pull: the lights close to points while a `backdrop-filter` sharpens
  the page underneath. It works the same on a specimen, a tank and the gallery. For the modal gallery
  the loader joins the top layer as a popover. The lights wait for the first painted frame of the
  handover, so a stall in the first WebGL2 frames cannot separate the two halves of the gesture.
- `reveal()` waits for eight frames in a row on time, at most three seconds. On a cold visit the first
  WebGPU frames compile pipelines and froze the handover for up to 0.8 s on the tanks. Now 12 cold
  launches out of 12 (specimen, Ryuboku, reef, both backends) give 49 frames in 820 ms, 17 ms at worst.
- The opacity transition of `#stage` is gone: the loader alone reveals the picture.
- Discarded after building them: an egg with a heartbeat (birth symbolism again, like the helix) and
  a wake in bioluminescent plankton (needs several seconds to read, most loads are shorter).
- Checked in Chromium on WebGPU and WebGL2, desktop and 390 px, fast and throttled (4x CPU, 4 Mbit/s),
  and the gallery in WebKit. About 60 frames a second during the handover on M4 Max. No physical phone.

### 2026-12-22 | Two places, one row of tanks, one switch for the twins

- The owner found the way around hard to understand. Name the places first: a specimen, four tanks, and an Ignota twin for three of them. Give each move one control that is always in the same spot: the `Specimen / Aquariums` switch at the top, the photographs of the tanks at the bottom, `Nature / Ignota` beside them.
- Compared with a map of all seven tanks (it covers more of the picture, and the photographs become too small on a phone) and with side arrows (two tanks out of three are more than one step away). The clickable prototypes are on the owner's review page.
- The reef has no twin. Keep it in both rows, and let Ignota lead from the reef to the last nocturnal tank, rather than show a disabled control.
- The Aquariums button enters the last tank directly. The gallery was a second choice before seeing any water, and its photographs are now in the dock.
- Move the tools of the tank to a named rail at the right, where the specimen has its own. Drop the second eye, which repeated the Fish view, and the back arrow and grid, which the switch and the dock replace.
- Links to the gallery and the index now follow the browser's language, as the tank does. They were always Italian.

### 2026-12-22 | Schools without a shared bearing

- The owner found the schools too much in unison. Each pod shared a heading that flipped for everyone at the glass. Remove it: every fish keeps its own goals and pauses, and departures and startles pass between neighbours with individual delays. Polarised travel still happens, briefly. See [schools](AQUARIUM-SCHOOLS.md).
- Compute thrust from the tail: speed follows stride length times beat frequency, with smooth bouts of effort. The phase never restarts, which keeps clear of the rejected burst playback.
- Measure the tanks people see. `aquarium-motion.mjs` used to measure only the pelagic solver. It now checks all seven tanks, including synchrony between neighbours.
- M4 Max, 300 fish at 2304x1440 high and scale 1, before and after, Ryuboku, Nemea and Corallium on WebGPU and WebGL2: 60 mean fps, 0% late, 16.8 ms worst. One Ryuboku WebGL2 run after the change fell to 58.3 fps with other jobs busy on the machine. Repeats alternating old and new builds stayed at 60. CPU step at 300 fish: 1.34 ms before and after in Ryuboku, 2.18 and 2.13 ms in Corallium. M2 and physical mobile devices remain untested.

### 2026-12-22 | Fish cast from specimen plates

- Liveries written as formulas never looked alive at macro distance: every boundary was a function
  and no scale differed from the next. Replace them, species by species, with a flat-lit lateral plate
  of the animal. The same plate gives outline, fin rays, pigment and relief, so silhouette and livery
  cannot disagree. All thirty-three natural species, the three night fish and the four body plans of
  crossed fish have a plate. The formula liveries and their lofts are gone.
- The plates are our own images, generated for this project with OpenAI's image model from written
  descriptions, and are released with the repository. Photographs from Wikimedia Commons were used
  only to judge the renders: none was given to the generator and none is shipped. The method is in
  [AQUARIUM-SPECIES.md](AQUARIUM-SPECIES.md#specimen-plates).
- Light the plate in the tank instead of painting light on it: wrapped diffuse with red travelling
  furthest, guanine platelets that mirror bed, open water and lamp and flash together as the fish turns,
  one layer of mucus above the scales, an iris that shifts under the cornea.
- Discard fragments of fin membrane below 9% coverage. They wrote depth, so the backdrop stayed sharp
  around a blurred fish.
- An adversarial review against the photographs led to weaker scale relief, calmer fine texture in the
  pigment, continuous fin membranes, a carmine cardinal and fewer lit ray tips on the Selene fish.
- A second review against photographs led to pigment without mirrors on blue and yellow species
  (`matte`), per-species gains on flesh and membranes, and a fifth less scale relief.
- A crossed fish wears the plate of its body plan with every hue turned to the one in its genes, by a
  rotation about the grey axis. Black, white and silver stay put, so any DNA gives a plausible animal
  with one picture per plan. Its genes also set how tall and stout it grows. No gene field changed.
- Dim the membrane of the pectorals and lift their rays and margin. Side on, an open pectoral lies over a
  flank of its own colour and could not be seen.
- Cost: two AVIF files per species, about 300 KiB together, fetched only for species in the tank
  before the first frame. Phones decode them at two thirds of the width.
- Eight vertex buffers are now in use, the WebGPU default limit. New data per fish goes in the
  interleaved instance buffer.

### 2026-12-22 | Each body type swims its own way

- Rowers, clownfish and tetras shared one stroke with different numbers. Oar timing, how far the head swings, bobbing and hovering now follow the swimming mode. See [swimming](AQUARIUM-SWIMMING.md).
- The six large reef fish look around while they linger instead of pointing at one spot.
- M4 Max, 300 fish at 2304x1440 high and scale 1, before and after, Ryuboku, Nemea and Corallium on WebGPU and WebGL2: 60 mean fps, 0% late, 16.8 ms worst. M2 and physical mobile devices remain untested.

### 2026-12-22 | Every fin moves on its own

- Fins followed one shared cycle. Each fish now poses its left and right pectorals, median fins and tail separately, from braking, turning, speed and mood. Four floats join the interleaved pose record (22 floats). With the plate coordinates of the cast fish, that fills the 8 vertex buffers WebGPU guarantees: new per-fish data goes into the pose record.
- Bend long median rays less towards the tip. Turned whole, the angelfish sail folded into an S.
- Tilt resting tetras in the picture only. Fed into the steering, the tilt made one group of eight embers swim aligned 57% of the time, over the limit of 55%.
- M4 Max, 300 fish at 2304x1440 high and scale 1, before and after, Ryuboku, Nemea and Corallium on WebGPU and WebGL2: 60 mean fps, 0% late, 16.8 ms worst. CPU step at 300 fish, timed with the seven tanks running at once: 1.37 to 1.47 ms in Ryuboku, 2.47 to 2.54 ms in Corallium. M2 and physical mobile devices remain untested.

### 2026-12-22 | A shorter wave and a calmer beat

- The owner preferred the motion of the Godot tutorial. Shorten the delay along the body from 3.19-5.78 to 1.4-2.43 radians, let the tail fin trail its stalk by 0.4, let the head swing a little more, beat 22% slower with a longer stride. This reverses part of the lengthening of 2026-12-21, which had put nearly a full S on small fish. The tutorial's exact proportions were filmed too and looked stiff on detailed fish. See [One soft curve](AQUARIUM-SWIMMING.md#one-soft-curve-2026-12-22).
- Correct the sign of the phase term in the swimming normals: flank light now follows the bend.
- M4 Max, 300 fish at 2304x1440 high and scale 1, before and after, Ryuboku, Nemea and Corallium on WebGPU and WebGL2: 60 mean fps, 0% late, 16.8 ms worst. M2 and physical mobile devices remain untested.

### 2026-12-22 | One lamp, a body of water and a dark room

- Give the tank one lamp field, read by scenery, fish, rear pane, glass and haze. Each had its own even light, so nothing shared a direction or a falloff.
- Move absorption and haze from the materials to one pass after the scene. The path through the water is exact for every pixel, shafts and shadows show in it, and overlapping leaves cost nothing. Inside the water the fog on the materials stays.
- Add a lens veil of 7% and a wall and stand lit only by the tank. The specimen gets neither: with a stopped clock, three seeds are identical pixel by pixel on both backends.
- Stronger lamp and weaker fill in the reef, mottled coral tissue, bare limestone between the crusts, darker sand so that caustics show.
- Discarded: a denser haze (Ryuboku turned milky) and a stronger brown spill on the wall. Steps through the water went from 6 to 4 on high to save time. Depth of field at tank distance is unchanged.
- M4 Max, 300 fish, high, uncapped frame interval at 2304x1440, before and after, WebGPU then WebGL2: Ryuboku 4.64 to 5.23 and 6.57 to 7.15 ms, Corallium 4.01 to 4.74 and 5.47 to 6.10, Nemea 4.37 to 4.49 and 4.55 to 4.98, Sanzon 3.28 to 3.77 and 4.45 to 4.87, Iwagumi 3.31 to 3.79 and 4.55 to 4.97. Paced at 60 Hz after the change, Ryuboku and Corallium on both backends: 60 mean fps, 0% late, 16.8 ms worst, as before.
- M2 and physical mobile devices remain untested.

### 2026-12-22 | Schools share out the tank

- Pods chose their places without seeing one another and all took the same corner: up to 78% of the fish began in the right third. They now avoid places that are already full, the largest shoal first. Hatchetfish hang in small companies at their own depths, clownfish stay at fixed dens on the reef, shoals have a core and stragglers. See [Who lives where](AQUARIUM-SCHOOLS.md#who-lives-where-2026-12-22).
- Keep the weight on real journeys for big shoals. With less of it they stayed put and never swam aligned, which the motion check caught.
- M4 Max, 300 fish at 2304x1440 high and scale 1, Ryuboku, Nemea and Corallium on WebGPU and WebGL2: 60 mean fps, 0% late, 16.8 ms worst with the change. The machine was busy (screen sharing): the base lost resolution or frames in some runs and matched in others, so read this as no loss, not as a gain. CPU step at 300 fish in the motion check: 1.67 to 1.77 ms in Ryuboku, 2.50 to 2.76 ms in Corallium. M2 and physical mobile devices remain untested.

### 2026-12-22 | Clear pectorals

- The angelfish and the chromis have pectorals like glass. Pale rays on a silver flank disappeared, so a faint dusky film now lies behind bright rays, a thick leading edge and a thin margin, and flashes when the stroke turns it to the lamp.
- Discarded: dark rays without a film. They were lost among the scales.
- Lengthen the angelfish pectoral from 0.2 to 0.25 body lengths, about the length of the head.
- The other 28 species are identical pixel by pixel in a stopped pose. The night tanks differ by no more than two shots of the same build.
- M4 Max, 300 fish at 2304x1440 high and scale 1, Ryuboku, Nemea and Corallium on WebGPU and WebGL2: 60 mean fps, 0% late, 16.8 ms worst. M2 and physical mobile devices remain untested.

### 2026-12-22 | Clearer planted tanks, readable night tanks, a room one can see

- Iwagumi and Ryuboku lose and scatter 40% as much light per decimetre as in the first pass: stones, wood and fish at the back had turned milky. The lamp falloff keeps the depth. Sanzon was tried at 65% and went back: its dark stone parts from the dark water better with the haze. Corallium is unchanged.
- In the Ignota tanks, outline wood, stone and leaves with light from the water, return light from the bed, lift dark pigments and give the wood a violet cast. The water had become brighter than what stood in it.
- Wall and stand about twice as bright, with a seam between two doors. Still darker than the tank, version stamp and controls checked at 1280x800 and 390x844.
- Draw the room as one surface with one material. As three meshes, the front of the stand was at times drawn with the colour of the wall when pages loaded under heavy load: 3 loads of 50 before, 0 of 50 after.
- M4 Max, 300 fish, high, uncapped frame interval at 2304x1440, before and after, WebGPU then WebGL2: Nemea 5.09 to 5.18 and 6.94 to 7.12 ms, Selene 5.07 to 5.31 and 6.54 to 6.74, Vespera 5.01 to 5.09 and 6.38 to 6.50, Ryuboku 5.07 to 5.14 and 6.91 to 7.05, Iwagumi 4.91 to 4.90 and 6.40 to 6.38, Corallium 4.67 to 4.53 and 5.91 to 5.92. Compare within a pair only: the whole run was slower than the previous one. Paced at 60 Hz after the change, Nemea, Ryuboku and Corallium on both backends: 60 mean fps, 0% late, 16.8 ms worst.
- M2 and physical mobile devices remain untested.
- 2026-12-22: fish belong to the light of the tank at whole-tank distance. Three causes, found on enlarged crops. The outline of the clownfish was the clear hem of its fins, painted white on the generated plate and extracted as opaque (`hem` in its landmarks makes it 0.3; the other 39 plates measured far lower and rendered species show no outline at 60 px on dark or light). Bodies looked flat because the silver layer and the diffuse fill ignored canopy, lamp falloff and the shape of the trunk: both now obey them, with a darker belly and a bounce that grows near the bed. Chromis looked cloned because the same silver layer hid the individual tone: `vary` widens it per species. Distance stays with `medium.ts` alone: no fade in the skin.
- 2026-12-22: the owner approved the look of the fish, keeping the new version on all 35 items of the comparison page (specimen plates, clear pectorals, light at whole-tank distance). This is the baseline: compare any later change to fish skin, fins or lighting against `b0c408b`.

### 2026-12-22 | The whole tank as one photograph

- Give ryuoh stone relief with sharp crests, sampled from three sides. The old pattern was projected from one side and its contrast sat in broad soft patches, so the main slope of Iwagumi looked smeared beside crisp grass. Light from the grass and the lit pane now reaches the shaded side, and soil stains the foot.
- Let coral tissue die back in deep shade, tan in drifts and vary from polyp to polyp. Mute the blue and teal soft corals. Reef rock is grey stone with plates of purple crust, turf and a little rust, no longer purple all over.
- Shadows of fish on the scenery are almost twice as strong and also take some skylight. They were there but could not be seen.
- Brushed steel on the front of the skimmer, its shade on the panes, and more lamp light in the thickness of the glass.
- Discarded: a wider lens stop with the whole tank in view. At 3 times the blur the planted tanks looked like models. In the reef, 2.2 times gave depth but also softened the rim, since clear glass writes no depth. Haze carries the depth instead.
- Cost at 300 fish, high tier: at most 0.06 ms more per frame in Iwagumi, Ryuboku, Sanzon and Selene on both backends, one run each. The reef, four runs, showed no difference beyond the noise. Nemea and Vespera, two runs, at most 0.1 ms. Iwagumi, Ryuboku, Nemea and the reef hold 60 fps at 2304x1440 on both backends, with no late frames.
- Judged by eye beside a contact sheet of aquarium photographs from Wikimedia Commons, not measured against them. M2 and physical mobile devices remain untested.

### 2026-12-22 | Iwagumi stone without leopard spots, some corals in full colour

- The owner saw leopard spots on the new stone. Rendered with one term off at a time: without caustics the spots stayed the same, without the slopes too, without the bowl height in the colour they were gone. They were the closed cells of `scallop.ts` painted pale on crests and dark in bowls, up to five times in brightness.
- Iwagumi by day now reads `nature/crag.ts`. Relief comes from the lamp, not from the colour. Caustics on the stone are unchanged, since they were not the cause.
- Ryuboku, Sanzon, Selene, Nemea and Vespera keep `scallop.ts`: the owner approved them, and the new tile took the glowing veins away from Selene. They differ from the previous build only as much as two shots of the same build.
- Give chroma back to seven colonies of the reef (pink acropora, rose plates, cyan brain, two blue and two teal soft corals). Dead bases, tan drifts, grey rock and crusts stay.
- M4 Max, 300 fish, high, uncapped at 2304x1440, before and after, WebGPU then WebGL2, medians of three: Iwagumi 4.92 to 4.92 and 6.46 to 6.41 ms, Corallium 4.55 to 4.53 and 5.94 to 5.94. M2 and physical mobile devices remain untested.
- 2026-12-22: Umbra becomes five anatomies (spindle, eared, cloak, glass, cape) on one rig posed on the CPU, about 15k vertices. The forms read plan genes no Umbra used before, so seeds keep genes and family. Arms are integrated at constant length: scaled or bent arms looked like rubber. One phrase clock with a delay per organ replaces separate sine clocks, which fought each other. See docs/CEPHALOPOD-MOTION.md.
- 2026-12-22: in a wide frame Umbra swims across the picture and its framing leaves more room above: the old upright pose put the lit mantle against the top edge.
- 2026-12-22: large sheets (Velata, Velifera, Angelus) move roughly three to four times slower, in groups of strokes, on one clock with the margin late. The owner found them too fast and out of harmony. Rates in docs/CEPHALOPOD-MOTION.md.
- 2026-12-22: the wings of Angelus are thin frills instead of rows of lappets, which looked like pebbles. Velifera trails free silk and keeps its trunk still, since the neck used to pump.
- 2026-12-22: about half of the Velata keep the cobalt of the owner's reference; the others turn to sea green, violet or wine, and the cut of the veils differs. Eight siblings used to look alike. Genes and family do not change.
- 2026-12-22: `tools/gaze.mjs` allows half a degree of extra eye drift, because slower strokes and jets rock the head and the eyes do not correct for it.
- 2026-12-22: the microscope draws optical path and dye, then forms the image with a technique per family: DIC (lance, flow, horn), phase contrast (corona, stalk), dark field (valve, lobe, helix, globe, rotor), fluorescence (rod), confocal (chain, mitosis), tomography (phage, capsid, spindle). The electron renderer is gone: it can only show dead matter. The virus families keep an electron look as a sequence rebuilt from frozen instants, and the notes say so. Seeds keep genes and family, but an epithet describes what is seen, so five frozen names in `tools/biomes.mjs` changed with the architecture.
- 2026-12-22: six families (flow, stalk, globe, rotor, horn, mitosis) live in their own seeds, 2130000000 to 2139999999, so no older link moves. New microscope draws are shared among the four ranges.
- 2026-12-22: each microscope family declares the room its layers need, because layers go to the GPU whole. `npm run bench --seed 2130026315` (the heaviest, M4 Max, 1920x1200): 60 fps on every tier, 5.2 ms WebGPU, 3.8 ms WebGL2.

### 2026-12-22 | The land: thirteen woven families, and true siblings in the first four

- The reserved slice [0.2, 0.5) of `LAND_FORMS` goes to ten plants and fungi (Circinata, Labellifera, Rorifera, Plasmodia, Lichenaria, Conchifera, Fenestrata, Papposa, Exsanguia, Hyalophyta) and to the first three land animals (Onychopoda, Limacina, Phyllobata). `genome/landFamilies.ts` freezes the bounds. Every other land seed keeps its family.
- One loom for all thirteen (`flora/terra/weave.ts`): a specimen is one mesh in one draw call, with its tissue, thickness, gloss, breath, sway and shyness written per vertex. It is woven twice, at rest and drawn in, and the shader moves between the two. A family is only the code that says what is woven, so a new one costs no shader.
- Tissues (vein, velvet, skin, bark, paper, thallus, stone) are cut from photographs generated with Codex (`tools/tissue.py`). Procedural noise alone looked like plastic.
- Animals move by bones in world space. A planted foot stays where it is while the body passes over it. The crawler and the slug follow a closed path by length, the walker steps when a foot is left behind and its neighbours stand. Fixed cycles made the feet slide.
- Siblings differ first in habit, then in measure. A family names three to seven architectures, and the genome picks among them before it picks sizes and colours. Continuous ranges alone gave the same picture eight times.
- Nine places (`flora/terra/places.ts`) bring their own hour, weather, plate and ground. A family names those it can stand in.
- Lantern, tuft, maw and spore cases keep their matter, which the owner had approved, and gain cuts, counts, postures, liveries and places. The first specimen's look remains one of the draws.
- `tools/petals.mjs` skips woven seeds, whose petals it cannot reach, and shares the work among four processes.
- Discarded: a slime trail behind the slug (a bright ribbon stole the picture), mounds of peat on bare rock, bright glass (large faces burnt to white).

- 2026-12-22: thirteen sea families (Ammonita, Natantia, Echinus, Nodus, Serpula, Frondes, Corbis, Crinoidea, Tuba, Actinia, Medusae, Siphonophora, Radiolaria) leave the shared recipe of fingers and beads. The owner found them too similar. Each family now draws one of five to nine body plans from its creature key, so no gene moved and seeds keep genes, family and Latin name. Models and rules: docs/FAUNA-NOTES.md, part 7.
- 2026-12-22: these animals are one mesh with one tissue material instead of a body plus an instanced coat. Pigment, thickness and hardness are written per point by the part that knows its own anatomy. A texture laid over the whole animal could not follow a groove or stop at a lip.
- 2026-12-22: only animals with clear parts draw transparent. Drawing every tissue transparent cost the flower urchin its frame rate on WebGL2.
- 2026-12-22: a hollow clear shell casts no baked shade on what it holds. With it, the organs of glass medusae turned black.
- 2026-12-22: *Velella* and *Porpita* sit with the siphonophores although they are hydroids: same surface life, same colour, and a family of their own would have had to split a frozen slice.
- 2026-12-22: the mitosis sheets looked like one another, so some now close into a ring of cells round a hollow (a gland cut across, `mitosisGland`), some show mitochondria instead of tubules, and cell size varies more. In a full ring one resting cell shrinks and leaves for each one born, so the ring keeps its size for hours.
- 2026-12-22: microscope names follow the new architectures, so 120 of the 358 microscope links in `tools/specimen-labels.mjs` changed epithet (a raft of cells cannot stay "discoporosa"). Seeds, genes and families did not move. The name digest is now kept per kingdom: the sea one is unchanged, the microscope one is new.

- 2026-12-22, second round on the land, after a review of all 136 siblings: a livery is no longer an entry of a table worn as it is. The body keeps one entry, the marks are often borrowed from another, and lightness, chroma and hue drift per seed (`Seed.livery`). Two seeds that drew the same entry used to be twins. Lanterns and tufts do the same, and lose the entries that were listed twice.
- Glue on sundews gathers sky from all round instead of showing the dark ground: it looked like steel beads. A lighter mix was tried and burnt to popcorn.
- Shells are one tube on a logarithmic spiral, each whorl resting on the last, as a spire or a ramshorn. The first, wound by eye, read as a ring.
- Sprays of lanterns branch as a tree, an umbel or to one side. The spots keep neighbouring blooms apart: `tools/petals.mjs` caught the first set crossing.
- 2026-12-22: 59 of the 197 land links in `tools/specimen-labels.mjs` changed name, all of them in the reserved slice [0.2, 0.5) of the form unit: they were *sporifera* and now grow another species (13 slugs, 8 seed heads, 5 sundews and so on). The new names stay. The other 138 land names did not move. The expected land list is frozen again on this set.
- 2026-12-22: every land note counts parts of its own specimen (fronds, legs, caps, rays). The builders and the notes read the same numbers in `src/genome/landCounts.ts`, and `tools/specimen-labels.mjs` weaves each land specimen of its list and compares the note with the parts drawn. No seed changed look: the draws kept their names. Discarded: sizes in millimetres, because nothing in the scene has a real scale.
- 2026-12-22: the order of the slime moulds is *Venifera*. *Fluentia*, its first name, is also a microscope family, and a name has one place in the system.
- 2026-12-22: Crinoidea are never attached (owner). Each form gets an underside of its own: a let-go stalk, hooks, a chambered float (*Scyphocrinites*), a short tail, a winged cup (*Roveacrinus*). Arms carry their stroke in `Paint.fx` and `phase`, in three sets a third of a cycle apart, for the movement track to drive.

### 2026-12-22 | The microscope, second round (owner's choices)

- Retired means: never drawn by the shuffle, never born of a cross made on the page, never offered by the filters or a gallery. A link that exists opens its specimen as before, crosses included, and no seed, gene or family slice moves. Retired now: Catena (`chain`), Globatoria (`globe`), and the glands of Mitotica (`mitosisGland`). The rule lives in `isRetired`, `stranger`, `crossing` and `groups` (`src/genome/collection.ts`); `tools/biomes.mjs` checks it. To bring a family back, take it out of `isRetired`.
- No diatom moves by a clock any more. Gliding is a chain of random runs, halts and reversals (`Fits`), and drift, tilt and flexing are damped random walks (`Sway`), both in `src/micro/fits.ts`. In the raft each pair of neighbours has its own motor and follows the mood of the colony late or not at all, the needles are laid on a bending line, and the whole turns against what its needles do, as nothing holds it in the water.
- Lobata: cilia and inner bodies run about a third slower. Spirilla: one turn of the screw carries the cell half a pitch, whatever the speed, and both were slowed together to about half.
- Mitotica is a confocal film, so the picture is formed as one: point spread, haze from the planes above and below, shot noise per channel that grows with the square root of the light, uneven lamp and stain. Chromosomes are chains of rough lumps, the spindle is a basket with depth, and membranes vary in width and stain. The dividing sheet stays, since the new optics make it convincing; the owner decides on the page.
- A sheet of cells draws only what the eyepiece shows (`Bench.view`), and small cells carry less detail. Without it the richer cells cost three times as much on the CPU.
- Rotatoria moved from dark field to interference contrast. Dark field gave every outline the same glow, which is what looked like computer graphics. In transmitted light a clear body shows by refraction, and only the food, eggs and eyes have colour. The slides stay near extinction (grey, warm or cool), one in seven sea green: louder retardations hid the organs.

### 2026-12-22 | Sea forms, second round (owner's choices)

- 2026-12-22: Serpula, Corbis, Tuba and Actinia live in colonies on stone (owner: approved forms, but they cannot float). `src/creature/plans/reef.ts` draws the ground by seed (boulder, bank, ledge, wall, roof) as one signed distance field, finds seats that carry a foot, and sets several individuals of different age: elder behind, young in front, room between neighbours. The base follows the stone and stops at its rim. Discarded: one animal on a round pebble, which read as a paperweight.
- 2026-12-22: a colony shares a budget of 78000 vertices by the size of its members, so ten small animals cost what one large one did.
- 2026-12-22: colony builders know nothing of the specimen stage. `SERPULIDS`, `BASKETS`, `TRUMPETS`, `ANEMONES` make one individual with `alone()`; `reef()` and `colony()` make the stone and the group. The tanks call the same functions.
- 2026-12-22: one anemone form (`pompom`, after *Boloceroides*) lets go and swims: all tentacles beat down together, tips late.
- 2026-12-22: the anchored anemones draw their tentacles in to their roots at a touch, most under the finger, and open again over seconds. The old draw-in only thinned them and could hardly be seen.
- 2026-12-22: a moon jelly costs about 0.5 ms (WebGPU) and 1.1 ms (WebGL2) more than before on high. Not the arithmetic: the old motion flattened the bell, and the old code with the bell left in its drawn shape costs the same as the new. More of the animal is on screen.
- 2026-12-22: the seahorse is retired (owner: it feels forced in Ignota). Its share of the knot seeds now draws a fireworm in bristle, a sea snake that knots itself to shed its skin, or three garden eels in a plait. Every other knot seed keeps its form.
- 2026-12-22: Natantia seen again after the owner's note on the green slug. The slug on a creeping foot is gone: its seeds are now a Spanish dancer (one broad mantle that bends and ruffles) or a blue dragon (*Glaucus*, arms that are fans of fingers). Radiodont, scale worm, glass worm and isopod looked small and thin because they were drawn from the side: they are broader and roll their back towards the lens (`lie` in swimmers.ts), so scales, lobes and paddles show on both sides. Comb jelly and sea cucumber are unchanged.
- 2026-12-22: a snail's shell opens down onto the shoulders, its weight sunk in the foot, and the flesh is drawn from the rim of the mouth to the back below it, so no angle finds the mouth empty. The white patch on the shell was a lamp in the clear coat: `living.ts` lights the coat with the normal of the resting animal. Shell, neck and mantle edge stay below the gloss where the coat starts. Correcting the coat itself would lighten every land animal, and the owner approved them as they are: left alone.
- 2026-12-22: Thalassa and Galene (owner: use the new sea creatures in "magic and crazy" Ignota tanks). The reef gets its missing twin and the medusae a tank without an aquascape. Both are fixed compositions of chosen seeds, not a random stock: a crowd of specimens is not a tank.
- 2026-12-22: Galene has no natural twin. Its Nature side leads to the reef and the natural dock leaves it out, so the dock never offers an empty choice.
- 2026-12-22: in the tanks the studio creatures are baked per species with three index buffers over the same vertices, and each animal carries its own motion uniforms. Instancing was discarded for the large ones: every animal of a scene is a different species. Only the plankton is instanced.
- 2026-12-22: in Galene the current carries the small bells on tracks of their own. A free velocity field alone pushed them all to one side of the glass within ten minutes.
- 2026-12-22: the light of the Ignota sea animals grows as the lamp goes down and follows folds and edges. An even glow turned the pink colony into a flat cut-out at night.
- 2026-12-22: in the tanks a species that the studio shows as a colony on a stone (Serpula, Corbis, Tuba, Actinia) grows as single animals through `alone()`. The studio's stone was tried and dropped: a second kind of rock on the basalt, and colonies that float once it is hidden.
- 2026-12-22: a specimen is framed in the room the controls leave, not on the window (`src/ui/room.ts`). The controls are measured on the page, the largest empty rectangle is chosen (nearest the middle when it costs little size), and the film shifts so the subject stands there: the direction of view, the land and the focus stay as they were. Measured on a new specimen, a resize or a font, never per frame. A saved plate has no controls, so its subject is centred again. `tools/specimen-framing.mjs` fails when a control, the name or the edge covers the outline, or when two texts overlap.
- 2026-12-22: outlines leave out what bends or lies on the ground (arms of medusae, basal leaves of desert maws), so those kinds get more air in `measureFraming`. Glands under the microscope state their own radius and are shown whole.
- 2026-12-22: on a tall window a small land subject is shot from beyond the near edge of its ground, which showed as a pale strip at the bottom. It stands lower in its room instead (`soil` in `src/main.ts`); the ground itself is unchanged.
- 2026-12-22: the autofocus read the depth upside down (`1 - y`), so a point off the middle focused on its mirror image: unseen while subjects stood at half height, plain once they moved. It now reads the point itself, on both backends; a tap focuses where it lands.
- 2026-12-22: the version stamp sits on a dark ground of its own. A shadow alone vanished over phase contrast.
- 2026-12-22: medusae swim by one record per animal (`src/motion/bell.ts`): the stroke is computed, and speed, glide, surge and turns follow from it. The old pulse shrank every thread rigidly with the lip, because the rebuilt medusae are one tissue mesh and no longer a coat of elements. The mesh now says where each organ hangs from (`centre`) and how far along it a point is. Discarded: a rope simulation for the threads, which needs state per thread.
- 2026-12-22: box jellies beat near 1 Hz, not at the 2 to 3 Hz of the living ones: the owner wants slow and harmonious movement.
- 2026-12-22: crinoids drift, tumble, and now and then swim with three sets of arms in turn (`src/motion/arms.ts`). The bouts start after a few seconds and rests last half a minute, not minutes, so that a visitor sees one.
- 2026-12-22: `bodyPoint` takes one path per build (bell, arms, or the common one), so that a medusa does not pay for strokes it does not make.
- 2026-12-22: in the Ignota tanks a medusa is moved by its own stroke (`Bell`): travel, lean and shape come from one clock. The pulse rate follows the width each bell has in the tank, so the young of Galene beat about three times as fast as the large one. Three quarters of the mean speed is spent against its weight, or it would climb out of its station.
- 2026-12-22: in Thalassa a tap also reaches what grows on the rock: any animal there lights up, and an anemone draws its tentacles in under the finger, then opens again in a few seconds. One ray is cast per tap, on the triangles, never in the frame loop.
- 2026-12-22: every Caudata wears a livery as rich as seed 1000530, the one the owner kept: mottling over the seed's own livery (its name comes from that, so it stays legible), points of light, a crest and a belly of another colour, horns on all (`src/creature/curlerCoat.ts`). The deep ones spread from teal to violet, the others from rose to olive instead of cream. 1000530 is unchanged. Whether the family stays is still open.

### 2026-12-22 | Portraits for the picker

- Every animal has a portrait rendered by this engine, not a photograph or a drawing: what one taps is what will swim. Clear ground in linear light, because a picture cut from a coloured ground keeps a halo. WebP at roughly 20 to 35 KiB, the lace fins of the guppy and the mandarin a little more.
- Two plate defects showed at this size and are mended in the landmarks: the pelvic threads of the angelfish and the honey gourami broke where the mesh left the painted thread, and the clear hem of the clownfish goes from 0.3 to 0.12.

### 2026-12-22 | The sound of the tanks

- 2026-12-22: the water is synthesised bubble by bubble (`src/aquarium/sound.ts`): each rings at the Minnaert pitch of its radius, with the damping of a real one and a climb in pitch, about a seventh on average, that levels off. Filtered noise alone was discarded, because it is what a tap or a shower sounds like; it stays only as a low murmur under the bubbles. Nothing is recorded and nothing loops.
- 2026-12-22: it runs in an audio worklet, 0.6 to 1 per cent of one core of an M4 Max and none of the drawing thread. The worklet is the text of one pure function, so Node renders exactly the samples the browser plays (checked, no difference in Chromium and WebKit). Over plain http, where worklets do not exist, the same function runs in a script processor: development on a phone only.
- 2026-12-22: `node tools/sound.mjs [out] [seconds]` writes the files and fails on clipping, clicks, hiss, noise-like steadiness, wrong loudness or a repeat. The repeat test finds a 20 second loop at 0.85, and the tanks stay under 0.06 over four minutes.
- 2026-12-22: three characters: planted, reef, Ignota (also Galene). The first touch starts the sound unless it was turned off; a touch on `[data-sound]` is left to the button, or the first tap on it would start the water and stop it at once.
- 2026-12-22: chosen by measurement, not by ear. The owner still has to listen.
- 2026-12-22: a tank is stocked live (`stock` on the school, `restock` in `src/aquarium/tank.ts`). Only the wish is stored: every frame compares who is there with who should be, so quick clicks cannot pile up and a fish still climbing out is called back. The 300 slots never move, so whoever follows a fish or casts its shadow keeps a valid animal; a slot is used again only after its fish has left the water. A followed fish is the last of its species to go, and when it goes the view returns to the tank.
- 2026-12-22: a species nobody has seen yet is prepared before its first fish enters: skin, body one level at a time, then shaders and pipelines through `warm()` in `src/render/pipeline.ts`. While three compiles between frames it leaves its own render target set, so `renderFrame` always returns to the screen; without that the picture froze with perfect frame times, which is why `tools/aquarium-stock.mjs` also compares screenshots. On WebGL2 the very first use of a shader on a machine can still cost one frame of about 80 ms: the driver translates it at the first draw.
- 2026-12-22: fish are poured in at the surface over their group and leave by climbing through it. That is the only place where a fish changes size. The crossed fish and the residents of the reef leave with the first change of stock: a stocked tank holds exactly what was asked.

### 2026-12-22 | The shelf: the animal is the control

- Stocking happens on a strip of portraits at the foot of the tank, never in a panel over it: what one chooses and where it goes are seen together. A tap adds a group that suits the species (a shoal, a pair, one), minus takes the same group away.
- Emptying asks nothing and can be undone for eight seconds on the same button. An emptied tank opens the shelf by itself: the portraits are the invitation, so no words are needed.
- The link carries a population only after somebody changed it. An untouched tank keeps no list, so it receives richer communities when they come.
- In the Ignota seas the shelf offers only the animals each sea already has, photographed once on the visitor's own GPU, because they come from seeds and no file of them exists.
- The food button appears only where the animals of the tank know how to eat.

### 2026-12-22 | The sound of the tanks, after a blind listening

- 2026-12-22: the water was then judged by a blind listener (Astra, an audio model: unnamed 10 second mono clips, a fresh session for each, filtered noise as decoys). It called the first version too musical and rejected the hiss decoy (realism 4). Bubbles now come in clusters that detune each other, with a splash at birth, uneven attacks and decays, larger radii and more room. Final clips: planted and reef heard first as an aquarium with an air pump, Ignota as bubbles under water in a quiet place, all three realism 7 of 10. Earlier takes of nearly the same settings were heard as a stream two times in eight, and "a little too tuned" never went away. The owner's ear still decides.
- 2026-12-22: a thin continuous run of touches (`trickle`) raised realism but moved the scene outdoors, to a stream. It stays at zero in the tanks and is kept for the alternatives.
- 2026-12-22: `tools/sound.mjs --soak` runs an hour of each tank. Two near bubbles in one block once gave a negative delay, and one bad number in the room's delays silences the water for good.

### 2026-12-22 | Rich tanks: twelve species and a company for each tank

- The owner asked for tanks "ricchi di vita e diversita'": a tank showed its tetra plus three species (the reef six). Now 9, 9, 8 and 17, listed in `communities` (`species.ts`), 88 to 133 fish.
- The twelve new species were chosen for what was missing, not for number: an eel (`kuhli`), a twig (`twig`), a beak (`copper`), a head with eyes on top (`goby`), a crested dwarf (`apisto`), veils (`congo`), threads (`pearl`), a surface lyre tail (`killi`), a tiny jewel (`galaxy`), and red, orange and violet for the reef (`flame`, `anthias`, `fairy`).
- Each freshwater tank shares at most one species with another. Sanzon lost the honey gourami and took the Congo tetras, because on dark water four orange species read as one.
- Barbs, bettas and honey gouramis stay in the picker and out of the default company: the first nip long fins, a male betta lives alone.
- A default tank is now a population like any other, so the crossed fish of the studio no longer swim in the default reef: they were the only ones not drawn from a plate. They still come from a link with `stock`.
- `fish=` keeps asking for a number, of the new company.
- Membranes keyed on green came out olive: `web` in the landmarks takes the green out.
- 300 fish of the new company, tier high, 2304 x 1440: 60 fps, worst frame 16.8 ms, in the reef (17 species) and Sanzon, on WebGPU and WebGL2, as before the change. One simulated minute a tank: no fish in the rock, 13 contacts in 712,000 observations.
- Uncapped cost of a frame with 300 fish, before and after, tier high at laptop size: reef 4.1 and 4.0 ms on WebGPU, 4.0 and 3.6 on WebGL2; Iwagumi 3.2 and 3.4, 4.0 and 4.2. More species cost nothing measurable, the number of fish does.

### 2026-12-22 | Feeding

- 2026-12-22: fish are fed with `feed(x?, z?)`; sources and figures in `docs/FEEDING.md`. The food does not know who eats it, so the Ignota tanks can use the same `feed.ts`. Fish keep their usual steering and collision rules while they compete: excitement is a different goal and a short lunge, never a separate mode of movement. About a fifth of a pinch is heavy crumbs, because open-water fish otherwise finished everything before the catfish saw any.
- 2026-12-22: shrimp do not come to leftovers. They walk a fixed ring around their stone, and a second way of walking was not worth its cost in this round.
- 2026-12-22: without a point, the pinch falls near the line of sight. A phone shows a third of the tank, and food dropped anywhere was mostly out of the picture.
- 2026-12-22: the owner chose the three sounds already in the tanks: Quiete (planted), Corrente (reef), Abisso (Ignota). The alternatives are dropped.
- 2026-12-22: the tanks report every flake and every bite, and the synthesis thins them: the first flake is a drop, the others a soft patter, a crowd of mouths a few small ticks. Thinning by the clock of the sound, not of the page, lets `tools/sound.mjs` measure a real meal: 1.6 LU over the water alone.
- 2026-12-22: fish of the bed really rest. The goby lay still 0% of the time and the kuhli 8%, for four reasons: they measured the way home in three dimensions, from a home above the bed; a resting fish still copied its neighbours and gave way to every passer-by; and the lowest allowed height was above the sand near the glass, so they hung over it, sinking for ever. Now goby 35%, kuhli 22%, bristlenose 9 to 39% (130 simulated seconds). `pause` in `gaits.ts` makes a species a sitter. The motion guard lost two margins thinner than the spread between seeds (botia spacing, best shoal of the reef at 300).

### 2026-12-22 | The tank camera chooses like a photographer

- 2026-12-22: the owner found that part of the way in almost nothing was in focus. The blur was a function of zoom alone, near a real f/8 held fixed. It is gone from `view.ts` and `orbit.ts`: `photographer.ts` holds a real focal length, f-number and focus distance on a 36 x 24 sensor, with one unit equal to 10 cm.
- The aperture follows what the picture is of: the whole tank, a school with its surroundings, a fish and its neighbours, one animal from snout to tail, then the eye and the near flank. Depths come from positions the CPU already has. The ring stops at f/2.8 and f/32, so a very deep close subject is held as far as a real lens would.
- The front camera walks. It used to stay at 42 units (15 in the reef) and crop the film, so a macro had the flat perspective of a very long lens. Now it stands at f (1 + 1 / m) while the lens turns into a 105 mm macro, never nearer than 9 cm to the glass. The point under the pointer stays under it.
- The whole tank keeps its approved distance and framing. A shorter lens from nearer would show more of the side panes and change pictures the owner already chose.
- The subject is chosen while the owner composes, and held until they compose again or it leaves the picture: a fish that crosses the frame takes neither the focus nor the aperture. Empty water gives the subject up to the next animal that swims in.
- Focus and aperture move as critically damped springs, never at a fixed rate, so they start gently and arrive without overshooting.
- Leaves are not in the CPU grid. There the autofocus on the GPU still decides, limited to a slice around the depth the grid gives.
- The diver's view keeps its own optics. The specimen pages share the pipeline through new uniforms whose defaults are the old constants.

### 2026-12-22 | One row for every tank

- The dock is one row that scrolls, with fresh water, sea and Ignota beside it. The owner chose eleven more tanks, and the old dock divided its width between them: at ten a thumbnail on a phone could no longer be read. The `Nature / Ignota` switch is gone with it, because it needed every tank to have a twin.
- The three names do not filter. They bring their part of the row into view, and the lit one holds the open tank: lighting what is in view was tried, and with nine tanks all three were lit at once. Every tank stays a swipe away and nothing is hidden behind a tab. On a window of little height they leave their room to the photographs.

### 2026-12-22 | Guppies of many lines

- The owner approved the twelve new species and the four communities as shipped, with one remark: real guppies differ
  a lot from each other and their tails are not geometric.
- Eight real lines instead of one: Blue Mosaic, Albino Full Red, Blue Moscow, Vienna Emerald, King Cobra lace, Japan
  Blue, Platinum Red Mosaic, German Yellow Tuxedo. Chosen for being prized and for having different tails: fan, veil,
  double sword, lyre, flag. The old Blue Mosaic plate was the triangle the owner saw, so it was redrawn.
- The lines are not eight species. On the shelf, in links and in a shoal a guppy is a guppy; only the plate differs.
  Otherwise the shelf would fill with near duplicates and old links with `guppy:12` would change meaning.
- Lines are balanced on arrival (fewest first) rather than drawn at random, so even eight guppies show every colour.
- Tail differences between siblings are made on the vertices from traits the fish already carried: no new attribute,
  no new picture.
- Iwagumi keeps 24 guppies instead of 12, three of each line; the tank holds 145 fish.
- Cost, 300 guppies, uncapped, tier high at 1280 x 800, one line against eight, four alternating runs each on a busy
  Mac: median frame about 6.0 and 6.1 ms on WebGPU, 7.5 and 7.8 on WebGL2. Each line adds one draw and two pictures
  (0.2 to 0.4 MB to download), fetched only when guppies are in the tank.

### 2026-12-23 | Three fish of the Mediterranean cliff

- `castagnola` (Chromis chromis), `barbier` (Anthias anthias) and `julis` (Coris julis, terminal male) replace the
  tropical stand-ins of Gorgonia. They are listed as marine and belong to no reef community: the tank brings its own.
- Two marks follow photographs rather than the first brief: the lower tail lobe of the barbier is the longer one, and
  the dark mark of the julis is a long patch under the orange band, not a spot behind the gill.
- The julis pecks more and strays less than the other wrasses, which keeps it along the rock. It does not bury itself
  in the sand: that is a new behaviour, not a setting.
- Cost, 152 fish in the reef, uncapped, tier high at 1280 x 800, chromis, anthias and fairy against these three, four
  alternating runs each on a busy Mac: median frame 3.2 to 4.0 against 3.5 to 3.9 ms on WebGPU, 4.5 to 5.0 against
  4.0 to 4.3 on WebGL2.
- The owner approved the three fish, alone and together, as shipped.

### 2026-12-23 | Fish come and go as bubbles

- The owner found the climb through the surface surreal, bottom fish included, and asked for bubbles: a fish turns into a tuft where it is, and the bubbles climb and burst at the surface. New fish are born from a tuft at a random place in the water their kind swims in, no longer poured in from above. This replaces the climb and the pour of 2026-12-22.
- The bubbles (`src/aquarium/froth.ts`) are one batch of at most 1500, lit like the oxygen pearls of the moss. With hundreds of fish leaving at once each gets fewer, so the cost has a ceiling.

### 2026-12-23 | The next reef tanks start from real ones

- `docs/library/reef-masters.md` catalogues ten celebrated marine
  aquariums (fish counts from the sources, coral counts estimated by eye and marked so). The owner picks two or three to
  reproduce, and our own language for further tanks comes from those. Other people's photographs and pages stay on the
  local disk, for study only.

### 2026-12-23 | The invented animals eat slowly

- Thalassa and Galene use the food of the other tanks (`feed.ts`), not a second one. Only the eating is theirs: a flake sticks to the tissue it touches and travels along that organ to its root.
- Food moves the place an animal wants to be and leaves its stroke, its turning rate and its top speed alone. A faster approach was not tried: the brief was slow and harmonious, never frantic.
- Flakes catch on a sample of the mesh at rest, so a tentacle bent by the current may take one a little beside it. Following the bend would mean running the vertex shader again on the CPU.
- Food glows faintly in these two tanks, because in Galene a brown flake could not be seen against the dark.

### 2026-12-23 | Full screen lasts until the person ends it

- The owner lost full screen at every change of tank or between specimen and aquarium. Those changes load a page, and a
  browser ends full screen with the page and gives it back only to a new gesture: asking again after the load cannot work.
- `src/ui/travel.ts`: out of full screen a journey is the ordinary navigation it always was, so the first load, old links
  and phones pay nothing. In full screen the page stays, stops, frees its graphics and keeps its last picture; the next
  place loads in a same-origin frame behind it and is uncovered when its loader is done. One graphics context lives at a time.
- The page around owns the address bar and the history, so links, back and forward are the same with and without a frame.
  The first journey after full screen has ended is an ordinary navigation again.
- Discarded: a page that is always a frame around the app (a second document on every first visit), and changing scene in
  the same document (every module keeps state for one life per page, and all of them would have to give it back).
- Whoever adds something that outlives its page (an audio context, a worker) releases it with `onLeave`.
- `node tools/aquarium-fullscreen.mjs <url> [webgpu|webgl2] [journeys|memory]` clicks through it.

- 2026-12-23: the first picture is rehearsed (`src/render/rehearse.ts`). Drawing something for the first time built its
  shaders one after the other in the graphics process, which also puts every animation on the screen: on a cold cache the
  loader stood still for 9.7 s on the reef and 4.9 s on a specimen, whatever thread it ran on. Now the shaders are only
  ordered while the same frame is drawn, are built side by side, and the frame is drawn again until none is missing. Each
  one that finishes is a step of the loader. WebGL can only finish a shader at its first use, so there they make their
  debut a few at a time. Longest stop, cold: 33 ms on WebGPU, 170 to 480 ms on WebGL, where one skin shader is one piece.
- 2026-12-23: measure loading with `tools/loading.mjs`, which counts the pictures that reach the screen, not animation
  frames. A new browser profile is not a cold cache: macOS keeps the shaders of an application, so the tool shifts a
  constant in every shader of every run.
- 2026-12-23: the autofocus reads its 294 depths in real loops. Written out they made one shader of 300,000 characters,
  0.8 s in one piece on WebGL. Same frame time (6.9 ms against 6.8), same picture.

### 2026-12-23 | The collection: a tank is a file of data

- Out of 33 sketches the owner kept eight freshwater tanks (Keikoku, Mori, Nebari, Yamanami, Nagare, Momiji, Kohaku, Izumi) and three of the sea (Praeceps, Spelunca, Gorgonia). The dropped sketches are only in the git history. The eleven Ignota sketches are still waiting for an answer.
- A tank is one file in `src/aquarium/scapes/tanks/`: water, lamp at three times of day, ground, company, and a `build` that calls shared builders (`kit.ts`). It loads when it is opened, so the first load carries only the names in `list.ts`.
- `ready` in `list.ts` keeps an unfinished tank away from visitors. The dev server opens it anyway.
- A new tank takes the lens, sound and rear glass of the first tank it is nearest to (`kin` in `catalog.ts`): Sanzon in fresh water, the reef at sea. It has no filter pipes, no shrimp or snails and no plate tour, because all three were drawn for one precise layout.
- Colonies grow on the rock, never beside it. `anthozoa.ts` reads the visible face of the rock as a depth raster and seats every polyp on it. Sea fans grow by space colonisation in a plane, because recursive branching gave antlers.
- Rock that hangs over water (the cave, the ledges) cannot be in a map of ground heights, so fish swam into it. Its silhouette seen from the front pane now joins the map they steer by. `tools/scape-fish.mjs` swims every tank for a minute and counts who is inside a solid: nobody.
- Bark is geometry, not a texture: a trunk seen against the light shows its fissures on the outline. A living trunk grows straight, only dead wood keeps the twist of the first tanks.
- Rock gains a finer grain, and the cave a lamp beside the lens, only as the picture gets close (`post.macro`). Over a whole stone the grain showed its tile like cloth, and the shaded rock of Spelunca was plain black at full zoom.

### 2026-12-23 | Seeds that threw

- 2026-12-23: a young net of a Corbis colony may be woven of fewer knots than its vents and feet expect (it threw, 20 seeds in 2476). The vents then stand closer together; every net that already grew keeps its shape, proved by hash with `tools/builds.mjs`.

- 2026-12-23: the loader is a drawing of what is coming (the owner saw "a heap of blurred dots" in the last one). The
  distance of every point from the lens is read back once (`src/render/survey.ts`), `src/ui/etch.ts` turns it into ink
  outlines and hatching, and `index.html` draws them in a worker as the shaders get ready. Same camera, so the picture
  arrives exactly under the lines. An animal is measured while its shaders wait; the tanks are drawn beforehand
  (`public/aquarium/line-*.bin`, one small file each): run `node tools/etch-tanks.mjs` when a hardscape or the framing changes.
  Nothing under the microscope has a depth, so there only the axes are drawn: it is ready in half a second.

- 2026-12-23: a tank may name where a tall screen looks first (`look` in its scape: Izumi -2.2, Spelunca 1.4). A phone opens
  on a slice of the tank, and the middle of Izumi is open water. Only the opening uses it: `Whole` still shows the whole tank.
  Moving the lens changes the perspective, so these tanks have a second loader drawing (`line-*-tall.bin`), not a shifted one.
- 2026-12-23: an orchid bud decides whether it has a lip from the flower at rest, never from the pose being woven. The drawn-in pose closed each bud by a further 0.05, so a bud just under the threshold had a lip at rest and none when touched: 317 orchids in 5000 threw while building and left an empty meadow. Every orchid that already built is identical, proved by hash with `tools/builds.mjs`.

### 2026-12-23 | The owner's choices of the day

- Interface: the strip at first sight, the wall when everything opens (`INTERFACE-ROUND.md`).
- Loader: contour lines, in place of the ink drawing.
- Camera of the tanks: the new one, for all of them.
- The eleven tanks of the collection are approved as they are.
- Ignota tanks to build: Leuke, Amalthea, Urania, Antheia, Arachne, Euterpe, Hestia, Hyale, Themis, Gorgo. Keto is dropped.
  The sketches were bare: each needs a living, bioluminescent floor with a path of fine sand, and a back with depth.
  Antheia hangs from the rear or a side wall, never from nothing, and has half-emerged life at the surface.
- Reef masters to reproduce (`library/reef-masters.md`): Saxby, Chingchai, Dashti, Ancolie, Yaiullo, Tryc. Weast and
  Yagisawa are a maybe. Lakin is out (cluttered, little harmony) and so is Joshi (bare, like a shop).
- Life in the Ignota tanks: soft, calm, floating, slower still at night. Thalassa slows down and gains strongly coloured
  animals, yellow among them, at different heights. Galene stays. Selene, Nemea and Vespera get a few surprising neon
  accents on animals and ground.
- Last of all, once the interface is in place: the explainer page (`CREATURES-ROUND.md`).

- 2026-12-23: the loader draws lines of equal distance from the lens instead of ink. The owner chose them out of three
  played side by side at real speed (ink, engraving, soundings). Pale in front, deep blue behind, the outline first.
  `etch.ts` finds them, 20 for an animal and 26 for a tank; the tank files grew to 40 to 170 kB, since a drawing with
  every line is what was chosen.
  On land the lines are spent on the depth of the animal alone, or the ground takes them all. The name's typeface
  arrives after the drawing and moves the animal: `follow` in `genesis.ts` moves the drawing with it.

### 2026-12-23 | Eleven fish for the masters' reefs

- The owner chose six real tanks to rebuild. They ask for thirty species we lack; we make the eleven that make those tanks
  recognisable: the schools (threadfin cardinalfish, Bartlett's and red-bar anthias) and the signature fish (gem and powder blue
  tangs, conspicuous and goldflake angelfish, wrought iron butterflyfish, feminine and leopard wrasses, majestic snapper).
  Single rare fish that nobody would tell apart at tank distance are left out. Tryc's tank needs none.
- `specimen.py` no longer takes the sliver of backdrop that a steep forehead leaves between two stations for skin: on the
  snapper it showed as a purple patch above the mouth.
- They are on the shelf, not in any community: the tanks that need them name them.

- 2026-12-23: the owner approved all eleven in their second drawing (`5129102`), each beside its first drawing and a real
  photograph, with no remark left. They are final: change them only if asked.

### 2026-12-23 | The strip and the wall

- 2026-12-23: one interface for creatures and tanks: a strip of worlds and photographs, one big button, two corner buttons, and
  behind them a panel; the wall shows all 70 places at once. `src/ui/worlds.ts` reads worlds, families and tanks from the
  collection and from `scapes/list.ts`, so a new one appears by itself. It then needs its photograph and its filters:
  `node tools/wall.mjs <id>` takes both, the filters from the built scene (`src/ui/facts.json`), never typed by hand.
- 2026-12-23: a world in the strip only changes the photographs, it never travels: looking around must not cost the creature on
  screen. Surprise draws a family first, each as likely as the others and never the present one: a
  family must not be rare because its animals are rare among the seeds.
- 2026-12-23: the wall chooses its columns so that nobody scrolls on a computer, and refuses a last row left half empty. A filter
  that would leave nothing, or everything, is not offered.
- 2026-12-23: what stands behind an Ignota tank is painted once, in three planes at 1.6, 5 and 12 dm behind the rear pane, and read
  along the line of sight (`scapes/horizon.ts`): true parallax for one texture, no geometry. The last plane never repeats past
  its edge, or a tank seen from a corner shows two moons.
- 2026-12-23: living floors are instanced carpets with a habit each (`scapes/sward.ts`), so that ten floors differ in form and not
  only in colour. Their light runs in rings from one point (`scapes/pulse.ts`) and rises as the lamp goes down.
- 2026-12-23: Ignota tanks of the collection hand their settlers and swimmers to `ignota/index.ts`: feeding, touch and drift are
  those of Thalassa, never a second copy.
- 2026-12-23: Thalassa runs on its own slower clock (0.6 of real time by day, 0.38 at night) instead of a slower number in each movement, so stroke, drift and closing stay in proportion. The owner found the feeding of anemone, nautilus and crinoid too brisk. Galene, which the owner liked, does not read any of it.
- 2026-12-23: living light has one law, `nature/neon.ts`: a mask that is zero almost everywhere, a saturated hue, a breath, and the gain of `dusk` in `scapes/pulse.ts`, shared with the living floors: about 0.6 by day and 1.3 at night. The accents of Selene, Nemea and Vespera (`nature/lumina.ts`) use colours the rest of each tank does not have, few enough to count. A first halo that lit the water behind them washed the whole tank and was cut to a trace.
- 2026-12-23: the owner approved the calmer Thalassa (crinoid, anemone, nautilus, whole tank, by day and at night) and the neon
  accents of Selene, Nemea and Vespera as they are, with no remark.
- 2026-12-23: when the pointer is over open water the lens focuses on the stone or wood nearest to it, not half way across the
  tank. Halfway was right for a hill of stone, wrong between trunks (Mori) or above a roof (Izumi), where it left all of a close
  picture soft. On an edge the focus rests a little way in: the grid of solids is only good to about a centimetre.
- 2026-12-23: every Ignota tank of the collection carries two or three animals of a middle size (1.1 to 1.8 dm) between its small ones and
  its subject, and one strongly coloured animal low down. The owner approved Leuke but found it "all small ones". A plain spindle such as
  1003046 reads as a slug from near, so the middle ones are bells, shells, crinoids and umbrae.
- 2026-12-23: the six reefs built after the masters (Nemus, Conca, Copia, Turres, Aurea, Tapete) follow the layout, the share of each kind of
  coral and the stocking noted in `docs/library/reef-masters.md`, with our own geometry and our own names. No photograph is in the repository.
- 2026-12-23: a rock never stands on clean sand. `rock.scree` strews what fell off it round its foot, large pieces close and small ones
  far. An outside eye (Codex, neutral file names) called the trunks of Nemus and the towers of Turres "ornaments set on the floor".
  We did not follow it everywhere: the owner chose the layouts of the masters, so the two green heads of Tapete and the clam in the
  middle of Conca stay, and only their size, spacing and repetition changed.
- 2026-12-23: `tools/bench.mjs` does not take the GPU lock by itself, and a run beside another GPU job means nothing. Numbers for the
  collection come from runs that hold `/tmp/ignota-bench.lock`, one tank at a time.
- 2026-12-23: a pass that draws once and keeps its picture must not trust a rehearsal. The low tier draws the crevice map one time,
  as a white texel; since the loader rehearses the first picture with shaders still in the making, that one drawing was left out
  and the map stayed black: tanks at a tenth of their light, specimens at none. `renderFrame` asks for it again until
  `settled()`. `node tools/tiers.mjs dist` compares the light of the tiers, and `--fall` lets the pacer go down and up by itself.
- 2026-12-23: the reefs after the masters are stocked as their own tanks were, with the eleven species drawn for them. Those lists mix
  oceans, which section 10 of `docs/AQUASCAPING.md` forbids: here the source is a real tank, not a real place, and the rule keeps
  holding for every other tank. The threadfin snapper keeps near the bottom, so Aurea leaves its sand open between the two hills.
- 2026-12-23: the pacer does not judge a tank while its shaders are being built. Every frame is late then, and a capable phone with a
  slow first visit opened at the low tier and 0.6 of the pixels, then took more than ten seconds to climb. It now opens at high; a
  phone that is really too weak goes down to low in about three seconds. Loading takes as long as before.
- 2026-12-23: bottom fish go in among the stones for a crumb. The wall that keeps fish out of the rock stands at z 1.4 to 2 near
  the bed, while food settles at z 0.4 to 1.7, so nearly every crumb lay where they could not go. For food they follow the height
  of the ground instead, if the way has no steep step, and a steep stone turns them aside. Whoever lives on the bed also measures
  the distance home along the bed, or a fish that does not hop never pecks.

### 2026-12-23 | The fish of the masters, second pass

- 2026-12-23: the owner passed all eleven ("Va bene così") for the masters' tanks, on condition that each is checked again against
  references: "balanced and similar to the original", not a contest of natural history. All eleven plates were drawn again after 17 to
  24 more photographs per species. Ids, names and sizes stay the same.
- 2026-12-23: the photographs prove his remarks right. `conspic` and `daedalma` are rectangles: dorsal and anal end in an upright rear
  edge and carry the livery. The dots of `gem` fuse into broken lines. The black fins of `goldflake` end in round paddles. `leopard`
  has a short blunt head. `redbar` has one crisp bar between two zones. `snapper` feeds over sand, though schools also cross open water.
- 2026-12-23: three marks of a plate, all off by default, so no fish already approved changes: `neon` (blue marks return more light
  than pigment: `femina`, `threadfin`), `clear` (flesh that lets the tank show through, painted into the coverage of the relief) and
  `dense` (black fins that no light crosses: at 98.5 % a white coral still showed behind them).
- 2026-12-23: `snapper` and `leopard` live on the bottom now, as the owner asked for the first and as both do in life. They eat only
  what has settled, so not at every meal: in three simulated feedings of 104 fish they took 5 crumbs of 273.

### 2026-12-23 | Doors, drawer, and the sixteen tanks approved

- 2026-12-23: two doors at the top of every screen, Creatures and Tanks, each with a menu of four cards, and the strip turned into
  a drawer that folds. People told the owner that they did not see how to go from a creature to a tank: six words of equal weight
  at the bottom did not say that there are two sides (`docs/INTERFACE-ROUND.md`, "The doors and the drawer").
- 2026-12-23: the kinds in the menu are groups of outlines, not photographs, on the owner's idea: a photograph shows one animal and
  reads as a choice of that animal. The microscope has no depth to draw from, so there the distance from the colour of the field
  stands for it; land specimens are cut at the height of their moss.
- 2026-12-23: the owner approved all sixteen new tanks on the review page.
- 2026-12-23: the framing measures a creature once per lens, in the pose it is first seen in. It measured the pose of the moment, so
  the same animal came out at another size when its typeface arrived or a control moved, by up to a quarter for a snail that had turned.
- 2026-12-23: the doors stay when the other controls leave a quiet tank: the owner asked for something always at the top.
- 2026-12-23: the first touch in a tank holds one frame for about 150 ms. A profile shows that it is not the menu: it is `new AudioContext`,
  the browser opening the sound device (`aquarium/sound.ts`), once per visit and as before this round. Opened earlier, it would be refused.

### 2026-12-23 | The six reefs, second pass

- 2026-12-23: the owner on Nemus, Conca, Copia, Turres, Aurea and Tapete: "bellissima, come per tutto, falla figa e perfeziona e pubblica".
  Layout, stocking and light stay as approved. Only what was weakest beside the masters' photographs changed.
- 2026-12-23: these six have stony corals of their own, in `scapes/madrepore.ts`. The Acropora of the first reef makes a larger colony by
  making its branches thicker, so from near a bush read as a few lumpy sticks. Here a branch has one size and a larger colony has more
  of them. The first reef keeps its own forms and is unchanged. `Colony.sparse` is gone, since nothing used it any more.
- 2026-12-23: `Colony.crisp` shows the cups of the skeleton instead of drifts of dirt, and gives a coral part of its own colour back
  under blue light. The amount follows how much bluer than red the lamp is, so it is nothing by day and in the evening.
- 2026-12-23: the yellow coral of Aurea was drawn again: 59 small sheets that curl towards the glass in six storeys, instead of a few
  large bowls that looked torn. The anemone before it is orange, as in the master's tank.
- 2026-12-23: `kit.recruits` plants young colonies on faces of rock a visitor would see bare, and `Look.mantle` lays three encrusting
  corals over the stone itself. The masters show almost no bare rock.

### 2026-12-23 | V2, the light in the tanks

- 2026-12-23: the owner calls what is live a first draft and leaves the choice of what to improve to us. The first thing is light. Against
  26 grand prizes of the IAPLC contest and 11 of ADA's own plates our tanks had the right hue and saturation, but near contrast was
  half of theirs and almost nothing in the frame was close to black.
- 2026-12-23: `sunprint.ts` photographs the scenery from the lamp every eighth frame. That one picture gives shadows that are sharp at
  the foot and soft far away, light that takes the colour of the leaf it crosses, and colour thrown back by what stands near. It is
  read once per pixel of the finished frame (`relight` in `pipeline.ts`), so a thousand leaves cost what a bare floor costs.
- 2026-12-23: the haze is gathered at half resolution, with the same picture saying where a shaft is cut.
- 2026-12-23: `darkroom.ts` holds the print of every tank, for the page and for the sketches: more near contrast, a paper white screen.
- 2026-12-23: rows of the page count from the top, the world counts from below. The first version of `relight` read a mirror image of the
  tank and still looked better than before. A straight line across the stones of Izumi, at half the height of the picture, gave it away.
- 2026-12-23: with the light the right way up its strength was set again, in two kinds of water. Plants stand in the open: sun 1.4, shade 0.3.
  A reef lives under its own roofs: sun 1.6, shade 0.5, and its shadows are lit by the water around, so they turn blue and not black.
- 2026-12-23: a lawn grows in cushions of about 4 cm with dark gaps between them, and its blades open away from the middle of their cushion.
  It was one even pile in one green, which is what gave it away as a carpet. Same number of blades.
- 2026-12-23: stone wears its relief twice, the second time at a third of the size, so it stays crisp when a whole tank is in the frame.
- 2026-12-23: the mantle of the giant clam is drawn per pixel. Colours kept at the corners of the mesh broke into steps from near.
  Its shell is cream and rose with five folds and a lip for every season: white with an even stripe looked like chrome.
- 2026-12-23: the underside of a table coral is a fan of branches grown together, forking outwards. It was a smooth cone with a woven tile.
- 2026-12-23: a script that waits for `/tmp/ignota-bench.lock` must also catch SIGALRM and SIGHUP. One that was killed by a time limit in the
  second it took the lock left it behind, and every other job stood still for ten minutes.

### 2026-12-23 | V2, the vessel: room, water surface, glass

- 2026-12-23: a tank stands in a room now, not in the dark: a wall, a cabinet, a floor and a lamp on wires, lit only by the tank, its lamp
  and a window out of the picture that changes with the hour. The room is not built but traced, one ray a pixel on the far plane, so it
  fills any screen from a phone to a very wide one, and costs only where the tank leaves the picture free.
- 2026-12-23: from the front the surface is what it is in a real tank, a mirror seen from below. It reads the frame already drawn, along the
  sight line that each wave bends down, so the plants and the fish of this moment are in it. The baked and the live mirror pass that made
  a grey strip are gone.
- 2026-12-23: the lamp steps aside when the lens looks down into the water. It leaves no depth: while it faded it cut its own shape out of
  the surface.
- 2026-12-23: seen from above, the lamp on the water is broken by wavelets a finger wide into short glints with soft ends. One unbroken
  line per bar read as a white crack.
- 2026-12-23: the edges of the panes are paler, a low-iron aqua, and take their light from the water beside them. Dark jade edges with an
  even white line round them read as a drawing.
- 2026-12-23: a lit screen has a soft heart and dies towards the corners, and the scape throws a wide shade on it. The hues are the approved
  ones. The heart is kept low on the pale screens, because the new print already takes them close to paper white.
- 2026-12-23: from below the table top the cabinet is drawn first, just past the near plane. That depth is measured from the projection,
  because WebGPU counts depth from 0 and WebGL from -1: with a fixed number the tank showed through the cabinet on WebGL.

### 2026-12-23 | V2, the sea studio: glass, veils, stone

- 2026-12-23: sea flesh is lit from behind too. The shadow map is read a second time from the far side, which gives the thickness the light
  crossed, and what comes through fades with it. Only materials marked `letThrough` pay for it: the land is untouched.
- 2026-12-23: veils and frills blend and no longer write depth while they do. Whole sheets are drawn far to near, and a last pass writes only
  their depth, for the lens. Hard steps of tone where two sheets crossed were the depth test cutting one of them.
- 2026-12-23: the sea angel is glass, with its gut inside. Its depth is written after the wings, which root in the flank: with the usual order
  the body cut them into a white plate. A wing is nothing at the root and brightest at the rim.
- 2026-12-23: a jelly's bell casts no shadow of its own on its inside, so the canals and the gonads are lit through the glass.
- 2026-12-23: the stone of the sessile families takes no wrap, no sheen and no frost: light crossing its rim drew a pale outline round it. Its
  underside is lit by the water instead, so it ends in blue and not in a cut-out. It carries crusts and small settlers.
- 2026-12-23: `tools/builds.mjs micro` builds sea bodies for microscope genomes, which the page never draws (`micro/scope.ts` does). A change
  to a sea plan shows up there as changed seeds and means nothing for the microscope.
### 2026-12-23 | V2, the twelve Ignota tanks

- 2026-12-23: `habits.ts` models fifteen habits of small life, each a form of its own at three distances, and `carpet.ts` draws them. The
  floors had one tuft in several colours. Compositions, characters and colours that were approved stay.
- 2026-12-23: every tank has one slow event of its own (`moment.ts`), the first within half a minute, then every 64 to 96 seconds: a light that walks the spiral of Amalthea, spores from the crown of Leuke, a signal along the harp of Arachne. Nothing announces it.
- 2026-12-23: the shell of Amalthea is a real coil (`shell.ts`) that lies against its last turn, with a room inside. A lit inner wall
  read as a plate on a cut pipe, so the mouth goes dark with depth and keeps its nacre near the lip.
- 2026-12-23: the silk of Arachne is a third as thick as in the first try, pale gold, with small drops as the bright points. The first
  try was thinner than the old cords on paper, but orange and unevenly spaced, and read as rope. Colour and spacing make a veil, not width.
- 2026-12-23: a thread is never drawn thinner than about a pixel, or it breaks into dashes from the room, above all without multisampling.
- 2026-12-23: growth can hang from the front edge of stone (`hangs` of a sward). On slanted stones it lay half buried and looked like
  dashes, so only the upright basalt of Euterpe wears it.
- 2026-12-23: a tank with a world of its own takes the colour of its shadows from its own water (`Water.cast`), at half the strength of the
  sea, because its lamp has tinted the shade already. The blue of the reef turned pale bark blue and was wrong in amber water.
- 2026-12-23: behind the front pane the soil runs on under the sand in an uneven wedge about half a unit wide, mixed grain by grain. The
  colour of the floor above used to go straight down and left a ruled vertical line. This is in `ground.ts`, for every tank with a path.
- 2026-12-23: the far bells of Galene are drawn on the rear pane. They give the drum a back for the price of a few waves per pixel.

### 2026-12-23 | V2, the land in the studio

- 2026-12-23: behind a land specimen stands a far world drawn once per specimen into a 1024 map (`distance.ts`): trunks, blades,
  shafts and points of light, each layer melted by its own circle of confusion. The depth of field never touches the backdrop, so
  the discs have to be in the map. It costs one reading a pixel; the old row of blurred leaves was the same behind every seed.
- 2026-12-23: the land floors are pictures of our own (`tools/floor.py`: litter, scree, silt, each with a relief), loaded with the
  first land specimen. The noise they replace cost more per pixel and never read as soil.
- 2026-12-23: a land place has one strong sun over the whole floor, and its `fill` is a share of that sun (0.10 to 0.18), given back
  by the sky and by the ground in their own hues. Less left undersides black; more, tried first, washed the cast shadows out.
- 2026-12-23: the sky a body hides from the ground is a 128 px map seen from above (`shelter.ts`), its mips read as contact, belly
  and crown. Screen-space occlusion alone lost the touch of a foot under the blur.
- 2026-12-23: `Weave.dress` gives every soft skin its down (one triangle a hair) and its dew (small lens drops), drawn from their
  own salt. The land meshes therefore changed, seed for seed the same specimen with the same parts (`specimen-labels.mjs`).
- 2026-12-23: poles of woven shapes took their normal from the opposite side of their neighbours: that was the dark navel on every
  stone. The fan of triangles round the pole now gives it.
- 2026-12-23: living colour is compressed by its brightest channel (`living.ts`). Under the stronger sun pale and vivid skins
  clipped to one flat tone and lost their relief.
- 2026-12-23: the far world of the land is baked again until `settled()`: a rehearsal leaves out what has no shader yet, and a specimen opened by link kept 4 or 9 of its 12 layers. Its shapes go through two lasting meshes, because a new mesh each time orders its shader again and the rehearsal would never end.
- 2026-12-23: the land's photographs close into a ring in the bake (the last eighth over the first), so no seam stands behind the specimen when the visitor walks round it. The tiles stay as they are on disk.
- 2026-12-23: the bed is shaped in the carpet's own frame (`onCarpet`), turned by `LAND_TURN` as the garden is. In the world's frame the hills lay beside the moss grown for them.
- 2026-12-23: how near a lawn or a bead is drawn follows the height of the picture (`6.36 / view.span`), not the zoom: a phone held
  upright shows the tank small at zoom 1 and was drawing it as a close-up.
- 2026-12-23: the lens of the orbit stays above the floor of the room, and the wall dissolves when the lens passes behind it.
- 2026-12-23: veils are sorted in strips of eight rows, and only after the view has turned: whole veils sorted as one crossed wrongly.
- 2026-12-23: animals that settle on a plant (`lodger`) are taken off before the plant is planted in a tank: they pulled its foot off the ground.
- 2026-12-24: the glass as seen from inside and from the side is built and warmed right after a tank opens. Built at the first dive,
  it could stop the picture for half a second on a busy machine.

### 2026-12-24 | V2, the leaf walker

- 2026-12-24: a leg is six bones (coxa, femur, tibia, three of the tarsus) woven by `terra/legs.ts`, and it is cut to its own body
  before the first step: `Roof` samples the underside of the disguise in both poses, `fitLeg` keeps the lengths whose whole leg stays
  under it, or beyond its rim, over all the ground the foot may use. Correcting a leg on the way, frame by frame, always
  found a pose that jumped; a leg that cannot reach the leaf needs no correction.
- 2026-12-24: when no leg fits, the disguise is lifted by steps of 0.03 on a neck of the insect's own skin, no more than needed. The bloom
  now opens upwards with its gap over the head: facing ahead, its lower petals hung exactly where the hind legs walk. The clod sits on a broad
  body. Colours, petals, leaves, cups and every earlier draw are the same, seed for seed.
- 2026-12-24: legs step by rules, not by a clock (`Walk`): a foot lifts when it is far from home, never beside a neighbour in the air, sooner
  when the one behind has landed. A swing always lasts about the same, so slow walks come out as a wave and quick ones as
  alternating halves. The feet in reach hold the body back, never the other way: that is why nothing slips.
- 2026-12-24: the winged seed is a harvestman, so its second pair of legs feels the ground instead of carrying weight. It still counts among the
  legs of the label.
- 2026-12-24: `tools/gait-check.mjs` is the judge of a walking animal: 1% of the body's length for a leg in a body, the socket apart, 1.5% in
  the ground. It reads both poses, three touches and every joint. Feet ask `groundAt` at every step and keep no height.
- 2026-12-24: on leaves, twigs and bark a foot lies on the highest thing under its whole length, hooks and heel alike (`Walk.settle`, `bed`), chooses the
  most even of thirteen places, and is lifted by whatever it meets in the air. The walker's `way` is every place it may
  make for, as wide as its feet reach: a log closer than that would push a knee through the leaf.
- 2026-12-24: the walker turns about its feet, so its patch is measured there and not from the middle of the body, and at the edge it turns on
  the spot. Before, long twigs strayed three times farther than their patch, out of the frame and into the logs.

### 2026-12-23 | Crawlers

- 2026-12-23: every leg of a crawler steps on its own (`crawlerGait.ts`). A foot stands on one spot of the real ground until its turn, flies to the
  next one, and never passes the foot in front or behind: the places are numbers along the path, so the order holds by construction. The
  old legs hung from the body on a sine, slid 5 to 13% of a body length in stance and stood 2 to 5% deep in the ground and in one another.
- 2026-12-23: each form walks like its model. Velvet worms lengthen with speed while the share of time on the ground falls (Full 1997,
  polypedal.berkeley.edu), their two sides are loosely tied (Oliveira et al. 2019), swings run from tail to head and neighbours never swing
  together ("Universal features in panarthropod inter-limb coordination", ICB 2021). Millipedes move pairs together in a dense wave (Manton
  1954; Garcia et al. 2020). Centipedes let the wave run backwards, stand about half the time and sway the body with speed (Anderson,
  Shultz and Jayne 1995). Woolly ones hump over a lifted pair like caterpillars. Plates, coxae and paranota follow the flat-backed millipedes
  (Pachydesmus, lanwebs.lander.edu).
- 2026-12-23: which of the two a plated crawler is, centipede or millipede, is a new named draw (`habit`). Every older draw keeps its name and value.
- 2026-12-23: the length of a step is worked out from the room on the inner side of the sharpest bend, the thickness of the leg and its lean, and
  for jointed legs from a knee that must stay under the edge of its plate. The rail lost its tightest bends (60% of its two waves): on
  a radius of a third of the body no stout leg has room to stand.
- 2026-12-23: what drives the body (load, search, crouch, curl) goes through two filters in a row. With one, every start was a jump of 2% of the body in a frame.
- 2026-12-23: a species may refuse dew (`dew`). Beads on a walking animal showed the dark floor through them and read as holes.
- 2026-12-23: `tools/crawl-check.mjs` measures the forms part by part (skin, plates, frills, wool, feelers); `tools/gait-check.mjs` judges legs on the real mesh.
- 2026-12-24: the height of a crawler's flight is settled when the foot leaves: it is as high as what lies between its two footholds asks for, and
  a foot comes down where its neighbours let it. The height used to follow the ground right under the moving foot, so on the furnished floor a
  foot that crossed a twig jumped by 5% of the body in a frame. For the same reason the body rises before what it is about to pass, a
  feeler looks half a joint ahead, a soft sole drapes over what lies under all of it, and a jointed leg nears its full reach little by little.
- 2026-12-24: a claw may land up to a sixth of a step before or after its turn asks, where its shin stands free of a leaf's raised edge. Soft legs reach no
  further out than the sharpest bend leaves room for: the long legs of a few spined seeds shared one spot on the inner side, which 24 seeds had not shown and 200 did.

### 2026-12-24 | V2, the ground under the animals

- 2026-12-24: `footing.ts` is the only answer to "how high is the ground here": the bare floor plus whatever was laid on it, read from
  the woven triangles into a lattice. Feet, moss, stones and leaves all ask it. What stands and cannot be walked on is in `obstacles`.
- 2026-12-24: the places of the animals are furnished at true scale (`setting.ts`, about 4 cm to a unit): a fallen leaf is as long as the
  animal, a twig is a log. The carpet alone, however fine, read as a lawn seen from the air. All draws are new names starting with `e.`.
- 2026-12-24: a scene is composed from the opening frame: a clear stage, one large thing behind it on one side, low things in front, a few
  out of focus near the lens. Things that stand are moved straight out until they are off the way the animal declares (`Species.way`).
- 2026-12-24: a dry leaf is stiff. What lies under it lifts it in a gentle slope (a distance transform over its grid). Taking the higher of
  leaf and ground at each vertex was tried first and folded the leaf like paper over every twig.
- 2026-12-24: what an animal's place grows is the place's to say, not the family's: no moss on the desert pan.
- 2026-12-24: the opening view of land animals is lower (0.62 of its height), so the far world, not the floor, stands behind the antennae.
  Plants keep theirs.
- 2026-12-24: `Place.beast` changes the light when the subject is an animal: more light from behind in the dark places, and more fill. Under an
  animal the sky lost is held at 0.26 (`bounce` in `shelter.ts`): the dark patch under a long belly had gone black.
- 2026-12-24: feet and bellies also take some of the sun (`planted` in `shelter.ts`): with the sky's share alone a leg stood on the
  picture and not on the sand. A claw is a texel or two of the map, so the steps start low.
- 2026-12-24: the stub of a branch is woven on the trunk's own skin and turns away from it. A tube pushed into the trunk, even flared,
  read as a cone hung in front of it.
- 2026-12-24: things with a stem keep out of the reach of the feelers (`Species.way.feel`, `Kit.stand`): the ground function knows only
  what can be stood on, so nothing tells a feeler that a stem is there. A branch stub that would lean over the way leans back, or is not there.
- 2026-12-24: a woven mesh carries a second, thrifty set of triangles behind the full one (`Weave.geometry(true)`: every second row and column,
  no down, no dew). The low tier draws the places with it, its shadow maps the animal too, and the shelter map always. No vertex is added.
- 2026-12-24: moss bends where an animal stands and a track stays for about half a minute. Both read the map from above (`shelter.ts`, now 256
  px, and only for what has `userData.tread`), never the bones, so any animal that casts a shadow has them for free.



### 2026-12-24 | V3, the arthropods of the water

- 2026-12-24: isopods, trilobites and radiodonts have joints (`motion/rig.ts`, `motion/crust.ts`). A sine in the vertex stage shears a leg;
  now the CPU turns 70 to 125 bones a frame and the shader reads two of them a vertex, from one small uniform array. The bones sit in the
  `centre` attribute, which only these animals read that way: `rig.way` is 0 for every other body and its path is the old one.
- 2026-12-24: nothing is pushed out of anything afterwards. Each leg has a plane of its own, fanned out along the body; how high its root may
  lift is searched at birth against the inside of the plates, and how far it may swing is worked out from the gap to the next leg and the lag
  between the two. `tools/crust-check.mjs` measures it with the page's own code, and takes `--root=` for the numbers of an older checkout.
- 2026-12-24: legs beat one after the other from the tail forward, as in every row of crustacean legs that was filmed: the lag is 15 to 25% of
  a cycle in swimming krill and mantis shrimps (NSF PAR 10343188, 10295717, 10189894), and the power stroke is shorter than the recovery. Where
  broad plates stand closer than they are long (the swimmerets of an isopod) the lag is 9%: a longer one drove each through the next.
- 2026-12-24: the lobes of a radiodont carry one travelling wave, with the lag along each lobe as well (Usami et al. 2003 swam
  a model of Anomalocaris with such a wave). The hind edge of every lobe lies under the front edge of the next, on both sides alike.
- 2026-12-24: a rolled trunk turns the legs of its two ends against each other, so every leg swings back by as much as its plate has turned.
  Found by the check over 60 s: in 96 of 200 animals two legs met by more than 1% of the body, mostly just after a touch.
  Samples shorter than 20 s end before the touch and do not see it.
- 2026-12-24: the plates are rigid and slide. Only the soft body under them bends, and hardly at all backwards, where hind edges would meet.
- 2026-12-24: the cirri of a goose barnacle are curls (way 2): each lies on a circle, one row of the array says how far it is rolled, and its
  hairs turn with the place they stand on. They uncurl slowly and snap shut (Crisp and Southward 1961); Lepas holds them open, Pollicipes beats.
- 2026-12-24: a cirrus leaves its shell in the plane of the slit and splays only beyond it; to go in, the fan folds flat and small first and
  rolls up after. Curled and drawn in at once, as tried first, it came out through the flanks by a third of the shell's height. `elbowRoom`
  gives each pair a limit when the whole colony stands, because its clusters know nothing of each other: about 3% of the pairs stay in.
- 2026-12-24: in the tanks these three keep the plain sway (`tissueMesh` without `rigged`): a tank draws many animals at once and one array of
  joints serves one animal. They stand far from the lens there.
- 2026-12-24: the shrimps of the tanks plant their feet (`grazers/limbs.ts`). A foot stays where it is on the real stone or sand, lifts when it is
  stretched if the legs beside it stand (the rules Cruse found in crayfish and stick insects), and takes the same short time at any speed. Before, the feet followed a wave and slid.

### 2026-12-24 | V2, the photographer's eye

Study and sources: `docs/library/nature-photography.md`.

- 2026-12-24: the camera goes round a sea animal until its head is 17 degrees toward the lens, and the lamps go with it. Turning the animal
  instead would have changed its behaviour; leaving the lamps would have put half the seeds in their own shade.
- 2026-12-24: land animals are not walked round: a land scene is composed from one side. There the lens only comes down to the animal's level.
- 2026-12-24: room before the gaze is asked of `placeInRoom` as part of the subject's width, so no control can ever stand in it. Upright phones get
  5% instead of 26%: there the width is what limits the size of the animal.
- 2026-12-24: a walking animal is framed by its body (`Creature.subject`), not by the ground it may walk on, and the camera follows its middle
  with a delay of 0.9 s. The bones move only in the shader, so the family writes the hint; nothing it draws changes, and no seed does.
- 2026-12-24: at the opening frame the plane of focus is computed from the eye, close up it is read from the picture. The autofocus alone settled on
  whatever fin or leg passed before the eye.
- 2026-12-24: the print bends into black instead of being cut, and colour pales on the shoulder. Tanks share the print.
- 2026-12-24: glass and flesh have different light (`MANNERS`). Colour fringing and diffraction were studied and left out: they cost sharpness.
- 2026-12-24: bench, high tier, 1280x800 at 1.5, old and new builds interleaved on a loaded machine. Seed 14, WebGPU median 3.9 and 3.9 ms against 4.5 and 3.9;
  WebGL2 7.0 and 4.9 against 7.3 and 4.9. Seed 1002009, WebGPU 11.7 and 11.8 against 12.8 and 14.2; WebGL2 was too noisy there to compare.
- 2026-12-24: an animal that walks is held sharp for half its length each side of its middle (`post.slab`), as a focus stack would. A smaller
  aperture would have sharpened the background too. Close up the zone closes and the eye leads again.
- 2026-12-24: a white card beside the lens (`landStage.ts`, `holdCard`) returns a little sun to the face of a walker lit from behind. It is a term
  of the sky light round the head, not another lamp, and the place keeps its own light.
- 2026-12-24: the look tools lock the pacer at full resolution. Their slow clock made it drop to 0.6, and stills were judged soft for that.
- 2026-12-24: a tap holds the picture: the frame is no longer composed again while the visitor walks round, and with reduced motion never by itself.
  When the room changes (drawer, window) the held picture and its point of focus move with it. `node tools/camera-check.mjs` proves it on the CPU.
- 2026-12-24: from the far side of a land scene the lowest height of the lens rises (0.13 to 0.51 of the distance between 75 and 110 degrees), to look over
  what closes the scene behind the animal. Fading the furniture or stopping the hand were the alternatives; walking round is part of the pleasure. (Superseded the same day: see the lane, under "The land from every side".)
- 2026-12-24: from behind, the focus lets go of an eye the head hides, and reads the surface that is seen.
- 2026-12-24: the soft box mirrored in the eyes, and the dapples of shallow water, turn with the lamps (`box` in `water.ts`): they were fixed in the world.
## How the fish behave (2026-12-24)

Study and figures: `docs/library/fish-behaviour.md`.

- 2026-12-24: fish keep apart by the shape of their bodies (`nature/bodies.ts`), not by a ball round the middle. The ball let long fish
  cross nose to flank 17 to 37 times a minute in the four first tanks; `tools/aquarium-contact.mjs` now counts none to four.
- 2026-12-24: the solver reads the hour from the lamp (`dusk()` in `stream.ts`) instead of being told by the tank: whoever turns the lamp
  down gets a night, in every tank, and nothing had to be passed around.
- 2026-12-24: in the dark kicks become slower and rarer. Rummy-noses measured at 0.5 lx kick more often and shorter; on screen that read
  as nerves, and a tank at night has to rest the eye.
- 2026-12-24: breaths, cleanings and parades come two to four times as often as in nature. At the true rate a visitor of five minutes
  would see one, and never the same twice.
- 2026-12-24: apistogramma, ram, damsel, royal gramma and flame angel have a place of their own and no longer travel with a pod.
- 2026-12-24: two fish in parade stand at an angle to the glass and half a length out of step. Square and level, the near one hid the far one.
- 2026-12-24: only a cleaner with its client and two in parade may stand closer than the old ball allows. A chaser may not: without
  its ball it brushed through its quarry. `aquarium-stream.mjs` and `aquarium-feeding.mjs` judge those two kinds of pair by their bodies,
  because their middles are close on purpose; every limit is as it was.
- 2026-12-24: every fish keeps a berth of its own when it steers past another. One margin for all spaced a crowd like a lattice.
- 2026-12-24: a school that leaves goes as it stands, each with its place in it, and stays in order a while after it arrives (`order` in
  `rites.ts`). Fish that each chose a spot at the new home crossed on the way and never lined up. Rest and food keep the loose shoal.
- 2026-12-24: the room between two fish depends on the pair (`temperament`): friends stand close, others do not, and 14 discus stop
  standing like a grid.
- 2026-12-24: a fish called out of the tank drops its partner on every step of its fade, not once at the call: pairs still formed in between.
## Fish under the macro lens

- 2026-12-24: a fish starts where its lips have a third of their height, closed by a parabola (`cast.ts`). The plate's outline ends in
  the cleft of the mouth, and the loft drew that as a thorn on every snout.
- 2026-12-24: the edge of the gill cover is read by eye on each plate (`cover`). An automatic fit chose bars and stripes instead.
  Eight plates show no edge: they keep the common curve and get no dark slit.
- 2026-12-24: the eye turns by moving the picture of the iris inside its rim, not the mesh. The two lines on it are the tubes of the
  lamp, mirrored by a dome that is the same at every mesh level, so nothing pops when the lens comes near.
- 2026-12-24: structural blue goes to violet only with the angle. Side on, the hue is the one that was approved.
- 2026-12-24: a lattice of scales over every species was tried and taken away: it fought the scales already in the relief of the
  plates and looked like tiles. Only the clownfish, whose plate is smooth, has one: a soft shade under each free edge, no gloss.
- 2026-12-24: mouth and gill cover beat 0.7 radians apart, from one function (`breath.ts`) read by the mesh and by the skin.
- 2026-12-24: where the last rays of a fin lie along the stalk of the tail, the web is held by the body (`free` in `cast.ts`). It wears
  the skin of the stalk, and the raised fin of the clownfish carried white shards of it away. The skin along back and belly is drawn
  a few pixels over the edge, where the plate still holds a trace of its backdrop.
- 2026-12-24: the outline of the betta climbed its fins at the stalk and drew a slab of scales between them: `stalk` holds it earlier.

### 2026-12-24 | V4, the soft animals of the sea

- 2026-12-24: a touched tube worm goes into its tube (`motion/den.ts`). Before, the crown shrank where it stood, and came out for all worms at
  the same moment. Each vertex carries the direction, bore and depth of its own tube in one number, so no attribute and no texture was added.
- 2026-12-24: the number stands above 1000 in the slot that says where along the body a vertex is, because the tanks fold whatever is at or below
  zero there: written negative, as first tried, it would have pulled the feet of their anemones off the rock. The stage is told apart by
  `sway.armsAxis.w` below zero (-1 a tube, -2 a polyp). In a tank an anemone closes by its own `retract`. (Tube worms there: see below.)
- 2026-12-24: an anemone closes as a whole: disc down, tentacles in over the mouth, top of the column drawn shut. The depth is written eight times
  over, because the code holds nothing shallower than the bore is wide.
- 2026-12-24: animals stay hidden for seconds, not for the minutes of the literature: a visitor would leave. Shy and bold ones differ, as in life.
- 2026-12-24: the bells of a siphonophore are pressed flat by the plane half way to each neighbour, rather than pushed apart: that is how they pack.
  Points of
  one bell inside another: 21% before, 0.3% in a rocket and none in a skirt; 29 to 16% in a twin, whose two bells nest in life as well.
  They beat in turn, and together for two seconds after a touch. The turn is written in `flex.w` from 1000 up (`motion/organ.ts`).
- 2026-12-24: each oral arm of the moon jelly has a quarter of the space under the bell and may not leave it. Four free arms wound through each other.
- 2026-12-24: a closing crinoid keeps each arm on its own side of the axis. The far-side hair is gone, but the bundle is tighter: `soft-check`
  counts slightly more pinnules inside others than before.
- 2026-12-24: `tools/soft-check.mjs` measures one animal passing through itself by running the page's own TSL in Node (`tools/tsl-cpu.mjs`): no
  browser, no GPU, and no second copy of the motion that could drift from the first.
- 2026-12-24: rejected: pushing apart the free ends under a man o' war. It took 15.5% of the points inside a neighbour to 13.7%, which nobody sees.
- 2026-12-24: the sea angel is one mesh of flesh (`plans/angels.ts`), organs, then clear skin, then wings: clear tissue shows what was drawn before it.
  Before, its wings were veils that beat through each other and its inside a red ball. All seeds keep their size, livery, oddity and hues, except
  that the gut leans to orange-red (true ones wholly, altered ones less), because that colour is what makes the animal.
- 2026-12-24: a wing hinges on a straight line, though the flank slants: on a slanted hinge the tip, where the blade meets, was drawn out into a hook.
- 2026-12-24: `normalLocal` is assigned at the top of the flesh's vertex stage. three declares it where it first meets it; met inside a branch, it was
  declared again after it, and every skin turned by a joint, a cirrus or a wing was lit as if it had never moved.
- 2026-12-24: `MotionSpec.fold` below zero names an animal that hides (-1, into a tube) or rows (-2): the tanks already hand `fold` to their pose, and
  spring a touch only on animals that have one, so worms there withdraw with no signal of their own.
- 2026-12-24: in a tank a tube worm also hides by itself, each tube every 80 to 160 s: a reef where nobody ever withdraws looks like plastic plants.
- 2026-12-24: of two earlier touches the shader is given the one that holds the animal more shut, so a third tap cannot spring it open for a frame.
- 2026-12-24: rejected: folding the pinnules of a closed crinoid. Each would need an axis of its own in the vertex, for an animal that is rarely shut.
### 2026-12-24 | V4, the layouts of the tanks

- 2026-12-24: all 36 tanks were judged at the front view and the weakest rebuilt: kohaku, izumi, spelunca, gorgonia, nagare, keikoku, praeceps,
  and among the Ignota galene, hyale, themis. Each keeps its idea, its water and its people; what changed is how its parts meet. Study: `docs/library/layout-seams.md`.
- 2026-12-24: no joint is bare. `kit.seam(reach)` is a distance field of the floor to the foot of anything solid (`scapes/joints.ts`); rubble, small
  rosettes, litter and the edge of the lawn all read it, so a stone that is moved takes its gravel and its plants along.
- 2026-12-24: `kit.lawn` may replace `scape.lawn` while a tank is built, because only then is it known where the stones stand.
- 2026-12-24: rock never goes below y -2.69. The bottom of the sediment is at -2.70 and what went deeper hung out of the tank over the cabinet.
- 2026-12-24: the roof of izumi is one sheet with its wall. Two slabs on posts were tried first and read as mushrooms.
- 2026-12-24: a slow event may tint the flesh it passes (`Moment.flush`) and say how much of its light shows at noon (`Moment.day`). In pale water added
  light cannot be seen: white plus blue is white. Tanks that name neither field look as before.
- 2026-12-24: the front of themis has a colour of its own (`Moment.tint`, coral). Its flowers glow violet in violet water: brighter or wider, the front stayed
  unseen until the hue changed.
- 2026-12-24: the floor of galene is a nursery, crowded in the two lit corners and empty in the middle: the dark water under the great bell is what makes it large.
- 2026-12-24: litter is three ages in three layers and lies in drifts, thick against roots, thin on the run where the current keeps the sand clean.
- 2026-12-24: second round. Sanzon is a triad that leans to one point, over a lawn with a hollow and a worn gravel way; the empty half of the tank is where it leans.
- 2026-12-24: Vespera and Nemea hold one great lantern each (`nature/beacon.ts`), coral light in blue and violet. The first ones read as a balloon and a street lamp:
  a lantern must have a torn net or uneven lobes, muscle lines and a bowed stalk. Water, wall and shade of each night layout live in `nature/nightfall.ts`.
- 2026-12-24: urania has one landmark, the ribs of a fallen giant across the way, and the way itself holds more light by day than the planted ground.
- 2026-12-24: corals, clams and the lanterns are in the `front` map with a margin of 0.12, not the .36 of rock: fish go round them and still live among them. Herbs and
  blades stay out. Conca's front corals moved back about 0.4, because its fish were pressed to the pane.
- 2026-12-24: the sand of the reef is thrown up against the rock and dug out a little before it, from a distance field to the foot stones (`rocks.ts`), with stubs of coral at the foot.
- 2026-12-24: spelunca's left wall stays bare. A fault with two cup corals was built and could not be seen: it is the dark side of the picture, and that is its use.
- 2026-12-24: a phase whose rate changes is gathered frame by frame, never written as time by the rate: `time * (0.9 + 0.25 * sin(...))` runs wild on a page left open, and `time * (moving ? 1.5 : 1.05)` skips at every change of mind.
- 2026-12-24: feelers climb what the land counts as ground (logs and stones too), link by link, instead of being kept away from it: the furniture stays where the picture wants it.
- 2026-12-24: a touch while an animal is still drawn in never opens it first: the pose is the larger of the old and the new flinch until the new one has closed.
- 2026-12-24: `warm()` first draws an empty scene into the target it compiles for, without clearing: three r187 does not give the context of a compilation its render target, and materials that read the picture behind them (glass, water) failed on WebGL2 and stopped the rest of the warm-up. To try again without it at the next three.
- 2026-12-24: in the tanks a tube worm hides when an animal brushes past its crown, then not again for 45 s: about once in five minutes, so the crowns are open whenever one looks.
- 2026-12-24: the page has three doors (`src/entry.ts`): creatures, tanks, gallery, each with the files of its own world. A tank used to load the whole studio with it: 943 KB of scripts before its first picture, now 601; the gallery 800, now 263. A line in the head (`doors()` in `vite.config.ts`) asks for the right files at once, so the split costs no extra round trip. The anatomy of the studio reaches a tank after its first picture, for the guests one may invite. The styles all three stand on are imported by the entry itself: behind one door they were missing from the other two, with no error to say so.
- 2026-12-24: moss on wood and stone thins out on the lower tiers like every other plant. It never did, since its records are written limb by limb and a shorter list left branches bare: they are now drawn in steps of the golden section, so any share of them is an even sample.
- 2026-12-24: on land, shadows are cast from the thrifty triangles on every tier, not only the low one, and the medium tier draws the set with them too. No shadow map holds a facet or a hair, and the pictures cannot be told apart; the crawler 1062257 goes from 1.28 to 1.13 million triangles a frame, the walker 1001550 from 0.85 to 0.68.
- 2026-12-24: the story of how a creature is made (`how/`) is a page of the site and not a copy of it: its animals are the engine in a frame, its fish wave and its
  school follow the functions of the tanks. The direction, chosen by the owner among three, is "the colour of the number": two flat inks taken from the genes.
- 2026-12-24: the page answers a dial of the shell with its rings at once and builds the body when the hand rests: a shell takes 110 ms to grow, seven frames too many.
- 2026-12-24: words that explain are allowed again, asked for by the owner, in the guide and the story only. The picture stays without them (rule 5 of AGENTS.md).
- 2026-12-24: a tip that says "try it now" goes where the thing can be done, opens the panel, rings the real control and presses it: it teaches where things are, not only
  that they exist. What is already on stays on; a tank without fish sends to one that has them.
- 2026-12-24: the welcome opens once per browser, never under automation (`navigator.webdriver`) unless the link asks with `?welcome`. The animal can be turned through its hole:
  the sheet lets the hand pass.
- 2026-12-24: under the open guide neither engine draws (`src/ui/cover.ts`): the sheet is opaque, and on a phone the frames nobody saw cost scrolling and battery.
- 2026-12-24: a tip asked on one page and finished on another leaves a note in the session, good for 90 seconds and only in the world it names: pressing Back while a tank
  loaded used to send the visitor on to another tank, again and again.
- 2026-12-24: a shared link shows a picture (`public/share.jpg`, `share-how.jpg`). It is one per page and not one per animal: what follows `#` never reaches the server that
  makes the preview.
- 2026-12-24: every page opens in English for everybody (owner's request: the site is for the world). It used to follow the browser, so an Italian one never saw the English
  page. Italian stays complete, one button away in the guide and in the story.
- 2026-12-24: the mark is a capital I with two strands of DNA round it, in the colours of the welcome. It is drawn once, by `mark()` in the loader of `index.html`; `tools/mark.mjs`
  reads it from there to make the icons. The splash opens the letter like a door.
- 2026-12-24: opened from the home screen, the page begins with a creature nobody has seen, whatever address was saved with the icon (`navigator.standalone`), behind a splash
  that lasts while the engine starts. Once for each launch: a reload or a journey between tanks shows the usual loader.
- 2026-12-24: two fingers carry the picture, of a creature and of a tank, on every tablet and phone; with a mouse the second button does. In a tank seen whole there is nowhere to
  carry it, so two fingers there turn it, as one does. Nothing is carried further than where something of the animal is still in the window.
- 2026-12-24: the sound of a tank has its own round button beside the others, and speaks also when an iPad or an iPhone is on silent (`audioSession` = `playback`): with `ambient` the
  button was lit and nothing was heard. For the same reason it never starts by itself there: it would speak over somebody's silent switch.
- 2026-12-24: the hole of the welcome is a path and not a mask. Safari repaints a mask of the whole window at each step and leaves teeth along the circle. The animal is framed for
  the hole (`room.hole`): its rectangle fits inside the circle.
- 2026-12-24: a phone held upright is invited to turn, once, on a tank only (owner's request). It is the one line of the page that says what to do with the device.
- 2026-12-24: two quick taps on a button are two taps. iOS took the second one for a zoom, so "All" sometimes enlarged the page (`ui/touch.ts`).
- 2026-12-24: on the older engine the rows of a picture read back from the GPU come from the bottom. The loader's lines stood upside down on every device without WebGPU.
- 2026-12-24: whatever hangs in a tank hangs from something one can see (owner, Izumi: "some roots seem to float in nothing"). In Izumi the tree that stood over the hole has come down
  across it, in Kohaku a bough dips under the surface and comes out again: the roots begin inside them (`across()` in `scapes/joints.ts`). The other 34 tanks were looked at one by one.
- 2026-12-24: the bright place of the wall takes the colour of the chosen background. Left as it was, midnight blue stayed pale in every tank with a sun of its own.
- 2026-12-24: a kind of fish that is not ready yet is announced, by name, for as long as its body is being made; the water stirs meanwhile. Under 150 ms nothing is said.
- 2026-12-24: "Animals" stands beside "Food": that the company of a tank is the visitor's to choose could only be found inside the panel (owner).
- 2026-12-24: from a tank to one creature and back. The tank left behind stays in sight on the creature's page, with its photograph, and takes in the animal found there
  (`leave`, `comeBack`, `homecoming` in `aquarium/catalog.ts`). It lasts as long as the window.
- 2026-12-24: the drawer shows a family as a drawing in the hand of the loader that turns from one specimen into the next, not as a photograph: people took the photograph for one
  animal, and "Surprise me" for a change inside it. Touched again, the present one gives another of its family (the die in its corner); the big button changes family and animal.
  What is stored is relief, not lines, so the body itself changes. One tile at a time, every other frame.

### 2026-12-24 | The land from every side

- 2026-12-24: the lens goes round a land animal at eye level. What stands between the two sinks into the floor (`terra/lane.ts`): the page works out a depth for each thing once a frame, the vertex stage subtracts it. Raising the camera instead gave a drone's view from half of all sides; cutting or fading things showed holes and doubled the transparent work.
- 2026-12-24: the lane works in the opening picture too: a tuft of grass that stood before the tail of a crawler goes down.
- 2026-12-24: close to a walking animal the plane of focus lies on its head, always. The autofocus read the moss beside a thin neck, and the animal went soft. Tufts and spore colonies have no eyes: they hand out their large heads (`Creature.sights`), and the lens goes to the nearest of them instead of the gap in the middle of the frame.
- 2026-12-24: insects wear a tissue of their own (`shell`), drawn by code in `tissue.ts`: low domes in an engraved mesh, a few punctures. The photographed `skin` is a slug's, and on a leg it looked knitted.
- 2026-12-24: the clear coat takes the normal that turned with the bones. It had the normal of the resting animal, so wet skins and shells showed white patches on flanks turned away from the sun, and gloss had been kept under 0.62 to hide it.
- 2026-12-24: dew on a skin is a dome, flatter as it grows, dark towards the sun and bright on the far side. A clear ball on a dark joint reads as one more eye.
- 2026-12-24: hairs of the down are two-sided strips opened across the line of sight in the vertex stage, never under a pixel and a half wide. A phone draws the picture at half its own pixels, where thinner hair was fog. What a coat gains in width it loses in number: with every hair widened, an animal seen from the opening distance bristled with specks.
- 2026-12-24: the grain of a stone is laid from its crown down. Wrapped like a globe, every large stone wore a navel.
- 2026-12-24: pigment meant to be seen on a pale animal in full sun is drawn nearly black: the print's shoulder eats a stop, and at half the brightness it was invisible.
- 2026-12-24: a crawler's claw is lifted over what stands right beside its foothold (`vault` in `crawlerGait.ts`). The arc of a step is slow at its ends, and the claw went through the edge of the next slab.
- 2026-12-24: the floor of the land is a disc that slides out under the lens. Its rim stood in the picture as soon as the camera went round: a wider disc costs moss everywhere, one that follows costs nothing.
- 2026-12-24: the tube feet of a crinoid pinnule are single triangles (`slivers` in `plans/kit.ts`), not small stems. Rings webbed them together and read as scales; one triangle per foot reads as a feather, and a feather star went from 163 to 168 thousand triangles. In a tank they are drawn only on the nearest mesh.
- 2026-12-24: small stems end in a dome by default and their rings gather where the outline turns, so a bead gets its roundness from the rows it already had. Open mouths, tiles and suckers ask for the flat end by name. Animals that stand small keep 8 sides on what has 8 or more: corners are the first thing one sees in a bead.
- 2026-12-24: a pale skin never reaches white. Above 0.4 of luminance the pigment climbs slowly, red light travels further in it than blue and its folds darken in their own colour: plaster is flesh whose shade is grey. White stays for hard parts and for wet light.
- 2026-12-24: pigment cells crowd in fields and vary in size and stretch. The same number of equal dots everywhere read as a printed cloth, on every family at once.
- 2026-12-24: hairs of opaque tissue are never drawn thinner than 0.45 px (clear ones 0.7, faded by their share). Below that they broke into dashes on a phone at pixel ratio 3.
- 2026-12-24: clear animals in a tank follow the law the studio has for jelly: cover grows with the depth the eye crosses, and jelly sends back only a veil of the light. The angels of Leuke were painted white because light and cover were those of skin. Half clear flesh (`clear` under 1) keeps the old law. The comb jelly moved from 0.85 to 1.2: it is glass, not porcelain.
- 2026-12-24: in the depth of field a disc weighs its light over the part of it the kernel can see. The kernel does not grow for the open water, whose disc is several times wider, so the water weighed next to nothing and every blurred thread took the whole pixel out to its full radius: fat tentacles with a dark speckled outline. One `min` per tap, no new tap.
- 2026-12-24: everything is joined to everything (owner's rule: parts are not objects that fly). The succulent towers had leaves round an empty axis and a flower above it; they now have a stem, and each leaf starts as a ring lying on the stem's own skin and curves out into the blade (a quadratic whose two ends follow the stem and the leaf), with the stem's colour at its foot. Fans rise from one short stem in the grit, flowers stand on a stalk with a cup. The counts of the field notes are unchanged.
- 2026-12-24: an organ is born from the skin it stands on (`Place`, `born`, `grafted` in `plans/kit.ts`): its first rings lie on the host as the host is drawn, facets and all, curve out into its neck, and take the host's pigment, thickness, centre and swing, which fade on the way up. A stem planted with its foot under the skin had none of this: 17 of the 39 polyps of 3196237 stood off their stem and every bait left its thread as it swam. The bait is now the swollen end of the thread, one skin, so it cannot leave it. The polyps, leaves and threads of every siphonophore use it: 3196237 goes from 39 to 109 thousand triangles, still one draw.
- 2026-12-24: clear parts (`Part.glass`) throw no shade on what lies in or beside them: the stalk of a bell seen through the bell was nearly black.
- 2026-12-24: an organ on a host is carried whole. A touched or beating animal draws every point towards the middle of its own organ; a spine drew towards itself while the test under it drew towards its axis, so its root left the skin (106 px on a man o' war after a touch). Now the middle of an organ lies as far from it as the host's middle lies from its root (`haul` in `socket`): it travels with the skin it stands on and keeps its shape.
- 2026-12-24: `tools/joined.mjs` proves the owner's rule instead of the eye: 71 of 81 sea forms had something apart before this round. A join counts when a whole ring at an end of the part lies on or in the other skin, not when two threads cross.
- 2026-12-24: what the joins of the sea taught, one line each. An organ stands on its host as the host is drawn: on the straight way from ring to ring (`Part.line`), not on the true curve, or a pinnule stands beside an arm that curls. A limb leaves its host where its girth is full, never from the needle at the pole of its first ring. What settles on a stone lies on the stone's mesh and moves in from its edge, where there would be nothing under half of it.
- 2026-12-24: an organ of a medusa hangs from the bell by its own foot: on the skin its first ring goes where that very point of the bell goes, and hands over to the swing of the organ up to the neck (`Part.root`, `moor`). Tied to one point of the margin, a whole foot moved as one while the margin under it bent.
- 2026-12-24: the root of a sea angel's wing does not turn and goes in with the flank at a touch: the first tenth of the blade belongs to the trunk. The stalk of a tube worm's cork goes down with the crown it is a feather of. The pegs between salps are drawn: a chain held by nothing was a row of objects that fly.
- 2026-12-24: the only thing left apart on purpose is the plait of three garden eels, which hold on to one another by their turns (`APART` in `tools/joined.mjs`).
- 2026-12-24: the animal of an ammonite or a nautilus was a loose head hung in the mouth of its shell, with a dark gap all round. Its skin now starts on the wall of the last chamber, comes forward along it, turns over in a hem and becomes the head (`mantled`); hood, funnel, arms and web leave that head by a foot of their own. Shell and animal move as one at the lip and the arms give more the further out they are.
- 2026-12-24: `tools/joined.mjs` named the eyes of that head and hid the head: a piece that hangs in a hollow has no gap to measure, and the list left out what measured nothing. Such a piece is now reported with a fifth of a pixel. The same list blamed a stalk that holds a float at one end and the cup at the other: it now asks both ends.
- 2026-12-24: small things on a stone lean, and a crust ends where the stone falls off: a cup or a barnacle goes in until its high side is under too, the edge of a crust draws in as far as it must, and a worm's tube that would lie past the rim steps back onto the stone.
- 2026-12-24: a foot pushed deeper along the normal of its seat can come out again, in a crack or on the far side of a thin ledge. What settles on a stone (cup corals, worm tubes, weed) is therefore pushed in as far as its whole ring stays under, tried in five steps, and left out where it never gets in: about one settler in fifty, on the edge of a ledge or a crack (`into`, plans/reef.ts).
- 2026-12-24: the ground under a colony is looked for from just above the colony, not from half a unit up: under an overhang the search landed on the ledge overhead, and barnacles and worms stood on nothing (`ground.off` says how far it missed, and what misses is not planted).
- 2026-12-24: an upside-down jellyfish holds on by the middle of its bell, pressed into the sand by an eighth of its half width, and the sand is not dug away under it. Set down on the pole of the bell alone, it touched the bottom in one point and seemed to hover (13065).
- 2026-12-24: the rock under an anchored animal was nearly black in shade, worst in front of pale water (two thirds of the rock of 3431462 under 16 of 255). Its colour was darkened by its own shade and then multiplied by the water's light, which was darkened again. Both the rock and the stone an animal came with now take one light in the shade (`shadeOf`, render/water.ts): the colour before any shadow, lit by the water it sees, and a trace of the water between lens and stone. The animals themselves are lit as before. Frame time on 2440294 (tier high, 1920x1200, two runs each, load 8 to 12): 5.8 and 5.9 ms with it, 5.8 and 5.6 without on WebGPU; 9.4 and 9.4 with it, 10.9 and 9.6 without on WebGL2.
- 2026-12-24: every glass sponge was set on sand, also the colonies that had grown under a ledge (18 of the 65 in 300 baskets): they hung into the sand and the picture was empty. What grew under a ledge is now held by its ledge. `tools/joined.mjs` could not see it, it reads an animal without its rock, so `tools/standing.mjs` measures how much of each anchored animal is out of sight. Two kinds may be deeper than half: heart urchins plough through the sand, and the young of a sponge colony that grew low on a wall are under it while the eldest stands clear.
- 2026-12-24: goose barnacles on a wall are turned further from the lens than the rest of what grows there (`aside`): seen from in front their heads hid the stalks and the shells seemed to hang free (1006990). Paler stalks had not been enough. The sand piles up a little against glass sponges (`heap`), and the ruffles of the young ones begin higher, or the sand cut them and they lay on it in shreds (5491233).
- 2026-12-24: a young glass sponge more than 85% under the sand is left out when its colony is set down (`most` in holdfast.ts): only a scrap of it showed, lying beside the others (1173641). The eldest always stays, and no other family has this rule: felt anemones live in the sand and only their crown shows.
- 2026-12-24: the wings of the sea angels that hinge at their root (`motion/wings.ts`) cost nothing that can be measured: 3.6 ms a frame on WebGPU and 4.4 ms on WebGL2, with and without (9115191, high, 1920x1200, two runs each, load 7 to 8).
- 2026-12-24: what sits on the end of a part goes where that part is drawn (`carried` in plans/kit.ts). A touched animal draws every point towards a middle, and a scale on its stalk or the bristles on a paddle had a middle of their own: they stayed 3 to 5 pixels off a scale worm. The canals of a comb jelly draw in with its wall for the same reason, and the open jaws of a flower urchin now swing the way their stalks do.
- 2026-12-24: two rules of `tools/joined.mjs` that are not about feet. Two stones of a reef need no foot: they are one bed where one goes into the other. Two sheets that share a rib are a leaf, held by its foot alone: what it brushes further out neither holds it nor makes a gap. The land and the microscope are still not read: their meshes carry no rows.
- 2026-12-24: a limb whose line curls past the direction given for its back turned over at that point and pinched to a thread between two rings. The back is now carried on from ring to ring (`sweep`, anatomy.ts).
- 2026-12-24: the head of a fish is built from its mouth outwards (`face.ts`): the rings of the mesh begin inside the slit, turn over the lips and widen into the trunk. Cross sections from the tip gave every species the same blunt egg with a scratch for a mouth. The outline of the lips is traced from each plate, so a wrasse, an angelfish and a loach differ by measurement and not by a table of types.
- 2026-12-24: the skin of a forehead is still the lateral plate, spread more evenly and stirred where it is stretched, not a second projection or a front plate: a second picture per species would double the texture memory of a tank, and blending two of them costs fetches on every pixel of every fish. The stirring is baked into the coordinates of the mesh: done in every pixel, it cost WebGL2 about 0.15 ms for one fish that fills the frame.
- 2026-12-24: another creature is made ready behind the one on the screen (`src/render/understudy.ts`), which lives on meanwhile: built in slices, then each of its parts drawn once where nobody sees it, so that its shaders are compiled aside. The picture used to stand still for all of it. Not in a worker: plans, geometry and materials share three's objects and the state of their modules, and most of the wait was the graphics card compiling, which no worker takes off its hands.
- 2026-12-24: a build writes its colours and its stroke into uniforms that all creatures share. They hang in `src/creature/wardrobe.ts` and change hands around every slice. A new shared uniform has to hang there too: `node tools/understudy.mjs` says which one does not.
- 2026-12-24: while the next creature is made, the big button fills and its die rolls; nothing else moves on the page. The one on the screen is still worth looking at.
- 2026-12-24: a creature is tried mesh by mesh, one step deeper in three's `_callDepth`: three r187 keeps what it knows of a mesh by the depth of the pass, and at any other depth the live picture would build everything again. To check at the next three.

### 2026-12-24 | Born, not stuck on

- 2026-12-24: a part that leaves a body is born from it, in one way for every woven family (`terra/born.ts`): its first rows open along the skin, lie down on it, take its normals there, and colour and movement pass from the body's to its own over a little more than that. The rows are moved, none is added, so a foot costs no triangle. A shape blended in the shader was the other way: it cannot give two surfaces one outline.
- 2026-12-24: a part that goes on from the end of another (a flower from its stalk, a twig from the twig before) starts from the whole ring of it (`ring`). If the ring is too far, nothing is done: a foot stretched over a gap is worse than a joint.
- 2026-12-24: what turns on a bone (legs, feelers, the horns of a slug) has no such foot: it is drawn round its own joint and would tear open there. It swells at the root instead, inside a socket or a sleeve of the body.
- 2026-12-24: nothing alive ends in a cut. A blade that is still broad at its tip closes in a half round drawn by its last rows, and a tube tapers to a point: `1.004 - t` left a hole at the end of every feeler. Flower tubes and pods are one shape, `trumpet`, with a lip that turns back inside.
- 2026-12-24: crystals keep their straight edges and hard joints. They are minerals, and the only things on land that may look assembled; what lives in them does not.
- 2026-12-24: an arm of a sundew withers from its tip. Dead from end to end, it left a green stalk as a red stick.
- 2026-12-24: what lives on wood off the ground lives on a broken bough (`terra/bough.ts`): one end sunk in the moss, the other torn and leaning on one thing, a mossy stone or a snapped trunk, always at a slant. A log level across two stones is something somebody built: seed 1020199 read as a dolmen.
- 2026-12-24: where flesh meets bark the fillet is measured on the bark as woven, not on the cylinder it was made from, and its unevenness runs along the wood, not round the fan: all the angles of a fan meet in its middle, and there the foot stood up in spikes.
- 2026-12-24: the feet made the weaving of a plant two to three times as long (up to 60 ms without a pause), so a family may now weave in slices: `draw` returns a generator and rests wherever `Weave.due()` says some milliseconds' worth of skin is done. The longest stretch is 6 to 14 ms, shorter than before the feet. The animals and what lies round them (`furnish`) rest in the same way: 30 to 36 ms became 10 to 19.
- 2026-12-24: the coat of a sporangium is shared out over stalks without their necks (`Plan.sown`). It is shared by area, and a wider neck took up to a fifth of the grains off the heads. The neck is never wider than half the head it goes into, or it shows as a cup under a disc.

### 2026-12-24 | The window

- 2026-12-24: of three looks shown with the owner's own animals, "the window" is the interface: a sheet in the two inks of the animal, a window cut in it, one heavy condensed font. The other two and the `?look` switch are gone. It says with colour what the story says with words, that the number makes everything, and the controls no longer lie on the picture.
- 2026-12-24: the button that closes the drawer stands beside "Surprise me" and is as large as it (owner's wish): a chevron by the title was not found. "All" is a filled button with its count. On a phone the drawer's button keeps one word or its arrow, because three equal buttons do not fit 390 pixels with readable letters.
- 2026-12-24: the animals of a tank and the settings stand in the drawer's place, one at a time, and are closed by the drawer's own button. The shelf had a cross of its own and the panel a second way in: two more controls for the same thing. The settings were a card over the picture, which hid the animal while its lens was moved: an outside review with the criteria of design-taste-frontend put that first among the faults. Now the window ends where they begin (`--strip`, `panel.ts`).
- 2026-12-24: from the same review: tanks and their animals ask for the same height, so no button moves under the finger; the present family is two by two in "All", not three by three; names are always read there, not only under a mouse; the die and the tank filters left "All", where nothing is asked yet; the language is a tool with the name of the other language, not a switch as wide as the panel; crossing is two joined rings, because its cross was the one that closes.
- 2026-12-24: not taken from the review: the language stays in the settings and each family keeps its die, both asked for by the owner.
- 2026-12-24: on a window lower than 560 pixels the drawer starts closed and that is not remembered: open, it leaves half the height to the picture.
- 2026-12-24: a name never breaks. It takes smaller letters up to the big buttons, and one nearly as wide as a phone takes the whole line, so that no sliver of picture is left beside it.
- 2026-12-24: the subject stands in the middle of the window, not of the screen (`room.middle`): with the sheet around it the two are a hundred pixels apart on a phone.
- 2026-12-24: the paper tag is cream, and on a pale sheet it is cut from the ink instead.
- 2026-12-25: the owner settled the three doubts left on `review/finestra`. The present door stays a filled pill, not a line under the word. The menu of the creatures keeps one large species that turns into the next, not a still group. And "All" changes place with the drawer: open, it stands on the drawer's line; closed, that line is gone, "All" stands beside "Surprise me" as large as it, and the picture is 66 pixels taller on a computer, 54 on a phone.
- 2026-12-25: closed, "All" is outlined like the drawer's button: only what one comes for is filled. Where the row is too narrow the die keeps its word, the drawer's button keeps its arrow, and "All" gives up first its count, then its sign, never its word. Over a closed drawer in a tank on a phone there are four buttons, so they are words alone. Of a closed drawer there is nothing left to pull, so a pull on the big buttons opens it.
- 2026-12-25: the owner chose "Minima" on `review/compatta`, for phone and computer: more room for the picture. The title line of the drawer is gone (the name in the tab and the marked tile already say where one is), the sheet keeps 8 pixels at the sides of a phone and 12 on a computer, the bar 50 and 52, the name 27 and 32. Of the screen the picture takes 73% on a phone (58 before) and 80% on a computer. "All" now stands beside "Surprise me" with the drawer open too: one place, always. What a finger touches is still 44 pixels, also where the pill is drawn at 40.
- 2026-12-25: a wide window ends higher than the screen, so the whole tank seen from the front is centred in it and not on the screen (`stand`, aquarium/view.ts): the sand was under the drawer. Where the lamp fits over the tank it is all in the picture (an iPad with the drawer closed); where it does not, the framing leaves it out, because a lamp cut in two at the top of the window looked like a mistake. A phone held upright is framed as before.
- 2026-12-25: the large tile of the wall is cut from the window and not from the screen: what lies under the sheet is not drawn, and showed as two empty bands.
- 2026-12-25: what the larger window costs, reef at the low tier, live build and new one in turns: a frame at 390x844 and ratio 3 takes 3.44 and 3.42 ms on WebGPU, 3.30 and 3.45 on WebGL2. Paced on a Mac busy with other work, mean frames a second over two rounds: 1440x900 at ratio 2 57.2 and 58.7, 45.6 and 54.5; the phone 59.0 and 55.5, 55.2 and 50.6. To be measured again on a quiet machine.
- 2026-12-26: beside the name stands an "i" in a ring, not the paper tag any more (owner, on `review/segno`: the tag looked forced beside the rest). It was the one filled, tilted, cream thing among signs drawn with a line. A lens was tried too, and left out: here it would mean zoom. The record it opens is still a paper label.

### 2026-12-24 | Who lives anchored, and to what

Owner's request: an animal whose life is anchored must not float in the middle of the ocean. Every sea family was gone
through by its real model. The table lives in `src/creature/holdfast.ts` (`LIVES`): one line a family, and a family without
a line swims or drifts as before. "Its stone" means the stone the colony already grew on decides: a boulder, bank or shelf
becomes a crest or a rubble bed, a wall a wall, a roof an overhang.

| Family | Real animal | Lives | Place |
|---|---|---|---|
| anemone plumose, bubble, dahlia, carpet, flytrap, jewel | Metridium, Entacmaea, Urticina, Stichodactyla, Actinoscyphia, Corynactis | pedal disc on rock | its stone |
| anemone felt | Cerianthus | tube sunk in sediment | sand |
| anemone pompom | Boloceroides, which swims with its arms | free | open water |
| trumpet goblet, trap, gourd, vase, hydroid, pipes, horn | stalked jellies, pitcher sponges, vase and tube sponges, hydroids, horn corals | on rock | its stone |
| serpulid tree, fan, twist, stopper, snail, lace | Spirobranchus, Sabella, Serpula, Vermetidae, Filograna | tube cemented to rock | its stone |
| basket gorgon, barnacle, net, squirt | Gorgonocephalus, goose barnacles, Clathrina, Clavelina | on rock | its stone |
| basket glass | Euplectella | root tuft in the mud | sand |
| frond pen, harp | Pennatula, Chondrocladia lyra | bulb or roots in soft bottom | sand |
| frond fan, soft, plume, wire | Eunicella, Dendronephthya, Aglaophenia, Cirrhipathes | plate or stolons on rock | wall, crest or rubble, by the seed |
| knot serpent | snake star on a sea whip | the whip is anchored | crest or wall |
| urchin pencil, needle, flower, fire | Eucidaris, Diadema, Toxopneustes, Asthenosoma | walk on tube feet | rubble, crest or sand, by the seed |
| urchin shingle | Colobocentrotus | clings to wave-swept rock | steep crest |
| urchin dollar | Dendraster | stands on edge, part buried | sand |
| urchin heart | Echinocardium | half sunk in sand | sand |
| medusa upside | Cassiopea | lies on its bell, mouth arms up | sand or rubble |
| crinoid feather, lily, bud, fist, cup | feather stars and sea lilies | free: the owner's rule of 2026-12-22 stands | open water |
| all other medusae, siphonophores, radiolaria, sea angels, veiled, velifer, curlers, swimmers, ammonites, other knots | | swim or drift | open water |

- 3196237 is a siphonophore of the kind of Praya: two swimming bells and a stem that trails after them. It never touches
  the bottom, and it stays free. It reads as anchored because its short stem curls under it like a root.
- The animal does not move from its place any more: the pose is held and only the flesh gives to the water, from the foot
  up (its foot vertices have `free` 0 and never moved). An urchin gives 12 % of what a drifter gave: its spines and tube
  feet still work, its shell stands.
- No genome field is read and no body is redrawn: `node tools/builds.mjs aquatic --against` shows every seed as it was. The
  place draws from `unitAt(creatureKey, 0x401d, field)`: 0 the kind, 1 the slope of a wall, 10, 11, 13, 14, 15 the crusts where
  there is no stone to copy, 20 the sponge, 21 the sand. Never reorder them.
- The rock is poured round the stone an animal came with and stays under the animal, from two maps seen along the way out
  of the rock. It climbs to that stone in one flank, and both ask one function for their cover at the same place
  (`coverAt`, plans/stonecover.ts), so no crust stops where one passes into the other; sediment and turf lie on the joint.
- The ground is quieter than the animal: 28 % less colour and 18 % less light at the foot, about half of both a body length away, on the
  stone it came with too (`site.hush`). Fewer loose stones, in drifts, and the water begins half a body behind the foot.
- The lens holds the whole animal (`post.slab`, 0.75 of its depth as seen from where the lens stands) and lets the ground go
  about fourteen times faster than behind an animal in open water. From 0.7 to 0.35 of the framing distance it turns back
  into the macro lens it was.
- How each holds: a sea fan, a soft coral and a sea whip widen into a lobed sheet that follows the stone, bushes add
  rootlets, tube feet are born from the test with `born` (plans/kit.ts), a sea pen stands half its bulb deep in sand with
  a low collar. Spines rest on the rock: it no longer digs a pit for them.
- The rock is made behind the creature on the screen, with its animal (`understudy.ts`), and the two come on together. Its
  form is drawn in a worker. What stays on the main thread pauses often (`Slices`): the pose and the maps (`settle`, 5 ms
  at most between two pauses) and the roots or tube feet (`grip`). Where a page may open no worker the form is drawn in
  slices too. The first rock of a visit is drawn behind the loader; after a change of quality the new one replaces the
  old one when it is ready.
- All that a place writes in the shaders is written by `settle`, at once: where it is, its reach, sponge, sand and the
  hush of the animal's own stone (`site`, render/water.ts). They hang in the wardrobe, in a file that is always loaded: a
  uniform hung up late would shift what the wardrobe has already put away. `node tools/understudy.mjs` raises the rocks
  too, and names `site` if it does not hang there.
- The table is a file of its own, asked for while the renderer starts; the rock's files load with the first anchored animal.
- The rock fills the frame where open water was free, so it is the dearest thing in the picture after the animal: 4 to 5 ms of
  GPU time at the high tier (1920x1200, WebGPU, M-series Mac). Its shadow was the largest part. Most of the rock has nothing
  between it and the lamps, so there the filter stops after its search (`MostlyLit` in `softShadow.ts`), 0.5 to 0.8 ms less.
- The camera never goes into the rock: its height is limited by the plane of the place at each azimuth, and beside a wall
  or under a roof also how far round it may go.
- 2026-12-24: paced, 1440x900 at ratio 2, high tier, on the owner's Mac: 4703 on its rock holds 60 fps on WebGPU at full scale and 59.6 on WebGL2 at scale 0.9; 1001870, without a rock, 60 on both at full scale. Not measured on integrated graphics or a phone.
- 2026-12-24: same measure after the last sea round: 3570845, 1006990 (barnacles on a wall) and 5491233 (glass sponges on
  sand) hold 60 fps on both backends at full scale.
- 2026-12-24: in animals of clear jelly no clear wall throws a shade, not only the bell: the wall of a comb jelly darkened
  its own stomach on WebGPU and not on WebGL2 (1064246). Now both backends agree, and the muscle bands of salps show.

## The negative and the print (2026-12-25)

- Why: on an iPhone the picture was soft, glowing and coarse (owner). Three causes, all found on an emulated 390x844 screen at
  three pixels to a point: 1.5 pixels were drawn to a point and could go down to 0.7, the browser enlarged them with a plain
  blend, and every bright outline had a haze up to ten pixels wide.
- The haze was not the glare. The gather of the depth of field read its source between two pixels: halfway across an outline the
  sampler answered with half a sharp animal and half a wide blur, a disc of middling size that nothing in the scene has. It now
  reads whole pixels, and so does the pass that smooths after it. This was wrong on every screen, not only on a phone.
- The passes draw a negative with as many pixels as the machine affords; the last pass prints it with the screen's own pixels
  (`setRatio`, render/pipeline.ts), by a cubic through four pixels each way whose overshoot is cut at the pixels it lies between.
  The pacer moves the negative, never the print. A saved photograph has the pixels of the print.
- What lies under the sheet is not drawn (`render/gate.ts`): with the drawer open that is up to half of a phone's screen, and those
  pixels go to the picture. A margin as wide as the widest disc is drawn around the window. While the window moves, for a
  photograph and without a window, the frame is whole.
- On a phone effects go first and pixels last (`render/pixels.ts`): two pixels to a point at the middle tier, 1.5 at the low
  one, never under one. Elsewhere the numbers are what they were.
- An iPhone that saves its battery shows thirty pictures a second whatever it draws, and the pacer took that for a load and threw
  everything away for nothing. On handhelds, thirty steady pictures a second at the very bottom now mean a slower screen, and
  all is given back (`capped`, render/pacer.ts). Not on a computer: there a slow machine must keep the way back to sixty.
- On a tall narrow screen the blur is scaled to the animal, which the width holds, and not to the height of the film.
- The microscope draws straight on the screen, so its picture has no print: two pixels to a point on a phone, enlarged by the browser.
- The print costs the same whatever the negative: 0.6 ms at 2880x1800 on the owner's Mac (WebGL2, low tier 3.1 to 3.7 ms a frame, high
  tier 14.4 and 14.0; frames drawn back to back and waited for, both versions in turns). An integrated graphics card would pay several
  times that, so at the low tier a computer prints 1.5 pixels to a point (`printPixels`); a phone or a tablet keeps all of its own.
- `npm run bench -- --built --auto --phone` on the owner's Mac while it was rendering other work (load 25 to 75), before and after in
  the same minutes, two rounds: 59.9 paced on both backends, but for one of the after runs (WebGL2 at ratio 2 under load 75, 29.9; 59.9
  the time before). 390x844 at ratio 3, low tier: 269x582 pixels drawn before; now a print of 1170x2532 from a negative at 0.6 to 0.9.
- Not measured on a real iPhone.

### A tank opens in a light coat (2026-12-25)

- A tank waited for the full plates of its fish (4.9 MB for the reef) before it started a single shader. It now opens with plates of
  640 pixels (`public/aquarium/skin/light/`, about 50 KB a species instead of 290) while the shaders are being made, and the full ones
  follow one at a time once the picture is live (`refineSkins`, aquarium/specimen.ts). At arm's length nobody can tell; close up the
  full plate is there within seconds. If the line drops, the light plates stay on.
- Every species compiled a shader of its own, because its measures were written into the text as numbers. They are uniforms now
  (`aquarium/told.ts`), so all plain fish share one: in the reef 81 pipelines instead of 102, 60 different texts instead of 81. Fish with
  glass fins, neon, clown scales or a guppy's tail, hybrids and night species keep their own.
- `tools/loading.mjs dist --cases reef --mbps 20 --slow 2 --size 390x844`, served gzipped as Pages does, on a busy Mac: ready at 6.1 s
  on WebGPU (8.7 before) and 11.2 s on WebGL2 (13.4 before, without gzip). A single creature was already near its floor and has not changed.
- What a frame costs, 390x844 at ratio 3, before and after in turns: WebGPU 3.9 and 4.0 ms at the high tier, 3.5 and 3.3 at the low;
  WebGL2 5.9 and 5.0, 3.8 and 3.5.
- `npm run bench -- --built --auto --phone --fish 72 --scape reef`: 59.9 paced at ratio 2 (1440x900) and on the phone, both backends, no
  errors, low tier (load 30 to 80 from other work). The bench's phone now has touch: without it the page gave it a computer's budget.
- 2026-12-26: `tools/joined.mjs` reads the thirteen woven families of the land too. A plant is what hangs together with the ground, an animal what hangs together with its largest skin; both are asked again as they sway, walk and after a touch, by a copy of the vertex stage of `living.ts` kept in the tool. First run, twelve of each: 7 families with parts apart by more than a pixel. The first three families and the microscope are still not read.
- 2026-12-26: the iOS simulator is not a judge of light. Its GPU answers 0 to every shadow comparison (a depth of 0.5 against 0.25 must give 1), so the key lamp is always hidden and every animal is dark there. The same page in WebKit on the Mac compares well and shows the right colours. The simulator is good for the interface only.
- 2026-12-26: 570 sea animals (30 of each family) measured by `tools/joined.mjs`: nothing apart by more than 1.7 px. The veils of velifer it first reported (up to 60 px) were a fault of the measure: behind the tip of a tail the nearest face is seen edge on, and its side means nothing. In such places six rays now decide. Control: a veil and an eye moved off on purpose are both found; 240 fresh swimmers, curlers, fishes, umbrae, veiled and velifers show nothing apart.
- 2026-12-26: honesty (`seedhead`, coins) redrawn after Lunaria. A pane is one skin stretched in a wire: its twig runs on into a short neck, the foot is round, the wire runs round the silk and leaves in a beak, the seeds are flat kidneys on a thread from the wire, and silk never tears where a seed would be left hanging. The last pane is the stalk itself going on. The lances are fuller and lost their cut points: they read as paper.
- 2026-12-26: a foot (`born.ts`) is laid under the facets of a round body, not on the curve they stand for, and a sheet that goes on from a stalk starts inside its ring: both used to stand a third of a pixel off.
- 2026-12-26: a lichen's crust is laid on its seat vertex by vertex (three lines of the bark or the stone under each lobe), goes round a branch and dives under it, and lifts only its free ends. It was laid flat on the plane of the seat and hung off round branches like a cloth. Lobes end in shallow rounded forks, not in torn paper; discs stand on the lobes they were found over and never cut through one another.
- 2026-12-26: a bead on a goblet's lip is rooted between the two walls as woven, and both walls carry the same dents. `spot()` in `born.ts` gives a place on a woven surface with the way it moves: drops, bristles and beads must ask it, never work the shape out a second time.
- 2026-12-26: `born()` asks the volume of a closed surface which side its flesh is on (a cup's inner wall looks inwards), and lays the foot again from close by: on rough bark the first guess stood up to 2 px off.
- 2026-12-26: the great flower of the ghosts (`star`) is redrawn after Rafflesia: a cup with a flank, a domed roof with a round door over a dark room, a disc of spikes that stand on it, and five thick lobes with warts and blunt margins that overlap. It was a flat felt sheet with a ring on it. Age shows as brown flesh, not as holes.
- 2026-12-26: hairs, combs, drops and gland stalks of orchids, croziers and sundews ask `spot()` for the skin they stand on and take its movement. Their number, size and look are as before.
- 2026-12-26: in a stone plant the crown is one curve: the flank turns over a round shoulder and the clear pane goes on along the same curve. Window plants (Fenestraria, Haworthia truncata) are clubs and fans with domed clear ends in their own skin, not tubes cut flat with a lens put in. Teeth are rooted inside the margin with the leaf's own colour at the base: a foot spread on a knife edge has nothing to spread on.
- 2026-12-26: the veils of velifer run on from the tail without a fold. Three causes, seen close up: the free part began at the last row on the body instead of the tip of the tail; all ribs turned within one row, so the edge ran backwards (turns of 140 degrees on average, 177 at worst; now 13 and 42); the stroke stopped dead at the tail, and now runs on into the veil and dies away. Ribs of a `supple` sheet turn over as long a way as they are long.
- 2026-12-26: see-through sheets are ordered whole, and only within a sheet by strips. Strips of two sheets that traded places left square patches where veils lie over each other.
- 2026-12-26: bench of the new veils, seed 1041959, tier high at 1920x1200, old and new in turns (two runs each): 59.9 fps held by all eight; frame time WebGPU 5.7 and 5.3 ms before, 5.3 and 6.4 after; WebGL2 7.3 and 6.8 before, 6.5 and 6.7 after. No difference beyond the noise of a busy Mac.
- 2026-12-26: what hangs, leans or stands in a tank asks the built stone where it can hold (`scapes/hold.ts`). It was placed on the plan the rock was drawn with, and the rock's noise moves a ceiling by up to 0.7 units from that plan: in Antheia thirteen settlers ended in a flat disc in open water, in Izumi roots began in front of the wall. A foot goes to the nearest face that looks its way, and sinks by as much as its rim would stand off; on a slope it moves to a ledge within half a unit, or sinks deeper.
- 2026-12-26: the short bridges of Arachne are tied to two strings that are there and carry their order and sway (`ride` in `strings.ts`); its stays start in a drop of glue on the face of the pillar.
- 2026-12-26: a side branch began beside its bough, off by the value of the noise that bends it (`spray` in `joints.ts`). It now begins inside the bough, runs with it and leaves. A limb drawn to a fine tip keeps it, only limbs without one end where they broke. A fallen leaf needs something under more than half of it, and a twig on the ground may not reach up to a branch.
- 2026-12-26: Corallium's corals are round: fingers have rings square to their own line and end in domes, button polyps are cushions with a dimple on a column that starts on the stone under each, sea fans bend out of the branch that carries them, leaves of plate coral have a lip. The stones have faces small enough for their smallest pits, which had turned into straight ridges.
- 2026-12-26: a carpet of large plants shows its second form already from the room, when it is more than 26 pixels tall and the whole carpet stays under 120000 vertices (`PURSE`). Mushroom caps were hexagons from there. Croziers keep their first form, with its rings spent on the coil. The hoops of a globe are under a pixel wide, so they keep theirs too.
- 2026-12-26: the plankton of the Ignota tanks is five kinds of radiolarian, fewer of each and most of them smaller. Two kinds, repeated, looked like snow.
- 2026-12-26: `tools/afloat.mjs` builds 32 tanks (the collection, Iwagumi, Ryuboku, Sanzon, Corallium, Thalassa) without a browser, with the animals fixed to their stones, and looks for pieces that touch nothing. Control: on the version before it finds four side branches of Kohaku (up to 0.5 units off) a spine of Urania and two animals of Antheia, 0.3 and 0.24 from their rock; now none in any tank. Plants drawn as copies, what swims, and what only Selene, Nemea, Vespera and Galene have are not read.
- 2026-12-26: bench of Corallium with rounder corals and finer stones, 60 fish, tier high at 1920x1200, old, new, new, old: 59.9 fps held by all eight; frame time WebGPU 3.5 and 3.8 ms before, 3.6 and 3.4 after; WebGL2 4.5 and 4.7 before, 4.7 and 5.0 after.
- 2026-12-26: an animal fixed in an Ignota tank asks the stone under its whole foot, not under its middle. What is wide and low (crusts, jewel anemones, colonies of tubes) follows the slope, a column stays upright, and where the stone falls away the animal moves to a better place within 27 mm. Before, 21 animals in seven tanks had a part of the rim in the water, up to 1.7 cm; `tools/afloat.mjs` now measures it and finds none. It costs up to 0.2 s while the tank loads, in short steps.
- 2026-12-26: bench of the Ignota tanks with rounder plants and new footing of what hangs, tier high at 1945x1216, old, new, new, old: 59.9 fps held by all 24. Frame time in ms, WebGPU / WebGL2: Antheia 4.9 / 5.8 before and 4.9 / 5.9 after, Themis 3.9 / 4.9 and 3.9 / 4.9, Amalthea 4.2 / 5.0 and 4.2 / 4.9.
- 2026-12-26: a limb of driftwood that starts inside a thicker one runs along inside it first and comes out at its flank (`rooted` in `nature/wood.ts`). Before, each one closed to a point over a twelfth of its length, so the roots of Nebari and Kohaku ended in a tip or a sawn head against their trunk. Ryuboku keeps its own drawing: its joints are covered and were right.
- 2026-12-26: a carpet may say how `airy` it is (`scapes/sward.ts`): the dark between the stems belongs to a dense lawn, and on the sand of Themis it turned the feet of the cups into black stubs. Their feet also spread and stand in the ground now, and the threads of Antheia are curves with a round end instead of twelve straight pieces cut flat.
- 2026-12-26: the roots a tank lists apart from its limbs (Kohaku) are born in the trunk as well: the first version read only the limbs. The part of a limb hidden in its stem is drawn with a third of the rows and with the sides of the limb outside. Without that Nebari had a third more triangles of wood and cost up to 0.8 ms more on WebGL2; now 9% more.
- 2026-12-26: bench of the wood tanks after `rooted`, laptop frame, high, new then old: 59.9 fps all. Nebari 4.5 against 4.4 ms on WebGPU, 5.2 against 5.0 on WebGL2. Kohaku 4.3 and 4.3 on WebGPU, 4.9 against 4.7 on WebGL2.
- 2026-12-26: the leaves of ferns and rosettes end in a point (`nature/fronds.ts`). In the water the roll of a leaf moved its two edges apart by the same amount all along, so at the tip, where they meet, it opened them into an upright cut. An edge now moves by its distance from the midrib. The outline also thins out sooner, with the rows closer near the tip, and the soft margin of Cryptocoryne has five rows to a wave: with two it was a saw. Nebari after it: 4.4 ms on WebGPU, 5.1 on WebGL2, 59.9 fps, as before.
- 2026-12-26: `tools/angles.mjs` measures what looks like a carpenter's work: corners, facets, straight walls, brothers that are all alike, in the pixels of a phone and three times nearer. A corner spoils its line for one width of the part on either side, not the whole part: a long shell with a hard lip is not a box. Broken stone keeps its edges and crystals their faces. The microscope, the frills and the organs sown on a skin have no rows to read and stay a matter for the eye.
- 2026-12-26: an eye has a globe of its own fineness (72 x 40, 48 x 27 on the light tiers) and a lid of 32 sides whose edge is a roll that turns in under the globe. The lid was 14 rows by 16 sides cut by the globe, a row of teeth in a macro shot; eyes are two to a specimen, so the finer mesh costs nothing. The stalk of a radiodont swells into the bulb and closes under the lid with no edge of its own.
- 2026-12-26: the margin of a medusa is a roll as thick as its wall, and its lappets are round tongues with a narrow cleft between them, each of its own width and length (`lappets` in `medusae.ts`), not a cosine sampled at four points. The sides move with the clefts, so every cleft falls on one; the rings gather at the margin and pay for it. The buds on the arms of the fried egg and of the upside-down jelly are thick cushions with a dimple, as on the living animals, no longer saucers with a paper edge.
- 2026-12-26: the shells of the radiolaria are plates with round pores: a bar flat in the wall widens towards its knots as much as a round hole between three bars asks for (`lattice`), and the knots stand a little aside from where the rule puts them, by new draws of the seed. The rods of the shrub leave along their parent and bend out; the hoop of Saturnalis is one body, not sixty pieces. Haeckel's plates show both the order and the unevenness.
- 2026-12-26: the great spines of a pencil urchin are worn clubs and spindles, bowed, each with swellings of its own, and turn over in a round end; five ridges, because nine on fourteen sides drew a crooked nut. The jaws of a flower urchin have three round lobes and a rolled rim, and no spine goes through one.
- 2026-12-26: the ribs of an ammonite are round waves, not half waves cut at the floor, and the lip is a roll as thick as the lime. The rings of the shell lie closer on the last whorl, where the ribs are large, than on the oldest one, so the ribs got round without more vertices.
- 2026-12-26: the net sponge (Clathrina) is woven of tubes that run on through the knots, not of bars that end there: at each knot the two that lie straightest are one bent tube, and a third is born from its side through a skirt. No tube is straight or of one girth, a stray pair of knots is always tied to the rest, and the chimneys are born narrow, lean and open in an uneven rolled lip. angles.mjs marks it a little higher than the old bars (8.8 to 10.3), because it now counts the bends of long tubes; the eye decides here. The siphons of the sea squirts have a rolled hem instead of a cut.
- 2026-12-26: a feather hydroid is no comb and a harp sponge no harp: every pinna and every string has its own length, bow and thickness, and a few are young ones that grow again after a bite. Order comes from the animal's plan, unevenness from its life.
- 2026-12-26: the deep octopuses (umbra) keep their head as it was: two rounder ones were tried and broke the sockets of the eyes, and in the finished picture the animal is believable.
- 2026-12-26: the by-the-wind sailor (Velella) had a wedge for a sail and a cut plate for a raft. The sail is now a thin sheet with a belly, a peak and slopes of its own per seed; the raft closes round and its blue hem hangs over the edge and ripples; the fringe hangs from under the hem.
- 2026-12-26: the closed crinoids. The bud's arms stood straight up like a brush cut level: now they part like a vane, longest at the shoulder, and close over the summit like a flame (twelve rings of three sides instead of nine of four, so the tube feet stay on after a touch). The fist's cup was a crumpled box: now a goblet with round buttresses, warts of all sizes and a rolled lip, arms of ten lengths that taper to a fine tip.
- 2026-12-26: under the microscope, three outlines were boxes. The hunter with a snout (after Didinium) had square shoulders: its front now closes round and the cone rises out of it. The collars of the rosettes were cut wedges: now a bell of rods that draws in at the rim, no two rods of one length. The jelly tube of the crowned rotifers was a straight-walled box: now a soft sack with a round foot, its two sides unlike. The stations of a long cell stand closer at its ends, so a blunt end is a curve and not three straight cuts. The rest was judged believable as it is: a phage head and a virus shell are true polyhedra, and stay so.
- 2026-12-26: the vases (Callyspongia, Niphates) ended in a flat cut with a square edge. The pleats now wander, run over a round lip and die out in the well. The rear spout of the trap tunicate was a cone with its tip cut off: now it narrows, opens again and rolls its rim, which is never quite level.
- 2026-12-26: a chain of salps was one barrel copied, cut straight at both ends. Every animal has its own girth, belly, length and band spacing, draws in towards two mouths with a soft rolled lip, and no lip is level.
- 2026-12-26: the crust that joins a colony to its rock no longer tears. Its rim was laid on the ground at a fixed distance, so where the stone steps one point stood on the crest and the next at its foot. It now creeps out from the foot in small steps and stops where the stone rises or falls too steeply, the outline and the ground under it are smoothed ring by ring, and the margin is a roll that dives into the stone (`colony()` in `reef.ts`). Of 323 crusts on 67 random colonies 208 had a tear along the rim, now 20, all under the animals.
- 2026-12-26: every polyp of a soft coral has the eight tentacles of an octocoral, with a spread of its own, where some had five or six stubs.
- 2026-12-26: second pass on the salps after the quality study: a barrel with wide mouths reads as a cut cone however soft its lip is. The body now closes to mouths of half its girth, the front one drawn up towards the back and the rear one down, as in Salpa. The sea whip of the snake star was smooth rods stuck on: whip and twigs are one coral with rows of low cups, a swelling where a twig is born, twigs that thin out, sway and fork once.
- 2026-12-26: the swimming bells of the siphonophores were one goblet repeated on a rod. A bell is now a dome that draws in towards its mouth, turns over in a soft roll and goes back inside as the veil, with a small hole; every one leans, sits and measures a little differently, and the stem thickens downwards and is never quite even. The sail of the by-the-wind sailor grows from a thick foot in the colour of the raft, the raft rises to it and its air rings end there, and both ends of the sail run out low instead of dropping.
- 2026-12-26: the harp sponge, second pass: straight rods at one distance on a straight bar are a comb even when their lengths differ. The stolon now winds, thins out and turns up at its end into the last string, so it has no cut end, and the stolons are born from inside the stalk; the strings crowd and part, lean outwards the farther they stand, bend each its own way, and the heads swell out of them by a neck, in many sizes. The pinnae of the feather hydroid bend like a rib instead of running straight, and every plume faces its own way, so two plumes no longer cross like a grid.
- 2026-12-26: the flytrap anemone (Actinoscyphia) had two long flat triangles for a disc: its outline was a squared cosine, and the bend of the stem kept growing above the disc and sheared the halves out. Now two hollow half circles on a short hinge, one a little larger, and the bend levels off above the disc. The folds of the carpet anemone are broad at the crest, of unequal height, with a margin that rolls outwards; the anemone that lets go of the rock closes its foot in a round sole instead of a cut.
- 2026-12-26: the arms of a medusa (Aegina, Atolla, Periphylla) swell out of the bell, and in clear jelly their root runs on inside (`foot.deep` of a thicket): a flat end there was seen as a sawn pipe. The stomach of an Aegina was a coin in the middle of the bell: now it lies in the ceiling, with a pouch towards every arm and a short mouth. The mouth of the crowned ones hangs in four uneven lips.
- 2026-12-26: the crown of a feather duster was a doily: every ray set its pinnules at the same places, and they joined up into rings. Each ray now has a pace, a length and a bend of its own, and the pinnules are longer where the rays stand apart. The coral a Christmas tree worm is sunk in grows in patches of cups, shoulder to shoulder, with buds at the rim: scattered over bare stone the cups read as rings that fell there.
- 2026-12-26: a star radiolarian carries its algae in the skin of the capsule and its living threads come out of the capsule, through the coat: both hung in clear water before. The arms of the flat ones end in a round bead of glass, not in a block.
- 2026-12-26: the stomach, the throat and the lips of a crowned medusa (Atolla, Periphylla) are one skin that narrows in one curve: as two parts they met in two straight-edged triangles. The coronal groove is a wide dip shaded by its own form, no longer a painted dark line. In clear flesh the edge of a foot lies on the skin (`sink` 0.02): sunk deeper it is seen twice, as a ring round every arm.
- 2026-12-26: the wings of a sea angel swell out of the flank: thick and long at the root, which lies on the skin of the trunk and clears to nothing there. They began inside the clear body, where their straight cut edge was seen through it. The little foot between them lies along the belly from a round end.
- 2026-12-26: a comb jelly closes at the pole opposite its mouth in a dome with a small dimple, where the sense organ sits: its profile began at almost half its width and left the body cut open there. The lips of a sack (Beroe) wave softly and do not lie in one plane.
- 2026-12-26: the anemone that swims (`pompom`) has let go of the rock, so its foot is a ball drawn in to a pucker, with folds of uneven depth that run to it, no longer a column with a round end.
- 2026-12-26: the rosette under the microscope (after Pediastrum) is one plate, wall to wall. Its cells were separate discs set in rings, so some overlapped and some hung in the water. Now the seats push each other into even places, every cell grows until it meets its neighbours, and a wall lies halfway between two seats, so both cells draw the same line; small pores stay only at the corners, and open and close with the slow breath. The whole plane is bent a little, or the walls would be ruled. `own` in `Matter` lets a shape say where its texture is read: on an outline far from a disc it was combed.
- 2026-12-26: a wound bacterium has to have room for its own bends. Amplitude, pitch and thickness came from three genes that knew nothing of each other, and where the radius of a bend fell below the half thickness the inner wall folded through itself into a white fan. `helixForm` now bounds them together: the radius of the wave (b squared over a) is at least 1.5 half thicknesses for every seed (least 1.55 over 641 seeds). Thick cells have fewer turns (1.4 to 3.3), spirochaetes keep their 7 to 12 and are thin instead. The notes read the same count. The ends are half circles, and the tuft leaves from the pole.
- 2026-12-26: `threads.stop(true)` is for lines that bend back on themselves: the blur is never wider than the bend, and changes slowly along the line. And a grain out of focus wears two or three soft rings of diffraction however far out it is, not a dozen hairlines: that holds for every family of the microscope.
- 2026-12-26: the stalked bells. A stalk that pulls tight was drawn flat from the side, and its zigzag broke into stars and dashes: now it is a spring seen a little from above, with fewer turns when it is slack, and it leaves the ground and reaches the cell on the open side of a turn, because on the tight side a projected helix has a cusp. Mouths and the lips of the vases are ovals (the slide is seen a little from above everywhere, `SLANT`), the growth rings of a vase go round it, unevenly spaced, two lodgers of one vase stay inside its neck, and every foot stands in a heap of silt instead of on nothing.
- 2026-12-26: a virus that enters a cell. The membrane was two lines and a cut-out laid over each other, with corners where they met and a ruled line where the grain of the cell stopped. `cell()` in `virus.ts` now draws one line: level, a round shoulder, then a wrap that closes over the virus until the neck pinches off. The cytoplasm is cut in slabs of `even` thickness that meet edge to edge round the pit, so the grain runs up to the membrane everywhere, and the ribosomes make room. Where the membrane holds an enveloped virus, its spikes are hidden: they are bound. The genome inside a shell is a round coil, not a ring of polygons. The phages keep their flat `host()` as it was.
- 2026-12-26: no two spindle viruses are one casting. Each body has its own length, girth, fuller end, pointedness, bend, spin and tail, from new hash slots of its own, so no older draw moved and the grower keeps the body it had. In a rosette each stands off by its own length, and the far tip is round.
- 2026-12-26: a bracket fungus seen from above is an oval grown forward from the wood, with a rim in long shallow waves. The short high waves it had made every lobe a folded corner. Its back goes into the wood along the whole height, by how far forward each place is and towards the heart of the trunk, so a leaning trunk never shows an open back; a hoof is not broader than its trunk; thin shelves thicken towards the bark.
- 2026-12-26: the salt of the crystals (`salt`) is a druse, not beads on a rod: cubes set on one another a good part inside, nearly in the lattice of their host, each with its own three lengths, some faces flat and some sunk in uneven steps to a small bottom, their young half in their edges, all on a crust. The edges are straight still, with a fine round on them (see 2026-12-24). The panes (`panes`) are leaves of glass with a round head, and the lines of growth run along the edge of each day.
- 2026-12-26: a slime mould is laid on its seat as woven (`layer` in `plasmodium.ts`), not on the formula of it: the two are up to 0.03 apart, more than the mould is thick, and stalks and film stood in front of the bark. The front is a cushion whose edges go under the bark, with webs and holes made by its own thickness; it was a sheet worn away by noise and read as torn paint. Trunks run out behind into threads instead of ending in a club, veins end closed, open cups are torn unevenly and show their wool.
- 2026-12-26: `tools/joined.mjs` was too kind to the land, and three rules of it are stricter. Most woven tubes have their faces turned inwards, so a part that hovered outside one, within its own width, counted as sitting in its mouth: the faces are now turned by the volume they hold. A sheet has no inside: it holds what goes through it, not what lies near it. Loose pieces that touch are first tied to each other, so the gap is measured where it opens. With the old rules most land families stood at the floor of the measure; with these, 14 sundews and 14 crawlers of 14 had parts more than half a pixel off.
- 2026-12-26: a foot (`born.ts`) is let down to the very facets of its body, or called back to the margin of a leaf, takes colour and movement from that place, and stands on the same place of the same facet in both poses (`Weave.feet`, `twin`). It had been right in each pose and up to 1.9 px off halfway between them. What grows out of the open end of a stalk starts in that end.
- 2026-12-26: a round surface always closes (`grid` leads its last quarter home, and its colour too). Lumps that did not come back to where they began had left a slit down logs, stumps, pots and caps, up to 12 px wide on a phone.
- 2026-12-26: a lichen's shields rise from the lobe under them, one place for both poses. Two of them push each other flat and never pass through one another; one without room looks for it farther off, or stays small. None is left out, since the field note counts them. A lobe has more than two knobs across its front: with a single one it came to a point like a kite.
- 2026-12-26: the leaf on a walker's back has no stool: a keel deepens out of the insect's back and runs on as the midrib. The leaves of twig walkers have a stalk, a blade that hangs and a turn of their own. What the legs are cut to is still the old shape, so the gait is unchanged. Bristles stand on the leg as woven.
- 2026-12-26: a crawler's legs, feelers and jaws begin well inside the body, its papillae and wool on the hide as woven. From the skin on, a leg is shaped and bends as it did.
- 2026-12-26: the clear heads of an urchin crystal swell out of their needles, as a crystal with two ends does.
- 2026-12-26: the bell of a ghost flower opens out of the end of its stalk, and the buds beside it close round a heart.
- 2026-12-26: the gut of the trap tunicate (Megalodicopia) hung free in its hood, over a stalk cut open inside the bell. The hood now has a floor with flesh under it: the gut starts at the mouth in that floor, swells into a stomach, turns once in the flesh and runs up into the rear spout. The stalk is born from the underside of the body.
- 2026-12-26: the fingers of a siphonophore's skirt (936150) ended in a flat cut with a hard orange line. Each now closes in a tip of its own, between round and pointed, with its own length of taper and girth, and the colour fades in. The swimming bells turn in at the mouth from the lean of their wall, without an edge, and press softer on each other.
- 2026-12-26: the web of an umbra ends in a hollow curve from arm to arm, deep near the arms and each a little unlike the next (2005358409 ended in a straight cut); its columns gather at the arms. The arms hang and spread a little unevenly, and the ears grow from a long soft shoulder of the mantle, no longer from a fold. The rows of the mantle stand closer at the tip and at the roots of the ears. The marks of the umbras had not gone up in the round before: that table set 24 specimens against 60, and on the 24 they share nothing had changed.
- 2026-12-26: a round part keeps its hold from one pose to the other (`Weave.hold`). Tubes, turned bodies and balls took their first column from a fixed direction of the world; when the drawn-in pose lay on the other side of it, the part was turned over and went flat half way: the pouch of a slipper orchid was a thread for most of a touch. Drops are held the same way: beads of sundew (7987655, 8243481) went flat half way through a touch and now stay round. What dew looks like is still to be chosen.
- 2026-12-26: the pouch of a slipper orchid hangs from a claw that comes out of the column, and the hairs of a combed lip go through the tongue instead of standing on its edge.
- 2026-12-26: the salt of the crystals is a crust on a stalk that leads (replaces the druse of the same day, and for salt the straight edges of 2026-12-24): few large crystals, none wider than two and a half stalks, and many small ones, dense at the foot, each with worn edges, some with a hollow stepped face. Large ones are clear: a wall marked `CLEAR` (a gloss above one) is not drawn where it faces the lens, only its edges and its frosted clouds are, so one sees the far walls and the stalk through it, sharp, for no pass more. Refraction alone could not show the stalk, it only knows the surroundings.
- 2026-12-26: a rosette of lichen breathes as one, shields and all, and a touch takes both all the way. With a beat for each lobe, the lobes came up through the floors of the shields that lie on them.
- 2026-12-26: stems that meet at a knot grow into one skin (`woven` in `plans/kit.ts`): near a neighbour the skin of each stands on the one soft surface that wraps them all, and takes its normal from there (`Part.face`), so no seam or crease is left. Grafting each tube on the side of another was tried first and thrown away: two tubes of one girth fold the fillet over itself. The net sponge is drawn this way, vents too; its tubes bend softly through the knots, where the round before had left corners of 70 degrees (mark of the nets 12.8 at the start, 16 after that round, 5.2 now, vertices of a net +14 per cent, of the family +1).
- 2026-12-26: the glass of the radiolarians flows the same way: a pore between bars is round and a knot has no elbow, in the balls, the towers and the flat discs with arms (2522988). Bars that belong to one shell are now one part, whatever their girth. Mark of the family 37.6 at the start, 33.1 after the round before, 13.6 now, vertices +12 per cent.
- 2026-12-26: the cup of the fist crinoid (9409258, 3605885) was a stone cut in five flat faces, because its wings were ridges that met. It is now a round belly on which each wing swells apart from the others, with its own breadth, height and lean, and its warts are round, no longer long streaks.
- 2026-12-26: the foot of a colony is one saucer, the slope and the single bend that fit the stone best, whose margin alone goes down to the ground. It followed every crest and crack before, and 20 of 323 crusts folded over themselves and tore; now none of 296. Turf and cones settle after the animals and keep clear of their feet: weed came out through the flesh (1000543).
- 2026-12-26: the lobes of a lobed comb jelly (1000702, Bolinopsis) are round paddles with a thick lip that rolls over into the throat, one a little longer than the other, and the notch between them is a U: they ended in points, with straight edges. Combs and canals run down the lobes on the same wall. The sack-shaped one (7891128) has a soft lip too, where its margin turned back at 100 degrees.
- 2026-12-26: the mesh of a carpet anemone has most of its rows on the face, closest at the margin: a tentacle stands on the flat faces of the mesh, and where they were long one corner of its foot lifted as the sheet folded at a touch (worst gap 1.96 px, 0.7 now). Its tentacles are thick enough to be seen as square with four sides: they keep six (`Part.least`), with two rows fewer (vertices of a carpet +10 per cent, of the family +2).
- 2026-12-26: the head of the moon-shaped Pisces (2028712648, 2021292934) is one round line from lip to back, as a discus or a moonfish has it. A step at the forehead had cut it into a straight brow and a straight chin. One factor of the outline, fins and markings as they were.
- 2026-12-26: the round on joined and rounder forms, sea, land and microscope together, checked on the merged code: 3120 specimens built, none fails; `joined.mjs` with 12 of each family, sea 9 of 228 with a gap, the widest 0.75 px on a phone (1.96 before the second round), land 4 of 204, the widest 1.36 px (slug 1001074; 14 and 7.78 before), 32 tanks with nothing loose. The microscope, lantern, tuft, maw and sporangia are not read by that tool and were judged by eye. Frame times old and new, milliseconds on WebGPU / WebGL2, all at 60 fps: urchin 1001040 6.1 / 8.6, now 6.2 / 9.0; lichen 1029447 11.4 / 11.1, now 10.9 / 12.2; honesty 1002111 9.7 / 15.5, now 9.8 / 12.9; crown virus 2127325254 1.4 / 1.2, now 1.8 / 1.2; rosette 2103503880 1.7 / 0.8, now 1.9 / 0.9; crinoid 9409258 4.2 / 5.3, now 4.3 / 5.4. No real phone was measured.
- 2026-12-26: measured old and new, high tier, 1280x800 at ratio 1.5, all at 60 fps; milliseconds per frame uncapped on WebGPU / WebGL2. Comb jelly 7891128: 6.6 / 8.2, now 6.8 / 8.4. Swimming anemone 1866254: 4.0 / 5.6, now 4.0 / 5.5. Net sponge 1042435: 5.9 / 9.9, now 5.9 / 10.4. Radiolarian 2522988: 5.2 / 7.2, now 4.9 / 7.8. Umbra 2005358409: 3.9 / 4.0, now 3.6 / 4.0. Carpet anemone 1001635: 6.7 / 10.7, now 6.9 / 11.0. Building one takes longer where stems grow into one skin: net 83 ms, now 154; radiolarian 21, now 58 (`woven` leaves out what a whole ring cannot feel, or it would be 184 and 96).
- 2026-12-26: the hem of an umbra's web bends evenly from arm to arm, half as deep again as in the line above. That first curve was steep at the arms and flat between them: seen from the side a wide web (2000001965) still ended in a straight cut, with a nick at the arm.
- 2026-12-26: on an upright screen a long swimmer climbs (`wish`, `climbs` and `climb` in `motion/behaviour.ts`, `climbFor` in `main.ts`). It leans up by the least of six angles (up to 0.62 rad) at which its own outline is nearly as large as it can be, and only if that makes it at least 12 per cent larger. The rest keep their pose: a round fish, a jelly that hangs, an umbra and all that are anchored stay as they were, and so does every one on a screen that lies on its side. Turning the phone measures again, and the animal swims into the new pose.
- 2026-12-26: under the microscope a form tells how far it reaches (`reach`), and the field follows: from 1.6 units up, 2.1 times the reach. It was never narrower than 2.64, so a small heliozoan, a small colony or a star stood lost in it, while a long worm nearly touched the edge. Median of body over field .81 to .96 in the families that changed, never above 1.02. The larger ones already filled it and keep the width they had.
- 2026-12-26: a plant that stands in the open has a place (`Species.open`, `plot` in `setting.ts`): the setting that animals have, scaled by the plant's height and kept off its foot, with logs behind, stones and bonnets lower than the plant, duller, at most three together, and dimmer still where they glow, or one looks at them first. Crozier, seed head, ghost, sundew, succulent, crystal, and the orchids of the ground. Orchids and lichens on a branch keep their branch.
- 2026-12-26: the old litter of those plants is woven, takes its share of the dew and is then swept away (`Weave.sweep`). Dew is shared out at random over all that lies there: litter that was left out gave its drops to the plant, and no plant was quite the one of its link. Checked vertex by vertex on 30 of each of the seven families: only litter is gone.
- 2026-12-26: measured old and new in turn on a busy computer, best calm second of each, milliseconds per frame uncapped, WebGPU / WebGL2. High tier, 1280x800 at ratio 1.5: crozier 2395839 12.4 / 19.3, now 11.5 / 20.5; seed head 2863186 18.3 / 16.0, now 9.9 / 17.1; orchid 1199463 10.2 / 17.8, now 10.7 / 19.4; succulent 2388920 6.7 / 8.2, now 8.2 / 11.5. Medium tier, a phone of 390x844 at ratio 3: succulent 2388920 3.7 / 4.4, now 3.9 / 4.9; swimmer 1807816 2.2 / 3.0, now 2.2 / 3.2; heliozoan 2104159937 1.5 / 2.0, now 1.6 / 2.7. The place of a plant costs up to 1.6 ms, 3.3 for the succulent among flowering cushions; the climb and the field cost nothing that can be told from the noise.
- 2026-12-26: the owner looked at the thirty before and after pictures of the round on joined and rounder forms (18 sea, 7 land, 5 microscope) and approved all of them: none is to be redone. They are the measure for a new family: every part born from the body, no straight cut, no two parts alike.
- 2026-12-26: the owner chose the water and the drops on the page of the quality study: "Superficie e raggi" and "Trasparenti e piccole". Behind a swimmer there is now the surface seen from below (`column` in `render/stage.ts`): a sheet at a distance that grows towards the eye's own height, so its swells crowd together as they run away, bright only where the open sky stands over it. The beams come down from it and reach deeper than before. It is one shader on the backdrop, no new pass and no texture, and the haze on the rock behind anchored animals takes it too, so stone and water stay one place. In a tall window the swells are finer, or a phone would show two of them.
- 2026-12-26: a drop that hangs free is a lens (`free` and `pearl` in `flora/terra/living.ts`): it is filled by the colour it hangs from, dark above and bright below because a lens turns the picture over, with the light gathered low on the side away from the sun and a dark line just inside the edge. It was a grey bead with a white star. So its colour now matters: `dew` asks for the skin it hangs from (`spot` in `born.ts` gives it), and white is no longer the colour of water. Drops that lie on a skin are as they were.
- 2026-12-26: on a sundew each drop leaves room for those already on the leaf, down to half its size. The size is found with the leaf open and kept as it folds, so a drop does not swell while the leaf moves. Full size on every hair, a dense leaf (8243481) carried bunches of grapes.
- 2026-12-26: all fifty still pictures of the wall and the strip are taken again: they showed the water, the feet and the forms of 2026-12-24. `tools/wall.mjs` now waits for the specimen it asked for (`show`): since a plant is built in slices the one before it stays on the screen until the new one is ready, and the tool was photographing that one under the wrong name.
- 2026-12-26: measured old and new, all at 60 fps when paced; milliseconds per frame uncapped, WebGPU / WebGL2. High tier, 1280x800 at ratio 1.5: swimmer 1807816, in alternating seconds of the same minute, 3.9 / 4.8, now 3.9 / 4.9; colony on its rock 1042435 6.0 / 10.6, now 6.0 / 10.8; dense sundew 8243481 11.0 / 15.0, now 11.3 / 13.1. Medium tier, a phone of 390x844 at ratio 3, swimmer 1807816 in alternating seconds on a busy computer, medians: 12.9 / 12.1, now 10.7 / 10.9 (2.0 / 2.9 for the old one when the computer was calm). Neither the surface nor the drops cost anything that can be told from the noise.

### 2026-12-27 | How it is made, on an iPad and like any page

- 2026-12-27: why the story page never loaded on an iPad. It showed nothing until the engine was ready, and the engine's frame waited below the page. WebKit gives a frame
  outside the window one animation frame every ten seconds, and the engine loads in steps of a frame: under WebKit with `?webgl` it was not ready after 50 s, and in Safari on the iPad
  simulator (iOS 27.2) the page still had no animal after 40 s. Chrome does not do this, which is why nobody had seen it here. Not tried on a real iPad.
- 2026-12-27: every chapter is whole before the engine is asked for: words, drawing and a still of the right animal, taken from the engine in the pose it is born in
  (`tools/story-stills.mjs`). The living one takes over in the chapter on the screen only. If WebGPU, WebGL or the frame fail, nothing is missing. First whole chapter through 9 Mbit/s:
  3.2 s and 1566 KB before, 0.3 s and 146 KB now; on WebGL2 with a processor four times slower 5.5 to 6.0 s
  before, 0.4 s now. The living animal comes after 4.1 to 4.7 s, 5.8 to 8.3 s there: later than it used to, since it no longer holds anything back.
- 2026-12-27: the stills weigh 4.7 MB in the repository. A visitor takes one size of each, and those below only when they come near.
- 2026-12-27: the page scrolls by itself, and a script of ours only sets it down softly near the top of a chapter (`settle.ts`). `scroll-snap-type: y proximity` was measured first: Chrome
  pulls back to the chapter one is leaving for any wheel step under a third of the screen, and WebKit does not snap at all under a wheel. `scrollTo` with `behavior: 'smooth'` goes on to
  its end in Chrome whatever the wheel says. Never with reduced motion.
- 2026-12-27: what only Safari on a device shows, each found in the simulator. It asks the page inside a frame for its `touch-action` though the frame takes no touches: with `none` in there a
  finger that began on the animal did not scroll. It tells a scroll position a frame or two after a script asked for it: the glide took its own echo for a hand and stopped. Its bar
  takes 84 points of the first small scroll. It keeps a page shrunk for good if anything was wider than the window for one instant: the styles came after the script now and then, so
  they travel inside it (`story.css?inline`).
- 2026-12-27: over a frame that does not listen to the wheel WebKit does not scroll the page outside. The frame hears it and does nothing with it.
- 2026-12-27: the letters are asked for without holding the page back (`media="print"` until they are there). They still come from Google.
- 2026-12-27: a tablet that is turned stays at the point of the chapter where it was.
- 2026-12-27: how it is made has a door of its own in the top bar, the only outlined one: a coil that grows as the shell of the page does, 1.92 a turn, and the words; on a phone the coil in
  the bar and the words in the menu; a line in the welcome. The main page grows by about 290 bytes, compressed. Which of three ways in stays is the owner's choice.
- 2026-12-28: the owner chose the outlined door with the coil, over a plain word among the others and a line only inside the menu. It stays as it was published.
- 2026-12-30: the picture of a shared link is the jellyfish of the Labs card on netmilk.ch (1000445, Ignota planovitrea) under the surface of her sea, before the name in her pink (owner's
  request: the orange animal did not convince). `tools/share.mjs` takes it from the engine. The address carries `?v=`: raise it with every new picture, or the places that keep previews show the old one.
- 2026-12-30: the boxes of the animals. In the drawer of a tank the count floated between two fish and a visitor could not tell whose it was. Every animal now has its box: the portrait, larger, the name, and
  along the foot of the same box `- 7 +`. The three places are always there, also at zero: before, the plus moved when the first animal came in. On a phone on its side the two buttons for the whole tank stand
  at the left of the row instead of over it, which gives their line to the portraits.
- 2026-12-30: an arrow says that something opens, not what. Closed, the button of the drawer shows three of the tanks it holds and says how many others there are; a die beside the name of the tank opens another
  of the same kind, one never seen first. On a phone held upright the five big buttons are a sign over a word, a thumb wide each.
- 2026-12-30: the panel of light, background and lens had a sign in the top right corner that nobody pressed. Its button is now one of the big ones, with a name (Light, Scene), next to the drawer whose place it takes.
- 2026-12-30: a tank on an upright screen opens whole. The loader drew the framing it would open on, 6.8 units high, so the drawing ran off both sides of a phone. Now it draws the tank as wide as the screen and,
  on a phone, asks to turn it while there is time to read; the picture takes its place line for line and then the camera comes closer (`enter` in `aquarium/view.ts`). The second drawings (`line-*-tall.bin`) are gone.
- 2026-12-30: a phone climbs to the pixels of its screen. On an iPhone the passes drew two pixels to a point and the print enlarged them to three, 44% of what the screen has: sharp on a computer, soft in the hand.
  The pacer could only take pixels away. Now two is where a phone opens, and where the frames stay on time it goes to 2.5 and 3 (`pace` in `render/pixels.ts`), in about seven seconds; a step that does not hold is undone
  within half a second and tried half as long. A phone that struggled at two behaves as before. At 402 x 874 on an M-series Mac a frame of the heaviest creature (1000887) goes from 6.4 to 8.9 ms, of a light one from 2.5 to 3.6.
  Not measured on a real iPhone: `?fps` now writes the pixels to a point it has reached. The crevice passes at half resolution would give back 5% and were left alone.
- 2026-12-30: the widest disc of the blur is counted in points (`widest` in `render/pipeline.ts`). It was a number of pixels: with a finer picture the same number was a smaller disc, and the background came into focus.

### 2026-12-30 | The view through the eyes of a fish glides

- 2026-12-30: the owner found it jerky. Measured on 24 fish in seven rides of four tanks (`tools/ride-check.mjs`, no browser), there were four causes. The camera read its fish before the fish had moved, so it was
  a frame late, and with uneven frames late by a different way each time: a shove in nearly every picture. The angle of its gaze was cut at a limit, so what passed right behind it changed sides in one picture. The filter of the
  heading was of the first order with a hard limit, so each such jump became a turn from 70 degrees a second one way to 70 the other at once. And it followed every swing of the head, about one a second.
- 2026-12-30: so the fish move first (`swim`), the camera looks, and then the poses are handed over for that camera (`show`). Heading, pitch and place are carried on damped springs (`glide.ts`) whose speed
  never jumps, exact at any frame rate. The gaze fades to nothing behind the fish, and neighbours fade in and out of its attention.
- 2026-12-30: the price is a delay: the eye is about 0.12 s behind the fish and the view turns about 0.5 s after it, instead of 0.03 and 0.26. A slower spring was only a little smoother, and further behind. By hand the springs are
  much faster, and a drag answers as before, a push within 16 ms of it. The horizon stays level, as decided on 2026-12-20.
