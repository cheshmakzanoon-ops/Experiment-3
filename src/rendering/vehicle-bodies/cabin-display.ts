import * as T from 'three';
import { clamp } from '../../core/math.ts';
import { F, H, W, WHEEL_BASE, WHEEL_STRIDE } from '../../simulation/protocol.ts';
import {
  lapClock,
  SteeringDisplayClock,
  steeringReadout,
  tyreTempColour,
} from '../steering-display.ts';

/** Cabin instruments of the procedural catalogue cars (cars loose ends 2).
 * They read exactly the snapshot fields the HUD and the Formula wheel display
 * read (`steeringReadout`), refreshed by the same simulation-time clock
 * (`SteeringDisplayClock`), and are scaled to the machine's own engine (idle,
 * shift and limiter speeds): a race dash (gear, speed, shift lights, rev bar,
 * lap clock, delta, tyre temperatures), a road binnacle (tachometer and
 * speedometer dials with a gear readout), or a compact wheel display. */
export type DisplayKind = 'race' | 'road' | 'wheel' | 'electric';
export interface EngineScale {
  idleRPM: number;
  shiftRPM: number;
  limiterRPM: number;
}
export const SHIFT_LIGHTS = 10;
/** Lit shift lights: the first comes on at 82 % of the shift speed, the last
 * at the shift speed itself. */
export function cabinShiftLights(rpm: number, engine: EngineScale) {
  if (!Number.isFinite(rpm)) return 0;
  const start = engine.shiftRPM * 0.82,
    step = (engine.shiftRPM - start) / (SHIFT_LIGHTS - 1);
  return clamp(Math.floor((rpm - start) / step) + 1, 0, SHIFT_LIGHTS);
}
/** Values on the cabin instruments for one snapshot entrant. */
export function cabinReadout(frame: Float32Array, base: number, engine: EngineScale) {
  const value = steeringReadout(frame, base);
  const span = Math.max(1, engine.limiterRPM - engine.idleRPM);
  return {
    ...value,
    /** Rev-counter share between idle and limiter. */
    revs: clamp((value.rpm - engine.idleRPM) / span, 0, 1),
    lights: cabinShiftLights(value.rpm, engine),
    lapTime: frame[base + F.LAP_TIME],
  };
}
const FONT = '"Saira", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const LIGHT_COLOURS = [
  '#3ddc5a',
  '#3ddc5a',
  '#3ddc5a',
  '#3ddc5a',
  '#ffd21f',
  '#ffd21f',
  '#ffd21f',
  '#ff4a3d',
  '#ff4a3d',
  '#4aa3ff',
];

/** The single-reduction road car uses the shared energy-mass proxy.
 * Only display measured pedal travel, motor speed and accelerations here.
 * The Formula battery and hybrid recovery channels do not apply to it. */
export function electricReadout(frame: Float32Array, base: number, engine: EngineScale) {
  const gear = Math.round(frame[base + F.GEAR]);
  const read = (field: number) => {
    const v = frame[base + field];
    return Number.isFinite(v) ? v : 0;
  };
  const lateral = read(F.G_LAT), forward = read(F.G_LONG);
  return {
    direction: gear < 0 ? 'R' : gear > 0 ? 'D' : 'N',
    speed: Math.round(Math.abs(read(F.SPEED)) * 3.6),
    motor: clamp(Math.abs(read(F.RPM)) / Math.max(1, engine.limiterRPM), 0, 1),
    brake: clamp(read(F.BRAKE), 0, 1),
    pedal: clamp(read(F.THROTTLE), 0, 1),
    lateral, forward, load: Math.hypot(lateral, forward),
  };
}

