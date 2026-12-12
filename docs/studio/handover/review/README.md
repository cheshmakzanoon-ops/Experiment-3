# Review frames and measurement tools

These files record diagnostic runs over several intermediate states of the 12 December studio pass. All PNGs are original renderer outputs. They are stored under [frames](../frames/) outside product assets. The later changes documented by the individual owners may be absent from a picture. Older references to scratch paths in their notes are local provenance. Only the selected outputs linked here and the scripts in this directory travel with the checkout.

## Full-scene camera checks

The following views use the game renderers and simulation in an isolated browser fixture without menu or HUD. They predate some of the final geometry, optics, contact and camera changes. Formula used a Low preset on a 640 × 360 viewport with a 480 × 270 render target. The other three ran at 720 × 405 with High-derived settings, 512 shadow and texture limits, environment reflections and MSAA off. All nine captured frames reported WebGL error zero. See [settings](frame-settings.json) and [per-frame readings](frame-metrics.jsonl). The status array records frame, time, speed, lateral and longitudinal acceleration in g and position in world coordinates. Wall time includes software rendering and readback on a busy shared host.

| Discipline | Chase | Rider or driver |
| --- | --- | --- |
| Formula | [10.517 s](../frames/formula-light-chase-0000.png) and [10.533 s](../frames/formula-light-chase-0001.png) | [Cockpit](../frames/formula-light-cockpit-0000.png) |
| GP | [Chase](../frames/gp-fast-chase-0000.png) | [Helmet](../frames/gp-fast-cockpit-0000.png) |
| MX | [Chase](../frames/mx-fast-chase-0000.png) | [Helmet](../frames/mx-fast-cockpit-0000.png) |
| Festival | [Chase](../frames/port-fast-chase-0000.png) | [Cabin](../frames/port-fast-cockpit-0000.png) |

## Specialist comparisons

- Compare the [first Formula cockpit](../frames/base-formula-high-cockpit.png) and [revised cockpit](../frames/full6-formula-high-cockpit.png) at High. Inspect deflector mounts, gloves, switches and the dark tyre shoulders. The [original chase exposure](../frames/apx-before-chase.png) is available. Its matched lighting replacement did not finish before wind-down.
- Festival free camera at High with traffic off covered [street](../frames/horizon-street.png), [café](../frames/horizon-cafe.png), [coast](../frames/horizon-coast.png), [valley](../frames/horizon-valley.png) and [highway](../frames/horizon-highway.png). The coast was captured before the horizon-band correction.
- The isolated [GT flank](../frames/s2gt-gt10m-flank.png) and [steering view](../frames/s2gt-gt10m-cockpittilt-turn.png) use room lighting. The latter predates final wrist fitting. Compare [GP controls](../frames/trim-gpr1-onboard.png) and [SS600 profile](../frames/touring-ss600-side.png) against the later control and shell changes.
- The [seating row](../frames/checked-row.png), [flag](../frames/checked-studio-poleflag.png), [arena bowl](../frames/sx-full-bowl.png) and [rail](../frames/sx-full-rail.png) are isolated venue checks. Revisit the partial-alpha fringe on the SX spectators after the final cutout change.

## Motion studies

These studies use simulated poses with an isolated lit stage and a sampled rolling contact surface. They show selected poses, not complete videos. Source physics runs at 120 Hz, sampled every third step. The full traces have 96 poses over 2.4 seconds per scene. At 24 fps that would play at 0.6×. [Sampling output](motion/sampling.txt) gives model, extrema of speed and sampled body-to-surface height. The full film renders stopped at wind-down. Lighting, floor orientation and camera framing changed between studies. The MX launch uses the wider framing. The early landing view still overlaps the readout. The GP sequence predates the last knee adjustment.

| Study | Start | Midpoint | End |
| --- | --- | --- | --- |
| APX-01 at Aurel | [0](../frames/formula-000.png) | [48](../frames/formula-048.png) | [95](../frames/formula-095.png) |
| GP-R1 at Poggio Alto | [0](../frames/gp-000.png) | [32](../frames/gp-032.png), [48](../frames/gp-048.png), [60](../frames/gp-060.png) | [95](../frames/gp-095.png) |
| MX 450 at Valley Ridge | [0](../frames/mx-000.png) | [48](../frames/mx-048.png) | [95](../frames/mx-095.png) |
| EH-3 in Festival | [0](../frames/festival-000.png) | [48](../frames/festival-048.png) | [95](../frames/festival-095.png) |

## Repeating the review

The source snapshots in [scene](scene/) and [motion](motion/) are opt-in local review tools. They expect to run in the ignored `.cache/studio` directory so their relative imports resolve. They do not modify normal build or application entry points. Use Node 22.12 or later, the project's installed dependencies and Chromium. The reference Linux environment used `/usr/bin/chromium`, Mesa llvmpipe and SwiftShader. Adjust that executable path in the scratch copies for other hosts. Run from the repository root. Use a fresh label instead of overwriting previous output.

```sh
review=docs/studio/handover/review
mkdir -p .cache/studio/motion
cp "$review"/scene/* "$review"/motion/* "$review"/frame-settings.json .cache/studio/
node .cache/studio/build.mjs review
SOFTWARE=swift node .cache/studio/render.mjs review review-frames frame-settings formula-light
```

Omit the last argument to capture every configured discipline. The `race2` and `shadow-trial` configurations preserve the longer 960-pixel runs stopped during wind-down. Repeating them can take many minutes on a software renderer. The audit below records geometry submitted to each pass with rasterization suppressed. Its inputs and timing differ from the screenshots. Compare [before](draw-before.txt) and [after](draw-after.txt) for the two Aurel quality levels. Each camera row contains calls, triangles and elapsed milliseconds. Never infer game FPS from those rows.

```sh
node .cache/studio/audit.mjs review formula-high formula-low
node .cache/studio/draw-stat.mjs review formula-high 1 all 2
```

To sample an updated motion study, generate the binary frame data first. This lab uses an unbundled source kit through Vite. Check the resulting curves and contact placement before integrating motion changes. FFmpeg and ffprobe are needed only for the optional full-sequence `take.sh` helper.

```sh
node_modules/.bin/esbuild .cache/studio/motion-sampler.ts --bundle --platform=node --format=esm --outfile=.cache/studio/motion-sampler.mjs
node .cache/studio/motion-sampler.mjs
node .cache/studio/motion.mjs review 0,48,95 768 gp
```

Use [the engine notes](../engine.md) for the independent circuit clearance probe. The [48-file list](checked-suites.txt) and [test output](combined-results.txt) preserve the wind-down regression selection.
