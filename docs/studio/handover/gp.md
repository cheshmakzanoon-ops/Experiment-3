# GP and road motorcycles

Local studio work on main, 12 December 2026. Covers the GP-R1, GP-R2, SS600, SBK1000, NR900 and CR750, including opponents and pilots. The first pass is in the studio's earlier checkpoint. The second pass is in the shared working tree. I did no staging, commits, pushes or CI submissions. The MX owner also edited sections of `bike.ts`, `rider.ts` and `road-wheel-exposure.ts`.

## Implementation

- GP pilots use a fitted, deformable waist and spine, articulated arms and legs, flex wrinkles, leather panels, dorsal protector, shoulder shells and original race artwork. The suit follows body load, anticipatory lean, rider offset, braking, tuck and recovery. The chin, visor, ducts, spoiler and helmet graphics follow the shell. Revised hip and shoulder sections address harsh highlights and exposed joints.
- `gp-rider-posture.ts`, `gp-rider-motion.ts`, `gp-rider-dynamics.ts`, `gp-rider-contact.ts` and `rider.ts` coordinate the seat, tank clearance, head, grip, foot and slider positions. Finger cover and pad alignment transition over time. Cambered knee and elbow pucks have wear rings. Sparks follow contact with the road plane, load and wetness. These are visual responses to simulation data. Vehicle handling parameters were outside this pass.
- `gp-rearsets.ts` and `bike.ts` drive the lever and planted left boot from simulation-time shifts. GP and road patterns are reversed relative to each other. Rear brake and clutch act independently. The late control revision aligns the GP lever clamp and switchgear to the bar, adds turned ends and replaces the duplicated NR900 bar with one swept tube.
- GP bodywork changes include a lowered rear tank shoulder, aligned livery, darker inner surfaces and a satin undertray. White areas beneath the tail came from a visible front shell interior. The exhaust has a rolled lip, soot, heat tint and responsive bore glow. The cockpit has a revised instrument case, shade, mounts, harness, tachometer, labels and shift colours.
- The four road machines use class-specific fit and clothing prints, sport or road saddles, tail optics, cast or tubular swingarms, rear hub hardware and shock anchors. High detail reuses the animated chain with wheel phase, sag and engine braking. Mid uses a closed loop and sprocket ring. Road detail selection has its own projected radius and keeps hysteresis. The late CR750 and NR900 pass includes fitted tanks, flanks, shrouds, cowl, badges, filler and a shared 512 px plate per entrant across detail levels.
- Keep the new files with their callers. They include `src/rendering/gp-instrument-case.ts`, `gp-shoulder-cup.ts`, `road-bodywork.ts`, `road-rider-fit.ts`, `road-rider-prints.ts`, `road-saddle.ts`, `road-swingarm.ts` and `tests/road-race-machine.test.ts`.

## Findings from motion and fit checks

- In the normal GP tuck probe, the helmet went from 102 mm of tank penetration to 37 mm of clearance, and torso clearance went from −127 to +11 mm. The least helmet clearance in the sampled extremes was 18 mm. The road camera and helmet eye positions were 67–152 mm apart at tuck values 0, 0.65 and 1. Synthetic 60 Hz peak changes in finger and slider angles dropped from about 1.6 to 0.345 rad and 0.641 to 0.352 rad respectively.
- The studio GP-R1 replay at Poggio Alto (`.cache/studio/motion/gp.f32` and `gp.json`) contains 96 samples at 25 ms. A ray check of the 16 distal cuff vertices per boot against the shoe across those frames found minimum overlap of 1 mm left and 3 mm right. After extending the joint overlap it measured 8 and 10 mm. This covers one sequence.
- At frame 048 the recorded lean was −0.712 rad (40.8°), chassis bank −0.802 rad (46° with tyre crown), rider offset −0.30 m. The inside knee was too far out. Revising its IK guide moved the knee centre from x −550 mm and z −225 mm to −480 and −122 mm. Slider clearance rose from near zero to 53.5 mm, with 51.9 mm minimum over this clip. A synthetic deeper lean still reached contact around 57°.
- In the same frame front and rear loads were 1393 and 840 N, recorded gaps zero and casing deflections 9.5 and 4.8 mm. The early studio harness rotated the bike by negative yaw while the tyre shader used world ground normals. Estimated front and rear deformed mesh clearances were −2.6 and +1.1 mm in that setup, +2.0 and +4.5 mm in the real orientation. The raw grid included an 8 mm downward bias. Keep the bike and normals aligned and orbit the review camera and stage. No production tyre offset was added.

