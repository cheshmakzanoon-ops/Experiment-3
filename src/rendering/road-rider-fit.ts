import type { VehicleClass } from '../simulation/vehicles.ts';

/** Sprung-frame hip joints in metres and chest pitch from the vertical in
 * radians. The clip-ons, footrests and saddle surfaces remain bike parts;
 * the posture aims each wrist and ankle at those moving targets. */
export interface RoadRiderFit {
  hipHeight: number;
  hipZ: number;
  lowSpeed: number;
  cruise: number;
  tuck: number;
  brace: number;
  hang: number;
  knee: number;
  protector: number;
  shell: 'sport' | 'street' | 'classic';
}

const superbike: RoadRiderFit = {
  hipHeight: .383, hipZ: -.31,
  lowSpeed: .94, cruise: 1.14, tuck: 1.348, brace: .963,
  hang: .23, knee: .92, protector: .77, shell: 'sport',
};
const supersport: RoadRiderFit = {
  hipHeight: .38, hipZ: -.316,
  lowSpeed: .93, cruise: 1.12, tuck: 1.342, brace: .953,
  hang: .21, knee: .89, protector: .68, shell: 'sport',
};
const street: RoadRiderFit = {
  hipHeight: .353, hipZ: -.305,
  lowSpeed: .61, cruise: .86, tuck: 1.082, brace: .69,
  hang: .175, knee: .29, protector: .11, shell: 'street',
};
const classic: RoadRiderFit = {
  hipHeight: .345, hipZ: -.319,
  lowSpeed: .791, cruise: 1.048, tuck: 1.28, brace: .884,
  hang: .196, knee: .43, protector: .04, shell: 'classic',
};

export function roadRiderFit(family?: VehicleClass): RoadRiderFit | undefined {
  switch (family) {
    case 'superbike': return superbike;
    case 'supersport': return supersport;
    case 'road-bike': return street;
    case 'classic-bike': return classic;
  }
}
