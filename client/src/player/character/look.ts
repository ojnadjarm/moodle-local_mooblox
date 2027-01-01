import { CLOTH, EARNED, FIELDS, LOOK_VERSION, OPTIONS, type Field } from './catalog';

/** A built character: one allow-listed id per field; `kept` holds the fields and ids of a newer version, saved again as they came. */
export type CharacterLook = { readonly v: number; readonly kept?: Readonly<Record<string, string>> } & { readonly [F in Field]: string };

/** The T1302 look: a Kenney skin letter and an optional shirt tint (sRGB hex). */
export interface LegacyLook {
  readonly skin: string;
  readonly tint: number | null;
}

/** What a saved look without a field shows: never change a value here, only add. */
export const DEFAULT_LOOK: CharacterLook = {
  v: LOOK_VERSION,
  skin: 's3',
  hair: 'short',
  hairc: 'brown',
  tips: 'none',
  tipsc: 'turquoise',
  eyes: 'round',
  eyec: 'brown',
  eyecb: 'same',
  brows: 'soft',
  mouth: 'smile',
  cheeks: 'rosy',
  paint: 'none',
  paintc: 'white',
  glasses: 'none',
  glassesc: 'black',
  hearing: 'none',
  hearingc: 'blue',
  blade: 'none',
  bladec: 'blue',
  suit: 'none',
  suitc: 'green',
  top: 'tee',
  topc: 'red',
  print: 'none',
  printc: 'white',
  bottom: 'trousers',
  bottomc: 'denim',
  socks: 'none',
  socksc: 'yellow',
  shoes: 'sneakers',
  shoesc: 'white',
  shoescb: 'same',
  head: 'none',
  headc: 'red',
  back: 'none',
  backc: 'orange',
};

type Preset = Partial<Record<Field, string>>;

/** The 18 T1302 Kenney bodies as character presets, by skin letter. */
const LEGACY: Readonly<Record<string, Preset>> = {
  a: { skin: 's2', hair: 'short', hairc: 'platinum', topc: 'brown', bottomc: 'green' },
  b: { skin: 's8', hair: 'curly', hairc: 'black', topc: 'red', bottomc: 'blue' },
  c: { skin: 's2', hair: 'buzz', hairc: 'blonde', topc: 'green', bottom: 'shorts', bottomc: 'brown' },
  d: { skin: 's4', hair: 'spiky', hairc: 'blonde', topc: 'yellow', bottomc: 'black', eyes: 'wide' },
  e: { skin: 's3', hair: 'long', hairc: 'brown', topc: 'purple', bottom: 'shorts', bottomc: 'brown' },
  f: { skin: 's7', hair: 'afro', hairc: 'black', topc: 'teal', bottomc: 'denim' },
  g: { skin: 's1', hair: 'mohawk', hairc: 'red', topc: 'grey', bottomc: 'grey', eyes: 'wide' },
  h: { skin: 's1', hair: 'mohawk', hairc: 'purple', topc: 'grey', bottomc: 'grey', eyes: 'wide' },
  i: { skin: 's2', hair: 'bob', hairc: 'platinum', glasses: 'round', top: 'longsleeve', topc: 'white', bottomc: 'blue' },
  j: { skin: 's5', hair: 'short', hairc: 'black', top: 'longsleeve', topc: 'navy', bottomc: 'navy' },
  k: { skin: 's5', hair: 'ponytail', hairc: 'brown', topc: 'red', bottomc: 'blue' },
  l: { skin: 's4', hair: 'spiky', hairc: 'green', top: 'stripes', topc: 'navy', bottom: 'shorts', bottomc: 'green' },
  m: { skin: 's6', hair: 'buns', hairc: 'brown', topc: 'green', bottomc: 'green' },
  n: { skin: 's1', hair: 'braids', hairc: 'pink', topc: 'teal', bottom: 'skirt', bottomc: 'teal' },
  o: { skin: 's6', hair: 'curly', hairc: 'green', top: 'hoodie', topc: 'teal', bottomc: 'brown' },
  p: { skin: 's5', hair: 'bob', hairc: 'auburn', top: 'stripes', topc: 'blue', bottom: 'shorts', bottomc: 'brown' },
  q: { skin: 's9', hair: 'short', hairc: 'black', top: 'longsleeve', topc: 'black', bottomc: 'black' },
  r: { skin: 's7', hair: 'buzz', hairc: 'black', top: 'hoodie', topc: 'black', bottomc: 'grey' },
};

/** Legacy body ids, as the T1302 picker stored them. */
export const LEGACY_BODIES = Object.keys(LEGACY);

/** Character for a T1302 look: its body's preset, the tint as the nearest top colour. */
export function migrateLegacy(look: LegacyLook): CharacterLook {
  const preset = LEGACY[look.skin] ?? {};
  const out: Record<string, unknown> = { ...DEFAULT_LOOK, ...preset };
  if (look.tint !== null) {
    out['topc'] = nearestCloth(look.tint);
  }
  return out as CharacterLook;
}

