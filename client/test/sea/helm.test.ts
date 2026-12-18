import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { boatAt, sail } from '../../src/sea/boat-motion';
import { FULL_SAIL, FullSail, paceSteps } from '../../src/sea/full-sail';
import { takesHelm } from '../../src/sea/voyage';
import { KeyboardInput, NO_INPUT } from '../../src/player/input';

/** A window stand-in that the keyboard listens on. */
function host(): { target: Window; fire: (type: string, init?: object) => void } {
  const target = new EventTarget();
  const fire = (type: string, init: object = {}): void => void target.dispatchEvent(Object.assign(new Event(type), init));
  return { target: target as unknown as Window, fire };
}

describe('full sail in free sailing (T2774)', () => {
  it('is offered whenever the boat sails, autopilot or not, and drops off the helm', () => {
    const f = new FullSail();
    f.offer('sail');
    expect(f.offered).toBe(true);
    f.toggle();
    expect(f.pace).toBe(FULL_SAIL.factor);
    for (const mode of ['dock', 'land', 'walk', 'cast', 'board']) {
      f.offer('sail');
      f.on = true;
      f.offer(mode);
      expect(f.offered, mode).toBe(false);
      expect(f.on, mode).toBe(false);
    }
  });

  it('covers 2.5x the water at the kid\'s own helm', () => {
    const run = (pace: number): number => {
      const s = boatAt(0, 0, 0);
      const ev = { hopped: false, landed: 0, bumped: false };
      for (let t = 0; t < 10; t += 1 / 30) {
        const step = paceSteps(1 / 30, 1, pace);
        for (let k = 0; k < step.n; k++) sail(s, 0, 1, false, false, step.dt, [], ev);
      }
      return s.z;
    };
    expect(run(FULL_SAIL.factor) / run(1)).toBeGreaterThan(2.3);
  });
});

describe('steering takes the helm from the autopilot (T2774)', () => {
  beforeAll(() => vi.stubGlobal('HTMLElement', class {}));
  afterAll(() => vi.unstubAllGlobals());

  it('a steer or throttle key, or the touch stick, cancels the voyage', () => {
    for (const code of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowLeft']) {
      const { target, fire } = host();
      const kb = new KeyboardInput(target);
      fire('keydown', { code });
      expect(takesHelm(kb.read()), code).toBe(true);
    }
    expect(takesHelm({ x: 0.5, z: 0.1 })).toBe(true);
  });

  it('camera look (mouse, drag), a resting stick or no input leaves the autopilot sailing', () => {
    const { target, fire } = host();
    const kb = new KeyboardInput(target);
    for (const type of ['mousemove', 'pointerdown', 'pointermove', 'pointerup', 'wheel']) fire(type, { movementX: 40, movementY: -12 });
    expect(takesHelm(kb.read())).toBe(false);
    expect(takesHelm(NO_INPUT)).toBe(false);
    expect(takesHelm(null)).toBe(false);
    expect(takesHelm({ x: 0.05, z: 0.08 })).toBe(false);
  });
});
