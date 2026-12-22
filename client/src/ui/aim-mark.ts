import { injectStyle } from './style';

const CSS = `
.mooblox-aim { position: absolute; z-index: 5; width: 8px; height: 8px; margin: -4px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgba(28,43,69,.5); pointer-events: none; transition: transform .1s, background .1s; }
.mooblox-aim[hidden] { display: none; }
.mooblox-aim.on { background: #ffb224; transform: scale(2); }
`;

/** Where the mark stands in the view (shares of its width and height): over the player's head. */
export const AIM_AT = { x: 0.5, y: 0.39 } as const;

/** The small mark that aims while the pointer is held; it swells over something to click. */
export class AimMark {
  private readonly element = document.createElement('div');

  constructor(host: HTMLElement) {
    injectStyle('mooblox-aim-style', CSS);
    this.element.className = 'mooblox-aim';
    this.element.style.left = `${AIM_AT.x * 100}%`;
    this.element.style.top = `${AIM_AT.y * 100}%`;
    this.element.hidden = true;
    host.append(this.element);
  }

  show(shown: boolean, on: boolean): void {
    if (this.element.hidden === shown) this.element.hidden = !shown;
    if (this.element.classList.contains('on') !== on) this.element.classList.toggle('on', on);
  }
}
