import type { PointTarget } from '../interaction/pointing';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-step { position: absolute; z-index: 10; left: 50%; bottom: max(24px, env(safe-area-inset-bottom)); transform: translateX(-50%); box-sizing: border-box; max-width: min(440px, calc(100% - 32px)); width: max-content;
  min-height: 68px; padding: 10px 26px 14px 18px; border: 0; border-radius: 24px; background: #ffb224; color: #1c2b45; display: flex; align-items: center; gap: 14px; text-align: left; cursor: pointer;
  box-shadow: inset 0 -5px 0 #e08c00, 0 8px 22px rgba(28,43,69,.3); touch-action: manipulation; }
.mooblox-step[hidden], #mooblox-root:has(.mooblox-prompt:not([hidden])) .mooblox-step { display: none; }
.mooblox-step svg { flex: none; width: 38px; height: 38px; }
.mooblox-step small { display: block; font: 700 15px/1.2 ${UI_FONT}; }
.mooblox-step b { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font: 900 20px/1.15 ${UI_FONT}; }
.mooblox-step kbd { flex: none; margin-left: 6px; min-width: 30px; height: 30px; border-radius: 8px; background: rgba(28,43,69,.14); color: #1c2b45; box-shadow: none; display: grid; place-items: center; font: 800 16px ${UI_FONT}; }
@media (pointer: coarse) { .mooblox-step kbd { display: none; } }
.mooblox-step:hover { filter: brightness(1.05); }
.mooblox-step:active { transform: translateX(-50%) translateY(2px); }
.mooblox-step:focus-visible { outline: 4px solid #fff; outline-offset: 2px; }
`;
const PICTURE = {
  sail: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 2.500v11H4zM13 5.500l6 8h-6zM2.500 15.500h19L18.500 21h-13z"/></svg>',
  walk: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 4.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z"/></svg>',
} as const;

/** The one big button at the bottom: the next step, said once. It gives way to the prompt of a thing the student walked up to. */
export class StepButton {
  readonly element = document.createElement('button');
  private target: PointTarget | null = null;

  constructor(host: HTMLElement, private readonly use: (t: PointTarget) => void) {
    injectStyle('mooblox-step-style', CSS);
    this.element.type = 'button';
    this.element.className = 'mooblox-step';
    this.element.hidden = true;
    this.element.addEventListener('click', () => this.run());
    host.append(this.element);
  }

  get shown(): boolean {
    return this.target !== null;
  }

  run(): void {
    if (this.target) this.use(this.target);
  }

  show(t: PointTarget | null): void {
    if (t?.key !== this.target?.key || t?.step?.name !== this.target?.step?.name) {
      const s = t?.step;
      this.element.hidden = !s;
      if (s) {
        this.element.innerHTML = `${PICTURE[s.by]}<span><small></small><b></b></span><kbd>E</kbd>`;
        this.element.querySelector('small')!.textContent = s.verb;
        this.element.querySelector('b')!.textContent = s.name;
      }
    }
    this.target = t?.step ? t : null;
  }
}