## Verification

The following are separate local Vitest runs with overlapping files. Logs are in the temporary directory `/tmp/gp-works/ride/`.

| Log | Files | Result |
| --- | --- | --- |
| `pilot-tests` | gp-race-shell, gp-rear-chassis, gp-rider-posture, gp-rearsets, gp-rider-contact, gp-rider-suit, gp-rider-deformation | 89/89 passed |
| `road1-tests` | road-motorcycle-art, bike-cockpit-view, gp-rearsets, gp-rider-suit, bike-sport-shell | 65/65 assertions passed, one unhandled Vitest worker RPC timeout on `onTaskUpdate`. Rerun required |
| `road2-tests` | gp-rider-motion, gp-chain-integrity, road-race-machine, gp-field-detail | 43/43 passed |
| `gp-rig-tests` | gp-rider-posture, gp-rearsets, gp-r5-materials, gp-rider-contact, gp-bike-finish | 60/60 passed |
| `gp-knee-tests` | gp-rider-posture, gp-rider-motion, bike-animation, gp-slider-sparks | 45/45 passed after the knee revision |

Targeted strict TypeScript check `types2` produced no diagnostics before the final bodywork and control changes. The scoped `git diff --check` passed for the tracked GP, bike and rider edits. No full build, final lint, full browser suite or GPU performance certification by this owner.

### Geometry checkpoints

Measured high-detail totals including rider and expanded instances, before the last bar revision. Mesh totals are scene counts, not measured draw calls.

| Model | Triangles | Meshes |
| --- | ---: | ---: |
| GP-R1 | 109,516 | 109 |
| GP-R2 | 108,762 | 108 |
| SS600 | 98,474 | 106 |
| SBK1000 | 96,474 | 96 |
| NR900 | 89,195 | 105 |
| CR750 | 94,899 | 103 |

Mid-detail checkpoints were GP-R1 40,999 triangles / 86 meshes, NR900 33,367 / 79 and CR750 35,615 / 76. The GP-R1 has very little margin beneath 110,000 triangles and 110 meshes. Check expanded instances before adding detail. `probe13` confirms the late NR900 and CR750 panels built on CPU at both levels.

### Visual evidence and remaining work

- All isolated images are temporary and local in `/tmp/gp-works/ride/`. Compare `base-`, `shape-`, `hard-` and `pilot-` passes. Useful views include `hard-gpr1-profile.png`, `pilot-gpr1-game.png`, `pilot-gpr1-seating.png`, `pilot-gpr1-side-.62.png` and `pilot-gpr1-lean-rear-1.62.png`. Compare `stock-` with `touring-` for SS600, NR900 and CR750 in side, game and spectator views. Touring captures predate the latest panels, controls and trim. The isolated fixture uses synthetic motion and SwiftShader. The studio production captures in `.cache/studio/motion-test{1,2}/` predate the last posture change. Replay diagnostics are in `replay.ts`, `probe9`, `probe11` and `probe12` in the temporary directory.
- The final isolated capture produced `trim-gpr1-onboard.png` and `trim-gpr1-onboard-.6.png`. I stopped the capture at wind-down before the remaining angles and road bikes. Browser closure ended that run. No heavy GP job remains.
- Rerun the timed-out group and targeted type checks, then check the control, front hydraulics, fork crown, brake lever, rider contact, race shell and chain suites on the combined tree. Recount all models. Late road bodywork, control mounts, cockpit and boot/slider finish still need joined verification in actual races, including steering, replay, lighting and close-ups. Check cockpit legibility and original race numbers at game distance.
- The small GP aero spoon can look unsupported from the right. The lower-detail sport rear hugger is still a simple arch. The road exhaust mounting and finish need another close review. Verify full-field frame time, resource disposal and LOD transitions in the integrated renderer before claiming performance.
