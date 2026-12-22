import type { Bag } from './bag';
import type { Sheet } from './sheet';

/** Shown over the world without holding it: Escape and Enter are theirs first. */
const OVER = '.mooblox-levelup, .mooblox-badge-moment, .mooblox-spy:not([hidden])';

/** Enter (or Tab) opens the bag and Escape the settings; either first closes the one that is open. */
export function screenKeys(host: HTMLElement, bag: Pick<Bag, 'isOpen' | 'toggle' | 'focusFirst'>, settings: Pick<Sheet, 'isOpen' | 'toggle'>, busy: () => boolean): void {
  /** The focus was moved by key: Enter presses what has it. A click also leaves the focus on its button, but the player is not there. */
  let walked = false;
  window.addEventListener('pointerdown', () => (walked = false), true);
  // Before anything closes on this same press.
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const open = [bag, settings].find((s) => s.isOpen);
      const free = !busy() && !host.querySelector(OVER);
      if (e.key === 'Escape') {
        if (open) open.toggle(false);
        else if (free) settings.toggle(true);
      } else if (e.key === 'Enter') {
        if ((walked && (e.target as Element).closest?.('button, a, input')) || settings.isOpen || !(open || free)) return;
        e.preventDefault();
        bag.toggle();
      } else if (e.key === 'Tab') {
        walked = true;
        if (open || busy()) return;
        e.preventDefault();
        bag.toggle(true);
        bag.focusFirst();
      }
    },
    true,
  );
}
