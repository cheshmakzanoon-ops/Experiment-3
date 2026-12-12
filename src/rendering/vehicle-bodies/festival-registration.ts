import * as T from 'three';
import {IDS, W, H, SIZE, registrationStock} from './registration-stock.ts';
import type { ClosedBodyModel } from './closed-body.ts';
import { festivalRegistrationPocket } from './festival-rear.ts';
import { Parts, placed } from './parts.ts';
import type { Detail } from './wheel.ts';

/** Mount on the back of the registration well, or on the pickup's bumper
 * step. The far shell carries the same coloured face on its closed cap. */
export function addFestivalRegistration(
  parts: Parts,
  model: ClosedBodyModel,
  id: string,
  detail: Detail,
) {
  const index = IDS.indexOf(id);
  if (index < 0) return;
  const pocket = festivalRegistrationPocket(model),
    truck = model.s.loadFloor !== undefined;

  const width = pocket ? pocket.width * 0.718 : 0.344,
    height = pocket ? pocket.height * 0.545 : 0.109;
  const y = pocket ? pocket.y - 0.004 : model.f.y(model.s.floor + 0.14) + 0.018;
  const z = model.zRear + (detail === 2 ? -0.006 : truck ? -0.138 : pocket ? 0.039 : -0.006);
  const face = new T.PlaneGeometry(width, height, 2, 1);
  const uv = face.getAttribute('uv');
  for (let i = 0; i < uv.count; i++)
    uv.setXY(
      i,
      ((index % 2) * W + 1 + uv.getX(i) * (W - 2)) / SIZE,
      (Math.floor(index / 2) * H + 1 + uv.getY(i) * (H - 2)) / SIZE,
    );
  parts.add(face, registrationStock(), placed(0, y, z, 0, Math.PI));
}
