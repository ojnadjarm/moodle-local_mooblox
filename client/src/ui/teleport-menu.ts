import { act, type AwayRow, type Row } from '../travel/teleport-model';
import { NEXT_GEM, nextPill } from './next-pill';
import { Panel } from './panel';
import { htmlToText, injectStyle, UI_FONT } from './style';

export interface TeleportStrings {
  readonly teleport_title: string;
  readonly teleport_hello: string;
  readonly teleport_mark: string;
  readonly teleport_next: string;
  readonly teleport_course: string;
  readonly teleport_here: string;
  readonly teleport_hop: string;
  readonly teleport_locked: string;
  /** `{done}` and `{total}` replaced. */
  readonly teleport_progress: string;
  /** `{island}` replaced. */
  readonly teleport_casting: string;
  readonly teleport_cancelled: string;
  readonly teleport_show: string;
  /** `{island}` replaced. */
  readonly teleport_nexton: string;
  readonly teleport_nexthere: string;
  /** `{activity}` replaced. */
  readonly teleport_marked: string;
  readonly teleport_arrived: string;
  readonly teleport_courses: string;
  readonly teleport_islands: string;
  readonly teleport_loading: string;
}

export const DEFAULT_TELEPORT_STRINGS: TeleportStrings = {
  teleport_title: 'Rainbow keeper',
  teleport_hello: 'Where to? I can hop you to any island, boat and all!',
  teleport_mark: 'Your mark',
  teleport_next: 'Next activity',
  teleport_course: 'This course',
  teleport_here: 'You are here',
  teleport_hop: 'Hop',
  teleport_locked: 'Locked',
  teleport_progress: '{done} / {total} done',
  teleport_casting: 'Hold on tight! Off to {island}…',
  teleport_cancelled: 'Hop cancelled.',
  teleport_show: 'Show me',
  teleport_nexton: 'On {island}: I can hop you there',
  teleport_nexthere: 'On this island',
  teleport_marked: 'Follow the orange light to {activity}!',
  teleport_arrived: 'You made it!',
  teleport_courses: 'Other courses',
  teleport_islands: 'Islands',
  teleport_loading: 'Looking at the map…',
};

/** The rows beyond this sea: Hub and the other courses, and a course's islands behind its ▸ (loaded on open). */
export interface AwayMenu {
  readonly rows: readonly AwayRow[];
  islands(course: number): Promise<readonly AwayRow[]>;
}

/** What a tap in the menu picked: a hop in this sea (or marking Next on this island), or a hop beyond it. */
export type MenuPick = { readonly row: Row; readonly act: 'hop' | 'show' } | { readonly away: AwayRow };

const CSS = `
.mooblox-keeper { height: 100%; overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box;
  padding: 16px max(16px, env(safe-area-inset-right)) 24px max(16px, env(safe-area-inset-left)); font: 700 16px/1.3 ${UI_FONT}; }
.mooblox-keeper-inner { max-width: 720px; margin: 0 auto; display: grid; gap: 14px; }
.mooblox-keeper-say { position: sticky; top: -16px; z-index: 1; margin: 0 0 4px; padding: 12px 16px; border-radius: 18px; background: #fff8dc;
  border: 3px solid #f6c445; color: #5a4300; }
.mooblox-keeper-say.locked { background: #f1f1f3; border-color: #6e6d72; color: #3d3c41; }
.mooblox-keeper-rainbow { height: 8px; border-radius: 999px;
  background: linear-gradient(90deg, #e5484d, #ff9a3c, #f6c445, #5db761, #2f7fe0, #2e3f7f, #8e5ad8); }
.mooblox-keeper h3 { margin: 6px 0 0; font: 800 20px ${UI_FONT}; color: #1e88e5; }
.mooblox-keeper ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.mooblox-keeper-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 12px; border-radius: 16px;
  background: #fff; border: 3px solid #e3eaf3; }
.mooblox-keeper-row.here { border-color: #1e88e5; background: #eef6ff; }
.mooblox-keeper-row.locked { background: #f1f1f3; color: #6e6d72; }
.mooblox-keeper-row.done { border-color: #2fbf4a; }
.mooblox-keeper-chip { flex: none; min-width: 44px; height: 44px; padding: 0 10px; box-sizing: border-box; border-radius: 12px;
  display: grid; place-items: center; color: #fff; font: 800 15px ${UI_FONT}; }
.mooblox-keeper-row.locked .mooblox-keeper-chip { background: #6e6d72 !important; }
.mooblox-keeper-main { flex: 1 1 120px; min-width: 0; }
.mooblox-keeper-name { overflow-wrap: anywhere; }
.mooblox-keeper-meta { font-weight: 600; font-size: 14px; color: #5b6475; margin-top: 2px; overflow-wrap: anywhere; }
.mooblox-keeper-row.locked .mooblox-keeper-meta { color: #8a3b12; }
.mooblox-keeper-end { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.mooblox-keeper-here { padding: 6px 12px; border-radius: 999px; background: #1e88e5; color: #fff; font-size: 14px; white-space: nowrap; }
.mooblox-keeper-go { min-height: 44px; padding: 0 18px; border-radius: 999px; border: 0; color: #fff; cursor: pointer; white-space: nowrap;
  font: 800 16px ${UI_FONT}; background: #1e88e5; box-shadow: inset 0 -4px 0 #f6c445; }
.mooblox-keeper-go.locked { background: #c9c8cc; color: #4a4950; box-shadow: none; }
.mooblox-keeper-go:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-keeper-go svg { width: 16px; height: 16px; vertical-align: -2px; margin-right: 4px; }
.mooblox-keeper-row.next { border-color: #ff8a00; background: #fff4e5; }
.mooblox-keeper-row.next .mooblox-keeper-chip svg { width: 26px; height: 26px; }
.mooblox-keeper-row.next .mooblox-next-pill { margin-bottom: 3px; }
.mooblox-keeper-more { min-width: 44px; min-height: 44px; border-radius: 999px; border: 3px solid #e3eaf3; background: #fff; color: #1e88e5;
  cursor: pointer; font: 800 18px ${UI_FONT}; }
.mooblox-keeper-more[aria-expanded="true"] { transform: rotate(90deg); }
.mooblox-keeper-more:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-keeper-sub { flex-basis: 100%; display: grid; gap: 8px; padding-left: 20px; }
.mooblox-keeper-sub .mooblox-keeper-row { border-style: dashed; }
`;

