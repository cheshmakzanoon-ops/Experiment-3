# Four disciplines in MOTOBOUND

The left column shows the game at `693555e9`. The right column shows the December 12 work during integration. Click an image to see it at full size. These are direct Chromium WebGL captures.

## Driving views

Each camera follows the player with the High preset at 896 × 504. The simulation and renderer run together without the menu or HUD. Race grids include two opponents. The Festival car has slowed to a stop near the event in Port Ilse. Traffic is off for this comparison.

| Scene | Before | During integration |
| --- | --- | --- |
| Festival, Port Ilse | ![Port Ilse before](festival-before.png) | ![Port Ilse during integration](festival-after.png) |
| GP, Poggio Alto | ![GP before](gp-before.png) | ![GP during integration](gp-after.png) |
| Motocross, Valley Ridge | ![MX before](mx-before.png) | ![MX during integration](mx-after.png) |
| Formula, Aurel | ![Aurel before](formula-before.png) | ![Aurel during integration](formula-after.png) |

## Model studies

These close-ups isolate the game geometry under test lighting. They use staged control and engine inputs. The views help check fit, proportions, surfaces and silhouette. For example, the Formula exhaust is hot in the second image. The MX views share an aspect ratio with different pixel dimensions.

| Detail | Before | During integration |
| --- | --- | --- |
| GT cockpit, gauges and switches | ![GT before](gt-before.png) | ![GT during integration](gt-after.png) |
| GP rider, elbow and tail | ![GP rider before](rider-before.png) | ![GP rider during integration](rider-after.png) |
| MX rider, jersey, collar and number plate | ![MX side before](dirt-before.png) | ![MX side during integration](dirt-after.png) |
| Formula rear assembly and diffuser | ![Formula tail before](tail-before.png) | ![Formula tail during integration](tail-after.png) |

## Repeating the driving views

With dependencies installed, run this from the repository root. Use `CHROMIUM_PATH` to select a system Chromium or omit it to use the browser installed by Playwright.

```sh
CHROMIUM_PATH=/usr/bin/chromium node scripts/discipline-look.mjs review formula,gp,mx,festival high chase 1260
```

The last argument gives the number of simulation steps at 120 Hz. Three presented frames at 60 Hz bring the final capture time to 10.55 seconds. A different label keeps earlier results. For instance, `node scripts/discipline-look.mjs seats formula,gp high cockpit 1260` captures two onboard views.

This creates a separate Vite entry in `.cache/look/bundle-<label>` and writes images beside it. No capture commands are included in the product. The process reports page errors and WebGL errors and exits unsuccessfully if any are observed. SwiftShader can take several minutes per scene. Frame time on this software renderer has little predictive value for gaming hardware.

These images cover selected views and stages of the work. The race captures preceded final passes on the collar, exhaust placement, spark motion and some cockpit and pit details. The integrated tests and geometry checks cover additional combinations. Real hardware frame pacing, full race playthroughs on every circuit, and native Windows and macOS testing remain separate checks.
