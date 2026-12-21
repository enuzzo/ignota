# Freshwater grazers | modelling references

2026-12-20. The second pass uses the landmarks of living animals to build the indexed surfaces at two levels of detail. The photographs below were checked visually. Keep the original framing, use separate specimens to corroborate landmarks, and preserve differences of angle, posture and colour morph.

## Crystal Red shrimp

Compare the [current render](../public/aquarium/crystal-red.jpg) with these photographs in order.

1. [Side view on gravel](https://commons.wikimedia.org/wiki/File%3ACaridina-cf-cantonensis-crystal-red.jpg). Start here. Align the eye, dorsal margin, lower skirt of the carapace, abdominal joints, narrow last segment and tip of the tail. Trace the underside separately. The original body read as a single inflated volume. The new mesh separates the six overlapping abdominal plates, narrows the last segment and retains space under the branchial chamber.
2. [Living animal and spread fan](https://commons.wikimedia.org/wiki/File%3ACrystal_Red_Shrimp_%28Caridina_cf._cantonensis_sp._%22Crystal_Red%22%29.jpg). Check the taper and the separation between the paired outer lobes and the centre of the tail. Use this view for the red and white markings after the contour works in grey.
3. [Oblique feeding posture](https://commons.wikimedia.org/wiki/File%3ACaridina_cf._cantonensis_%28crysta_red_shrimp%29.JPG) and [front of the head](https://commons.wikimedia.org/wiki/File%3ACrystal_red_shrimp_closeup.jpg). Locate the eyes, antenna bases, mouth brushes and stance on the substrate. Verify the leg span from above.
4. [Adult among leaves](https://commons.wikimedia.org/wiki/File%3ACaridina_cf._cantonensis_-_crystal_red_-_1_adult.jpg) and [pair on wood](https://commons.wikimedia.org/wiki/File%3ACaridina_cf._cantonensis_-_crystal_red_-_2_adults_bis.JPG). Check the silhouette at the size the animal occupies in a full aquarium.

[Klotz and von Rintelen, 2014](https://zenodo.org/records/5693640) report a rostrum length of 0.30 to 0.48 times carapace length for *Caridina logemanni*. Use that proportion as a cross-check. The trade name Crystal Red and older photo labels alone do not establish the lineage of a particular captive individual.

## Ramshorn snail

Compare the [current render](../public/aquarium/planorbella.jpg) with the following views of *Planorbella duryi*.

1. [Two living animals on sand](https://commons.wikimedia.org/wiki/File%3APlanorbella_duryi_01.jpg). Match how the shell is carried, the broad last whorl, the recessed centre and the amount of soft tissue visible below the opening. The old opening crossed the foot in a straight line. The new shell terminates in a rolled lip around the neck.
2. [Live oblique view](https://commons.wikimedia.org/wiki/File%3APlanorbelladuryi.jpg). Follow the thin projecting lip into the mantle and the soft head. Check how the tentacles leave the head. Rebuild this junction before adding growth striae.
3. [Foot against the glass](https://commons.wikimedia.org/wiki/File%3APlanorbella_duryi_-_Posthornschnecke.jpg). Check the contact patch, mouth and shell tilt while the animal turns.
4. [Shell in profile and aperture view](https://commons.wikimedia.org/wiki/File%3APlanorbella_duryi_shell.jpg) and [opposite views with a scale bar](https://commons.wikimedia.org/wiki/File%3APlanorbella_duryi_shell.png). Fit shell thickness, offset, lip flare and handedness independently. Check against the [Florida Museum identification guide](https://www.floridamuseum.ufl.edu/iz/resources/florida-snails/).

## Envato leads

Public catalogue check only. No third-party geometry or media was acquired or bundled.

- [Shrimp by madi7779 on 3DOcean](https://3docean.net/item/shrimp-3d-model/46603427). The listing describes separate meshes and textures, without a rig. Species and proportions need verification. This is a marketplace listing, with no confirmed entitlement through Elements.
- [Terrestrial snail by TurboSquid](https://elements.envato.com/terrestrial-snail-with-detailed-shell-GHRAFKC) offers an OBJ. Its shell and head differ from the target. [Snail by PixelSquid360](https://elements.envato.com/snail-JYT8AW) is listed as a 360 render. No matching editable ramshorn model was verified.
- Motion leads for a later signed-in check include a [freshwater red shrimp](https://elements.envato.com/concept-12-a1-view-of-rili-shrimp-in-aquarium-JPG5GHY) and a [ramshorn crawling in a tank](https://elements.envato.com/a-tiger-barb-fish-nibbles-at-an-upside-down-batik--AVKFW8P). The public listings did not establish preview playback or species. Check the footage before using it for timing.

## Inspection

The side, oblique and full-zoom comparisons use the same camera code for both generations of geometry, including the new tracking of the feeding end as the animal fills the view. Use a two-finger pinch to keep tracking or pan with Shift and drag to release the subject.

The walking legs solve a two-link triangle in the vertex shader. The rest chain supplies radial offsets and surface normals. During stance the target moves backwards in body space. A smooth return arc lifts the tip on the recovery stroke. The six root and target pairs use existing mesh attributes and one gait clock per animal. The shell stays rigid, with separate clocks for the foot and the head. Contact is estimated against a local support plane. Individual tips do not collide with each grain of gravel.

[UniRig](https://github.com/VAST-AI-Research/UniRig) estimates skeletons and weights from a mesh. Its documented installation uses CUDA. The [FLiTo demo](https://github.com/apple-aiml-research/ml-flito) supports Apple silicon and reconstructs a static object from one view. The animal meshes and joint definitions here are original, built from multiple views. Neither tool is a runtime dependency.

For a tracked Retina check run `npm run bench -- --scape ryuboku --fish 300 --auto --macro crystal-red` and repeat with `--macro planorbella`. The bench checks both the selected animal and the zoom limit before timing. Use `node tools/aquarium-navigation.mjs http://localhost:4286/` for the touch regression.

## Measurements

On 2026-12-20 a local M4 Max ran Chromium headless at 2304 x 1440, high, with 300 swimmers. Ryuboku averaged 60 fps in both backends before and after the rebuild. With maximum zoom, Crystal Red averaged 60 fps in WebGPU and 59.9 fps in WebGL2 (0.2% late). Planorbella averaged 60 fps in both. The reef averaged 59.9 fps in WebGPU (0.2% late) and 60 fps in WebGL2. No errors were reported. These are ten-second windows after warmup. A base M2 and a physical phone remain unmeasured.

## Local three-way study, 2026-12-20

The comparison at `/review/flito/hybrid.html` uses the current aquarium meshes, static FLiTo 1-step reconstructions, and an animated transfer on the same rigs. The default aquarium is unchanged. For the live study use `/?aquarium&hybrid&scape=ryuboku&focus=crystal-red` or replace the last value with `planorbella` in the development server. Review assets are local and excluded from Git.

The two photographs are [DirkBlankenhaus, Crystal Red](https://commons.wikimedia.org/wiki/File:Caridina-cf-cantonensis-crystal-red.jpg) and [RealGatba, Planorbella](https://commons.wikimedia.org/wiki/File:Planorbelladuryi.jpg). The local Apple demo removed the background and decoded a vertex-coloured SDF mesh for each. In the local review directory, `node bake.mjs` projects both GLBs into paired 256 x 256 colour and depth maps. The two binary files occupy 1 MiB combined before GPU mipmaps. No generation server or large GLB is needed for the tank. Preserve source credits and review usage terms before any redistribution.

Profile registration is approximate. The shrimp uses the eye, pleura and tail, the snail uses the shell axis and aperture. Exclude reconstructed extremities and keep the original joints and clocks. The missing flank comes from the single-view reconstruction. Some lighting is still present in the pigment. Inspect both flanks in the neutral and colour views. The comparison stores a preference locally per animal and never changes the default tank.
