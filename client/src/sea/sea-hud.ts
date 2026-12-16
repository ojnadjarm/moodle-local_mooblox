import { injectStyle, UI_FONT } from '../ui/style';

const CSS = `
.mooblox-sea-hud { position: absolute; inset: 0; pointer-events: none; z-index: 8; font: 800 15px ${UI_FONT}; color: #2b2f3a; }
.mooblox-sea-hud .counts { position: absolute; left: max(10px, env(safe-area-inset-left)); top: max(10px, env(safe-area-inset-top)); display: flex; flex-wrap: wrap; gap: 6px; max-width: 46%; }
.mooblox-sea-hud .count { background: rgba(255, 252, 244, .94); border: 3px solid #fff; border-radius: 999px; padding: 3px 10px 3px 6px; box-shadow: 0 3px 10px rgba(0,40,80,.25); display: flex; gap: 5px; align-items: center; }
.mooblox-sea-hud .count i { font-style: normal; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: 13px; }
.mooblox-sea-hud .tools { position: absolute; right: max(10px, env(safe-area-inset-right)); top: max(10px, env(safe-area-inset-top)); display: flex; gap: 6px; pointer-events: auto; }
.mooblox-sea-hud .tools button { font: 900 14px ${UI_FONT}; min-height: 40px; padding: 0 12px; border-radius: 14px; border: 3px solid #fff; background: #1e88e5; color: #fff; cursor: pointer; box-shadow: 0 3px 0 rgba(0,0,0,.2); }
.mooblox-sea-hud .tools kbd { font: inherit; opacity: .75; margin-left: 4px; }
@media (pointer: coarse) { .mooblox-sea-hud .tools kbd { display: none; } }
.mooblox-sea-hud .compass { position: absolute; left: 50%; top: max(12px, env(safe-area-inset-top)); transform: translateX(-50%); width: min(300px, 40vw); height: 30px;
  border-radius: 999px; background: rgba(255, 252, 244, .9); border: 3px solid #fff; overflow: hidden; box-shadow: 0 3px 10px rgba(0,40,80,.25); }
.mooblox-sea-hud .compass span { position: absolute; top: 4px; transform: translateX(-50%); font-size: 13px; color: #6b7280; }
.mooblox-sea-hud .compass .next { color: #fff; background: #ff9a2e; border-radius: 999px; padding: 0 7px; top: 3px; }
.mooblox-sea-hud .compass:after { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 3px; background: #e23d2b; transform: translateX(-50%); }
@media (max-width: 520px) { .mooblox-sea-hud .compass { top: calc(max(10px, env(safe-area-inset-top)) + 48px); left: auto; right: max(10px, env(safe-area-inset-right)); transform: none; width: 48vw; } }
.mooblox-sea-hud .toast { position: absolute; left: 50%; top: 96px; transform: translate(-50%, -8px); max-width: calc(100% - 24px); box-sizing: border-box; padding: 8px 18px;
  border-radius: 999px; border: 4px solid #fff; background: rgba(255,252,244,.97); box-shadow: 0 4px 14px rgba(0,40,80,.3); opacity: 0; transition: opacity .25s, transform .25s; text-align: center; }
.mooblox-sea-hud .toast.on { opacity: 1; transform: translate(-50%, 0); }
.mooblox-sea-hud .journal { position: absolute; left: max(10px, env(safe-area-inset-left)); top: 64px; width: min(300px, calc(100% - 20px)); max-height: calc(100% - 150px); overflow: auto;
  box-sizing: border-box; padding: 10px 14px; border-radius: 20px; border: 4px solid #fff; background: rgba(255,252,244,.97); box-shadow: 0 6px 20px rgba(0,40,80,.3); pointer-events: auto; }
.mooblox-sea-hud .journal[hidden] { display: none; }
.mooblox-sea-hud .journal h2 { margin: 0 0 6px; font-size: 19px; }
.mooblox-sea-hud .journal li { margin: 3px 0; font-weight: 700; }
.mooblox-sea-hud .journal ul { margin: 0; padding-left: 18px; }
.mooblox-sea-hud .flash { position: absolute; inset: 0; background: #fff; opacity: 0; }
`;

