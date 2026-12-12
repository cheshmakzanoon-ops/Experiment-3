# Shared simulation, input and rendering

Work on 12 December 2026 builds on the first cross-discipline pass in `efbaec13`. The shared changes below belong to the second pass. The accompanying [review files](review/) describe the sampled conditions. The [checkpoint index](README.md) records the combined checks.

## Player control and road feel

- A short keyboard tap previously used too much of the available steering travel. The controller now integrates a progressive response, spends the reversal interval unwinding existing lock and applies only the remaining time to the opposite side. Reversal releases one unit of lock in 1/7 s and a normal release takes 1/5.1 s. The calibrated pad uses a short 32 ms filter. A physical wheel bypasses it. The game still determines tyre response, steering angle and lean.
- Rumble now weights wheel slip by normal load so a free-spinning wheel does not feel like a loaded slide. Scrub, kerbs, loose material, floor contact, suspension bottoming, landings and limiter vibration use the corresponding signals. A 100 ms peak window retains short impulses across output updates. Festival samples on accepted simulation frames even when a rendered frame is skipped. The session handles exit and suspension. Verify magnitude, latency and cessation with real hardware, including device disconnect, focus loss, pause, restart and switching modes.
- The Festival camera filters side slip and acceleration, bounds body roll at 1.25 degrees, lets the lateral shift fall away during jumps and respects reduced motion. The closer boom is speed dependent. MX and SX also have closer follow views with revised angular response.
- In the dirt camera study, the projected rider and bike envelope occupied a median 31.2% of frame height before and 38.9% after on Valley Ridge. Arena Nord went from 31.8% to 39.4%. Neither version cropped a sampled envelope among 3,389 MX and 3,728 SX moving poses. The filters required speed above 4 m/s and absolute lean below 1.05 rad. The extreme crash and dismount cases still need real footage. [Raw quantiles](review/dirt-framing.txt) give minimum, 1st, 5th, 50th, 95th, 99th percentile and maximum.

## Circuit chase clearance

A spin near a side barrier could put the lens behind the wall. The renderer now keeps the physical spring state separate from the constrained display pose. It restores the free eye before the next solve. Six samples of the subject-to-eye line estimate the signed distance to each rail. The solver uses local stations and a bounded nearest-segment check at tapers, cushions contact and converts lost horizontal reach to elevation. The up vector follows the boom so a steep view need not flip through a yaw discontinuity. Menu, pre-grid, pit, photo, manual look and dirt views retain their own conventions.

The [probe](review/circuit-clearance.ts) models a Formula envelope at 81 stations on each of four actual circuits, two rail sides and 36 headings. It uses a 50 degree vertical field of view, 16 by 9 aspect ratio and a 5.64 m boom. It independently queries the track at six positions on each line. The clearance target is 0.28 m. Clipping means at least one of the eight box corners left the image. These are deliberate stress cases, not a measured frequency of player incidents.

| Circuit | Poses | Initially below target | Final below target | Clipped boxes |
| --- | ---: | ---: | ---: | ---: |
| Aurel | 5,832 | 2,427 | 0 | 0 |
| Vellamar | 5,832 | 2,424 | 1 | 0 |
| Poggio Alto | 5,832 | 2,417 | 0 | 0 |
| Cape Wrenna | 5,832 | 2,425 | 0 | 0 |

The initial constraint still left 12 low-clearance lines and cropped many steep views. The intermediate solution reduced that to six and still cropped 2,534 boxes. The final study kept all 23,328 boxes inside the frame. **One open case** at Vellamar, station 65/81 of a lap, heading index 23 (230 degrees) and side −1, measured −1.431 m before and −0.906 m after. Inspect the actual barrier and adjacent road layers here. Check whether the probe and the renderer select the same segment, then inspect the wall in continuous spins, at narrow aspects and with a motorcycle. The eye can rise about 7.59 m in these artificial extremes. Verify comfort when the boom returns.

Run from the repository root with dependencies installed. Compare the four lines to [the saved result](review/circuit-clearance.jsonl).

