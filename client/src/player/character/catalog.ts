import shared from '../../../../moodle/local/mooblox/character.json';

/** The fields of a character look, as stored in the preference. */
export type Field = keyof typeof shared.fields;

/** Look schema version; the server allow-lists the same ids (`character.json`, shared with PHP). */
export const LOOK_VERSION: number = shared.version;

/** Allowed ids per field, in display order. */
export const OPTIONS: Readonly<Record<Field, readonly string[]>> = Object.fromEntries(
  Object.entries(shared.fields).map(([field, list]) => [field, shared.lists[list as keyof typeof shared.lists]]),
) as unknown as Record<Field, readonly string[]>;

export const FIELDS = Object.keys(OPTIONS) as Field[];

/** What a child earns by levelling up (`showpieces.php`), by field. */
export const EARNED: Partial<Record<Field, readonly string[]>> = {
  paint: ['starry', 'whiskers'],
  suit: ['fox', 'dragon', 'shark'],
  top: ['stormcoat', 'flyer'],
  bottom: ['starskirt'],
  head: ['goggles'],
  back: ['cape', 'drawcape', 'trekpack', 'wings'],
};

/** Skin tones, light to deep (sRGB hex). */
export const SKIN: Readonly<Record<string, number>> = {
  s1: 0xffe0cc,
  s2: 0xf9d0b0,
  s3: 0xf2bf94,
  s4: 0xe0a77a,
  s5: 0xc98b5e,
  s6: 0xb07447,
  s7: 0x925a35,
  s8: 0x76462a,
  s9: 0x5c3520,
  s10: 0x432517,
};

export const HAIR_COLOUR: Readonly<Record<string, number>> = {
  blonde: 0xf2cc5c,
  honey: 0xb9803f,
  platinum: 0xf3ecd6,
  silver: 0xc9c6da,
  brown: 0x7a4a26,
  black: 0x35292a,
  auburn: 0x8f3a1c,
  red: 0xd2541f,
  pink: 0xff7eb6,
  blue: 0x3d8bff,
  turquoise: 0x2cc4bd,
  purple: 0x9b5de5,
  green: 0x3fc380,
};

export const EYE_COLOUR: Readonly<Record<string, number>> = {
  brown: 0x6b3e1e,
  dark: 0x3b2318,
  hazel: 0x9a7b3a,
  green: 0x3f9b4a,
  blue: 0x3b82d6,
  ice: 0xa6def5,
  turquoise: 0x1fb8ae,
  grey: 0x8a96a3,
  amber: 0xd6922a,
  violet: 0x8a4fd8,
  pink: 0xf25c9b,
  red: 0xd9363a,
};

/** Clothes in the art bible's palette: its accents and purpose colours, cream for white, lavender for grey, ink lifted a step for black. */
export const CLOTH: Readonly<Record<string, number>> = {
  red: 0xe5484d,
  orange: 0xff9a3c,
  yellow: 0xf6c445,
  green: 0x5db761,
  teal: 0x2fa39a,
  blue: 0x2f7fe0,
  navy: 0x2e3f7f,
  purple: 0x8e5ad8,
  pink: 0xf07aa8,
  white: 0xf6ead3,
  grey: 0x8e86a3,
  black: 0x3a3f54,
  denim: 0x4a6fa5,
  brown: 0x8a5636,
};

/** Display colour of a colour id in `field`, or null for a style field. */
export function colourOf(field: Field, id: string): number | null {
  const table = field === 'skin' ? SKIN : field === 'hairc' || field === 'tipsc' ? HAIR_COLOUR : field === 'eyec' ? EYE_COLOUR : field.endsWith('c') ? CLOTH : null;
  return table ? (table[id] ?? null) : null;
}

/** English label of an option id. */
export function labelOf(id: string): string {
  if (id in SKIN) return `Skin ${id.slice(1)}`;
  if (/^n\d+$/.test(id)) return `Number ${id.slice(1)}`;
  return LABELS[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}

const LABELS: Readonly<Record<string, string>> = {
  longsleeve: 'Long sleeves',
  tank: 'Tank top',
  stars: 'Star glasses',
  round: 'Round',
  none: 'None',
  hero: 'Hero spikes',
  hightop: 'High top',
  topknot: 'Top knot',
  mop: 'Big curls',
  boxbraids: 'Long braids with beads',
  highbraids: 'High braids',
  hime: 'Long with a fringe',
  waves: 'Long waves',
  sidebraid: 'Side braid',
  crownbraid: 'Braid crown',
  bald: 'No hair',
  split: 'Half and half',
  lash: 'Lashes',
  gap: 'Gap tooth',
  tongue: 'Tongue out',
  bars: 'Stripes',
  band: 'Stripe over the nose',
  cateye: 'Cat-eye',
  sport: 'Sports goggles',
  aid: 'Hearing aids',
  implant: 'Cochlear implants',
  same: 'Same as the other',
  layered: 'T-shirt over long sleeves',
  varsity: 'Team jacket',
  puffer: 'Warm jacket',
  vest: 'Explorer vest',
  drawing: 'My drawing',
  leggings: 'Striped leggings',
  pleats: 'Pleated skirt',
  longskirt: 'Long skirt',
  starry: 'Stars',
  stormcoat: 'Storm coat',
  flyer: 'Flyer jacket',
  starskirt: 'Star skirt',
  goggles: 'Flyer goggles',
  drawcape: 'Cape with my drawing',
  trekpack: 'Trek pack with my drawing',
};
