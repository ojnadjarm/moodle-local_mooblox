import type { Destination } from '../domain/destination';
import type { WorldData } from '../domain/types';
import type { HubRow } from '../hub/courses';
import { boardRows, SEARCH_PAST, type BoardRow } from '../hub/departure-board';
import type { HubStrings } from '../hub/hub-strings';
import { courseTarget, type MarkTarget } from '../marks/mark-target';
import { MARK_FLAG } from '../marks/mark-chip';
import { htmlToText, injectStyle, UI_FONT } from '../ui/style';
import { Palette, PurposeColor } from '../world/palette';
import { globalIslands, isMark, markIn, type GlobalIsland, type GlobalRow } from './global-book-model';

const CSS = `
.mooblox-gbook { height: 100%; overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box;
  padding: 16px max(16px, env(safe-area-inset-right)) 24px max(16px, env(safe-area-inset-left)); font: 700 16px/1.3 ${UI_FONT}; }
.mooblox-gbook-inner { max-width: 880px; margin: 0 auto; display: grid; gap: 10px; }
.mooblox-gbook-search input { width: 100%; box-sizing: border-box; min-height: 48px; padding: 0 16px; border-radius: 999px;
  border: 3px solid #c9d6e6; font: 700 17px ${UI_FONT}; color: #2b2f3a; background: #fff; }
.mooblox-gbook-search input:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; border-color: #1e88e5; }
.mooblox-gbook ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.mooblox-gbook-course { border-radius: 18px; background: #fff; border: 3px solid #e3eaf3; }
.mooblox-gbook-course.locked { background: #f1f1f3; color: #6e6d72; }
.mooblox-gbook-course.holds { border-color: #2fa39a; }
.mooblox-gbook-head, .mooblox-gbook-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 12px; }
.mooblox-gbook-main { flex: 1 1 180px; min-width: 0; }
.mooblox-gbook-name { overflow-wrap: anywhere; }
.mooblox-gbook-course > .mooblox-gbook-head .mooblox-gbook-name { font-size: 18px; }
.mooblox-gbook-meta { font-weight: 600; font-size: 14px; color: #5b6475; margin-top: 2px; overflow-wrap: anywhere; }
.mooblox-gbook-course.locked .mooblox-gbook-meta, .mooblox-gbook-lock { color: #8a3b12; }
.mooblox-gbook-end { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.mooblox-gbook button { min-height: 44px; padding: 0 16px; border-radius: 999px; border: 0; font: 800 16px ${UI_FONT}; cursor: pointer; white-space: nowrap; }
.mooblox-gbook button:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-gbook-mark { display: inline-flex; align-items: center; gap: 6px; background: #2fa39a; color: #fff; }
.mooblox-gbook-mark svg { width: 18px; height: 18px; }
.mooblox-gbook-mark.on { background: #e6f6f4; color: #1d6e67; box-shadow: inset 0 0 0 3px #2fa39a; }
.mooblox-gbook-mark.locked { background: #c9c8cc; color: #4a4950; }
.mooblox-gbook-open { background: #e3eaf3; color: #1e4f8a; }
.mooblox-gbook-islands { padding: 0 12px 12px; display: grid; gap: 10px; }
.mooblox-gbook-island { border-radius: 14px; background: #f4f7fb; }
.mooblox-gbook-island h4 { margin: 0; font: 800 17px ${UI_FONT}; color: #1e88e5; }
.mooblox-gbook-island ul { padding: 0 8px 8px; }
.mooblox-gbook-row { border-radius: 12px; background: #fff; }
.mooblox-gbook-row.locked { background: #f1f1f3; color: #6e6d72; }
.mooblox-gbook-row.done .mooblox-gbook-name:after { content: ' ✓'; color: #2fbf4a; }
.mooblox-gbook-icon { flex: none; width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; }
.mooblox-gbook-icon img { width: 22px; height: 22px; filter: brightness(0) invert(1); }
.mooblox-gbook-refused { flex-basis: 100%; margin: 0; padding: 6px 12px; border-radius: 12px; background: #fff1e6; color: #8a3b12; font-size: 14px; }
.mooblox-gbook-empty { margin: 24px 0; text-align: center; }
@media (max-width: 480px) { .mooblox-gbook button { padding: 0 12px; font-size: 15px; } .mooblox-gbook-end { flex-basis: 100%; justify-content: flex-end; } }
`;

