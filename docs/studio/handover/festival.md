# Festival scenery handover

Work was done on the existing main checkout. Keep the new source and test files with the edits to the existing renderer. No commits, staging, CI or production capture hooks were made by the scenery agent. Other contributors own vehicle assets, traffic, vehicle simulation, camera, shared lighting and post-processing.

## What changed

- Port Ilse now has broken-pitch slate roofs, roof dormers, chimneys, more varied limewash, patterned shop interiors, ceramic street plaques, projecting shop signs, scalloped awnings, balcony returns, flowers, raised masonry arches, copper downpipes, planted benches and café settings. The signs use the regional street names. See `buildings.ts`, `rooftops.ts`, `facade-interiors.ts`, `horizon-dressing.ts` and `port-*.ts` in `src/rendering/open-world`.
- Café seating and the pedestrian rig share the chair placement. Walkers use deterministic routes on the landward side of the shoulder with intersection, ramp, building and road checks. Walking, seated gestures, turns and expressions use replay time, the human kit, a bounded bone texture and the shared spectator portrait. High shows up to 14 residents, with five detailed poses. Low omits them. The rig freezes for reduced motion and clears around the active vehicle. This is decorative street life. The diners, benches, plants and boats do not add physics bodies.
- The original paving developed black grids at grazing angles. A filtered joint calculation now covers walls, setts and flagstones. The shallow gutter was real but the casting was painted. It now has individual bars with a 27 mm cavity between them, leaving the support plane intact. Contact shading follows the actual four-metre terrain triangles. Shoulder wear, milled highway strips and gravel transitions use road dimensions and the contact grid. Existing street tree roots stay on the simulated wells. Species, height, spread, inclination and tint vary.
- A distant physical mountain range keeps the southern sea open. `PhotoSky` takes an optional regional skyline, enabled at 11 degrees by Festival alone. Its gradient uses measured sky colours and retains bright low-sun detail. A day-only correction avoids carrying the old ochre mountain tint into atmospheric haze. The default sky path is unchanged.
- The local wayside plan adds road-clear broom, flowers and scree to resident terrain tiles, bounded by quality and a two-patch update budget. Coastal gulls have articulated wings and banked paths. Small sailing craft use independent offshore courses, wind-driven sails, wake geometry and the harbour swell sampler. Their visible counts are capped. Shared vegetation assets remain library-owned. The Festival renderer edits pass the active vehicle and reduced-motion state to the dressing and select the regional sky.

## What was checked

A focused intermediate run passed **21 of 21 tests in four files** in 71.85 seconds. It covered practical lights, port architecture, façade distance and port life. See the local `.cache/solvane-r4/city-tests.log`. An earlier attempt had exposed a seated pose rotation order and a test counting duplicate skyline indices. Both were corrected before the passing run. Earlier type checking used a temporary narrow project missing the supplied-player global declaration. Include `src/build-flags.d.ts` when using a partial project. An isolated early car integration capture failed while a sibling lamp helper was being edited. The subsequent production capture succeeded.

The five-view isolated production capture used Chromium SwiftShader, 896 × 504, High, real assets and a free camera, with traffic off. The street, café, highway, valley and coast all reported WebGL error 0 on both draws. Compare local `.cache/solvane-r4/horizon-{street,cafe,highway,valley,coast}.png` with matching `baseline-*.png`. These are local review artifacts. No test harness was added to production. The second draw reported the following figures in `horizon.log`.

| View | Draw calls | Triangles |
| --- | ---: | ---: |
| Street | 582 | 1,977,394 |
| Café | 980 | 2,089,922 |
| Highway | 1,282 | 912,320 |
| Valley | 522 | 870,482 |
| Coast | 119 | 479,380 |

The street baseline was 712 draws and 1,890,814 triangles. Shadow refresh frames cost more. These numbers describe the intermediate scene and are not frame-rate or final-budget guarantees. The first café view confirmed actual shadows from the cloth and diners at the tables. The street view confirmed filtered paving and the new roof silhouette. The older highway and valley frames showed an abrupt gravel edge and an overly uniform, warm snow line. The open sea exposed a horizontal transition where the original photographed land had been removed.

## Remaining verification

The production captures above **predate** the final terrain-contact, sky gradient, ridge shaping, shoulder, canopy, garden placement, arch, drain, portrait, wayside, gull and sailing changes. Recheck the courtyard for visibility and furniture grounding. Sweep camera pitch at the coast, in the valley and on the highway under day, sunset and cloud cover. In particular check for a haze band, bright sun clipping, an abrupt mountain termination, crown repetition, gravel cutting through grass, vegetation clipping or seated limb intersections. Check reduced-motion playback, shadows, quality changes, startup cost and disposal on a real GPU. The previous full regional plan had 651 structures, 201 mansard roofs, 71 tables, 191 walking paths and 117 guests before distance and quality culling. Verify the final world and any future road layouts. New forms and decorative street life are not enterable interiors or simulated traffic.

A scoped `git diff --check` passed. The last expanded check was launched serially as the session wound down. The working-tree tests to repeat are below, followed by project TypeScript and lint checks. No full project build or all-suite run was claimed here.

```sh
node_modules/.bin/vitest run tests/festival-{photographic-sky,port-contacts,practical-lights,town-footways,road-surface,coastal-life,waysides,port-life,port-architecture,facade-distance,street-trees,ground-cover,verge-planting,coastal-water}.test.ts tests/photo-sky.test.ts --maxWorkers=1 --minWorkers=1
```

At wind-down the expanded run had passed the six practical-light tests and all ten updated architecture tests, including the new arch and planted court checks. It was stopped on request before the remaining files completed (exit 143). These overlap the intermediate tests and should not be added to that count. See `.cache/solvane-r4/field-tests.log`. The scoped formatter completed. The queued TypeScript, lint and latest WebGL fixtures, including the HDR pitch sweep, did not start. No scenery jobs remain running.
