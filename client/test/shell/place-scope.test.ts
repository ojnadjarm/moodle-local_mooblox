import { describe, expect, it, vi } from 'vitest';
import { PlaceScope } from '../../src/shell/place-scope';

/** A host element: child nodes that remove themselves. */
function host(): { childNodes: { remove(): void }[]; add(): { remove(): void } } {
  const h = {
    childNodes: [] as { remove(): void }[],
    add() {
      const node = { remove: () => h.childNodes.splice(h.childNodes.indexOf(node), 1) };
      h.childNodes.push(node);
      return node;
    },
  };
  return h;
}

describe('PlaceScope', () => {
  it('removes the listeners the place added and keeps the ones before it', () => {
    const target = new EventTarget();
    const before = vi.fn();
    target.addEventListener('ping', before);
    const scope = new PlaceScope([target], host() as unknown as Element);
    scope.start();
    const plain = vi.fn();
    target.addEventListener('ping', plain);
    expect(scope.held).toBe(1);
    scope.close();
    target.dispatchEvent(new Event('ping'));
    expect(before).toHaveBeenCalledTimes(1);
    expect(plain).not.toHaveBeenCalled();
  });

  it('removes a capture listener with its capture flag', () => {
    const target = new EventTarget();
    const remove = vi.spyOn(target, 'removeEventListener');
    const scope = new PlaceScope([target], host() as unknown as Element);
    scope.start();
    const fn = vi.fn();
    target.addEventListener('ping', fn, { capture: true, passive: true });
    scope.close();
    expect(remove).toHaveBeenCalledWith('ping', fn, true);
  });

  it('forgets a listener the place removed itself, by type, function and capture', () => {
    const target = new EventTarget();
    const scope = new PlaceScope([target], host() as unknown as Element);
    scope.start();
    const fn = vi.fn();
    target.addEventListener('a', fn, true);
    target.addEventListener('b', fn);
    target.removeEventListener('a', fn);
    expect(scope.held).toBe(2);
    target.removeEventListener('a', fn, true);
    expect(scope.held).toBe(1);
    scope.close();
    expect(scope.held).toBe(0);
  });

  it('puts the target methods back on close', () => {
    const target = new EventTarget();
    const scope = new PlaceScope([target], host() as unknown as Element);
    scope.start();
    expect(Object.hasOwn(target, 'addEventListener')).toBe(true);
    scope.close();
    expect(Object.hasOwn(target, 'addEventListener')).toBe(false);
    expect(Object.hasOwn(target, 'removeEventListener')).toBe(false);
    const fn = vi.fn();
    target.addEventListener('ping', fn);
    target.dispatchEvent(new Event('ping'));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('removes the nodes the place added under the host, not the spared or older ones', () => {
    const h = host();
    const older = h.add();
    const scope = new PlaceScope([], h as unknown as Element);
    scope.start();
    h.add();
    const mark = h.add();
    h.add();
    scope.spare(mark as unknown as Node);
    scope.close();
    expect(h.childNodes).toEqual([older, mark]);
  });

  it('runs the steps newest first, once, past a failing one', () => {
    const scope = new PlaceScope([], host() as unknown as Element);
    scope.start();
    const order: number[] = [];
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    scope.defer(() => order.push(1));
    scope.defer(() => {
      throw new Error('boom');
    });
    scope.defer(() => order.push(3));
    scope.close();
    scope.close();
    expect(order).toEqual([3, 1]);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });
});