const LOCK = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>';
const CHIP = { mark: '#e23d2b', next: '#ff8a00', island: '#2fa39a' } as const;
const AWAY_CHIP = { hub: '#2fa39a', course: '#1e88e5', island: '#8e5ad8' } as const;

/** The keeper's menu in the course panel: a hop row per island; a locked row makes the keeper say Moodle's reason instead. */
export class TeleportMenu {
  private readonly panel: Panel;

  constructor(
    host: HTMLElement,
    private readonly strings: TeleportStrings,
  ) {
    injectStyle('mooblox-keeper-style', CSS);
    this.panel = new Panel(host);
  }

  get isOpen(): boolean {
    return this.panel.isOpen;
  }

  /** Shows `rows` (and `away`, the hub and other courses); resolves with what was picked, or null when closed without one. */
  open(rows: readonly Row[], away: AwayMenu | null = null): Promise<MenuPick | null> {
    const s = this.strings;
    let picked: MenuPick | null = null;
    const root = document.createElement('div');
    root.className = 'mooblox-keeper';
    const inner = document.createElement('div');
    inner.className = 'mooblox-keeper-inner';
    const say = document.createElement('p');
    say.className = 'mooblox-keeper-say';
    say.setAttribute('aria-live', 'polite');
    say.textContent = s.teleport_hello;
    const bow = document.createElement('div');
    bow.className = 'mooblox-keeper-rainbow';
    inner.append(say, bow);
    const list = (title: string | null, items: readonly Row[]): void => {
      if (!items.length) return;
      if (title) {
        const h = document.createElement('h3');
        h.textContent = title;
        inner.appendChild(h);
      }
      const ul = document.createElement('ul');
      for (const r of items) ul.appendChild(this.row(r, () => {
        const does = act(r);
        if (does) {
          picked = { row: r, act: does };
          this.panel.close();
        } else if (r.locked !== null) {
          say.className = 'mooblox-keeper-say locked';
          say.textContent = htmlToText(r.locked);
        }
      }));
      inner.appendChild(ul);
    };
    list(null, rows.filter((r) => r.kind !== 'island'));
    list(s.teleport_course, rows.filter((r) => r.kind === 'island'));
    if (away) {
      const pick = (r: AwayRow): void => {
        if (r.locked === null) {
          picked = { away: r };
          this.panel.close();
        } else {
          say.className = 'mooblox-keeper-say locked';
          say.textContent = htmlToText(r.locked);
        }
      };
      const hub = away.rows.filter((r) => r.kind === 'hub');
      const courses = away.rows.filter((r) => r.kind === 'course');
      if (hub.length) {
        const ul = document.createElement('ul');
        ul.appendChild(this.awayRow(hub[0]!, pick, null));
        inner.appendChild(ul);
      }
      if (courses.length) {
        const h = document.createElement('h3');
        h.textContent = s.teleport_courses;
        const ul = document.createElement('ul');
        for (const r of courses) ul.appendChild(this.awayRow(r, pick, () => away.islands(r.course)));
        inner.append(h, ul);
      }
    }
    root.appendChild(inner);
    return this.panel.open(s.teleport_title, root).then(() => picked);
  }

  close(): void {
    this.panel.close();
  }

