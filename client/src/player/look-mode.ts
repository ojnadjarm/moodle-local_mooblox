/** Mouse-look state: `off` leaves the cursor on screen, `locked` turns the camera, `held` = a panel is open. */
export type LookMode = 'off' | 'locked' | 'held';

/** What happened: Tab, any other key press, the browser's lock answer, a panel. */
export type LookEvent = 'toggle' | 'key' | 'locked' | 'unlocked' | 'refused' | 'panel-open' | 'panel-close';

/** What the adapter must ask the browser for. */
export type LookAction = 'lock' | 'unlock' | null;

/** Pure pointer-lock policy: the cursor stays out until Tab turns mouse-look on; panels free it until they close. */
export class LookModel {
  mode: LookMode = 'off';
  private panel = false;
  /** Whether mouse-look was on when the panel opened. */
  private paused = false;
  private first: boolean;

  /** `chosen`: the player turned mouse-look on in the place before, so the first key press takes the lock again. */
  constructor(public chosen = false) {
    this.first = chosen;
  }

  handle(e: LookEvent): LookAction {
    switch (e) {
      case 'toggle':
        if (this.panel) return null;
        this.first = false;
        this.chosen = this.mode !== 'locked';
        return this.chosen ? 'lock' : 'unlock';
      case 'key':
        if (!this.first || this.panel) return null;
        this.first = false;
        return 'lock';
      case 'locked':
        if (this.panel || !this.chosen) return 'unlock';
        this.mode = 'locked';
        return null;
      case 'unlocked':
        if (this.mode === 'locked') this.mode = 'off';
        return null;
      case 'refused':
        return null;
      case 'panel-open':
        if (this.panel) return null;
        this.panel = true;
        this.paused = this.mode === 'locked';
        this.mode = 'held';
        return this.paused ? 'unlock' : null;
      case 'panel-close':
        if (!this.panel) return null;
        this.panel = false;
        this.mode = 'off';
        return this.paused ? 'lock' : null;
    }
  }
}