function drawElectricDisplay(
  c: CanvasRenderingContext2D,
  frame: Float32Array,
  base: number,
  engine: EngineScale,
) {
  const v = electricReadout(frame, base, engine);
  const cyan = '#64e9ff', silver = '#d8e7ee', muted = '#8098a5', dial = '#28414c';
  c.textAlign = 'center';
  const text = (s: string, x: number, y: number, size: number, colour: string) => {
    c.fillStyle = colour;
    c.font = `600 ${size}px ${FONT}`;
    c.fillText(s, x, y);
  };
  const arc = (x: number, y: number, r: number, a: number, b: number, w: number, colour: string) => {
    c.beginPath();
    c.strokeStyle = colour;
    c.lineWidth = w;
    c.arc(x, y, r, a, b);
    c.stroke();
  };
  // Motor-speed arch, with ten calibrated sectors and two live pedal bars.
  const start = Math.PI * 0.8, span = Math.PI * 1.4;
  arc(256, 138, 105, start, start + span, 2, dial);
  for (let i = 0; i < 40; i++) {
    const a = start + (i / 40) * span;
    const tint = (i + 0.5) / 40 <= v.motor ? i >= 37 ? '#ff7749' : cyan : dial;
    arc(256, 138, 96, a, a + span * 0.019, i % 4 === 0 ? 11 : 6, tint);
  }
  text(v.direction, 256, 79, 26, cyan);
  text(String(v.speed), 256, 137, 76, '#f8fcff');
  text('KM/H', 256, 187, 19, silver);
  text('E H  -  3', 256, 223, 18, muted);
  for (const [x, fraction, label, colour] of [
    [42, v.brake, 'BRK', '#ff8559'],
    [97, v.pedal, 'ACC', cyan],
  ] as const) {
    c.fillStyle = dial;
    c.fillRect(x - 9, 58, 18, 116);
    c.fillStyle = colour;
    c.fillRect(x - 9, 174 - fraction * 116, 18, fraction * 116);
    text(label, x, 195, 16, silver);
  }
  const x = 440, y = 119;
  c.fillStyle = dial;
  c.fillRect(x - 50, y - 1, 100, 2);
  c.fillRect(x - 1, y - 50, 2, 100);
  for (const r of [24, 48]) arc(x, y, r, 0, 2 * Math.PI, 2, muted);
  const scale = 48 / Math.max(1.5, v.load);
  c.fillStyle = cyan;
  c.beginPath();
  c.arc(x - v.lateral * scale, y - v.forward * scale, 6, 0, 2 * Math.PI);
  c.fill();
  text(v.load.toFixed(2) + ' G', x, 195, 18, silver);
}
/** Draw the instruments on a 512 x 256 canvas. */
export function drawCabinDisplay(
  c: CanvasRenderingContext2D,
  frame: Float32Array,
  base: number,
  kind: DisplayKind,
  engine: EngineScale,
) {
  c.fillStyle = '#030406';
  c.fillRect(0, 0, 512, 256);
  c.textBaseline = 'middle';
  if (kind === 'electric') return drawElectricDisplay(c, frame, base, engine);
  const v = cabinReadout(frame, base, engine);
  if (kind === 'road') {
    // Dual calibrated 270-degree sweeps. Keep numerals and readouts inside
    // the physical bezel, with short minor divisions and a separate red arc.
    const dial = (
      cx: number,
      value: number,
      limit: number,
      label: string,
      readout: string,
      red = Infinity,
    ) => {
      const divisions = limit <= 12 ? limit : 8;
      const angle = (fraction: number) => Math.PI * (0.75 + 1.5 * fraction);
      const fraction = clamp(value / limit, 0, 1);
      c.textAlign = 'center';
      c.fillStyle = '#10171d';
      c.beginPath();
      c.arc(cx, 128, 108, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 5;
      for (const [from, to, color] of [
        [0, 1, '#44525b'],
        [0, fraction, '#78ccdd'],
        [red / limit, 1, '#dc4225'],
      ] as const) {
        if (from >= to) continue;
        c.strokeStyle = color;
        c.beginPath();
        c.arc(cx, 128, 104, angle(from), angle(to));
        c.stroke();
      }
      for (let i = 0; i <= divisions * 4; i++) {
        const major = i % 4 === 0;
        const t = i / (divisions * 4),
          a = angle(t);
        const x = Math.cos(a),
          y = Math.sin(a);
        c.strokeStyle = t * limit >= red ? '#ff634d' : major ? '#f3f6f9' : '#869aa3';
        c.lineWidth = major ? 3 : 1.6;
        c.beginPath();
        c.moveTo(cx + x * (major ? 86 : 94), 128 + y * (major ? 86 : 94));
        c.lineTo(cx + x * 101, 128 + y * 101);
        c.stroke();
        if (major) {
          c.fillStyle = c.strokeStyle;
          c.font = `600 15px ${FONT}`;
          c.fillText(String(Math.round(t * limit)), cx + x * 72, 128 + y * 72);
        }
      }
      const a = angle(fraction);
      c.strokeStyle = '#ff752a';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * 49, 128 + Math.sin(a) * 49);
      c.lineTo(cx + Math.cos(a) * 99, 128 + Math.sin(a) * 99);
      c.stroke();
      c.fillStyle = '#d1dce4';
      c.font = `600 16px ${FONT}`;
      c.fillText(label, cx, 197);
      c.fillStyle = '#ffffff';
      c.font = `bold 43px ${FONT}`;
      c.fillText(readout, cx, 129, 94);
    };
    const rpmLimit = Math.max(5, Math.ceil(engine.limiterRPM / 1000));
    dial(128, v.rpm / 1000, rpmLimit, 'RPM × 1000', v.gear, engine.shiftRPM / 1000);
    dial(384, v.speed, 320, 'KM/H', String(v.speed));
    return;
  }
  // Race dash and wheel display: shift lights across the top.
  for (let i = 0; i < SHIFT_LIGHTS; i++) {
    c.fillStyle = i < v.lights ? LIGHT_COLOURS[i] : '#14171c';
    c.fillRect(24 + i * 47, 8, 40, 18);
  }
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.font = `bold 120px ${FONT}`;
  c.fillText(v.gear, 256, 128);
  c.textAlign = 'left';
  c.font = `600 34px ${FONT}`;
  c.fillText(String(v.speed), 20, 76);
  c.fillStyle = '#9aa4ad';
  c.font = `600 18px ${FONT}`;
  c.fillText('KM/H', 20, 104);
  c.fillStyle = '#c8ccd4';
  c.font = `600 26px ${FONT}`;
  c.fillText(lapClock(v.lapTime), 20, 146);
  const valid = v.delta !== '—';
  c.fillStyle = valid ? (v.ahead ? '#3ddc5a' : '#ff5a5a') : '#9aa4ad';
  c.font = `bold 26px ${FONT}`;
  c.fillText(valid ? v.delta.replace(/(\.\d\d)\d$/, '$1') : 'DELTA', 20, 182);
  if (kind === 'race') {
    // Tyre surface temperatures (the HUD colour scale) and brake bias.
    c.textAlign = 'center';
    c.font = `bold 20px ${FONT}`;
    for (let i = 0; i < 4; i++) {
      const t = frame[base + WHEEL_BASE + i * WHEEL_STRIDE + W.SURFACE_TEMP];
      c.fillStyle = tyreTempColour(t);
      c.fillRect(372 + (i % 2) * 64, 52 + Math.floor(i / 2) * 42, 58, 36);
      c.fillStyle = '#020305';
      c.fillText(
        Number.isFinite(t) ? String(Math.round(t)) : '--',
        401 + (i % 2) * 64,
        71 + Math.floor(i / 2) * 42,
      );
    }
    c.fillStyle = '#c8ccd4';
    c.font = `600 22px ${FONT}`;
    c.fillText(`BB ${v.brakeBias}`, 436, 160);
  }
  // Rev bar along the bottom.
  c.fillStyle = '#0d1a10';
  c.fillRect(16, 214, 480, 26);
  c.fillStyle = v.lights >= SHIFT_LIGHTS ? '#ff4a3d' : '#39d353';
  c.fillRect(16, 214, 480 * v.revs, 26);
}
/** One car's instrument face: a canvas texture when a document exists (the
 * browser), otherwise a plain dark screen (tests, workers). */
