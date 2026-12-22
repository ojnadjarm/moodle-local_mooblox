/** Texts of the hub (play config `strings`, `hub_*` keys). */
export interface HubStrings {
  readonly hub_title: string;
  readonly hub_hint: string;
  readonly hub_hint_arch: string;
  readonly hub_sail_to: string;
  readonly hub_port: string;
  readonly hub_progress: string;
  readonly hub_done: string;
  readonly hub_free: string;
  readonly hub_new: string;
  readonly hub_gems: string;
  readonly hub_crystals: string;
  readonly hub_stars: string;
  readonly hub_trophies: string;
  readonly hub_level: string;
  readonly hub_xp: string;
  readonly hub_empty_title: string;
  readonly hub_empty_text: string;
  readonly hub_list: string;
  readonly hub_board: string;
  readonly hub_board_title: string;
  readonly hub_board_count: string;
  readonly hub_board_count_one: string;
  readonly hub_open: string;
  readonly hub_search: string;
  readonly hub_search_none: string;
  readonly hub_pick: string;
  readonly hub_picked: string;
  readonly hub_pickhint: string;
  readonly hub_locked: string;
  readonly hub_next: string;
  readonly hub_later: string;
  readonly hub_continue: string;
  readonly hub_nextcourse: string;
  readonly hub_tailor: string;
  readonly hub_tailor_sub: string;
  readonly hub_boatyard: string;
  readonly hub_boatyard_sub: string;
}

export const DEFAULT_HUB_STRINGS: HubStrings = {
  hub_title: 'Your worlds',
  hub_hint: 'Go to the departure board to pick a course',
  hub_hint_arch: 'Pick a rainbow to sail to its course',
  hub_sail_to: 'Sail to {course}',
  hub_port: 'Mooblox Harbour',
  hub_progress: '{progress}% done',
  hub_done: 'Finished!',
  hub_free: 'Explore freely',
  hub_new: 'New!',
  hub_gems: 'Gems',
  hub_crystals: 'Crystals',
  hub_stars: 'Stars',
  hub_trophies: 'Trophies',
  hub_level: 'Level {level}',
  hub_xp: '{xp} XP',
  hub_empty_title: 'No worlds yet',
  hub_empty_text: 'When your teacher adds you to a course, it shows up on the departure board.',
  hub_list: 'Your worlds, one row for each course',
  hub_board: 'Departure board',
  hub_board_title: 'Departures',
  hub_board_count: '{count} courses',
  hub_board_count_one: '{count} course',
  hub_open: 'Open',
  hub_search: 'Find a course',
  hub_search_none: 'No course matches',
  hub_pick: 'Pick',
  hub_picked: 'Your pick',
  hub_pickhint: 'Pick a course to raise its rainbow',
  hub_locked: 'Locked',
  hub_next: 'Next',
  hub_later: 'Later',
  hub_continue: 'Continue your path',
  hub_nextcourse: 'Next course',
  hub_tailor: 'Tailor',
  hub_tailor_sub: 'Your look',
  hub_boatyard: 'Boatyard',
  hub_boatyard_sub: 'Your boat',
};

/** The hub texts from the config strings, defaults for missing keys. */
export function hubStrings(strings: Readonly<Record<string, string>>): HubStrings {
  const s: Record<string, string> = { ...DEFAULT_HUB_STRINGS };
  for (const key of Object.keys(s)) if (strings[key]) s[key] = strings[key];
  return s as unknown as HubStrings;
}

/** Fills `{name}` placeholders. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}

/** The progress line of a course: finished, percent done or free browse. */
export function progressText(s: HubStrings, progress: number, completed: boolean): string {
  if (completed) return s.hub_done;
  if (progress < 0) return s.hub_free;
  return fill(s.hub_progress, { progress });
}
