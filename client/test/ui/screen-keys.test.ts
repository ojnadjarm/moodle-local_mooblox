import { afterEach, describe, expect, it, vi } from 'vitest';
import { screenKeys } from '../../src/ui/screen-keys';

const sheet = () => {
  const s = { isOpen: false, toggle: (open?: boolean): void => void (s.isOpen = open ?? !s.isOpen), focusFirst: (): void => undefined };
  return s;
};

/** A page with both sheets; `press` returns which is open after the key. */
function page() {
  const on = new Map<string, (e: object) => void>();
  vi.stubGlobal('window', { addEventListener: (t: string, f: (e: object) => void) => void on.set(t, f) });
  const bag = sheet();
  const settings = sheet();
  const world = { busy: false, over: false };
  screenKeys({ querySelector: () => (world.over ? {} : null) } as unknown as HTMLElement, bag, settings, () => world.busy);
  const press = (key: string, more: object = {}): string => {
    on.get('keydown')!({ key, target: { closest: () => null }, preventDefault: () => undefined, ...more });
    return [bag.isOpen && 'bag', settings.isOpen && 'settings'].filter(Boolean).join('+');
  };
  return { press, world, click: () => on.get('pointerdown')!({}) };
}

describe('screenKeys', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Enter opens and closes the bag, Escape the settings; an open one closes first, alone', () => {
    const { press } = page();
    expect([press('Enter'), press('Enter')]).toEqual(['bag', '']);
    expect([press('Escape'), press('Enter'), press('Escape')]).toEqual(['settings', 'settings', '']);
    expect([press('Enter'), press('Escape'), press('Escape', { repeat: true })]).toEqual(['bag', '', '']);
  });

  it('opens nothing over what holds the screen or shows over the world', () => {
    const { press, world } = page();
    world.busy = true;
    expect([press('Escape'), press('Enter')]).toEqual(['', '']);
    Object.assign(world, { busy: false, over: true });
    expect([press('Escape'), press('Enter')]).toEqual(['', '']);
  });

  it('Enter on a button reached by key is that button’s; one left in focus by a click is not', () => {
    const { press, click } = page();
    const button = { target: { closest: () => ({}) } };
    expect([press('Tab'), press('Enter', button)]).toEqual(['bag', 'bag']);
    click();
    expect(press('Enter', button)).toBe('');
  });
});
