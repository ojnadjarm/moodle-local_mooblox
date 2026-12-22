import { describe, expect, it } from 'vitest';
import { Controls } from '../../src/player/controls';

describe('Controls', () => {
  it('starts with mouse and keyboard, stick and taps; anything unknown falls back to them', () => {
    for (const stored of ['', 'nonsense', 'gamepad-feet']) {
      const c = new Controls(stored);
      expect([c.pc, c.touch]).toEqual(['mouse', 'both']);
    }
  });

  it('keeps a choice per device, and reads back what it saved', () => {
    const saved: string[] = [];
    const c = new Controls('mouse-tap', (v) => saved.push(v));
    let told = 0;
    c.changed = () => told++;
    c.set({ pc: 'keys' });
    expect(saved).toEqual(['keys-tap-10-10']);
    expect(told).toBe(1);
    const back = new Controls(saved[0]);
    expect([back.pc, back.touch]).toEqual(['keys', 'tap']);
  });

  it('Only WASD: a click goes nowhere; the stick alone: a tap goes nowhere', () => {
    expect(new Controls('mouse-both').points(false)).toBe(true);
    expect(new Controls('keys-both').points(false)).toBe(false);
    expect(new Controls('keys-both').points(true)).toBe(true);
    expect(new Controls('mouse-stick').points(true)).toBe(false);
    expect(new Controls('mouse-tap').points(true)).toBe(true);
  });

  it('the turning speed: as today in the middle and for an older choice, one per device, stored only when kept', () => {
    const saved: string[] = [];
    for (const stored of ['', 'mouse-tap', 'mouse-tap-21-x', 'mouse-tap--']) expect(new Controls(stored).turnSpeed(false)).toBe(1);
    const c = new Controls('mouse-both', (v) => saved.push(v));
    c.set({ pcTurn: 20 }, false);
    expect([c.turnSpeed(false), c.turnSpeed(true), saved.length]).toEqual([4, 1, 0]);
    c.set({ pcTurn: 0 });
    expect(new Controls(saved[0]).turnSpeed(false)).toBe(0.25);
  });
});
