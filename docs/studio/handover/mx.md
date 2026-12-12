# MX and SX handover

Local handover at 19:38 UTC on 12 December 2026. Work is on the shared main checkout. No branch, worktree, staging, commit, push, CI or shared build from the MX team member. No background MX test or capture job is still running.

## Scope and implementation

The first pass established the rider fit, contact, graphics, collar, shoulder harness, dirt, barrier and venue work already in the base of this pass. The later work is in the working tree. The primary locations below are under `src/rendering/offroad/`.

* `terrain-view.ts`, `mx-traffic-sweep.ts` and the soil detail, morphology, launch, parallax and cut-bank shaders carry a varying wheel path through each course. Surveyed curves, slope and jump approaches affect the line. Front and rear grooves split, lug tracks stagger, and the surface changes through broken clumps, weathered patches, cuts and fissures. A close camera exposed dark square steps. Bounded analytical slopes and footprint filtering reduced them. See the near-ground comparison below.
* `mx-earth-windrows.ts` and `mx-loose-soil.ts` add raised shoulder earth, scattered crumbs and larger fragments on the real surface. The windrows use 144 m sections, a common material and cell revisions to follow modified terrain in live play and replay. They are cosmetic and carry no wheel load. Low hides windrows. Medium keeps the pile shape. High and Ultra add local surface detail. `mx-bank-crust.ts` is the last adjustment to a large flat-sided dirt wedge seen in a close camera. It smooths broad faces, breaks up the contact edge and shades individual pieces without adding a sampler.
* `mx-padding.ts` gives the closed barrier model compressed fabric, cinched straps, worn lower edges and original artwork. `mx-ridge-groves.ts`, `mx-ridge-woodland.ts`, `mx-field-cover.ts` and only the Valley Ridge function in `../venue-kit/terrain.ts` add distinct eastern and southern ridges and groves. Canopy shade is packed in the existing field texture.
* `roost.ts`, `mx-dust-material.ts` and `mx-tyre-wake.ts` use actual tire force, loading, bank, moisture, travel, camera focal length and particle age. Dry air rolls in two wakes. Heavy clods and the front and rear landing bursts follow the wheel plane. In an isolated 24 m/s pass, random selection left only six fines within four metres of the rider. A fractional count per wheel now spaces dry fines along the path, with quicker early growth and smaller late puffs. The shared 2,400 particle limit is unchanged. The diagnostic pink plume was produced only by an ignored local review script.
* `dirt-bike-model.ts`, `motocross-rider-motion.ts`, `motocross-rider-contact.ts`, MX-only parts of `../bike.ts` and `../rider.ts` distinguish takeoff, gathering in flight, nose rotation, lateral whip, differential loading and touchdown. They use vertical speed, projected angular velocities, axle force and recorded fork and shock rates. `mx-roost-deflector.ts` carries the back webbing to the kidney belt while keeping the competition number visible. The shaped gaiter, padded helmet roll and collar close the old thin neck joint.
* `mx-engine-cradle.ts` profiles the perimeter rails into the sump, with vented returns and fasteners. `motocross-detail.ts` waists the front guard around the fork legs and curves the blade and rear tail. Spacers now carry the blade to the lower clamp. A new full-stroke check found a 7 mm intrusion on MX250, fixed with a 17 mm central tread pocket. `motocross-tyre-finish.ts` applies an independent 120 Hz shutter to each MX wheel, including the angular lettering filter. The optional shutter parameter in `../road-wheel-exposure.ts` preserves its existing 180 Hz default. The final `mx-boot-finish.ts`, `motocross-handguard.ts` and `motocross-graphics-kit.ts` changes add molded boot dyes, a scuffed heel and toe, recessed handguard ducts, inner lining and bar-cover stitching.
* `stadium.ts`, `mx-arena-display.ts` and `mx-timing-board.ts` share the two end-wall clocks with all four canted overhead faces. The display is supported by hoists and a ribbed service tray. Architectural strips share the floodlight batch. `mx-arena-lighting.ts` and `mx-arena-haze.ts` give the seating, roof, suites and walls local spill, plus view-dependent lens diffusion and clock-driven currents through the existing shafts. `mx-supporter-rail.ts` ties original numbered team cloth to the actual tubes, with motion below the attachment driven by the race clock and nearby leaders. The stadium test counted 14 meshes against a limit of 15, 15,140 occupied seats, 2,623 eligible detailed spectators and 1,667,032 submitted crowd triangles before camera selection.

## Local checks

All logs and captures below are local files under `test-results/mx-review-temp/`. This directory is ignored. Counts refer to separate runs on successive edits and overlap. They should not be summed as a single final suite. Vitest used one worker. `mudguard-b` also used `--no-isolate`.

