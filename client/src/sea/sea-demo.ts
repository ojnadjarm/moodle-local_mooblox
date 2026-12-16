import { UI_FONT } from '../ui/style';
import type { Pacer } from './pacer';
import type { Phenomena } from './phenomena';
import type { SeaContext, SeaSystem } from './sea-life';
import { TINT_NAMES, type Weather } from './weather';
import { FEATURES, PHENOMENA, type PhenomenonKind, type WeatherKind } from './weather-plan';

/** One stop of the Demo: a phenomenon or a sky mood (or tint), its caption, and how long it plays (s). */
export interface DemoStop {
  readonly lane: 'sea' | 'sky';
  readonly id: string;
  readonly name: string;
  readonly seconds: number;
}

/** Every phenomenon, then every sky mood and tint, in that order. */
export const DEMO: readonly DemoStop[] = [
  ...(['swell', 'storm', 'spout', 'geyser'] as const).map((k: PhenomenonKind) => ({ lane: 'sea' as const, id: k, name: PHENOMENA[k].name, seconds: { swell: 16, storm: 24, spout: 13, geyser: 13 }[k] })),
  ...(['shower', 'fog', 'thunderhead', 'rays'] as const).map((k: WeatherKind) => ({ lane: 'sky' as const, id: k, name: k === 'shower' ? 'Rain shower and rainbow' : FEATURES[k].name, seconds: k === 'shower' ? 20 : 13 })),
  ...TINT_NAMES.map((name, i) => ({ lane: 'sky' as const, id: `tint-${i}`, name: `Sky: ${name}`, seconds: 9 })),
];
/** Seconds of open sea between two stops. */
export const DEMO_GAP = 2.5;
/** The query flag that turns the Demo on (off by default: students never see it). */
export const DEMO_FLAG = 'seademo';

const CSS = `
.mooblox-sea-demo { position: absolute; left: 50%; bottom: max(10px, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 9;
  display: flex; align-items: center; gap: 10px; max-width: calc(100% - 24px); box-sizing: border-box; padding: 6px 6px 6px 14px; border-radius: 14px;
  border: 3px solid #fff; background: rgba(43, 47, 58, .82); color: #fff; font: 800 15px ${UI_FONT}; pointer-events: auto; white-space: nowrap; }
.mooblox-sea-demo .n { opacity: .7; font-weight: 700; }
.mooblox-sea-demo .name { overflow: hidden; text-overflow: ellipsis; }
.mooblox-sea-demo button { font: inherit; border: 0; border-radius: 9px; padding: 6px 12px; background: #ffd65a; color: #2b2f3a; cursor: pointer; }
.mooblox-sea-demo kbd { font: inherit; opacity: .6; margin-left: 4px; }
/* Never over a prompt: it steps up above one. On touch it sits between the joystick and the jump button. */
#mooblox-root:has(.mooblox-prompt:not([hidden])) .mooblox-sea-demo { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 84px); }
@media (max-width: 560px) { .mooblox-sea-demo { font-size: 13px; } }
@media (pointer: coarse) {
  .mooblox-sea-demo { --pad: max(clamp(16px, 4vmin, 40px), env(safe-area-inset-left), env(safe-area-inset-right)); --size: clamp(110px, 26vmin, 180px);
    max-width: calc(100% - 2 * (var(--pad) + var(--size) + 8px)); bottom: calc(var(--pad) + env(safe-area-inset-bottom) + var(--size) / 2);
    transform: translate(-50%, 50%); flex-direction: column; gap: 4px; padding: 6px 8px; font-size: 13px; white-space: normal; text-align: center; }
  .mooblox-sea-demo kbd { display: none; }
  #mooblox-root:has(.mooblox-prompt:not([hidden])) .mooblox-sea-demo { bottom: auto; top: calc(max(10px, env(safe-area-inset-top)) + 206px); transform: translateX(-50%); } }
`;

/** Where the Demo is: waiting to sail, between stops, showing one, or done. */
export type DemoPhase = 'wait' | 'gap' | 'show' | 'done';

/**
 * The in-game Demo (`?seademo=1`): once the kid sets sail it plays every phenomenon and sky mood back to back, a caption naming
 * each, a short gap between; N or the button skips to the next, and at the end a "Demo done" note offers to play it again.
 * The normal timetable stops while it runs, other sea moments wait, and nothing it shows is written in the logbook.
 */
