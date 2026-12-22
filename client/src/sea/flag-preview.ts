import { FLAG_COLOURS, FLAG_H, FLAG_W, type BoatLook } from './boat-look';
import { BOAT, FRAMES, inTrim, PANELS, TIPS, WRIST } from './boat-model';

/** Drawing units per metre of the 3D boat. */
const SCALE = 1.26;

/** A side view of the kid's boat in flat low-poly shapes, bobbing, with the flag waving at the masthead; runs only while shown. */
export class FlagPreview {
  readonly canvas = document.createElement('canvas');
  private look: BoatLook;
  private frame = 0;

  constructor(look: BoatLook) {
    this.look = look;
    this.canvas.className = 'preview';
    this.canvas.setAttribute('aria-label', 'Your boat');
    this.canvas.setAttribute('role', 'img');
  }

  set(look: BoatLook): void {
    this.look = look;
  }

  run(on: boolean): void {
    cancelAnimationFrame(this.frame);
    if (!on) return;
    const tick = (t: number): void => {
      this.draw(t / 1000);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private draw(t: number): void {
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(c.clientWidth * dpr);
    const h = Math.round(c.clientHeight * dpr);
    if (w < 10 || h < 10) return;
    if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
    const ctx = c.getContext('2d')!;
    const { hull, sail, trim, pattern, flag } = this.look;
    const sea = h * 0.74;
    const sky = ctx.createLinearGradient(0, 0, 0, sea);
    sky.addColorStop(0, '#a9dcff');
    sky.addColorStop(1, '#e8f6ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // The boat: scale to the height, bob and rock on the swell.
    const s = Math.min((h * 0.74) / 8.4, w / 13);
    const bob = Math.sin(t * 1.6) * s * 0.12;
    const rock = Math.sin(t * 1.6 + 0.8) * 0.04;
    ctx.save();
    ctx.translate(w / 2, sea + bob);
    ctx.rotate(rock);
    const poly = (fill: string, pts: number[]): void => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](pts[i]! * s, pts[i + 1]! * s);
      ctx.closePath();
      ctx.fill();
    };
    // The 3D boat's own lines, bow to the right: the mast stands at x 0.
    const at = (z: number, y: number): [number, number] => [(z - BOAT.mastZ) * SCALE, -y * SCALE];
    const spar = (fill: string, a: [number, number], b: [number, number], r: number): void => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const k = r / Math.hypot(dx, dy);
      poly(fill, [a[0] - dy * k, a[1] + dx * k, b[0] - dy * k, b[1] + dx * k, b[0] + dy * k, b[1] - dx * k, a[0] + dy * k, a[1] - dx * k]);
    };
    const [hullTone, trimTone] = [css(hull), css(trim)];
    const tail = [[-2.9, 0.1], [-3.15, 1.2], [-3.0, 1.95], [-2.45, 2.2]].map(([z, y]) => at(z!, y!));
    tail.slice(1).forEach((p, i) => spar(hullTone, tail[i]!, p, 0.3 - i * 0.05));
    poly(trimTone, [...at(-2.6, 2.35), ...at(-1.95, 2.65), ...at(-2.05, 1.95)]);
    poly('#ffd65a', [...at(-2.4, 1.95), ...at(-2.12, 1.95), ...at(-2.12, 1.6), ...at(-2.4, 1.6)]);
    const wrist = at(BOAT.mastZ, WRIST);
    const tips = TIPS.map(([aft, y]) => at(BOAT.mastZ - aft, y));
    PANELS.forEach((role, k) => {
      const [p, q] = [tips[k]!, tips[k + 1]!];
      const m = [(p[0] + q[0]) * 0.42 + wrist[0] * 0.16, (p[1] + q[1]) * 0.42 + wrist[1] * 0.16];
      poly(css(inTrim(role, pattern) ? trim : sail), [...wrist, ...p, m[0]!, m[1]!, ...q]);
    });
    poly(shade(sail, 0.92), [...at(BOAT.mastZ + 0.1, 4), ...at(2.95, 1.75), ...at(2.2, 1.6), ...at(1.95, 1.1), ...at(1.4, 1.35), ...at(0.9, 1.15)]);
    for (const p of tips.slice(0, 4)) spar('#8a5636', wrist, p, 0.07);
    spar('#b97a4a', at(BOAT.mastZ, 0.4), at(BOAT.mastZ, BOAT.mast), 0.12);
    const side = (share: number): number[] => FRAMES.flatMap(([z, , rim, keel]) => at(z, keel + (rim - keel) * share));
    const back = (share: number): number[] => [...FRAMES].reverse().flatMap(([z, , rim, keel]) => at(z, keel + (rim - keel) * share));
    poly(hullTone, [...side(0.75), ...back(0)]);
    poly(shade(hull, 0.78), [...side(0.3), ...back(0)]);
    poly(trimTone, [...side(1), ...back(0.72)]);
    // Neck, head, horn and the eye that is awake.
    poly(hullTone, [2.75, 0, 3.35, 0.4, 3.5, 1.5, 3.5, 2.2, 4.25, 2.15, 4.3, 2.45, 3.6, 2.8, 2.95, 2.75, 2.9, 1.7, 2.6, 0.7].reduce<number[]>((out, _, i, l) => (i % 2 ? out : [...out, ...at(l[i]!, l[i + 1]!)]), []));
    poly(trimTone, [...at(3.0, 2.7), ...at(3.3, 2.78), ...at(2.85, 3.75)]);
    poly('#ffffff', [...at(3.35, 2.72), ...at(3.62, 2.72), ...at(3.62, 2.44), ...at(3.35, 2.44)]);
    poly('#2b2f3a', [...at(3.47, 2.68), ...at(3.6, 2.68), ...at(3.6, 2.48), ...at(3.47, 2.48)]);

    // The flag off the masthead (pole on its left, so the drawing reads as drawn), each column lifted by a travelling wave that grows away from the pole.
    const fw = 4.2 * s;
    const cell = fw / FLAG_W;
    for (let x = 0; x < FLAG_W; x++) {
      const k = x / FLAG_W;
      const lift = Math.sin(t * 5 - x * 0.55) * cell * 1.1 * k;
      const lit = 0.88 + 0.12 * Math.cos(t * 5 - x * 0.55);
      for (let y = 0; y < FLAG_H; y++) {
        ctx.fillStyle = shade(FLAG_COLOURS[flag[y * FLAG_W + x]!]!, lit);
        ctx.fillRect(0.12 * s + x * cell, -7.15 * s + y * cell + lift, cell + 0.6, cell + 0.6);
      }
    }
    poly('#f5cd30', [-0.22, -7.2, 0.22, -7.2, 0.22, -7.55, -0.22, -7.55]);
    ctx.restore();

    // The sea in front: two low-poly swells sliding past.
    for (const [colour, y, speed, amp] of [['#5ed8d2', 0.02, 0.6, 0.06], ['#1e88e5', 0.1, 1, 0.08]] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(0, h);
      const step = w / 10;
      for (let i = -1; i <= 11; i++) ctx.lineTo(i * step + ((t * speed * step) % step), sea + y * h + (i % 2 ? -1 : 1) * amp * h);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function css(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

function shade(c: number, k: number): string {
  const ch = (v: number) => Math.min(255, Math.round(v * k));
  return `rgb(${ch(c >> 16)}, ${ch((c >> 8) & 255)}, ${ch(c & 255)})`;
}
