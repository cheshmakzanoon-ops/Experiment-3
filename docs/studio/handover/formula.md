# Formula art, mechanical animation and pit service

This handover covers the local Formula pass on main on 12 December 2026. The studio's first pass is in `efbaec13`. The later work described below is in the shared working tree. I made no commits, branch changes, pushes or CI submissions.

## What changed

- The first pass added the APX underfloor and tail hardware, axle and driveline articulation, rotor heat and reflected brake light, shoulder and head response, helmet tethers, wheel controls, damage and service presentation. The race worker remains the authority for loads, contact, compounds, aero damage and timing.
- The second pass revised the APX sidepod graphics, nose and engine-cover numbers, rear title and endplate artwork, plus rival identification. The APX and team colours and marks remain fictional. The light lettering has its own finish. The wheel discs and covers keep separate rolling, braking and exposure cues.
- `formula-aero-trim.ts`, `formula-rear-flap.ts`, `formula-keel.ts` and `formula-wheel-aero.ts` add swept front elements, turned tips, rear flap crown, bearing details, endplate lights, floor fences, curved tyre deflectors, fork mounts and centre-lock pilots. Live steering links, toe and tyre motion follow the recorded suspension and steering pose. The deflectors turn with the uprights. The flap, running light and damaged parts retain their lower-detail representations.
- The sidewall atlas packs sharp ink, a short angular exposure and the circumferential mean into one texture. The shader can integrate fast wheel motion without repeating copies of the letters. The cockpit adds rotary and button legends, shift lenses, stitched gloves, shaped palms and separate knuckle panels. Shift fingers, paddles, the ERS button, arms and tethers respond to recorded controls and loads.
- `formula-crew-posture.ts` solves both arm reach limits and the grounded leg limit together. This removes visible 20 mm squat steps when a moving tool was just outside reach. Working crew look toward their grips. The release cue and motorcycle movement retain their authored paths. `formula-crew-finish.ts` adds team lettering, sleeve trim, knee guards and a visor finish that separates shell dye from rubber and hardware. It uses the existing suit and helmet batches with one shared print atlas, released with the pit view.
- The old and new wheels previously occupied the same space during a change. `pit-footwork.ts` gives them separate fore and aft paths, nominally 0.78 m apart. The wheel gun backs clear of the extracted rim. The simulation still exchanges compounds at 2.2 s. The spare batch takes over the outgoing wheel and the car takes over the incoming one. The new rim moves back onto the pilot from 2.8 to 3.25 s. Loaded wheels stay attached. The service clock is interpolated only within a continuous phase. Forward and reverse seeks use the same recorded poses.
- For `jf2`, `fx26`, `fr3` and `fe4`, the vehicle-body modules add model-specific swept wings, beam elements, endplates, journals, a rising diffuser with a central jack passage, outlet pipes, lamp cluster and physical lift pads. The DRS element uses a flat triangle list for the moving shadow range. The modern DRS cars keep their existing control and the fixed wing remains fixed. The open-wheel wishbones previously crossed through each other. The corrected links meet machined mounts on the lofted shell and a wheel-relative upright. This wishbone correction also applies to historic single-seaters.
- `feeder-service.ts`, `formula-service.ts` and `vehicle-bodies/formula-service.ts` fit the four catalogue Formula stops to each model's own axle coordinates, tyre dimensions, hub faces and lift points. The tyre and rim travel together. The brake disc retains its spin at the fixed bearing and the lower-detail shadow follows the withdrawn tyre. The extra service path is limited to the four named cars. A33 uses the same underlying spare mesh with positive width and radius scales.

## Verification ledger

Each row describes a distinct local run. The runs overlap and were made at different stages. They are not a full-suite pass.

| Stage | Result |
| --- | --- |
| First mechanical pass | 103 of 104 tests passed. The APX wing material assertion exposed an alloy material in a carbon slot. Corrected before the next run. |
| First integrated set | 101 of 101 passed in 16 files including the APX livery, rivals, driver, jack and spare-wheel suites. |
| First motion checks | 5 of 6 passed. A signed zero caused the neck comparison to fail. The corrected rerun passed 46 of 46 across motion, A61, supplied player, livery and interpolation. |
| Second aero and wheel set | 84 of 85 passed in eight files. The live worker loaded the old module before the new tyre integration export existed. The clean rerun passed 29 of 29 across motion, tyre wheels and character quality. Scoped TypeScript and ESLint checks passed at this stage. |
| Posture set | 16 of 17 passed. Both new posture tests and all six crew-performance tests passed. The physical-jack simulation in pit-role-performance hit its explicit 30 s timeout under shared CPU load. Vitest also timed out reporting the task update. The test had passed in the first pass. The timeout has not been raised. |
| Final local motion and service checks | 26 of 26 passed in 106.40 seconds across `formula-machine-motion` (16), `formula-feeder-hardware` (8) and `formula-crew-posture` (2). This included the tilted hub handoff, a 136-frame grip and foot-contact sweep, four feeder suspension and steering sweeps through full lock, four feeder wheel and brake transfers, reverse seeks, pad raycasts and shadow positions. Scoped formatting and `git diff --check` passed. This is CPU pose and geometry coverage. |

