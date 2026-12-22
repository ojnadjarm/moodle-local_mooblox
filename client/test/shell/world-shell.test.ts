import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayConfig } from '../../src/boot/config';
import type { Place, PlaceContext } from '../../src/shell/place';
import { WorldShell } from '../../src/shell/world-shell';
import { EKey } from '../../src/ui/e-key';

const config: PlayConfig = { wwwroot: 'https://m.test', courseid: 7, userid: 3, sesskey: 's', firstname: 'Mia', avatar: '', sound: '', controls: '', boat: '', sea: '{"lit":[4]}', mark: '', rev: 1, mode: 'play', huburl: '', strings: {} };

/** A place whose client code adds an E key handler (its keydown and keyup listeners), plus one root node; and counts its entries and disposals. */
function place(fail = false): Place & { entered: number; disposed: number; ctx: PlaceContext | null } {
  return {
    id: 'test',
    islands: [],
    ports: [],
    entered: 0,
    disposed: 0,
    ctx: null,
    async enter(ctx) {
      this.ctx = ctx;
      this.entered++;
      new EKey(window);
      ctx.root.appendChild({ remove: () => undefined } as unknown as Node);
      if (fail) throw new Error('no world');
    },
    dispose() {
      this.disposed++;
    },
  };
}

describe('WorldShell', () => {
  let root: { childNodes: Node[]; appendChild(n: Node): void };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', Object.assign(new EventTarget(), { documentElement: new EventTarget() }));
    root = { childNodes: [], appendChild: (n) => void root.childNodes.push(n) };
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const shell = (): WorldShell => new WorldShell(root as unknown as HTMLElement, config, '/assets/');

  it('hosts one place: entering the next disposes the last and frees its listeners', async () => {
    const s = shell();
    const a = place();
    const b = place();
    await s.enter(a);
    expect(s.place).toBe(a);
    expect(a.ctx!.scope.held).toBe(2);
    await s.enter(b);
    expect(a.disposed).toBe(1);
    expect(a.ctx!.scope.held).toBe(0);
    expect(s.place).toBe(b);
  });

  it('disposes a place whose entry failed and rethrows', async () => {
    const s = shell();
    const p = place(true);
    await expect(s.enter(p)).rejects.toThrow('no world');
    expect(p.disposed).toBe(1);
    expect(p.ctx!.scope.held).toBe(0);
    expect(s.place).toBeNull();
  });

  it('keeps one sea progress per course for the page, the page course seeded from the config', async () => {
    const s = shell();
    const p = place();
    await s.enter(p);
    const home = p.ctx!.progress(7);
    expect(home.getItem('lit')).toBe('[4]');
    expect(p.ctx!.progress(7)).toBe(home);
    expect(p.ctx!.progress(8).getItem('lit')).toBeNull();
  });
});