export class CabinDisplay {
  readonly material: T.MeshBasicMaterial;
  private readonly ctx: CanvasRenderingContext2D | null = null;
  private readonly texture: T.CanvasTexture | null = null;
  private readonly clock = new SteeringDisplayClock();
  draws = 0;
  constructor(
    readonly kind: DisplayKind,
    readonly engine: EngineScale,
  ) {
    this.material = new T.MeshBasicMaterial({ color: 0x0b0d10 });
    this.material.name = 'Cabin display';
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#030406';
    ctx.fillRect(0, 0, 512, 256);
    this.ctx = ctx;
    this.texture = new T.CanvasTexture(canvas);
    this.texture.colorSpace = T.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.texture.userData.dynamic = true;
    this.material.map = this.texture;
    this.material.color.setHex(0xffffff);
  }
  /** Redraw when the simulation clock or gear says so; true when redrawn. */
  update(frame: Float32Array, base: number) {
    if (!this.ctx || !this.texture) return false;
    if (!this.clock.due(frame[H.TIME], frame[base + F.GEAR])) return false;
    drawCabinDisplay(this.ctx, frame, base, this.kind, this.engine);
    this.texture.needsUpdate = true;
    this.draws++;
    return true;
  }
  dispose() {
    this.texture?.dispose();
    this.material.dispose();
  }
}