```sh
mkdir -p .cache/studio
node_modules/.bin/esbuild docs/studio/handover/review/circuit-clearance.ts --bundle --platform=node --format=esm --outfile=.cache/studio/clearance.mjs
node .cache/studio/clearance.mjs
```

## Contact, broken parts and replay

Detached wings and body parts formerly lost the shape and finish of their source. The view can now borrow the matched live assembly, including Formula wing elements and road-car splitter or tail components. The fallback tray has its own shaped geometry. Borrowed meshes stay under the original resource owner's disposal rules. Repair and scene teardown release the detached view. The simulation carries the orientation at release, off-centre impulse, projected drag, angular motion and ground sliding. Ground samples use the local slope and the correct road layer. Presentation interpolates position, age and rotation only across a continuous slot. Existing frame layout and recorded identifiers are retained.

Tests cover unbalanced impacts, sloped ground, visibility, ownership, teardown and seeks. The engine and Festival resource fixtures now own the debris view. Follow up with multi-car accidents at bridges, repair during a replay cut, very low frame rates, active wings and catalogue variants that need the fallback shape. Compare the fallback lip and underside at macro distance and verify old fragments clear on rapid session swaps.

## Lighting, weather and optics

- The APX rear in direct light could read as a dark silhouette against the sky. Both world renderers now add a surface-dependent lower-hemisphere contribution for asphalt, street and clay, moderated by sun and wetness. Night and studio handling are kept separate. The final matched High chase comparison was stopped during the last readback. Recheck shadowed paint, tyre tread, fairing black and cockpit instruments in the same exposure before adjusting the curve again.
- Exhaust shimmer now integrates the view through a plume with soft ends, coherent phase and crosswind drift. Motion reduction is respected. Wet paint uses the recorded clock for beads and runoff. Tyre spray responds to load and contact, with local wear, bounded coverage and filtered highlights. Reversed interpolation edges were corrected. The browser optics test observed 3,366 changing wet pixels, zero changes at a repeated time, zero dry drift and zero upper-nose spray pixels in its fixture. This is an optical regression check, independent of full-race lighting quality.
- Festival terrain comparison had been reading raw packed values as if they were normalized material inputs. The fixture now reads normalized components and uses a real event target for the disposal probe. The initial quarter-blend failure cleared on rerun. Material, normal, depth and far-shadow thresholds remain enforced. Repeat across a tile boundary at speed and on native GPU drivers.

## Startup, crowd cost and resource ownership

- Large human meshes occupied about 1.9 MB of numeric JavaScript. The Vite lazy-data path now emits about 1.4 MB of binary buffers and a small manifest of about 15 KB for this kit. Source loading retains base64 support. Typed arrays, metadata, exact values and lazy loading are covered by round-trip checks. Recheck cold-cache fetches and file-based desktop startup on the packaged app. One early regenerated spectator occlusion value was 0.706 against a 0.75 lower bound. The updated human kit passed its seven tests in the combined run.
- The warm-up path submitted many identical static material and geometry combinations. It now retains a representative while preserving shader variants, ownership, skinned paths and hidden roster requirements. The repeated-grid test used 435 meshes and required only seven representative preparations with the same program keys. This result describes that fixture.
- GP and Formula seating reuse the ranked draw prefix from the dirt grandstands. Flags use the original seat-to-rank mapping so the pole still meets the intended palm. A first run caught the stale flag-order assumption. A stronger matrix and hand check passed on rerun. The main and secondary views derive density from the nearest transformed stand point and projected height. Secondary feeds restore their state and the structure uses local bounds. Shadow submissions follow the active range.
- An instrumented Aurel run at approximately 10.5 s, two opponents and 1280 by 720 counted submitted triangles across passes. The second High chase frame dropped from 7,788,561 to 4,125,027, about 47%. High cockpit total went from 9,823,064 to 5,414,716. Low chase went from 1,991,903 to 1,722,424 and Low cockpit from 5,066,542 to 3,262,336. These were successive working trees with other changes in flight. They cannot establish an isolated cause or a frame-rate improvement. Inspect transitions at stand ends, pit cameras, mirror feeds, crowd shadows, flags and reduced motion. Reprofile with full fields and actual GPU timings.
