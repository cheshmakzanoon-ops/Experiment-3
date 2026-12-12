import type { PerspectiveCamera, Vector3 } from 'three';
import { projectedBikeDiameter } from './view-detail.ts';

/** Finest paved-circuit opponent detail the image can resolve. The 2.24 m
 * envelope covers either prototype. A taller road rider adds 12 cm.
 * Its near surface keeps an oblique bike sharp at the edge of the frame. */
export function gpOpponentDetail(
  camera: PerspectiveCamera,
  position: Vector3,
  bufferHeight: number,
  previous: number,
  radius = 1.12,
): 0 | 1 | 2 {
  const pixels = projectedBikeDiameter(camera, position, bufferHeight, radius);
  // The full model resolves separate brake, wheel and rider hardware. The
  // middle model keeps articulated suspension, silhouette and printed kit.
  if (pixels >= (previous === 0 ? 78 : 92)) return 0;
  if (pixels >= (previous === 2 ? 22 : 17)) return 1;
  return 2;
}