const ICONS = { star: ['#f6c445', '★'], gem: ['#a774f0', '◆'], chest: ['#b07a48', '▣'], fish: ['#ff7a2e', '➤'], spot: ['#1e88e5', '◉'] } as const;
export type CountId = keyof typeof ICONS;
/** Compass points as yaw bearings (yaw 0 = +z; north is -z, up on the map). */
const POINTS = [['N', Math.PI], ['E', Math.PI / 2], ['S', 0], ['W', -Math.PI / 2]] as const;

/** The sea HUD: counters, Map / Boat / Journal buttons, a compass with the next step, toasts and the journal. */
export class SeaHud {
  readonly element: HTMLElement;
  private readonly counts = new Map<CountId, HTMLElement>();
  private readonly compass: HTMLElement;
  private readonly marks: HTMLElement[] = [];
  private readonly next: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly journalEl: HTMLElement;
  private readonly flashEl: HTMLElement;
  private toastTimer = 0;
  private readonly log = new Map<string, number>();

  constructor(host: HTMLElement, buttons: readonly { label: string; key: string; run: () => void }[]) {
    injectStyle('mooblox-sea-hud-style', CSS);
    const el = document.createElement('div');
    el.className = 'mooblox-sea-hud';
    this.element = el;
    const counts = div('counts');
    for (const id of Object.keys(ICONS) as CountId[]) {
      const c = div('count');
      const [bg, glyph] = ICONS[id];
      const i = document.createElement('i');
      i.style.background = bg;
      i.textContent = glyph;
      const n = document.createElement('span');
      n.textContent = '0';
      c.append(i, n);
      c.title = id;
      counts.append(c);
      this.counts.set(id, n);
    }
    const tools = div('tools');
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.innerHTML = `${b.label}<kbd>${b.key}</kbd>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        b.run();
      });
      tools.append(btn);
    }
    this.compass = div('compass');
    for (const [label] of POINTS) {
      const s = document.createElement('span');
      s.textContent = label;
      this.compass.append(s);
      this.marks.push(s);
    }
    this.next = document.createElement('span');
    this.next.className = 'next';
    this.next.textContent = 'next';
    this.compass.append(this.next);
    this.toastEl = div('toast');
    this.toastEl.setAttribute('role', 'status');
    this.journalEl = div('journal');
    this.journalEl.hidden = true;
    this.flashEl = div('flash');
    el.append(this.flashEl, counts, tools, this.compass, this.toastEl, this.journalEl);
    host.append(el);
    this.renderJournal();
  }

  count(id: CountId, n: number): void {
    this.counts.get(id)!.textContent = String(n);
  }

  /** Heading of the bow (yaw) and the bearing to the next step (null = none). */
  heading(yaw: number, next: number | null): void {
    const place = (el: HTMLElement, bearing: number): void => {
      const d = Math.atan2(Math.sin(bearing - yaw), Math.cos(bearing - yaw));
      // Seen from behind the bow, a larger yaw lies to the left.
      el.style.left = `${50 - (d / Math.PI) * 90}%`;
      el.style.visibility = Math.abs(d) < Math.PI * 0.55 ? 'visible' : 'hidden';
    };
    POINTS.forEach(([, b], i) => place(this.marks[i]!, b));
    this.next.hidden = next === null;
    if (next !== null) place(this.next, next);
  }

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('on'), 2800);
  }

  flash(a: number): void {
    this.flashEl.style.opacity = String(a);
  }

  /** Logs a sighting, catch or find in the journal. */
  note(entry: string): void {
    this.log.set(entry, (this.log.get(entry) ?? 0) + 1);
    this.renderJournal();
  }

  get journalSize(): number {
    return this.log.size;
  }

  toggleJournal(open = this.journalEl.hidden): void {
    this.journalEl.hidden = !open;
  }

  private renderJournal(): void {
    this.journalEl.replaceChildren();
    const h = document.createElement('h2');
    h.textContent = 'Sea journal';
    const ul = document.createElement('ul');
    if (!this.log.size) {
      const li = document.createElement('li');
      li.textContent = 'Nothing yet: sail out and look around!';
      ul.append(li);
    }
    for (const [k, n] of this.log) {
      const li = document.createElement('li');
      li.textContent = n > 1 ? `${k} ×${n}` : k;
      ul.append(li);
    }
    this.journalEl.append(h, ul);
  }
}

function div(cls: string): HTMLElement {
  const d = document.createElement('div');
  d.className = cls;
  return d;
}
