import { Panel } from '../ui/panel';
import { injectStyle, UI_FONT } from '../ui/style';
import type { HubRow } from './courses';
import { fill, progressText, type HubStrings } from './hub-strings';
import type { PathTag } from './path-order';

/** Past this many courses the board gets a search box (D16: over 10 a pick starts from a list). */
export const SEARCH_PAST = 10;

/** One row of the board: the course card's values (name, progress, gems, trophies), its state and Path flow's reason. */
export interface BoardRow {
  readonly id: number;
  readonly name: string;
  readonly status: string;
  /** 0..1 done, -1 when not tracked. */
  readonly progress: number;
  readonly gems: string;
  readonly trophies: number;
  readonly isNew: boolean;
  readonly state: HubRow['state'];
  readonly reason: string;
  /** Next or Later on a course path, '' off a path. */
  readonly tag: PathTag | '';
}

/** Folds case and accents so "ecole" finds "École". */
const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

/** The board's rows in the hub's order; with a query, only the courses whose name holds every word of it; `tags` from the course paths. */
export function boardRows(courses: readonly HubRow[], s: HubStrings, query = '', tags: ReadonlyMap<number, PathTag> = new Map()): BoardRow[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return courses
    .filter((c) => words.every((w) => fold(c.fullname).includes(w)))
    .map((c) => ({
      id: c.id,
      name: c.fullname,
      status: c.state === 'locked' ? s.hub_locked : progressText(s, c.progress, c.completed),
      progress: c.completed ? 1 : c.progress < 0 ? -1 : c.progress / 100,
      gems: c.gemstotal > 0 ? `${c.gems}/${c.gemstotal}` : String(c.gems),
      trophies: c.trophies.length,
      isNew: c.lastaccess === 0 && c.state !== 'locked',
      state: c.state,
      reason: c.reason,
      tag: tags.get(c.id) ?? '',
    }));
}

const CSS = `
.mooblox-board { height: 100%; overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box;
  padding: 16px max(16px, env(safe-area-inset-right)) 24px max(16px, env(safe-area-inset-left)); font: 700 16px/1.3 ${UI_FONT}; }
.mooblox-board-inner { max-width: 760px; margin: 0 auto; display: grid; gap: 12px; }
.mooblox-board-search { position: sticky; top: -16px; z-index: 1; padding: 8px 0; background: #f4f7fb; }
.mooblox-board-search input { width: 100%; box-sizing: border-box; min-height: 48px; padding: 0 16px; border-radius: 999px;
  border: 3px solid #c9d6e6; font: 700 17px ${UI_FONT}; color: #2b2f3a; background: #fff; }
.mooblox-board-search input:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; border-color: #1e88e5; }
.mooblox-board ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.mooblox-board-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 10px 12px; border-radius: 16px;
  background: #fff; border: 3px solid #e3eaf3; }
.mooblox-board-row.done { border-color: #ffc21a; background: #fffaf0; }
.mooblox-board-row.picked { border-color: #1e88e5; background: #eef6ff; }
.mooblox-board-row.locked { background: #f1f1f3; color: #6e6d72; }
.mooblox-board-main { flex: 1 1 180px; min-width: 0; display: grid; gap: 6px; }
.mooblox-board-name { overflow-wrap: anywhere; font-size: 18px; }
.mooblox-board-new { display: inline-block; margin-left: 8px; padding: 2px 10px; border-radius: 999px; background: #ff6b8a; color: #fff;
  font-size: 13px; vertical-align: 2px; }
.mooblox-board-bar { position: relative; height: 22px; border-radius: 11px; background: #dcccb0; overflow: hidden; }
.mooblox-board-bar i { position: absolute; inset: 0 auto 0 0; border-radius: 11px; background: #5cc76a; }
.mooblox-board-row.done .mooblox-board-bar i { background: #ffc21a; }
.mooblox-board-bar span { position: relative; display: block; text-align: center; font-size: 13px; line-height: 22px; color: #2b2f3a; }
.mooblox-board-reason { font-weight: 600; font-size: 14px; color: #8a3b12; overflow-wrap: anywhere; }
.mooblox-board-stats { display: flex; gap: 12px; align-items: center; white-space: nowrap; }
.mooblox-board-stats b { display: inline-flex; align-items: center; gap: 4px; }
.mooblox-board-stats svg { width: 22px; height: 22px; }
.mooblox-board-go { min-height: 44px; min-width: 96px; padding: 0 18px; border-radius: 999px; border: 0; color: #fff; cursor: pointer;
  white-space: nowrap; font: 800 16px ${UI_FONT}; background: #1e88e5; box-shadow: inset 0 -4px 0 #f6c445; }
.mooblox-board-row.picked .mooblox-board-go { background: #2fa39a; }
.mooblox-board-go:disabled { background: #c9c8cc; color: #4a4950; box-shadow: none; cursor: default; }
.mooblox-board-go:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-board-tag { display: inline-block; margin-left: 8px; padding: 2px 10px; border-radius: 999px; font-size: 13px; vertical-align: 2px; }
.mooblox-board-tag.next { background: #ff8a1e; color: #fff; }
.mooblox-board-tag.later { background: #dfe7f1; color: #4a5568; }
.mooblox-board-continue { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 10px 16px; border-radius: 18px;
  border: 0; cursor: pointer; text-align: left; color: #fff; font: 800 18px/1.25 ${UI_FONT}; background: #ff8a1e; box-shadow: inset 0 -5px 0 #d4600a; }
.mooblox-board-continue small { display: block; font-size: 14px; font-weight: 700; opacity: .9; }
.mooblox-board-continue span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.mooblox-board-continue b { font-size: 26px; }
.mooblox-board-continue:focus-visible { outline: 3px solid #1e88e5; outline-offset: 2px; }
.mooblox-board-continue.locked { cursor: default; color: #4a4950; background: #e4e3e8; box-shadow: inset 0 -5px 0 #c9c8cc; }
.mooblox-board-continue em { display: block; font-style: normal; font-size: 14px; font-weight: 700; color: #8a3b12; }
.mooblox-board-continue b svg { width: 26px; height: 26px; vertical-align: middle; }
.mooblox-board-empty { margin: 24px 0; text-align: center; }
.mooblox-board-empty h3 { margin: 0 0 8px; font: 800 22px ${UI_FONT}; color: #1e88e5; }
`;