/** The hub book's words; the course card's come from the hub strings. */
export interface GlobalBookStrings {
  readonly mark: string;
  readonly marked: string;
  readonly islands: string;
  readonly hide: string;
  readonly loading: string;
  readonly failed: string;
  readonly cannot: string;
  readonly search: string;
  readonly none: string;
  readonly done: string;
}

export const DEFAULT_GLOBAL_BOOK_STRINGS: GlobalBookStrings = {
  mark: 'Mark',
  marked: 'Marked',
  islands: 'Islands',
  hide: 'Hide',
  loading: 'Loading the islands…',
  failed: 'Could not load this course. Try again.',
  cannot: 'Can’t mark this',
  search: 'Find a course',
  none: 'No course found.',
  done: '{done} of {total} done',
};

/** What the hub book needs: the mark, a way to offer one (false = refused), and a course's world on demand. */
export interface GlobalBookDeps {
  readonly mark: () => Destination | null;
  readonly offer: (target: MarkTarget) => boolean;
  readonly world: (course: number) => Promise<WorldData>;
}

/** The hub's book: every course with "Mark", its islands and activities loaded on open, each with "Mark"; a locked row refuses with its reason. */
export function renderGlobalBook(courses: readonly HubRow[], hub: HubStrings, deps: GlobalBookDeps, words: GlobalBookStrings = DEFAULT_GLOBAL_BOOK_STRINGS): HTMLElement {
  injectStyle('mooblox-gbook-style', CSS);
  const root = document.createElement('div');
  root.className = 'mooblox-gbook';
  const inner = document.createElement('div');
  inner.className = 'mooblox-gbook-inner';
  root.appendChild(inner);
  const list = document.createElement('ul');
  const fill = (query: string): void => {
    const rows = boardRows(courses, hub, query);
    list.replaceChildren(...rows.map((r) => courseItem(r, courses.find((c) => c.id === r.id)!, deps, words)));
    if (!rows.length) list.appendChild(Object.assign(document.createElement('li'), { className: 'mooblox-gbook-empty', textContent: words.none }));
  };
  if (courses.length > SEARCH_PAST) {
    const search = document.createElement('label');
    search.className = 'mooblox-gbook-search';
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = words.search;
    input.setAttribute('aria-label', words.search);
    input.addEventListener('input', () => fill(input.value));
    search.appendChild(input);
    inner.appendChild(search);
  }
  inner.appendChild(list);
  fill('');
  return root;
}

function courseItem(r: BoardRow, course: HubRow, deps: GlobalBookDeps, words: GlobalBookStrings): HTMLElement {
  const li = document.createElement('li');
  const locked = r.state === 'locked';
  li.className = `mooblox-gbook-course${locked ? ' locked' : ''}${markIn(deps.mark(), r.id) ? ' holds' : ''}`;
  li.dataset['course'] = String(r.id);
  const head = document.createElement('div');
  head.className = 'mooblox-gbook-head';
  const main = textBlock(r.name, locked ? r.reason : r.status);
  const end = document.createElement('div');
  end.className = 'mooblox-gbook-end';
  const target = courseTarget(course);
  end.appendChild(markButton(target, deps, words, head));
  if (!locked) {
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'mooblox-gbook-open';
    open.textContent = words.islands;
    open.setAttribute('aria-expanded', 'false');
    let box: HTMLElement | null = null;
    open.addEventListener('click', () => {
      if (box) {
        box.remove();
        box = null;
        open.textContent = words.islands;
        open.setAttribute('aria-expanded', 'false');
        return;
      }
      box = islandsBox(r.id, deps, words);
      li.appendChild(box);
      open.textContent = words.hide;
      open.setAttribute('aria-expanded', 'true');
    });
    end.appendChild(open);
  }
  head.append(main, end);
  li.appendChild(head);
  return li;
}

/** A course's islands, fetched on open. */
function islandsBox(course: number, deps: GlobalBookDeps, words: GlobalBookStrings): HTMLElement {
  const box = document.createElement('div');
  box.className = 'mooblox-gbook-islands';
  box.setAttribute('aria-busy', 'true');
  box.textContent = words.loading;
  deps.world(course).then(
    (world) => {
      box.removeAttribute('aria-busy');
      box.replaceChildren(...globalIslands(world, deps.mark()).map((i) => islandItem(i, deps, words)));
    },
    () => {
      box.removeAttribute('aria-busy');
      box.textContent = words.failed;
    },
  );
  return box;
}

