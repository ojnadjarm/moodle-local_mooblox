/** The words over the sea: why an island is closed, and what was found. */
export const DEFAULT_SEA_STRINGS = {
  sea_closed: '{name} is locked',
  sea_found: 'You found',
  sea_gem: 'You found a gem!',
  sea_gem_of: 'It belongs to “{activity}”',
  sea_pearl: 'The sea kept it for you',
  sea_spotted: 'You spotted',
  sea_star: 'It lights your boat now',
  sea_sticker: 'New sticker!',
};

/** What can be met at sea, by lang string; the English name is also its name in the game (the logbook keeps it). */
export const FIND_NAMES: Readonly<Record<string, string>> = {
  find_berrypuffer: 'Berry Puffer',
  find_bigwaves: 'Big waves',
  find_bottle: 'Message in a bottle',
  find_dolphins: 'Dolphins',
  find_fallenstar: 'Fallen star',
  find_flyingfish: 'Flying fish',
  find_fogbank: 'Fog bank',
  find_gem: 'Gem',
  find_goldenguppy: 'Golden Guppy',
  find_lostpage: 'Lost page',
  find_mintmackerel: 'Mint Mackerel',
  find_moonpearl: 'Moon pearl',
  find_oldboot: 'Old Boot',
  find_oldwreck: 'Old Wreck',
  find_palmsandbar: 'Palm Sandbar',
  find_rainbow: 'Rainbow',
  find_rainshower: 'Rain shower',
  find_rockarch: 'Rock Arch',
  find_seageyser: 'Sea geyser',
  find_seaturtle: 'Sea turtle',
  find_stormcell: 'Storm cell',
  find_stripysnapper: 'Stripy Snapper',
  find_sunnysprat: 'Sunny Sprat',
  find_sunrays: 'Sun rays',
  find_thunderhead: 'Thunderhead',
  find_treasurechest: 'Treasure chest',
  find_waterspout: 'Waterspout',
  find_whale: 'Whale',
};

const KEY_OF = new Map(Object.entries(FIND_NAMES).map(([key, name]) => [name, key]));

/** The student's word for the find called `name` in the game. */
export function findName(name: string, strings: Readonly<Record<string, string>> = {}): string {
  return strings[KEY_OF.get(name) ?? ''] ?? name;
}