const GEM = '<svg viewBox="0 0 24 24"><path d="M2 8l4-6h12l4 6-10 14z" fill="#4fc3ff"/><path d="M2 8h20L12 22z" fill="#2a8fd6"/></svg>';
const CUP = '<svg viewBox="0 0 24 24" fill="#ffc21a"><path d="M6 2h12v6a6 6 0 0 1-12 0zM10 14h4v4h3v3H7v-3h3z"/><path d="M6 4H2v3a4 4 0 0 0 4 4M18 4h4v3a4 4 0 0 1-4 4" fill="none" stroke="#ffc21a" stroke-width="2"/></svg>';

/** The departure board's list: every course as a row with its card values, a search box past 10, one tap picks a course. */
export class DepartureBoard {
  private readonly panel: Panel;

  constructor(
    host: HTMLElement,
    private readonly strings: HubStrings,
  ) {
    injectStyle('mooblox-board-style', CSS);
    this.panel = new Panel(host);
  }

  get isOpen(): boolean {
    return this.panel.isOpen;
  }

  /**
   * Shows the board; `pick` runs for a tapped open row (the board closes once it is the pick). With a path, a Continue row on
   * top for its Next course: `go` (the board closes). Resolves on close.
   */
  open(courses: readonly HubRow[], picked: () => number | null, pick: (id: number) => void, path?: { tags: ReadonlyMap<number, PathTag>; next: readonly number[]; go: (id: number) => void }): Promise<void> {
    const s = this.strings;
    const root = document.createElement('div');
    root.className = 'mooblox-board';
    const inner = document.createElement('div');
    inner.className = 'mooblox-board-inner';
    const list = document.createElement('ul');
    list.setAttribute('aria-label', s.hub_list);
    const render = (query: string): void => {
      const rows = boardRows(courses, s, query, path?.tags);
      list.replaceChildren(...rows.map((r) => this.row(r, r.id === picked(), () => {
        pick(r.id);
        if (r.id === picked()) this.close();
        else render(query);
      })));
      if (!rows.length) {
        const li = document.createElement('li');
        li.className = 'mooblox-board-empty';
        if (courses.length) li.textContent = s.hub_search_none;
        else li.innerHTML = '<h3></h3><p></p>';
        li.querySelector('h3')?.append(s.hub_empty_title);
        li.querySelector('p')?.append(s.hub_empty_text);
        list.appendChild(li);
      }
    };
    if (courses.length > SEARCH_PAST) {
      const box = document.createElement('div');
      box.className = 'mooblox-board-search';
      const input = document.createElement('input');
      input.type = 'search';
      input.placeholder = s.hub_search;
      input.setAttribute('aria-label', s.hub_search);
      input.addEventListener('input', () => render(input.value));
      box.appendChild(input);
      inner.appendChild(box);
    }
    render('');
    for (const id of path?.next ?? []) {
      const c = courses.find((x) => x.id === id);
      if (c) inner.appendChild(continueRow(s, c, () => (this.close(), path!.go(id))));
    }
    inner.appendChild(list);
    root.appendChild(inner);
    return this.panel.open(s.hub_board_title, root);
  }

