import { describe, expect, it } from 'vitest';
import { PointerLook, type Over } from '../../src/player/pointer-look';

const [W, H, DT] = [1366, 768, 1 / 60];
/** Radians a px of camera travel turns (`FollowCamera.turn`). */
const RAD = 0.0032;
const FOV = 1.5;

/** Moves the pointer from `from` to `to` in `s` seconds, then rests `rest` s; the turn it made (rad, right positive). */
const sweep = (l: PointerLook, from: number, to: number, s: number, rest = 0.5, over: Over = 'world'): number => {
  let sum = 0;
  l.move(from, H / 2, W, H, over);
  const n = Math.max(1, Math.round(s / DT));
  for (let i = 1; i <= n; i++) {
    l.move(from + ((to - from) * i) / n, H / 2, W, H, over);
    sum += l.step(DT).dx;
  }
  for (let t = 0; t < rest; t += DT) sum += l.step(DT).dx;
  return sum * RAD;
};

describe('PointerLook', () => {
  it('a sweep turns the view its way, by less than the pointer travelled over it, and settles', () => {
    const l = new PointerLook();
    const turned = sweep(l, 400, 900, 0.4);
    expect(turned).toBeGreaterThan(0.15);
    expect(turned).toBeLessThan((500 / W) * FOV);
    expect(sweep(new PointerLook(), 900, 400, 0.4)).toBeCloseTo(-turned, 5);
    expect(Math.abs(l.step(DT).dx)).toBeLessThan(0.05);
  });

  it('turns nothing before the pointer has moved, nor for where it comes in', () => {
    const l = new PointerLook();
    expect(l.step(DT).dx).toBe(0);
    l.move(900, 300, W, H, 'world');
    expect(l.step(DT).dx).toBe(0);
  });

  it('the tilt goes with the pointer and never adds up, however unevenly it goes up and down', () => {
    const l = new PointerLook();
    let tilt = 0;
    const go = (from: number, to: number, s: number): void => {
      for (let i = 1, n = Math.round(s / DT); i <= n; i++) {
        l.move(683, from + ((to - from) * i) / n, W, H, 'world');
        tilt += l.step(DT).dy;
      }
    };
    for (let k = 0; k < 20; k++) {
      go(100, 700, 0.2);
      go(700, 100, 6);
      expect(Math.abs(tilt)).toBeLessThan(61);
    }
  });

  it('slow aiming leaves the view still', () => {
    expect(sweep(new PointerLook(), 600, 660, 0.8)).toBe(0);
  });

  it('holds at once over a button, and over a target unless the pointer flies past it', () => {
    expect(sweep(new PointerLook(), 400, 900, 0.4, 0.5, 'button')).toBe(0);
    expect(sweep(new PointerLook(), 600, 750, 0.4, 0.5, 'target')).toBe(0);
    const l = new PointerLook();
    sweep(l, 400, 900, 0.4, 0);
    l.move(901, H / 2, W, H, 'button');
    expect(l.step(DT).dx).toBe(0);
  });

  it('holds while something is open, and does not catch up after it closes', () => {
    const l = new PointerLook();
    l.held = true;
    expect(sweep(l, 200, 1200, 0.4)).toBe(0);
    l.held = false;
    expect(l.step(DT).dx).toBe(0);
  });

  it('keeps turning at the side edge, stops after half a turn, and goes on once the pointer moves', () => {
    const l = new PointerLook();
    const first = sweep(l, W - 1, W - 1, DT, 2);
    expect(first).toBeGreaterThan(1.5);
    const rest = sweep(l, W - 1, W - 1, DT, 10);
    expect(first + rest).toBeLessThan(3.6);
    expect(sweep(l, W - 1, W - 1, DT, 2)).toBe(0);
    l.move(W - 6, H / 2, W, H, 'world');
    expect(sweep(l, W - 1, W - 1, DT, 1)).toBeGreaterThan(0.5);
    expect(sweep(new PointerLook(), 0, 0, DT, 1)).toBeLessThan(-0.5);
  });

  it('a click in the side strip was aimed there: no steady turn until the pointer has left it', () => {
    const l = new PointerLook();
    l.move(W - 20, H / 2, W, H, 'world');
    l.press(true);
    l.press(false);
    expect(sweep(l, W - 20, W - 20, DT, 1)).toBe(0);
    sweep(l, W - 20, W / 2, 1);
    expect(sweep(l, W - 1, W - 1, DT, 1)).toBeGreaterThan(0.5);
  });

  it('a held button and a pointer out of the window turn nothing', () => {
    const l = new PointerLook();
    l.press(true);
    expect(sweep(l, 400, 900, 0.4)).toBe(0);
    l.press(false);
    sweep(l, W - 1, W - 1, DT, 0.5);
    l.leave();
    let sum = 0;
    for (let i = 0; i < 60; i++) sum += Math.abs(l.step(DT).dx);
    expect(sum).toBe(0);
  });
});