| Log | Result | What it checked |
| --- | --- | --- |
| `fit-tests.log` | 112 passed in 12 files | Contact, timing, garment, equipment, recovery and cockpit work from the first pass |
| `finish.log` | 43 passed in 5 files | Includes the parallax shader check that had failed in `latest.log` |
| `neck-final.log` | 38 passed in 5 files | Collar, bodywork, cockpit and spine, including the belt issues from both earlier neck runs |
| `bank-tests.log` and `clods.log` | 6 passed in 2 files and 8 passed in 2 files | Windrows, traffic sweep and loose soil. The former supersedes the two traffic interpolation failures in `earth-tests.log` |
| `cradle-a.log` | 69 passed in 9 files | Cradle, castings, bodywork, dust, contact, woodland, wake, protection and flight stance |
| `debris-a.log` | 54 passed in 6 files | Environment, authored kit, cover, wake, roost and ridges |
| `sx-pass.log` | 43 passed in 7 files | Screen synchronization and clearance, arena lights, crowd, tire finish, wheel lock, separate wheel rotation, held samples and rewind |
| `mudguard-a.log` | 79 passed, 5 failed | Chain-drive, brake budgets, arena display and shell checks passed. Three MX250 rear clearance and two crowd shader failures were corrected |
| `mudguard-b.log` | 66 passed in 6 files | All nine clearance combinations and corrected crowd shader passed, plus arena lighting, moldings, roost contacts, replay and bounds |
| `pads-test.log` and `flight-spec.log` | 35 and 64 assertions passed respectively, each run reported one worker error | Vitest timed out calling `onTaskUpdate` under contention. Neither run is a clean pass. Retry venue integration and sprung poses separately |
| `lint-mx.log` | Empty output, no ESLint diagnostics | Scoped modified MX sources and tests, shared bike, rider, exposure and terrain files, before the final distant-card flag change. The wrapper ended with the date and did not retain ESLint’s own exit code |

`git diff --check` reported no whitespace errors for the tracked MX files. No full project typecheck or integrated browser suite was run by this member. The lead owns those checks.

## Visual evidence and limitations

* `earth-near-before-low.png` and `earth-near-after-low.png` show the ground-level correction. `banks-a-sunset.png`, `cover-b-close.png`, `cover-b-shoulder.png`, `land-b-east.png` and `land-b-spur.png` show wet-light testing, pad detail and the new skyline. The outdoor cover views predate the last clod shader. Some isolated fixtures omit other world layers, producing blue gaps outside the course.
* `flight-b-drive.png`, `flight-b-pass.png`, `flight-b-jump.png` and `flight-b-landing.png` use a real 240 Hz MX450 simulation with the production rig, including the RIDGE TABLE jump and a 5.64 kN rear load. They predate the final dry-plume, boot and guard edits. `dust-a-dry.png`, `dust-a-mask.png`, `dust-a-pink.png` and `dust-a-trail.png` isolate the original near-plume problem. The updated dry plume has contact test coverage but no new visual comparison.
* `sx-full-bowl.png`, `sx-full-gate.png` and `sx-full-rail.png` are isolated 864 × 486 WebGL captures with the real floor, apron, equipment, floodlights, seats and clock. WebGL reported zero errors across the three views. They show the same lap and time on visible screens. Direct single-sample capture produced white fringes on spectator cards. A PNG sample found 10,456 of 11,603 very bright pixels on the rail view had fractional alpha. The final MX-only fix disables alpha-to-coverage on the distant card material so the existing filtered cutout writes opaque surviving fragments. This flag change has not been re-rendered or retested. Check for flicker on distant silhouettes and compare the production MSAA and single-sample paths.
* In the lead's `.cache/studio/motion-test1/mx-048.png`, both tires are close to the progress strip and the front overlaps the rear-load readout. A wider landing shot with about 12% clearance under the lowest tire was recommended. The lead owns camera framing.

## Outstanding verification

The user requested wrap-up before the final isolated bike views. Verify the latest boot shader, liner UVs, ribbed handguard, bar cover, bank crust and audience cutout in production, including the cockpit and MX250 landing. The late assertions for boot shader order, handguard UVs and windrow shading have not run. A targeted follow-up command is

```sh
node_modules/.bin/vitest run --maxWorkers 1 --no-isolate --testTimeout 90000 --hookTimeout 90000 tests/motocross-{rider-equipment,mouldings,windrows,mudguards,stadium-crowd,arena-lighting,arena-display,wheel-exposure,roost-contact}.test.ts
```

Run the heavy venue and sprung-pose files individually under lighter contention. Recheck high and medium soil at a grazing angle, the outdoor and indoor dust plume in a pack, replay seeks, held wheel rotation, low-preset fallback, final GPU frame cost and shared TypeScript and lint checks. Isolated SwiftShader captures establish shader compilation for the captured version only. They are not representative console performance measurements.