  close(): void {
    this.panel.close();
  }

  private row(r: BoardRow, picked: boolean, tap: () => void): HTMLElement {
    const s = this.strings;
    const li = document.createElement('li');
    li.className = `mooblox-board-row ${picked ? 'picked' : r.state}`;
    li.dataset['course'] = String(r.id);
    const main = document.createElement('div');
    main.className = 'mooblox-board-main';
    const name = document.createElement('div');
    name.className = 'mooblox-board-name';
    name.textContent = r.name;
    if (r.isNew) {
      const tag = document.createElement('span');
      tag.className = 'mooblox-board-new';
      tag.textContent = s.hub_new;
      name.appendChild(tag);
    }
    if (r.tag) name.appendChild(pathTag(s, r.tag));
    const bar = document.createElement('div');
    bar.className = 'mooblox-board-bar';
    bar.innerHTML = '<i></i><span></span>';
    bar.querySelector('i')!.style.width = `${Math.max(0, r.progress) * 100}%`;
    bar.querySelector('span')!.textContent = r.status;
    main.append(name, bar);
    if (r.state === 'locked' && r.reason) {
      const why = document.createElement('div');
      why.className = 'mooblox-board-reason';
      why.textContent = r.reason;
      main.appendChild(why);
    }
    const stats = document.createElement('div');
    stats.className = 'mooblox-board-stats';
    stats.innerHTML = `<b class="gems" aria-label="${s.hub_gems}">${GEM}<span></span></b><b class="trophies" aria-label="${s.hub_trophies}">${CUP}<span></span></b>`;
    stats.querySelector('.gems span')!.textContent = r.gems;
    stats.querySelector('.trophies span')!.textContent = String(r.trophies);
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'mooblox-board-go';
    go.disabled = r.state === 'locked';
    go.textContent = r.state === 'locked' ? s.hub_locked : picked ? s.hub_picked : s.hub_pick;
    go.addEventListener('click', tap);
    li.append(main, stats, go);
    return li;
  }
}

/** The Next or Later pill of a path course. */
export function pathTag(s: HubStrings, tag: PathTag): HTMLElement {
  injectStyle('mooblox-board-style', CSS);
  const el = document.createElement('span');
  el.className = `mooblox-board-tag ${tag}`;
  el.textContent = tag === 'next' ? s.hub_next : s.hub_later;
  return el;
}

/** The Continue row: one tap to the path's Next course. */
export function continueRow(s: HubStrings, c: HubRow, go: () => void): HTMLElement {
  injectStyle('mooblox-board-style', CSS);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'mooblox-board-continue';
  b.dataset['course'] = String(c.id);
  b.innerHTML = '<span><small></small></span><b aria-hidden="true">➜</b>';
  b.querySelector('small')!.textContent = s.hub_continue;
  b.querySelector('span')!.append(c.fullname);
  b.addEventListener('click', go);
  return b;
}

const PADLOCK = '<svg viewBox="0 0 32 32"><path d="M22 14V9.5a6 6 0 0 0-12 0V14" fill="none" stroke="currentColor" stroke-width="3.4"/><rect x="6" y="14" width="20" height="15" rx="3.5" fill="currentColor"/></svg>';

/** A path's Next course row in a course (plan LP): one tap sails on; grey with Path flow's reason while Moodle keeps the student out. */
export function nextCourseRow(s: HubStrings, stop: { readonly course: number; readonly name: string; readonly enter: boolean; readonly reason: string }, go: () => void): HTMLElement {
  injectStyle('mooblox-board-style', CSS);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `mooblox-board-continue${stop.enter ? '' : ' locked'}`;
  b.dataset['course'] = String(stop.course);
  b.dataset['next'] = '1';
  b.innerHTML = `<span><small></small></span><b aria-hidden="true">${stop.enter ? '➜' : PADLOCK}</b>`;
  b.querySelector('small')!.textContent = s.hub_nextcourse;
  const span = b.querySelector('span')!;
  span.append(stop.name);
  if (stop.enter) b.addEventListener('click', go);
  else {
    b.disabled = true;
    span.appendChild(Object.assign(document.createElement('em'), { textContent: stop.reason }));
  }
  return b;
}

/** The count line on the board's title sign. */
export const boardCount = (s: HubStrings, n: number): string => fill(n === 1 ? s.hub_board_count_one : s.hub_board_count, { count: n });
