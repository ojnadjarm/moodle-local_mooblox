/** Flag pixels: 16 x 12, each a FLAG_COLOURS index. */
export const FLAG_W = 16;
export const FLAG_H = 12;

/** The boatyard swatches (sRGB hex): the world palette's bright plastics plus the campus woods and creams. */
export const HULLS = [0xe23d2b, 0x1e88e5, 0xf5cd30, 0x2fbf4a, 0x8e5ad8, 0xff7fb6, 0xff9a2e, 0xf8f8f8, 0x2b2f3a, 0xb97a4a] as const;
export const SAILS = [0xfff8ee, 0xe23d2b, 0x1e88e5, 0xf5cd30, 0x5ed8d2, 0xff7fb6, 0x8e5ad8, 0x2fbf4a] as const;
export const TRIMS = [0xf8f8f8, 0xf5cd30, 0xe23d2b, 0x1e88e5, 0x2b2f3a, 0x5ed8d2] as const;
export const FLAG_COLOURS = [0xf8f8f8, 0x2b2f3a, 0xe23d2b, 0xff9a2e, 0xf5cd30, 0x2fbf4a, 0x1e88e5, 0x8e5ad8] as const;

export type SailPattern = 'plain' | 'stripes' | 'half' | 'checks' | 'drawing';
export type BoatType = 'sailboat' | 'outrigger' | 'paddle' | 'tallship' | 'narwhal' | 'skyboat';
export type BoatFront = 'dragon' | 'plain' | 'fox';
/** What a boat can carry, each on its own. */
export type BoatExtra = 'lanterns' | 'bunting' | 'petbed' | 'trail' | 'puffs';

export interface BoatLook {
  readonly hull: number;
  readonly sail: number;
  readonly trim: number;
  readonly pattern: SailPattern;
  /** FLAG_W x FLAG_H colour indices, row by row from the top. */
  readonly flag: Uint8Array;
  readonly type: BoatType;
  readonly front: BoatFront;
  readonly lanterns: boolean;
  readonly bunting: boolean;
  readonly petbed: boolean;
  /** A rainbow on the water behind it. */
  readonly trail: boolean;
  /** Hearts and stars out of its chimney. */
  readonly puffs: boolean;
  /** Stored parts this version cannot read, by letter: saved again as they came. */
  readonly kept?: Readonly<Record<string, string>>;
}

/** A stored choice is its place in its list: only ever add at the end. */
export const PATTERNS: readonly SailPattern[] = ['plain', 'stripes', 'half', 'checks', 'drawing'];
export const TYPES: readonly BoatType[] = ['sailboat', 'outrigger', 'paddle', 'tallship', 'narwhal', 'skyboat'];
export const FRONTS: readonly BoatFront[] = ['dragon', 'plain', 'fox'];
export const EXTRAS: readonly BoatExtra[] = ['lanterns', 'bunting', 'petbed', 'trail', 'puffs'];

/** The parts a child earns by levelling up; the others are free. */
export const EARNED: readonly string[] = ['tallship', 'narwhal', 'skyboat', 'fox', 'trail', 'puffs'] satisfies (BoatType | BoatFront | BoatExtra)[];

export const DEFAULT_BOAT: BoatLook = { hull: HULLS[1], sail: SAILS[0], trim: TRIMS[1], pattern: 'stripes', flag: presetFlag('star'), type: 'sailboat', front: 'dragon', lanterns: false, bunting: false, petbed: false, trail: false, puffs: false };

/** Whether nothing is drawn on `flag`. */
export const isBlank = (flag: Uint8Array): boolean => flag.every((c) => c === 0);

/** The pattern the sail shows: without a drawing it is plain, never an empty sheet. */
export function shownPattern(b: Pick<BoatLook, 'pattern' | 'flag'>): SailPattern {
  return b.pattern === 'drawing' && isBlank(b.flag) ? 'plain' : b.pattern;
}

/** A ready-made flag to start drawing from. */
export function presetFlag(name: 'star' | 'heart' | 'wave' | 'smile' | 'stripes' | 'blank'): Uint8Array {
  const f = new Uint8Array(FLAG_W * FLAG_H);
  const set = (x: number, y: number, c: number) => x >= 0 && y >= 0 && x < FLAG_W && y < FLAG_H && (f[y * FLAG_W + x] = c);
  const fill = (c: number) => f.fill(c);
  if (name === 'blank') return f;
  if (name === 'stripes') {
    for (let y = 0; y < FLAG_H; y++) for (let x = 0; x < FLAG_W; x++) set(x, y, Math.floor(y / 2) % 2 ? 0 : 2);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) set(x, y, 6);
    return f;
  }
  if (name === 'wave') {
    fill(0);
    for (let x = 0; x < FLAG_W; x++) {
      const y = 6 + Math.round(Math.sin(x * 0.8) * 1.5);
      for (let k = y + 1; k < FLAG_H; k++) set(x, k, 6);
    }
    for (const [x, y] of [[11, 1], [12, 1], [10, 2], [11, 2], [12, 2], [13, 2], [11, 3], [12, 3]] as const) set(x, y, 3);
    return f;
  }
  const art = {
    star: ['0000000110000000', '0000001111000000', '0011111111111100', '0001111111111000', '0000111111110000', '0000111111110000', '0001111001111000', '0011100000011100'],
    heart: ['0011100001110000', '0111110011111000', '1111111111111100', '1111111111111100', '0111111111111000', '0011111111110000', '0001111111100000', '0000111111000000', '0000011110000000', '0000001100000000'],
    smile: ['0001111111111000', '0011111111111100', '0111001111001110', '0111001111001110', '0111111111111110', '0110111111110110', '0111011111101110', '0011100000011100', '0001111111111000'],
  }[name];
  const bg = name === 'star' ? 6 : name === 'heart' ? 0 : 3;
  const ink = name === 'star' ? 4 : name === 'heart' ? 2 : 4;
  fill(bg);
  const top = Math.floor((FLAG_H - art.length) / 2);
  art.forEach((row, y) => [...row].forEach((ch, x) => ch === '1' && set(x, top + y, name === 'smile' && (y === 2 || y === 3) && (x === 4 || x === 5 || x === 10 || x === 11) ? 1 : ink)));
  if (name === 'smile') for (const [x, y] of [[4, 2], [5, 2], [4, 3], [5, 3], [10, 2], [11, 2], [10, 3], [11, 3], [3, 5], [12, 5], [4, 6], [11, 6], [5, 7], [6, 7], [7, 7], [8, 7], [9, 7], [10, 7]] as const) set(x, top + y, 1);
  return f;
}