function islandItem(i: GlobalIsland, deps: GlobalBookDeps, words: GlobalBookStrings): HTMLElement {
  const block = document.createElement('section');
  block.className = 'mooblox-gbook-island';
  block.dataset['section'] = String(i.target.dest.kind === 'island' ? i.target.dest.section : 0);
  const head = document.createElement('div');
  head.className = 'mooblox-gbook-head';
  const main = document.createElement('div');
  main.className = 'mooblox-gbook-main';
  const h = document.createElement('h4');
  h.textContent = i.target.name;
  const meta = document.createElement('div');
  meta.className = `mooblox-gbook-meta${i.target.locked ? ' mooblox-gbook-lock' : ''}`;
  meta.textContent = i.target.locked ? htmlToText(i.target.locked) : words.done.replace('{done}', String(i.done)).replace('{total}', String(i.total));
  main.append(h, meta);
  const end = document.createElement('div');
  end.className = 'mooblox-gbook-end';
  end.appendChild(markButton(i.target, deps, words, head));
  head.append(main, end);
  const list = document.createElement('ul');
  list.append(...i.rows.map((r) => activityItem(r, deps, words)));
  block.append(head, list);
  return block;
}

function activityItem(r: GlobalRow, deps: GlobalBookDeps, words: GlobalBookStrings): HTMLElement {
  const li = document.createElement('li');
  li.className = `mooblox-gbook-row ${r.status}`;
  if (r.target.dest.kind === 'activity') li.dataset['cmid'] = String(r.target.dest.activity);
  const icon = document.createElement('span');
  icon.className = 'mooblox-gbook-icon';
  icon.style.background = `#${(r.status === 'locked' ? Palette.stoneDark : (PurposeColor[r.purpose] ?? Palette.pink)).toString(16).padStart(6, '0')}`;
  if (r.iconUrl) icon.appendChild(Object.assign(document.createElement('img'), { src: r.iconUrl, alt: '' }));
  const end = document.createElement('div');
  end.className = 'mooblox-gbook-end';
  end.appendChild(markButton(r.target, deps, words, li));
  li.append(icon, textBlock(r.target.name, r.target.locked ? htmlToText(r.target.locked) : ''), end);
  return li;
}

function textBlock(name: string, meta: string): HTMLElement {
  const main = document.createElement('div');
  main.className = 'mooblox-gbook-main';
  main.appendChild(Object.assign(document.createElement('div'), { className: 'mooblox-gbook-name', textContent: name }));
  if (meta) main.appendChild(Object.assign(document.createElement('div'), { className: 'mooblox-gbook-meta', textContent: meta }));
  return main;
}

/** "Mark" (teal flag), "Marked" on the mark itself; on a locked target a tap refuses and shows the reason in `row`. */
export function markButton(target: MarkTarget, deps: Pick<GlobalBookDeps, 'mark' | 'offer'>, words: Pick<GlobalBookStrings, 'mark' | 'marked' | 'cannot'>, row: HTMLElement): HTMLButtonElement {
  injectStyle('mooblox-gbook-style', CSS);
  const b = document.createElement('button');
  b.type = 'button';
  const on = isMark(deps.mark(), target.dest);
  b.className = `mooblox-gbook-mark${on ? ' on' : ''}${target.locked ? ' locked' : ''}`;
  b.dataset['mark'] = JSON.stringify(target.dest);
  b.innerHTML = MARK_FLAG;
  b.append(on ? words.marked : words.mark);
  b.setAttribute('aria-pressed', String(on));
  b.addEventListener('click', () => {
    if (deps.offer(target)) return;
    // The refusal takes the place of the row's own lock line.
    for (const m of row.querySelectorAll<HTMLElement>('.mooblox-gbook-meta')) m.hidden = true;
    let p = row.querySelector<HTMLElement>(':scope > .mooblox-gbook-refused');
    if (!p) {
      p = document.createElement('p');
      p.className = 'mooblox-gbook-refused';
      p.setAttribute('role', 'alert');
      row.appendChild(p);
    }
    p.textContent = `${words.cannot}: ${htmlToText(target.locked)}`;
  });
  return b;
}
