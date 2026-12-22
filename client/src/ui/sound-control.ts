import type { SoundSettings } from '../audio/settings';
import { injectStyle } from './style';

export interface SoundControlStrings {
  readonly sound: string;
  readonly sound_on: string;
  readonly sound_off: string;
  readonly sound_volume: string;
}

export const DEFAULT_SOUND_STRINGS: SoundControlStrings = { sound: 'Sound', sound_on: 'Sound on', sound_off: 'Sound off', sound_volume: 'Volume' };

const CSS = `
.mooblox-sound { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 12px; }
.mooblox-sound-toggle { width: 52px; height: 48px; padding: 0; border: 0; border-radius: 16px; background: #eef3f9; color: #1c2b45; cursor: pointer; display: grid; place-items: center; }
.mooblox-sound-toggle[aria-pressed="false"] { color: #8593a8; }
.mooblox-sound-toggle svg { width: 26px; height: 26px; }
.mooblox-sound input { width: 100%; min-height: 40px; margin: 0; accent-color: #1c2b45; }
`;

const ON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const OFF = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

/** The sound in the settings: on or off, and how loud; M toggles it where M is no map. */
export class SoundControl {
  readonly element: HTMLElement;
  private readonly toggle: HTMLButtonElement;
  private readonly slider: HTMLInputElement;

  constructor(
    host: HTMLElement,
    private settings: SoundSettings,
    private readonly strings: SoundControlStrings,
    private readonly changed: (s: SoundSettings) => void,
    muteKey = true,
  ) {
    injectStyle('mooblox-sound-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-sound';
    this.element.innerHTML = '<button type="button" class="mooblox-sound-toggle"></button><input type="range" min="0" max="100" step="5">';
    this.toggle = this.element.querySelector('button')!;
    this.slider = this.element.querySelector('input')!;
    this.slider.setAttribute('aria-label', strings.sound_volume);
    this.toggle.addEventListener('click', () => this.set({ ...this.settings, on: !this.settings.on }));
    this.slider.addEventListener('input', () => this.set({ on: true, volume: Number(this.slider.value) / 100 }));
    window.addEventListener('keydown', (e) => {
      if (muteKey && e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        this.set({ ...this.settings, on: !this.settings.on });
      }
    });
    host.appendChild(this.element);
    this.render();
  }

  private set(next: SoundSettings): void {
    this.settings = next;
    this.render();
    this.changed(next);
  }

  private render(): void {
    const { on, volume } = this.settings;
    this.toggle.innerHTML = on ? ON : OFF;
    this.toggle.setAttribute('aria-label', `${this.strings.sound}: ${on ? this.strings.sound_on : this.strings.sound_off}`);
    this.toggle.setAttribute('aria-pressed', String(on));
    this.slider.value = String(Math.round(volume * 100));
  }
}
