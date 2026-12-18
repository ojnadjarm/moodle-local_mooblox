import type { Destination } from '../domain/destination';
import type { HubRow } from '../hub/courses';
import { continueRow, pathTag, SEARCH_PAST } from '../hub/departure-board';
import type { HubStrings } from '../hub/hub-strings';
import type { PathTag } from '../hub/path-order';
import { injectStyle, UI_FONT } from '../ui/style';
import { hubBookRows, type HubBookRow } from './global-book-model';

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
.mooblox-gbook-course.done { border-color: #2fbf4a; }
.mooblox-gbook-course.holds { border-color: #2fa39a; box-shadow: 0 0 0 3px rgba(47, 163, 154, .22); }
.mooblox-gbook-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 12px; }
.mooblox-gbook-main { flex: 1 1 180px; min-width: 0; }
.mooblox-gbook-name { overflow-wrap: anywhere; }
.mooblox-gbook-course > .mooblox-gbook-head .mooblox-gbook-name { font-size: 18px; }
.mooblox-gbook-meta { font-weight: 600; font-size: 14px; color: #5b6475; margin-top: 2px; overflow-wrap: anywhere; }
.mooblox-gbook-course.locked .mooblox-gbook-meta { color: #8a3b12; }
.mooblox-gbook-end { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.mooblox-gbook button { min-height: 44px; padding: 0 16px; border-radius: 999px; border: 0; font: 800 16px ${UI_FONT}; cursor: pointer; white-space: nowrap; }
.mooblox-gbook button:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-gbook-go { background: #1e88e5; color: #fff; }
.mooblox-gbook-go:disabled { background: #c9c8cc; color: #4a4950; cursor: not-allowed; }
.mooblox-gbook-empty { margin: 24px 0; text-align: center; }
.mooblox-gbook .mooblox-board-continue { min-height: 64px; padding: 10px 16px; border-radius: 18px; white-space: normal; font: 800 18px/1.25 ${UI_FONT}; }
@media (max-width: 480px) { .mooblox-gbook button { padding: 0 12px; font-size: 15px; } .mooblox-gbook-end { flex-basis: 100%; justify-content: flex-end; } }
`;

/** The hub book's words; the course card's come from the hub strings. */
export interface GlobalBookStrings {
  readonly go: string;
  readonly locked: string;
  readonly search: string;
  readonly none: string;
}

export const DEFAULT_GLOBAL_BOOK_STRINGS: GlobalBookStrings = {
  go: 'Go there',
  locked: 'Locked',
  search: 'Find a course',
  none: 'No course found.',
};

/** What the hub book needs: the mark, Go there for a course, and the course paths' tags and Next courses (Continue rows). */
export interface GlobalBookDeps {
  readonly mark: () => Destination | null;
  readonly go: (course: number) => void;
  readonly path?: { readonly tags: ReadonlyMap<number, PathTag>; readonly next: readonly number[] };
}

/** The hub's book: the student's courses only, each open one with one "Go there"; a locked one says why. */
export function renderGlobalBook(courses: readonly HubRow[], hub: HubStrings, deps: GlobalBookDeps, words: GlobalBookStrings = DEFAULT_GLOBAL_BOOK_STRINGS): HTMLElement {
  injectStyle('mooblox-gbook-style', CSS);
  const root = document.createElement('div');
  root.className = 'mooblox-gbook';
  const inner = document.createElement('div');
  inner.className = 'mooblox-gbook-inner';
  root.appendChild(inner);
  const list = document.createElement('ul');
  const fill = (query: string): void => {
    const rows = hubBookRows(courses, hub, deps.mark(), query, deps.path?.tags);
    list.replaceChildren(...rows.map((r) => courseItem(r, hub, deps, words)));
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
  for (const id of deps.path?.next ?? []) {
    const c = courses.find((x) => x.id === id);
    if (c) inner.appendChild(continueRow(hub, c, () => deps.go(id)));
  }
  inner.appendChild(list);
  fill('');
  return root;
}

function courseItem(r: HubBookRow, hub: HubStrings, deps: GlobalBookDeps, words: GlobalBookStrings): HTMLElement {
  const li = document.createElement('li');
  li.className = `mooblox-gbook-course${r.state === 'open' ? '' : ` ${r.state}`}${r.marked ? ' holds' : ''}`;
  li.dataset['course'] = String(r.id);
  const head = document.createElement('div');
  head.className = 'mooblox-gbook-head';
  const main = document.createElement('div');
  main.className = 'mooblox-gbook-main';
  const name = Object.assign(document.createElement('div'), { className: 'mooblox-gbook-name', textContent: r.name });
  if (r.tag) name.appendChild(pathTag(hub, r.tag));
  main.appendChild(name);
  if (r.meta) main.appendChild(Object.assign(document.createElement('div'), { className: 'mooblox-gbook-meta', textContent: r.meta }));
  const end = document.createElement('div');
  end.className = 'mooblox-gbook-end';
  const go = document.createElement('button');
  go.type = 'button';
  go.className = 'mooblox-gbook-go';
  go.textContent = r.state === 'locked' ? words.locked : words.go;
  go.disabled = r.state === 'locked';
  go.addEventListener('click', () => deps.go(r.id));
  end.appendChild(go);
  head.append(main, end);
  li.appendChild(head);
  return li;
}