const knows = (field: string, id: string): boolean => FIELDS.includes(field as Field) && OPTIONS[field as Field].includes(id);

/** Look from saved fields: a missing or unknown one shows its default. */
function readFields(saved: Record<string, unknown>): CharacterLook {
  const known: Record<string, string> = {};
  const kept: Record<string, string> = {};
  for (const [field, id] of Object.entries(saved)) {
    if (typeof id === 'string') (knows(field, id) ? known : kept)[field] = id;
  }
  return { ...DEFAULT_LOOK, ...known, ...(Object.keys(kept).length ? { kept } : {}) };
}

/** Look from a stored preference: JSON of any version, a T1302 `<body>[_<colour>]` value, or the default. */
export function parseLook(value: string): CharacterLook {
  const text = value.trim();
  if (text.startsWith('{')) {
    try {
      return readFields(JSON.parse(text) as Record<string, unknown>);
    } catch {
      return DEFAULT_LOOK;
    }
  }
  const match = /^([a-r])(?:_([a-z]+))?$/.exec(text);
  if (!match) {
    return DEFAULT_LOOK;
  }
  const colour = match[2] !== undefined ? CLOTH[match[2]] : undefined;
  return migrateLegacy({ skin: match[1]!, tint: colour ?? null });
}

/** Compact preference value: fields in schema order, then what a newer version added. */
export function encodeCharacter(look: CharacterLook): string {
  const out: Record<string, unknown> = { v: LOOK_VERSION };
  for (const f of FIELDS) {
    out[f] = look[f];
  }
  return JSON.stringify({ ...out, ...look.kept });
}

/** How often a random kid has something on, for the fields that can go without. */
const WORN: Partial<Record<Field, number>> = { glasses: 0.33, tips: 0.35, eyecb: 0.12, paint: 0.2, hearing: 0.08, blade: 0.08, suit: 0.15, print: 0.5, socks: 0.3, shoescb: 0.12, head: 0.15, back: 0.3 };

/** A random valid look, with no earned thing but those in `owned`. Fields only a newer version knows stay as in `from`. */
export function randomLook(random: () => number = Math.random, from?: CharacterLook, owned: readonly string[] = []): CharacterLook {
  const pick = (list: readonly string[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;
  const out: Record<string, unknown> = { v: LOOK_VERSION };
  for (const f of FIELDS) {
    out[f] = pick(OPTIONS[f].filter((id) => !EARNED[f]?.includes(id) || owned.includes(id)));
  }
  for (const [f, share] of Object.entries(WORN)) {
    if (random() >= share) out[f] = DEFAULT_LOOK[f as Field];
  }
  return FIELDS.reduce(dropKept, { ...(out as CharacterLook), ...(from?.kept ? { kept: from.kept } : {}) });
}

/** Same look with one field changed. */
export function withField(look: CharacterLook, field: Field, id: string): CharacterLook {
  return { ...dropKept(look, field), [field]: id };
}

/** The colour each animal comes in. */
const COAT: Readonly<Record<string, string>> = { fox: 'orange', dragon: 'green', shark: 'denim' };
const UNDER_SUIT: readonly Field[] = ['top', 'topc', 'print', 'printc', 'bottom', 'bottomc', 'socks', 'socksc', 'shoes', 'shoesc', 'shoescb'];
const UNDER_HOOD: readonly Field[] = ['hair', 'tips', 'tipsc'];

/** Same look with `id` put on: a suit comes with its hood up, and goes when what it covers is picked. */
export function putOn(look: CharacterLook, field: Field, id: string): CharacterLook {
  const next = withField(look, field, id);
  if (field === 'suit' && id !== 'none' && id !== look.suit) return withField(withField(next, 'suitc', COAT[id]!), 'head', 'none');
  const covered = UNDER_SUIT.includes(field) || (look.head === 'none' && UNDER_HOOD.includes(field));
  return covered && look.suit !== 'none' ? withField(next, 'suit', 'none') : next;
}

/** Whether the child's own drawing is on it. */
export const isDrawnOn = (id: string): boolean => ['drawing', 'drawcape', 'trekpack'].includes(id);

/** The look without the unknown id kept for `field`: the child chose another. */
function dropKept(look: CharacterLook, field: Field): CharacterLook {
  if (look.kept?.[field] === undefined) return look;
  const { [field]: _, ...kept } = look.kept;
  return { ...look, kept };
}

function nearestCloth(tint: number): string {
  let best = 'red';
  let bestD = Infinity;
  for (const [id, hex] of Object.entries(CLOTH)) {
    const d = Math.hypot(((hex >> 16) & 255) - ((tint >> 16) & 255), ((hex >> 8) & 255) - ((tint >> 8) & 255), (hex & 255) - (tint & 255));
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}
