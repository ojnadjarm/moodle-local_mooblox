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
    expect(saved).toEqual(['keys-tap']);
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
});