export class SeaDemo implements SeaSystem {
  phase: DemoPhase = 'wait';
  index = 0;
  private t = 0;
  private readonly el: HTMLElement;
  private readonly label: HTMLElement;
  private readonly count: HTMLElement;
  private readonly button: HTMLButtonElement;
  private skip = false;
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code === 'KeyN' && !e.repeat && !(e.target instanceof HTMLInputElement)) this.next();
  };

  constructor(
    root: HTMLElement,
    private readonly sea: Phenomena,
    private readonly sky: Weather,
    private readonly pacer: Pacer,
    private readonly stops: readonly DemoStop[] = DEMO,
  ) {
    if (!document.getElementById('mooblox-sea-demo-css')) {
      const style = document.createElement('style');
      style.id = 'mooblox-sea-demo-css';
      style.textContent = CSS;
      document.head.append(style);
    }
    sky.plan.demo = true;
    sky.silent = true;
    sea.silent = true;
    this.el = document.createElement('div');
    this.el.className = 'mooblox-sea-demo';
    this.el.setAttribute('role', 'status');
    this.count = document.createElement('span');
    this.count.className = 'n';
    this.label = document.createElement('span');
    this.label.className = 'name';
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.addEventListener('click', (e) => {
      e.stopPropagation();
      this.next();
    });
    this.button.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.append(this.count, this.label, this.button);
    root.append(this.el);
    window.addEventListener('keydown', this.onKey);
    this.caption();
  }

  /** Skips to the next stop (or, once done, plays it all again). */
  next(): void {
    this.skip = true;
  }

  update(ctx: SeaContext, dt: number): void {
    if (!ctx.afloat) {
      // Ashore: the stop on show fades and starts over on the next sail.
      if (this.phase === 'show') this.clear();
      if (this.phase !== 'done') this.phase = 'wait';
      this.skip = false;
      this.caption();
      return;
    }
    this.pacer.running ??= 'demo';
    if (this.skip) {
      this.skip = false;
      if (this.phase === 'show') this.clear();
      if (this.phase === 'done') this.index = 0;
      else if (this.phase === 'show') this.index++;
      this.phase = this.index < this.stops.length ? 'gap' : 'done';
      this.t = this.phase === 'gap' ? DEMO_GAP - 0.4 : 0;
      this.caption();
      return;
    }
    this.t += dt;
    if (this.phase === 'wait') {
      this.phase = 'gap';
      this.t = 0;
    } else if (this.phase === 'gap' && this.t >= DEMO_GAP) {
      this.phase = 'show';
      this.t = 0;
      this.play(ctx);
    } else if (this.phase === 'show' && this.t >= this.stops[this.index]!.seconds) {
      this.clear();
      this.index++;
      this.phase = this.index < this.stops.length ? 'gap' : 'done';
      this.t = 0;
    }
    this.caption();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.el.remove();
  }

  private play(ctx: SeaContext): void {
    const s = this.stops[this.index]!;
    if (s.lane === 'sea') this.sea.force(s.id as PhenomenonKind, ctx);
    else this.sky.force(s.id, ctx);
  }

  private clear(): void {
    const s = this.stops[this.index];
    if (!s) return;
    if (s.lane === 'sea') this.sea.release();
    else this.sky.force('clear', null as never);
  }

  private caption(): void {
    const s = this.stops[this.index];
    let n = '';
    let text: string;
    let button = 'Next';
    if (this.phase === 'done') {
      text = 'Demo done';
      button = 'Again';
    } else if (this.phase === 'wait') text = 'Sea show: set sail to start';
    else {
      n = `${this.index + 1}/${this.stops.length}`;
      text = this.phase === 'gap' ? `Next: ${s!.name}` : s!.name;
    }
    if (this.label.textContent !== text) this.label.textContent = text;
    if (this.count.textContent !== n) this.count.textContent = n;
    const b = `${button}<kbd>N</kbd>`;
    if (this.button.innerHTML !== b) this.button.innerHTML = b;
    this.button.hidden = this.phase === 'wait';
  }
}
