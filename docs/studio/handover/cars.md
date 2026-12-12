# Road cars, GTs, cabins and ambient traffic

Local handover for the second studio pass, 12 December 2026. Work stopped at the user's revised deadline. These files remain in the shared main working tree. No commits, publication, CI or integrated build were made by this contributor.

## What changed

- In `src/rendering/vehicle-bodies`, the closed-body loft now uses distinct tapered waist, fender, deck and shoulder sections and indexed rounded pressings. The EH-3 and SC-7 have revised greenhouse, nose, headlamp optics, hood ducts, side scoops, shut lines, deck cooling slots, deep rear optics, badge and registration mounting, rocker panels, splitter and diffuser geometry. The fitted plate atlas contains original Solvane registrations. Matching body sweeps carry the sockets, panels, lights and trim together. Refined mirrors, wipers, mesh rims and brake surfaces share the physical wheel and windscreen coordinates.
- `active-tail.ts` and `open-world/solvane-details.ts` install the existing EH-3 detail kit on a moving linkage. Speed and braking continuously change lift and wing angle. The fixed duplicate lip is suppressed. Replay seeks and held time are handled, with separate ownership of generated geometry and the imported source. No imported model buffer was overwritten.
- All six homologated GT bodies have distinct model identifiers and modified sheets, curved door number film, swept tail pockets, separated coolers and exhausts, rear foil, slotted endplates, diffuser bridge, recovery hardware and a rain lamp sharing the brake circuit. The GT-6R retains the unswept nose used by its construction test. The last pass cuts side exits into the rocker and adds elliptical heat shields, with shorter sills and tucked outer diffuser ends. The rear outlet layout remains specific to rear-engine models.
- The driving position, curved scuttle, seat shells, wipers and instrument hood were revised. Road glass is laminated and tinted, with the existing driver visible. The EH-3 has a direct electric speed, direction and load display, based on telemetry. The steering grip was raised on closed bodies. Shoulder displacement, finger pressure and elbow motion use interpolated acceleration and braking. Glove release and squeeze use additive targets. The latest cuff fit maps a short bind-pose vertex range onto the solved forearm to avoid a rigid end disc in tight turns.
- `traffic-car-geometry.ts`, `traffic-greenhouse.ts`, `traffic-mesh.ts` and `traffic-cars.ts` now use shape-preserving rail interpolation, aligned arch lips, curved continuously sampled glass and seals, seats and a simplified occupant. The open roadster collapses unused panes. Registration uses the shared atlas and stable traffic ID. Blade lamps retain stop, head and independent turn circuits. Machined detail is on the outboard wheel face, rotated about Y before the existing authoritative rolling transform. This assumes each near and far batch packs four consecutive wheel poses, negative X first. Verified transforms and batch counts are retained.
- The earlier pass included original instrument artwork, switches and cabin labels, wheel finish, fitted wipers, contact, brake and carried motion cues. Formula-specific models and service animation are another contributor's scope. The integration lead owns damage/debris methods in `vehicle-bodies/index.ts`, global lighting and post, gameplay, the shared chase camera and integrated checks.

## Findings and corrections

The old EH-3 rear view showed rectangular lamp cells, slab shoulders, duplicate fixed and active aero, a dark lower band and registration clipping. The new apertures, sloping shoulders, continuous optical guides and measured deck mounts address these. An oblique dark crease at the door and haunch was reduced. Isolated body normals were smooth there. A thin grazing-angle line can still be visible and merits an overlap or shadow inspection. The glass divider, seat shell and tint were adjusted for driver visibility. Plate and model lettering now sit against the panel. In a synthetic straight-ahead EH-3 eye ray, the windscreen was visible around −0.027 rad. Steeper downward rays beyond roughly −0.06 rad met the cowl. Road crests and full braking remain to be checked in-game.

The GT comparison exposed rear cooling and exhaust overlap, a flat number board and a side pipe sticking roughly 12 cm beyond the rocker. The first two were covered by the GT checks. The new flush side exit and diffuser tuck are later edits. A slanted steering view showed the circular gauntlet lining facing the camera, prompting the final wrist fit. Traffic originally hid plate characters below the bumper, had opaque glass and roof-edge gaps. The first new traffic test detected the RS-5 recessed shelf crossing a tyre aperture. Shelf depth is now limited by the local wheel tub.

## Verification record

These are **successive local snapshots**, with repeated suites and targeted reruns. Counts must not be added or treated as a fresh green full suite. Vitest was run with one worker and long timeouts under concurrent CPU load. Full logs and isolated renders were in `/tmp/cars-viz` on the development machine. They are temporary, outside the repository.

