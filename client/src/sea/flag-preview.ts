import { FLAG_COLOURS, FLAG_H, FLAG_W, type BoatLook } from './boat-look';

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
    // Mainsail in six strips from the boom up: stripes colour strips 2 and 4, half the top three (as on the 3D boat).
    const strips = 6;
    for (let k = 0; k < strips; k++) {
      const role = k === 3 ? 'both' : k > 3 ? 'half' : k === 1 ? 'stripe' : 'sail';
      const on = (role === 'stripe' && pattern === 'stripes') || (role === 'half' && pattern === 'half') || (role === 'both' && pattern !== 'plain');
      const y0 = -1.4 - (k / strips) * 5.4;
      const y1 = -1.4 - ((k + 1) / strips) * 5.4;
      const x0 = -0.15 - 3.4 * (1 - k / strips);
      const x1 = -0.15 - 3.4 * (1 - (k + 1) / strips);
      poly(css(on ? trim : sail), [-0.15, y0, x0, y0, x1, y1, -0.15, y1]);
    }
    poly(shade(sail, 0.92), [0.15, -1.5, 0.15, -6.2, 2.6, -1.5]);
    poly('#b97a4a', [-0.12, -0.6, -0.12, -7.2, 0.12, -7.2, 0.12, -0.6]);
    poly('#7a4e2e', [-3.7, -1.3, -3.7, -1.5, 0, -1.5, 0, -1.3]);
    poly(css(hull), [-4.6, -1.2, 4.9, -1.2, 3.9, 0.7, -3.9, 0.7]);
    poly(shade(hull, 0.78), [-3.9, 0.7, 3.9, 0.7, 3.4, 1.1, -3.5, 1.1]);
    poly(css(trim), [-4.75, -1.45, 5.05, -1.45, 4.9, -1.15, -4.6, -1.15]);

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
