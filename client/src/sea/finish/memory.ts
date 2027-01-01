/** What a course's sea remembers of its finish shows: the finished sections that had theirs, and the sections seen open. */
export interface Shown {
  readonly done: readonly number[];
  readonly open: readonly number[];
}

/** A section as the show asks after it. */
export interface Part {
  readonly id: number;
  readonly finished: boolean;
  readonly open: boolean;
}

/** One show to come: the sections finished since the last, and those that opened with them. */
export interface Due {
  readonly done: readonly number[];
  readonly opened: readonly number[];
}

/** What is due against what was seen; null for nothing. Without a memory nothing is: what was finished before the first look stays quiet. */
export function dueShow(seen: Shown | undefined, now: readonly Part[]): Due | null {
  if (!seen) return null;
  const done = now.filter((s) => s.finished && !seen.done.includes(s.id)).map((s) => s.id);
  if (!done.length) return null;
  return { done, opened: now.filter((s) => s.open && !seen.open.includes(s.id) && !done.includes(s.id)).map((s) => s.id) };
}

/** The memory once `now` has been told. */
export function toldShow(seen: Shown | undefined, now: readonly Part[]): Shown {
  const all = (before: readonly number[] | undefined, more: readonly Part[]): number[] => [...new Set([...(before ?? []), ...more.map((s) => s.id)])];
  return { done: all(seen?.done, now.filter((s) => s.finished)), open: all(seen?.open, now.filter((s) => s.open)) };
}

/** Where the show goes: from the finished island the child is on, else the last of them, to the one the guide leads to, else the first that opened. */
export function pickIslands(due: Due, here: number, next: number | null, islandOf: (section: number) => number): { readonly from: number; readonly to: number } | null {
  const done = due.done.map(islandOf).filter((i) => i >= 0);
  const from = done.includes(here) ? here : done[done.length - 1];
  if (from === undefined) return null;
  const opened = due.opened.map(islandOf).filter((i) => i >= 0 && i !== from);
  return { from, to: next !== null && opened.includes(next) ? next : (opened[0] ?? from) };
}
