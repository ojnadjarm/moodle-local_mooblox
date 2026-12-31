import { beforeEach, describe, expect, it, vi } from 'vitest';

type Fire = (type: string, e?: object) => void;

/** A page whose browser grants or refuses the pointer. */
async function page(grants = true) {
  vi.stubGlobal('KeyboardEvent', class { code: string; constructor(_: string, o: { code: string }) { this.code = o.code; } });
  vi.resetModules();
  const { MouseLook } = await import('../../src/player/mouse-look');
  const on = new Map<string, ((e: object) => void)[]>();
  const target = { addEventListener: (t: string, f: (e: object) => void) => void on.set(t, [...(on.get(t) ?? []), f]) };
  const fire: Fire = (type, e = {}) => on.get(type)?.forEach((f) => f({ pointerType: 'mouse', buttons: 0, button: 0, target: canvas, ...e }));
  const doc = { ...target, focused: true, hasFocus: () => doc.focused as boolean, documentElement: target, pointerLockElement: null as unknown, exitPointerLock: () => ((doc.pointerLockElement = null), fire('pointerlockchange')) };
  const canvas = {
    style: {},
    focus: () => undefined,
    asks: 0,
    escapes: 0,
    dispatchEvent(e: { code: string }) {
      if (e.code === 'Escape') this.escapes++;
    },
    requestPointerLock() {
      this.asks++;
      if (!grants) return Promise.reject(new Error('no'));
      doc.pointerLockElement = canvas;
      fire('pointerlockchange');
      return Promise.resolve();
    },
  };
  const turned = { x: 0, y: 0 };
  const look = new MouseLook(canvas as unknown as HTMLElement, { turn: (x, y) => void ((turned.x += x), (turned.y += y)) }, doc as unknown as Document, target as unknown as Window);
  const hand = (dx: number, dy = 0): void => fire('pointermove', { movementX: dx, movementY: dy, getCoalescedEvents: () => [{ movementX: dx, movementY: dy }] });
  const click = (): void => (fire('pointerdown', { type: 'pointerdown' }), fire('pointerup', { type: 'pointerup' }));
  return { look, fire, click, turned, hand, doc, canvas };
}

describe('MouseLook', () => {
  let p: Awaited<ReturnType<typeof page>>;
  beforeEach(async () => void (p = await page()));

  it('a pointer in sight turns the view by its travel, not for where it comes in', () => {
    p.fire('pointermove', { clientX: 900, clientY: 300 });
    expect(p.turned.x).toBe(0);
    p.fire('pointermove', { clientX: 910, clientY: 304 });
    expect(p.turned).toEqual({ x: 10, y: 4 });
    p.fire('pointerleave');
    p.fire('pointermove', { clientX: 100, clientY: 300 });
    expect(p.turned.x).toBe(10);
  });

  it('holds still over a button of the screen and during a drag, and does not catch up after', () => {
    p.fire('pointermove', { clientX: 100, clientY: 0 });
    p.fire('pointermove', { clientX: 300, clientY: 0, target: {} });
    p.fire('pointermove', { clientX: 500, clientY: 0 });
    p.fire('pointermove', { clientX: 700, clientY: 0, buttons: 2 });
    p.fire('pointermove', { clientX: 900, clientY: 0 });
    expect(p.turned.x).toBe(0);
  });

  it('a first key holds the pointer: the view turns on without end, and a lost count is no turn', () => {
    p.look.step();
    expect(p.look.held).toBe(false);
    p.fire('keydown', { code: 'KeyW' });
    p.look.step();
    expect(p.look.held).toBe(true);
    for (let i = 0; i < 100; i++) p.hand(20);
    expect(p.turned.x).toBe(2000);
    p.hand(-700);
    expect(p.turned.x).toBe(2000);
  });

  it('a press keeps the pointer in sight until the button is up, so its click lands where it began', () => {
    p.fire('pointerdown', { type: 'pointerdown' });
    p.look.step();
    expect(p.look.held).toBe(false);
    p.fire('pointerup', { type: 'pointerup' });
    p.look.step();
    expect(p.look.held).toBe(true);
  });

  it('what opens gives the pointer back and holds the view; closing it takes hold again', () => {
    p.click();
    p.look.step();
    p.look.panel(true);
    expect(p.look.held).toBe(false);
    p.look.step();
    p.fire('pointermove', { clientX: 1, clientY: 1 });
    p.fire('pointermove', { clientX: 200, clientY: 1 });
    expect(p.turned.x).toBe(0);
    p.look.panel(false);
    p.look.step();
    expect(p.look.held).toBe(true);
  });

  it('after Escape the pointer stays free until the next click', () => {
    p.click();
    p.look.step();
    p.doc.exitPointerLock();
    p.look.step();
    expect(p.look.held).toBe(false);
    p.click();
    p.look.step();
    expect(p.look.held).toBe(true);
  });

  it('the Escape that frees the pointer is told to the page once; another window taking it is not', () => {
    vi.useFakeTimers();
    const taken = (away = false, heard = false): number => {
      p.click();
      p.look.step();
      p.canvas.escapes = 0;
      p.doc.focused = !away;
      p.doc.exitPointerLock();
      if (heard) p.fire('keydown', { code: 'Escape' });
      vi.advanceTimersByTime(200);
      return p.canvas.escapes;
    };
    expect(taken()).toBe(1);
    expect(taken(true)).toBe(0);
    expect(taken(false, true)).toBe(0);
    vi.advanceTimersByTime(1000);
    p.click();
    p.look.step();
    p.look.panel(true);
    vi.advanceTimersByTime(200);
    expect(p.canvas.escapes).toBe(0);
    vi.useRealTimers();
  });

  it('a browser that refuses is asked for a moment, then left alone', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const q = await page(false);
    q.click();
    for (const t of [100, 1000, 2100, 2200, 2300]) {
      clock.mockReturnValue(t);
      q.look.step();
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(q.canvas.asks).toBe(3);
    clock.mockRestore();
  });
});
