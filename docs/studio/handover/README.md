# MOTOBOUND studio handover · 12 December 2026

This checkpoint preserves the second studio pass on `main` at the requested early wind-down. [e8b366f6](https://github.com/cheshmakzanoon-ops/Experiment-3/commit/e8b366f69e0b0d1add44d1afa339801c8d32cbe7) contains the code and tests. The [file inventory](review/changes.tsv) lists all 270 changed source, configuration and test paths relative to `70d141b1`. The [first pass](https://github.com/cheshmakzanoon-ops/Experiment-3/commit/efbaec13de48759c706ad822da20fe859055c22a) is already in that base. The six specialist reports preserve their working notes as of sign-off. Where they describe uncommitted changes or pending shared checks, the combined results below supersede those status lines.

**This is a development checkpoint.** The new work covers original vehicles, characters and environments across the four disciplines. It does not establish console equivalence, exhaustive visual coverage, a stable frame rate or release readiness. The archived November reports remain historical context.

## Where to look

| Report | What changed | First inspection on resumption |
| --- | --- | --- |
| [Road cars, GT and traffic](cars.md) | Body surfaces, glass, trim, lamps, brakes, active tail, cabins, hand motion, traffic shapes and occupants | Scrub steering through a full turn, inspect side outlets and repeat the complete traffic aperture and budget checks. |
| [Festival world](festival.md) | Port roofs, interiors, pavement and drains, animated pedestrians, vegetation, coast, boats, birds and sky | Revisit the corrected horizon at several pitches, dusk and rain. Look for foot, chair and planting intersections. |
| [GP and road motorcycles](gp.md) | Six machines, controls, drivetrain, rider anatomy, helmets, boot and knee contact, cockpit graphics | Recount the GP-R1 near assembly. Inspect full-lean fit, aero support and late cockpit and road trim in motion. |
| [Motocross and supercross](mx.md) | Bike and rider articulation, wheel exposure, launch and landing response, terrain, soil, roost, light and arena | Re-render the final spectator edge treatment. Inspect boot and handguard travel, windrows, dirt wake and landing contact. |
| [Formula](formula.md) | APX and four feeder cars, aero surfaces, wheel hardware, moving links, instruments, gloves, pit crew and wheel exchange | Verify wheel handoff and physical jack contact, cockpit tread exposure, crew materials and all assembly budgets. |
| [Circuits and spectators](venues.md) | Terrain and planting, workshops, garages, fences, printed surfaces, seating, dress and gestures | Check the final batched metal and fence shaders, flag grips, gallery placement and crowd transitions from track and pits. |
| [Engine and controls](engine.md) | Steering, haptics, cameras, wet paint and heat shimmer, bounced light, live debris, lazy mesh data and startup | Replay the Vellamar clearance exception and verify crash, repair, load transitions and reduced motion with a real controller. |

[Open the visual review](review/README.md) for the 39 labelled intermediate frames, camera settings, diagnostic tools and measurement files. It distinguishes rendered races from isolated shots and incomplete motion studies. The subset of frames reflects the work in progress. Recreate final comparisons on the checked-out version.

## Validation at wind-down

- **433 tests passed in 48 files** in the consolidated run. It covers modified and new suites plus the human-kit regression. See the [exact file list](review/checked-suites.txt) and [output](review/combined-results.txt). The tests used a single worker and a shared module environment. Developer runs in individual notes overlap this selection. Their counts cannot be added.
- The first combined type check identified a missing `pulse` method on the gamepad test double. The fixture now supplies it. All seven contact-feedback cases passed again, and the focused ESLint rerun was clean. Project lint and content validation passed. The [engine notes](engine.md) explain the normalized terrain fixture, the earlier occlusion failure and the seating-order correction.
- **Production checks passed.** The final TypeScript and Vite build, bundle budget and IP guard succeeded. The output was 129.6 MB without source maps. Vite warned about chunks over 500 kB. Check cold start on a physical device. The human kit now ships a 1,413.48 kB binary and a 15.13 kB JavaScript manifest.
- A diagnostic Vite bundle previously produced three release-text false positives inside encoded human geometry. The binary payload change moved bulk numeric data out of the text chunk. The existing IP guard and size limits remain enabled.
- Earlier local groups passed 135 input checks, 132 feedback and session checks, 112 camera-related checks, 73 lighting checks, 118 preparation and startup checks, 111 release and damage checks, and 10 stand and flag checks. Browser checks passed for optical replay and clear coat, terrain blending, the 640 × 400 and 1280 × 720 settings transitions, traffic shadow ownership, temporal depth rejection and retained texture sources. These were separate snapshots on software WebGL.
- The consolidated sweep reproduced the [saved camera readings](review/circuit-clearance.jsonl) exactly. All 23,328 projected car envelopes stayed in frame. One Vellamar line crossed the margin. MX and SX sample counts and the geometry-submission reductions are recorded separately in [engine.md](engine.md).
- The broader 248-file run stopped during its second batch. Its first batch had 357 passes, one flag-anchor failure and a worker update timeout under contention. The signal from the flag failure was addressed and the affected suite passed again. The entire repository, browser matrix, hardware tests and full-length driving sessions remain unverified. The 4-CPU host was heavily oversubscribed by concurrent software capture. One High frame took over 1,100 seconds to submit and read. The full films and last matched High captures were stopped.
- [Prior GitHub workflow results](review/previous-ci.md) refer to the earlier commit. Desktop packaging succeeded there, while several independent acceptance workflows failed or were cancelled. The previous run's detailed logs were unavailable through the CLI. The recorded job and step names are the available evidence. In particular the earlier settings-interaction result is distinct from the passing settings-transition checks, and daytime first-frame shadow validation needs another look.

## Reproduction and release follow-up

From a configured checkout, use Node 22.12 or later with the locked dependencies. The consolidated test selection can be repeated in Bash.

```sh
npm ci --no-audit --no-fund
npm run lint
npm run validate:content
mapfile -t cases < docs/studio/handover/review/checked-suites.txt
node_modules/.bin/vitest run --no-isolate --maxWorkers=1 "${cases[@]}"
npm run build
npm run check:bundle
```

1. Review [Desktop packages](https://github.com/cheshmakzanoon-ops/Experiment-3/actions/workflows/desktop-packages.yml) for the push containing this handover. The Vite configuration change triggers the workflow on main. Confirm the source SHA in each artifact. Use the Windows installer or portable executable and the macOS application zip from that run. Check both native launches, input, save persistence, audio, resize, controller reconnect and exit. No store upload or public release is part of this checkpoint.
2. Rerun remaining unit shards with normal isolation and the affected browser journeys. Compare failures against the prior CI table. Prioritize first-frame day shadows, menu interactions at small sizes, garage views, GP contact, Festival entry and the skipped or timed-out specialist cases. Keep the original thresholds. Isolate installation failures from geometry or runtime failures.
3. Capture a final matched chase, cockpit, trackside and replay set at High and Low, in wet, day, sunset and night conditions where supported. Include full grids, the busiest port approach and the SX arena. Inspect motion, input latency, frame pacing, shadows and temporal edges on physical Windows and Apple hardware. Record driver, build, resolution, median and tail frame times, VRAM and asset startup. Confirm that fallback assets and resource release work across repeated session switches.
4. Use the open findings in each report as the next production backlog. Resolve observed clipping and contact issues before widening model detail or changing light levels. Compare against the same view, simulation time and exposure after every correction.
