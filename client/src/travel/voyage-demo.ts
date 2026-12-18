import { injectStyle, UI_FONT } from '../ui/style';
import { BEATS, type Beat, type VoyageBeats } from './voyage-beats';

/** The query flag that turns the voyage demo on (off by default: students never see it). */
export const DEMO_FLAG = 'hubdemo';
/** What each beat is called on the demo's caption. */
export const BEAT_NAMES: Readonly<Record<Beat, string>> = {
  reveal: 'Your pick: its flag goes up, the lighthouse swings to it, the arch rises',
  beam: "The course's lighthouse shines through the haze: it is ready",
  skip: 'Autopilot to the arch, and Skip once the course is ready',
  tint: 'The sky turns as you sail into the course',
  card: 'Arrival card: the course and how far you got',
  port: 'Your port grows with your progress: pennants and lanterns',
};
/** Seconds the demo waits before starting a voyage, and before pressing Skip for the student once it is offered. */
const WAIT = { start: 2.5, skip: 4 } as const;

/** A place's part in the demo: start a voyage to somewhere else, and Skip a voyage whose Skip is offered. */
export interface DemoDriver {
  start(): boolean;
  skip(): boolean;
}

const CSS = `
.mooblox-voyage-demo { position: absolute; left: 50%; bottom: max(10px, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 9;
  display: flex; align-items: center; gap: 10px; max-width: calc(100% - 24px); box-sizing: border-box; padding: 6px 6px 6px 14px; border-radius: 14px;
  border: 3px solid #fff; background: rgba(43, 47, 58, .82); color: #fff; font: 800 15px ${UI_FONT}; pointer-events: auto; }
.mooblox-voyage-demo .n { opacity: .7; font-weight: 700; white-space: nowrap; }
.mooblox-voyage-demo button { font: inherit; border: 0; border-radius: 9px; padding: 6px 12px; background: #ffd65a; color: #2b2f3a; cursor: pointer; white-space: nowrap; }
.mooblox-voyage-demo kbd { font: inherit; opacity: .6; margin-left: 4px; }
@media not (pointer: coarse) {
  #mooblox-root:has(.mooblox-prompt:not([hidden])) .mooblox-voyage-demo { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 84px); }
  #mooblox-root:has(.mooblox-sea-hud .full-sail:not([hidden])) .mooblox-voyage-demo { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 140px); } }
@media (pointer: coarse) {
  .mooblox-voyage-demo { bottom: auto; top: calc(max(10px, env(safe-area-inset-top)) + 150px); font-size: 13px; padding: 6px 8px; }
  .mooblox-voyage-demo kbd { display: none; } }
`;

/**
 * The voyage demo (`?hubdemo=1`): starts a voyage from the place it is in and names each beat on a caption as the voyage tells
 * it (the beats themselves run as in normal play, nothing raised); it presses Skip for the student once offered, and at the end
 * offers Again (the next voyage leaves from where it landed). N or the button moves it on.
 */
export class VoyageDemo {
  readonly element = document.createElement('div');
  private readonly count = document.createElement('span');
  private readonly label = document.createElement('span');
  private readonly button = document.createElement('button');
  private driver: DemoDriver | null = null;
  private timer = 0;
  private state: 'wait' | 'run' | 'done' = 'wait';

  constructor(
    root: HTMLElement,
    private readonly beats: VoyageBeats,
  ) {
    injectStyle('mooblox-voyage-demo-css', CSS);
    this.element.className = 'mooblox-voyage-demo';
    this.element.setAttribute('role', 'status');
    this.count.className = 'n';
    this.button.type = 'button';
    this.button.addEventListener('click', (e) => {
      e.stopPropagation();
      this.next();
    });
    this.button.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.element.append(this.count, this.label, this.button);
    root.append(this.element);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyN' && !e.repeat && !(e.target instanceof HTMLInputElement)) this.next();
    });
    beats.onBeat = (beat) => this.told(beat);
    this.caption('', 'Voyage demo: getting ready…', null);
  }

  /** The place now running hands in its driver (null while between places). */
  drive(driver: DemoDriver | null): void {
    this.driver = driver;
    window.clearTimeout(this.timer);
    if (!driver) return;
    if (this.beats.leg === 'in') return this.caption(this.progress(), 'Landing…', null);
    if (this.state !== 'done') this.later(WAIT.start, () => this.start());
    else this.caption('', 'Voyage demo done', 'Again');
  }

  /** Where the demo is (probes). */
  get probe(): { state: string; caption: string } {
    return { state: this.state, caption: `${this.count.textContent} ${this.label.textContent}`.trim() };
  }

  /** The button or N: start a voyage, or press Skip now once it is offered. */
  private next(): void {
    if (this.state !== 'run' || this.beats.leg === 'idle') return this.start();
    if (this.beats.has('skip')) this.driver?.skip();
  }

  private start(): void {
    window.clearTimeout(this.timer);
    if (!this.driver?.start()) return this.caption('', 'Voyage demo: walk to the quay and try again', 'Start');
    this.state = 'run';
    if (!this.beats.has('reveal')) this.caption('1/6', `Next: ${BEAT_NAMES.reveal}`, null);
  }

  private told(beat: Beat): void {
    const i = BEATS.indexOf(beat);
    window.clearTimeout(this.timer);
    this.caption(`${i + 1}/${BEATS.length}`, BEAT_NAMES[beat], beat === 'skip' ? 'Skip' : null);
    if (beat === 'skip') this.later(WAIT.skip, () => this.driver?.skip());
    if (beat === 'port') {
      this.state = 'done';
      this.later(6, () => this.caption('', 'Voyage demo done', 'Again'));
    }
  }

  private progress(): string {
    const n = BEATS.filter((b) => this.beats.has(b)).length;
    return n ? `${n}/${BEATS.length}` : '';
  }

  private later(seconds: number, run: () => void): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(run, seconds * 1000);
  }

  private caption(n: string, text: string, button: string | null): void {
    this.count.textContent = n;
    this.label.textContent = text;
    this.button.hidden = button === null;
    if (button) this.button.innerHTML = `${button}<kbd>N</kbd>`;
  }
}
