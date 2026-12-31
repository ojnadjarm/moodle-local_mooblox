import { injectStyle } from './style';

const CSS = `
.mooblox-sky-fade { position: fixed; z-index: 30; inset: 0; background: linear-gradient(#8fc4e6, #cfe3ea 60%, #f3dfc0); pointer-events: none; }
`;

/** The sky over the whole screen while a keeper's hop changes the place under it (0 = clear, 1 = all sky). */
export class SkyFade {
  readonly element: HTMLElement;

  constructor(host: HTMLElement, start = 0) {
    injectStyle('mooblox-sky-fade-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-sky-fade';
    this.element.setAttribute('aria-hidden', 'true');
    host.appendChild(this.element);
    this.set(start);
  }

  set(v: number): void {
    this.element.style.opacity = String(v);
    this.element.hidden = v <= 0.001;
  }
}
