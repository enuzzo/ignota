# Surface history and occasional visitors

2026-12-12. Design study only. The first test scene is the desert garden #1000010.
Keep the existing owner comparison unchanged. All tuning values below are proposals.

## 1. Make a few imperfections survive a camera move

Use three independent controls in the test harness. Keep clean specimens possible.

| Layer | Proposed starting test | Attachment and light |
|---|---|---|
| Wear | One interrupted scuff on a projecting lip | Modify roughness and normal along the edge, leave pigment mostly intact |
| Residue | Two small pockets in sheltered folds | Sample in undeformed surface coordinates, taper the deposit at its edge |
| Debris | One cluster of 1 to 4 irregular grains | Anchor to a triangle by barycentric weights, inherit deformation, add contact shade |

Use separate hash fields per seed, organ, layer and candidate. Rank candidates once so
increasing density preserves the first grains. Weight by surface area to avoid accumulating
dust at dense tessellation. Reject stretched seams, floating anchors and embedded fragments.
Use dry mineral flakes at the plant base, pollen near fertile parts, a worn joint on a
walker and sparse trapped silt on a wet swimmer. Keep transparent membranes mostly clear.
An old nick belongs to the silhouette if it is visible in profile.

Start in src/flora/anemone.ts and src/flora/materials.ts. For animals, inspect the rest
coordinates feeding src/creature/micro.ts before adding masks. A grain on a shader-deformed
surface needs the same vertex deformation. A parent transform alone will slide.
Fade subpixel grain contrast into roughness without changing its random identity.

## 2. Give air and visitors different causes of motion

src/main.ts already requests 6 + 30 * habitat.air motes on land at level 0.25.
Redistribute that budget first. Use a shared lateral gust near the ground with a local
height falloff. For passive grains integrate dv/dt = (wind - v) / tau + gravity
with constant wind per step, vNext = target + (v - target) exp(-dt / tau),
target = wind + gravity * tau. Stop at contact. Recycle outside the view.
Keep static deposits independent of runtime collisions so a shared specimen stays reproducible.

For active flight, select a point near an organ, brake into a hover, correct drift, make
a quick change in heading, translate sideways and leave. Separate gaze and travel direction.
[V] [A syntax of hoverfly flight prototypes, Fig. 9](https://noah.nrw/download/pdf/5116462.pdf#page=11)
shows distinct head and body yaw traces in Eristalis. Do not infer a universal hover time.
For submerged gardens use a separate swimmer with passive drift between propulsion bouts.

## 3. First visitor, a six-legged desert scout

- Pick a reachable route around the plant base. Draw events from seed and visit index,
  never per frame. Follow connected arcs by distance travelled. Reject paths through
  stems and relief too steep for the legs. Start behind cover and exit before recycling.
- Stop translation for a scan. Alternate brief rotations and fixed headings. Keep some
  memory of turn direction. Choose the next arc from the final heading and free space.
  [V] [Scanning behaviour in ants, results and Fig. 6](https://research-management.mq.edu.au/ws/portalfiles/portal/321548880/320918898.pdf)
  reports 57% of inter-fixation turns within +/-45 degrees and signed group medians
  of +42 and -41 degrees in Melophorus bagoti. These describe scans after channel exit,
  not ordinary walking curvature. Use them to check a distribution, never as fixed steps.
- Keep supporting feet in world space. Predict each swing endpoint from body velocity
  plus angular velocity cross hip offset. Replant during pivots even at zero forward speed.
  [S] [Stepping patterns in ants](https://pubmed.ncbi.nlm.nih.gov/9317406/) reports shorter
  inner strides on curves and outer stride length independent of curvature. See
  [terrestrial gaits](terrestrial-gaits.md) for the leg solver. Use the rendered bed's
  actual height and normal including scale, offset and relief. Check individual stones.
- Prototype one visitor at a time with long empty intervals. Suppress a new entry if
  the camera is too close for a plausible route. Keep visitors out of autofocus
  selection while retaining scene occlusion, contact shadows and depth of field.

## Acceptance tests in order

1. Lock seed, time, camera and light. Compare clean, worn and deposited surfaces.
   Orbit to grazing light and back. Reject swimming dirt, repeated stamps and halos.
2. Replay the same gust and scan at 30, 60 and 120 Hz simulation input. Check contact
   frame by frame and verify timing and turn direction survive frame rate changes.
3. Watch a minute in real time. Reject predictable loops, focus theft and constant activity.
   Force a visit for QA only. Measure idle and active frame times on WebGPU and WebGL2
   on desktop and a real phone. Reduce distant leg detail and grain instances first.
