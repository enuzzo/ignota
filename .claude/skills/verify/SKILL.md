---
name: verify
description: Runs the real build of Vita Ignota in a browser and tries to break it. Use before publishing any change to what the page shows or does, and when asked to verify or test a change.
---

# Verify Vita Ignota

## The command

Run it from the root of the repo. It needs `npx playwright-core install chromium` once. One GPU job at a time on the Mac:
`/tmp/ignota-bench.lock` is the turn, and only the one who took it removes it.

```bash
npm run build && (
  until mkdir /tmp/ignota-bench.lock 2>/dev/null; do sleep 2; done
  npx vite preview --port 4286 --strictPort & server=$!
  trap 'kill $server; rmdir /tmp/ignota-bench.lock' EXIT
  trap 'exit 1' INT TERM HUP
  sleep 2; failed=0
  for backend in webgpu webgl2; do for hand in mouse touch; do
    node tools/aquarium-navigation.mjs http://localhost:4286/ $backend $hand || failed=1
  done; done
  exit $failed
)
```

Each of the four runs ends with one line that lists what it went through. Allow about two minutes a run: use the background.

## What has broken before

- **Controls off the screen, and no error.** With the page split into doors, tanks and gallery lost the base styles: the
  controls stood 5000 px below the screen. After a change to `src/entry.ts` or to the CSS, open `/`, `?aquarium&scape=mori`
  and `?gallery&aquarium` and check that the buttons are inside the window.
- **WebGL2 only.** The warm-up of glass and water threw `invalid weak map key` and left the meshes after it without shaders.
  It showed on a phone-sized screen, in the macro of one shrimp.
- **Drawn once, too early.** What is drawn a single time while the loader rehearses misses the meshes whose shaders are not
  ready. The low tier went black, the far land lost layers. Try `?tier=low`, a slow load, and a second visit with a warm
  cache; `node tools/tiers.mjs dist` compares the light of the tiers on both backends (it does not take the lock itself).
- **A second and a third touch.** Taps close together sprang a closed animal open again. Tap three times within two seconds
  on `#1005205` and `#1000190`.
