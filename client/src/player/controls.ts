/** Preference the choice of controls is stored in. */
export const CONTROLS_PREFERENCE = 'local_mooblox_controls';

/** How a PC player gets about: clicks and keys, or the keys alone. */
export const PC_CONTROLS = ['mouse', 'keys'] as const;
/** How a phone player gets about: the thumb stick and taps, or one of the two. */
export const TOUCH_CONTROLS = ['both', 'stick', 'tap'] as const;
export type PcControls = (typeof PC_CONTROLS)[number];
export type TouchControlsChoice = (typeof TOUCH_CONTROLS)[number];

/** The player's choice of controls, one per kind of device, kept as `<pc>-<touch>`. */
export class Controls {
  pc: PcControls;
  touch: TouchControlsChoice;
  /** The place on screen follows a new choice here. */
  changed: (() => void) | null = null;

  constructor(stored = '', private readonly save: (value: string) => void = () => undefined) {
    const [pc, touch] = stored.split('-');
    this.pc = PC_CONTROLS.find((c) => c === pc) ?? 'mouse';
    this.touch = TOUCH_CONTROLS.find((c) => c === touch) ?? 'both';
  }

  set(choice: { readonly pc?: PcControls; readonly touch?: TouchControlsChoice }): void {
    Object.assign(this, choice);
    this.save(`${this.pc}-${this.touch}`);
    this.changed?.();
  }

  /** Whether a click (or a tap) on the world goes there. */
  points(touch: boolean): boolean {
    return touch ? this.touch !== 'stick' : this.pc === 'mouse';
  }
}