  /** A row beyond this sea; a course row's ▸ opens its islands under it. */
  private awayRow(r: AwayRow, tap: (r: AwayRow) => void, islands: (() => Promise<readonly AwayRow[]>) | null): HTMLElement {
    const s = this.strings;
    const li = document.createElement('li');
    li.className = `mooblox-keeper-row ${r.locked !== null ? 'locked' : (r.kind === 'course' && r.percent >= 100) || (r.kind === 'island' && r.total > 0 && r.done >= r.total) ? 'done' : ''}`.trim();
    li.dataset['away'] = r.kind;
    li.dataset['course'] = String(r.course);
    li.dataset['section'] = String(r.section);
    const chip = document.createElement('span');
    chip.className = 'mooblox-keeper-chip';
    chip.style.background = AWAY_CHIP[r.kind];
    chip.textContent = r.kind === 'hub' ? 'H' : r.kind === 'course' ? '★' : '•';
    const main = document.createElement('div');
    main.className = 'mooblox-keeper-main';
    const name = document.createElement('div');
    name.className = 'mooblox-keeper-name';
    name.textContent = r.name;
    const meta = document.createElement('div');
    meta.className = 'mooblox-keeper-meta';
    meta.textContent = r.locked !== null ? htmlToText(r.locked) : r.kind === 'course' && r.percent >= 0 ? `${r.percent}%` : r.total > 0 ? s.teleport_progress.replace('{done}', String(r.done)).replace('{total}', String(r.total)) : '';
    main.append(name, ...(meta.textContent ? [meta] : []));
    const end = document.createElement('div');
    end.className = 'mooblox-keeper-end';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `mooblox-keeper-go${r.locked !== null ? ' locked' : ''}`;
    b.innerHTML = r.locked !== null ? LOCK : '';
    b.append(r.locked !== null ? s.teleport_locked : s.teleport_hop);
    b.addEventListener('click', () => tap(r));
    end.appendChild(b);
    li.append(chip, main, end);
    if (islands && r.locked === null) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'mooblox-keeper-more';
      more.textContent = '▸';
      more.setAttribute('aria-expanded', 'false');
      more.setAttribute('aria-label', `${s.teleport_islands}: ${r.name}`);
      const sub = document.createElement('ul');
      sub.className = 'mooblox-keeper-sub';
      sub.hidden = true;
      let loaded = false;
      more.addEventListener('click', () => {
        const open = sub.hidden;
        sub.hidden = !open;
        more.setAttribute('aria-expanded', String(open));
        if (!open || loaded) return;
        loaded = true;
        sub.replaceChildren(Object.assign(document.createElement('li'), { className: 'mooblox-keeper-meta', textContent: s.teleport_loading }));
        islands().then(
          (rows) => sub.replaceChildren(...rows.map((x) => this.awayRow(x, tap, null))),
          () => {
            loaded = false;
            sub.replaceChildren();
          },
        );
      });
      end.prepend(more);
      li.appendChild(sub);
    }
    return li;
  }

  private row(r: Row, tap: () => void): HTMLElement {
    const s = this.strings;
    const li = document.createElement('li');
    const done = r.total > 0 && r.done >= r.total;
    li.className = `mooblox-keeper-row ${r.kind === 'next' ? 'next' : r.here ? 'here' : r.locked !== null ? 'locked' : done ? 'done' : ''}`.trim();
    li.dataset['island'] = String(r.island);
    li.dataset['kind'] = r.kind;
    const chip = document.createElement('span');
    chip.className = 'mooblox-keeper-chip';
    chip.style.background = CHIP[r.kind];
    if (r.kind === 'next') chip.innerHTML = NEXT_GEM;
    else chip.textContent = r.kind === 'mark' ? s.teleport_mark : String(r.island + 1);
    const main = document.createElement('div');
    main.className = 'mooblox-keeper-main';
    const name = document.createElement('div');
    name.className = 'mooblox-keeper-name';
    name.textContent = r.activity?.name ?? r.name;
    const meta = document.createElement('div');
    meta.className = 'mooblox-keeper-meta';
    meta.textContent = r.locked !== null ? htmlToText(r.locked) : r.kind === 'next' ? (r.here ? s.teleport_nexthere : s.teleport_nexton.replace('{island}', r.name)) : r.total > 0 ? s.teleport_progress.replace('{done}', String(r.done)).replace('{total}', String(r.total)) : '';
    main.append(...(r.kind === 'next' ? [nextPill(s.teleport_next)] : []), name, ...(meta.textContent ? [meta] : []));
    const end = document.createElement('div');
    end.className = 'mooblox-keeper-end';
    if (r.here && r.kind !== 'next') {
      const here = document.createElement('span');
      here.className = 'mooblox-keeper-here';
      here.textContent = s.teleport_here;
      end.appendChild(here);
    } else {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `mooblox-keeper-go${r.locked !== null ? ' locked' : ''}`;
      b.innerHTML = r.locked !== null ? LOCK : '';
      b.append(r.locked !== null ? s.teleport_locked : act(r) === 'show' ? s.teleport_show : s.teleport_hop);
      b.addEventListener('click', tap);
      end.appendChild(b);
    }
    li.append(chip, main, end);
    return li;
  }
}
