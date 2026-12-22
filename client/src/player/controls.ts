/** Preference the choice of controls is stored in. */
export const CONTROLS_PREFERENCE = 'local_mooblox_controls';

/** How a PC player gets about: clicks and keys, or the keys alone. */
export const PC_CONTROLS = ['mouse', 'keys'] as const;
/** How a phone player gets about: the thumb stick and taps, or one of the two. */
export const TOUCH_CONTROLS = ['both', 'stick', 'tap'] as const;
export type PcControls = (typeof PC_CONTROLS)[number];
export type TouchControlsChoice = (typeof TOUCH_CONTROLS)[number];

/** How fast the view turns: the slider's far end and its middle, and how many steps double the speed. */
export const TURN = { max: 20, usual: 10, double: 5 } as const;
const turnOf = (stored: string | undefined): number => (/^(1?\d|20)$/.test(stored ?? '') ? Number(stored) : TURN.usual);

/** The player's choice of controls, one per kind of device, kept as `<pc>-<touch>-<pc turn>-<touch turn>`. */
export class Controls {
  pc: PcControls;
  touch: TouchControlsChoice;
  pcTurn: number;
  touchTurn: number;
  /** The place on screen follows a new choice here. */
  changed: (() => void) | null = null;

  constructor(stored = '', private readonly save: (value: string) => void = () => undefined) {
    const [pc, touch, pcTurn, touchTurn] = stored.split('-');
    this.pc = PC_CONTROLS.find((c) => c === pc) ?? 'mouse';
    this.touch = TOUCH_CONTROLS.find((c) => c === touch) ?? 'both';
    this.pcTurn = turnOf(pcTurn);
    this.touchTurn = turnOf(touchTurn);
  }

  /** Takes a choice at once; `keep` stores it too. */
  set(choice: Partial<Pick<Controls, 'pc' | 'touch' | 'pcTurn' | 'touchTurn'>>, keep = true): void {
    Object.assign(this, choice);
    if (keep) this.save(`${this.pc}-${this.touch}-${this.pcTurn}-${this.touchTurn}`);
    this.changed?.();
  }

  /** How many times faster than usual the view turns. */
  turnSpeed(touch: boolean): number {
    return 2 ** (((touch ? this.touchTurn : this.pcTurn) - TURN.usual) / TURN.double);
  }

  /** Whether a click (or a tap) on the world goes there. */
  points(touch: boolean): boolean {
    return touch ? this.touch !== 'stick' : this.pc === 'mouse';
  }
}