| Run | Observed result |
| --- | --- |
| Earlier cabin and initial traffic | `cabin-tests.log` 69/69, `traffic-tests.log` 15/15. `finaltests.log` 34/36 and one runtime error under load. `retake.log` 10/10 across vehicle-bodies and catalogue-motion. |
| Initial outline | `s2shape.log` 27/28, then `s2reartest.log` 36/36 across vehicle detail, nose, side, rear, underbody, registration and reversing lamps after correcting the side seam. |
| Rear packaging | `s2package.log` 31/31 across surface, side, rear, glass, tail packaging and underbody. The new tests exercise loaded geometry, hatch depth, cooler clearance, replay and disposal. |
| Nose | `s2noseTest.log` 44/48. The four fit failures covered the SC-7 bonnet, lamp perimeter, front sweep and rolled splitter. Adjusted chord lengths, overlap, sweep and minimum flange depth. `s2fix.log` 5/5 selected passed, 28 skipped. |
| Cabin | `s2cabinTests.log` 46/51. Three display corners occluded on RH-3, RS-5 and RP-6. Two EH-3 and RD-2 hand-feed checks failed. Adjusted instrument face, limb handling and glove detail. `s2cabinFix.log` 14/14 selected passed, 26 skipped. |
| GT | `s2gtTest.log` 6/6 for separated lamp, cooler and rear outlet openings and both fitted door number films. |
| Traffic | `s2trafficTest.log` 13/14. RS-5 wheel aperture failure described above. After the fix, `s2trafficFix.log` 1/1 selected passed across all ten profiles, 13 skipped. |

Isolated ESBuild and Three.js room-light captures through local Chromium/SwiftShader reported no WebGL errors for the completed GT shots. These use a synthetic fixed camera, floor and frame data without the full world renderer. Useful comparisons under `/tmp/cars-viz` include `s2before-eh3-rear3q.png` and `s2glass-eh3-rear3q.png`, `s2interim-eh3-frontq.png`, `s2cabin-eh3-wheel.png`, `s2cabin-eh3-cockpit.png`, `s2cabin-gt10m-rear3q.png` and `s2gt-gt10m-rear3q.png`, `s2gt-gt10m-flank.png`, `s2gt-gt8f-frontq.png`, `s2gt-gt6r-rear3q.png` and `s2gt-gt10m-cockpittilt-turn.png`. The last image predates dynamic wrist fitting.

Measured by the temporary geometry audit before the latest side outlet and wrist changes. Columns count triangles in near, medium and far assemblies.

| Car | Near | Medium | Far |
| --- | ---: | ---: | ---: |
| GT-10M | 151713 | 52205 | 7498 |
| GT-8F | 142816 | 43904 | 7046 |
| GT-6R | 136491 | 44514 | 6682 |
| GT-6S | 143127 | 43999 | 6926 |
| GS-6M | 144752 | 50343 | 7096 |
| GS-4 | 137345 | 41498 | 6926 |
| EH-3 | 148836 | 52161 | 6729 |
| SC-7 | 141139 | 48606 | 7022 |
| RP-6 | 148862 | 43926 | 6888 |

All sampled assemblies were under the 160000 near and 12000 far triangle limits. The traffic snapshot before the shelf correction measured 5678 triangles per nearby car, 528 per nearby wheel, 163 per distant wheel, 907968 morph payload bytes across ten profiles and nine targets. Five instanced batches cover a single wheel LOD, six cover mixed traffic. No measured frame-time claim follows from these counts.

## Outstanding work

1. Run final TypeScript, lint and formatting checks, the full vehicle-bodies and vehicle-cabins suites, driver-arms, catalogue-motion, GT construction, traffic, and all Festival detail tests on the combined workspace. Recheck the complete catalogue and proxy budgets. Only targeted snapshots were run here.
2. Inspect the last wrist blend at both steering limits and replay seeks, and profile partial dynamic buffer updates in a crowded race. Inspect the side pipe apertures and shield edges, diffuser corner wrap and undertray clearance from low views. GT fascias still share several cues. Round rear optics, metallic lettering contrast, centre-lock hubs and livery ends can benefit from more differentiation. The last cuff and outlet revisions lack post-edit visual and regression coverage.
3. Check traffic in actual WebGL after the redesign. The final isolated traffic capture was cancelled on wind-down. Validate outboard wheel parity, shadow depth, glass layering across multiple cars, roof rails, underside, cabin occupancy, plate UVs and pickup and roadster profiles. The simplified driver is a silhouette. The integrated renderer needs daytime, night, wet-road, long-range and moving comparisons.
4. Preserve shared GPU resources when disposing individual cars. Retain the existing component ownership, clock/seek handling, independent lighting circuits and original fictional registrations. The maker artwork, aero, badges and liveries are fictional. No external production asset was fetched.
