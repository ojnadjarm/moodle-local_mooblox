const key = (x: number, y: number, c: string, w = 17): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="17" rx="4" fill="#fff" stroke="currentColor" stroke-width="2.4"/><text x="${x + w / 2}" y="${y + 12.8}" text-anchor="middle" font-size="11" font-weight="900" fill="currentColor">${c}</text>`;
const cross = (up: string, left: string, down: string, right: string): string => key(21, 1.5, up) + key(1.5, 21, left) + key(21, 21, down) + key(40.5, 21, right);
export const art = (w: number, d: string): string => `<svg viewBox="0 0 ${w} 40" aria-hidden="true">${d}</svg>`;
export const WASD = cross('W', 'A', 'S', 'D');
export const ARROWS = cross('↑', '←', '↓', '→');

/** One key, drawn. */
export const cap = (c: string): string => {
  const w = c.length > 1 ? 10 + c.length * 7 : 17;
  return `<svg viewBox="0 0 ${w + 3} 20" aria-hidden="true">${key(1.5, 1.5, c, w)}</svg>`;
};