## Captures and performance

The following files are local and untracked. The isolated shots use Chromium with SwiftShader, a neutral room environment and the production Three.js assemblies. They are diagnostic references, not sign-off on production lighting.

- Compare `.cache/formula-studio/base-formula-high-cockpit.png` and `.cache/formula-studio/full6-formula-high-cockpit.png`. The second is an 864 × 486 Aurel race frame near 44.22 m/s. Its left and right wheel deflectors are seated and the switch legends, gloves and dashboard are visible. It used 3,641 submitted calls in the full view including auxiliary passes. The baseline uses a wider output size and different opponent count.
- The integrated high-quality capture took 1,264 seconds to return its first image under shared software-rendering load. The side frame submitted 2,206 calls. I stopped my own browser at the studio's wind-down request before the side readback and loaded-corner shot. The local harness logged the expected browser-closed error. No completed side or corner comparison should be inferred from it.
- `/tmp/formula-shots/r4-race.png`, `r4-wing.png`, `r4-drs.png`, `r4-stress.png` and `r4-axle.png` exercise the aero and hub hardware. `r5-side.png`, `r5-contact.png` and `r5-shoulder.png` show the side art, high-speed lettering integration and fork mounting. The r5 harness caught the reserved GLSL word `patch` on a new glove material. It was renamed to `guardDye`. Use the later integrated cockpit to inspect the corrected shader. The r5 glove shots are invalid.
- The last isolated APX census, before the final floor-fence pass, reported 247,294 triangles in 97 draws near, 49,966 in 31 draws at 100 m and 26,662 in 28 draws at 250 m. The first and repeated near counts agreed. Authoring ceilings are 250,000, 65,000 and 30,000. Recheck the final assembly and all catalogue bodies, including their proxies, before approval. The full6 local build passed the IP check. The later pit and catalogue changes were made after that build.

## Outstanding verification

1. Re-run the service suites under normal CPU load. Inspect the stop through the swap, the outgoing and incoming wheel paths, gun withdrawal, the first loaded frame, held service, motion in reverse and a second stop after a vehicle change. Verify the A32 jack pads, A33 tyre size and gun contact in the rendered scene. Check worker spacing especially between the two axles of the short FE4. There is no general character collision solver. The catalogue spare is dimensioned from the actual tyre and uses the A33 spare design, so its rim art can differ at the handoff.
2. Compile the final pit suit and visor shaders in WebGL. Check the lettering orientation and visibility, metallic components, skin and cloth under wet and dry lights. Verify that no shader or material state survives teardown. The final crew kit has not had a completed image inspection.
3. Obtain the missing side and loaded-corner captures, plus a chase, wet race, low detail and mirror comparison. The fast-moving front tread looked dark and flat next to the bright compound bands in the cockpit. Review the lateral wear filter and tread exposure against production lighting before changing rubber values. No extra tread response was added after that observation.
4. Re-run the final scoped type checks, lint, vehicle-body assembly budgets, APX assembly, livery, tyre, feeder cockpit and mirror tests, then the normal integrated performance checks. No additional build, full repository suite or CI run was performed by this contributor. The local render time reflects SwiftShader contention and cannot be used to estimate hardware frame rate.

Relevant local commands are below.

```sh
node_modules/.bin/vitest run --maxWorkers=1 --testTimeout=60000 --hookTimeout=60000 tests/formula-feeder-hardware.test.ts tests/formula-machine-motion.test.ts tests/formula-crew-posture.test.ts
node_modules/.bin/vitest run --maxWorkers=1 tests/pit-role-performance.test.ts tests/pit-presentation.test.ts tests/pit-replay-selection.test.ts tests/a32-pit-jacks.test.ts tests/a33-spare-wheel-set.test.ts tests/wheel-gun.test.ts tests/bike-pit-service.test.ts
node_modules/.bin/vitest run --maxWorkers=1 tests/vehicle-bodies.test.ts tests/formula-sidepod.test.ts tests/formula-front-wing.test.ts tests/formula-feeder-driver.test.ts tests/formula-flap-drive.test.ts tests/a61-rival.test.ts tests/phase27h-assembly.test.ts
```