/** The boat as the `local_mooblox_boat` preference: `h<hull>.s<sail>.t<trim>.p<pattern>.f<pixels in base 8>.b<type>.n<front>.l<lanterns>.g<bunting>.y<pet's bed>.r<rainbow trail>.u<puffs>`. */
export function encodeBoat(b: BoatLook): string {
  const parts = partsOf(b);
  if (b.kept) {
    const fallback = partsOf(DEFAULT_BOAT);
    // A kept part gives way once the child picks something else than the fallback shown for it.
    for (const [key, raw] of Object.entries(b.kept)) if (parts[key] === fallback[key]) parts[key] = raw;
  }
  return Object.entries(parts).map(([key, value]) => key + value).join('.');
}

/** The stored value of each part, by its letter. */
function partsOf(b: BoatLook): Record<string, string> {
  return {
    h: hex(b.hull), s: hex(b.sail), t: hex(b.trim), p: String(PATTERNS.indexOf(b.pattern)), f: Array.from(b.flag, (c) => c.toString(8)).join(''),
    b: String(TYPES.indexOf(b.type)), n: String(FRONTS.indexOf(b.front)), l: String(Number(b.lanterns)), g: String(Number(b.bunting)), y: String(Number(b.petbed)), r: String(Number(b.trail)), u: String(Number(b.puffs)),
  };
}

/** Reads a stored boat; anything missing or off-palette falls back to the default part. */
export function decodeBoat(text: string | null | undefined): BoatLook {
  const parts = new Map((text ?? '').split('.').filter(Boolean).map((p) => [p[0]!, p.slice(1)] as const));
  const colour = (key: string, list: readonly number[], fallback: number): number => {
    const v = parseInt(parts.get(key) ?? '', 16);
    return list.includes(v) ? v : fallback;
  };
  const raw = parts.get('f') ?? '';
  const flag = raw.length === FLAG_W * FLAG_H && /^[0-7]+$/.test(raw) ? Uint8Array.from(raw, (c) => Number(c)) : DEFAULT_BOAT.flag.slice();
  const look: BoatLook = {
    hull: colour('h', HULLS, DEFAULT_BOAT.hull),
    sail: colour('s', SAILS, DEFAULT_BOAT.sail),
    trim: colour('t', TRIMS, DEFAULT_BOAT.trim),
    pattern: PATTERNS[Number(parts.get('p'))] ?? DEFAULT_BOAT.pattern,
    flag,
    type: TYPES[Number(parts.get('b'))] ?? DEFAULT_BOAT.type,
    front: FRONTS[Number(parts.get('n'))] ?? DEFAULT_BOAT.front,
    lanterns: parts.get('l') === '1',
    bunting: parts.get('g') === '1',
    petbed: parts.get('y') === '1',
    trail: parts.get('r') === '1',
    puffs: parts.get('u') === '1',
  };
  const read = partsOf(look);
  const kept = [...parts].filter(([key, raw]) => read[key] !== raw);
  return kept.length ? { ...look, kept: Object.fromEntries(kept) } : look;
}

/** Flood fill from (x, y) with colour c (the drawer's bucket); returns the pixels changed. */
export function floodFill(flag: Uint8Array, x: number, y: number, c: number): number {
  const from = flag[y * FLAG_W + x];
  if (from === undefined || from === c) return 0;
  const stack = [y * FLAG_W + x];
  let n = 0;
  while (stack.length) {
    const i = stack.pop()!;
    if (flag[i] !== from) continue;
    flag[i] = c;
    n++;
    const px = i % FLAG_W;
    if (px > 0) stack.push(i - 1);
    if (px < FLAG_W - 1) stack.push(i + 1);
    if (i >= FLAG_W) stack.push(i - FLAG_W);
    if (i < FLAG_W * (FLAG_H - 1)) stack.push(i + FLAG_W);
  }
  return n;
}

function hex(c: number): string {
  return c.toString(16).padStart(6, '0');
}
