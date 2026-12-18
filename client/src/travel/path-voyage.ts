/** A path's next course from the course the student is in (plan LP, D20, D26). Pure: no three.js, no DOM. */

/** Most branches a fork offers. */
export const FORK_MAX = 3;

/** A next course: sailable when Moodle lets the student in (`enter`), else grey with Path flow's reason. */
export interface PathStop {
  readonly course: number;
  readonly name: string;
  readonly order: number;
  /** Path flow's state: done, upnext, open or waiting. */
  readonly state: string;
  readonly reason: string;
  readonly enter: boolean;
}

interface Path {
  readonly steps: readonly PathStop[];
  readonly links: readonly { readonly from: number; readonly to: number }[];
}

/** `get_hub`'s paths, read defensively: a malformed path or step is skipped. */
function read(raw: readonly unknown[]): Path[] {
  return raw.flatMap((p): Path[] => {
    if (!p || typeof p !== 'object') return [];
    const o = p as Record<string, unknown>;
    const steps = (Array.isArray(o['steps']) ? o['steps'] : []).flatMap((s: unknown): PathStop[] => {
      const r = s as Record<string, unknown> | null;
      if (!r || !Number.isInteger(r['courseid']) || !Number.isInteger(r['order'])) return [];
      const str = (k: string): string => (typeof r[k] === 'string' ? (r[k] as string) : '');
      return [{ course: r['courseid'] as number, name: str('name'), order: r['order'] as number, state: str('state'), reason: str('reason'), enter: r['enter'] === true }];
    });
    const links = (Array.isArray(o['links']) ? o['links'] : []).flatMap((l: unknown) => {
      const r = l as Record<string, unknown> | null;
      return r && Number.isInteger(r['from']) && Number.isInteger(r['to']) ? [{ from: r['from'] as number, to: r['to'] as number }] : [];
    });
    return [{ steps: [...steps].sort((a, b) => a.order - b.order), links }];
  });
}

/**
 * The next course(s) from course `here`: the path's links out of it in path order (a fork gives each branch, at most
 * FORK_MAX), or the next step when the path has no links; none on the last course, off a path, or for a step the server
 * left out (Hidden lock).
 */
export function nextCourses(paths: readonly unknown[], here: number): PathStop[] {
  const out: PathStop[] = [];
  for (const p of read(paths)) {
    const at = p.steps.findIndex((s) => s.course === here);
    if (at < 0) continue;
    const to = p.links.length ? new Set(p.links.filter((l) => l.from === here).map((l) => l.to)) : new Set([p.steps[at + 1]?.course]);
    for (const s of p.steps) if (to.has(s.course) && !out.some((o) => o.course === s.course)) out.push(s);
  }
  return out.slice(0, FORK_MAX);
}

/** Whether a path the student takes counts course `here` as done. */
export function pathDone(paths: readonly unknown[], here: number): boolean {
  return read(paths).some((p) => p.steps.some((s) => s.course === here && s.state === 'done'));
}
