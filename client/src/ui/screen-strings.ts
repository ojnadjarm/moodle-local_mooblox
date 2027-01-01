/** Texts of the screen over the world: the bag, the big button, the tips. */
export interface ScreenStrings {
  readonly bag: string;
  readonly bag_book: string;
  readonly bag_map: string;
  readonly bag_lobby: string;
  readonly bag_lobby_label: string;
  readonly bag_logbook: string;
  readonly bag_spyglass: string;
  readonly controls: string;
  readonly controls_mouse: string;
  readonly controls_mouse_help: string;
  readonly controls_keys: string;
  readonly controls_keys_help: string;
  readonly controls_both: string;
  readonly controls_both_help: string;
  readonly controls_stick: string;
  readonly controls_stick_help: string;
  readonly controls_tap: string;
  readonly controls_tap_help: string;
  readonly do_dock: string;
  readonly do_fish: string;
  readonly do_haul: string;
  readonly do_light: string;
  readonly do_locked: string;
  readonly do_open: string;
  readonly do_pearl: string;
  readonly do_push: string;
  readonly do_ring: string;
  readonly do_sail: string;
  readonly do_setsail: string;
  readonly do_skip: string;
  readonly show_skip: string;
  readonly do_star: string;
  readonly fullsail: string;
  readonly key_cheer: string;
  readonly key_close: string;
  readonly key_faster: string;
  readonly key_jump: string;
  readonly key_move: string;
  readonly key_no: string;
  readonly key_stretch: string;
  readonly key_use: string;
  readonly key_wave: string;
  readonly key_yes: string;
  readonly keys: string;
  readonly keys_boat: string;
  readonly keys_land: string;
  readonly settings: string;
  readonly settings_turn: string;
  readonly tip_both: string;
  readonly tip_keys: string;
  readonly tip_mouse: string;
  readonly tip_stick: string;
  readonly tip_tap: string;
}

export const DEFAULT_SCREEN_STRINGS: ScreenStrings = {
  bag: 'My bag',
  bag_book: 'Book',
  bag_map: 'Map',
  bag_lobby: 'Lobby',
  bag_lobby_label: 'Back to the Lobby',
  bag_logbook: 'Logbook',
  bag_spyglass: 'Spyglass',
  controls: 'How you move',
  controls_mouse: 'Mouse and keyboard',
  controls_mouse_help: 'Click to walk. WASD works too.',
  controls_keys: 'Only WASD',
  controls_keys_help: 'Walk with the keys, use things with E.',
  controls_both: 'Tap and stick',
  controls_both_help: 'Tap to walk, or slide your thumb.',
  controls_stick: 'Only stick',
  controls_stick_help: 'Slide your left thumb to walk.',
  controls_tap: 'Only tap',
  controls_tap_help: 'Tap where you want to go.',
  do_dock: 'Dock at',
  do_fish: 'Fish here',
  do_haul: 'Haul up the treasure',
  do_light: 'Wake the guardians',
  do_locked: 'Locked',
  do_open: 'Open',
  do_pearl: 'Take the pearl',
  do_push: 'Push the wheel',
  do_ring: 'Turn the ring',
  do_sail: 'Sail to',
  do_setsail: 'Set sail',
  do_skip: 'Skip the trip',
  show_skip: 'Skip',
  do_star: 'Take the star',
  fullsail: 'Full sail',
  key_cheer: 'Cheer',
  key_close: 'Close, or Settings',
  key_faster: 'Faster',
  key_jump: 'Jump',
  key_move: 'Move',
  key_no: 'No',
  key_stretch: 'Stretch',
  key_use: 'Use',
  key_wave: 'Wave',
  key_yes: 'Yes',
  keys: 'Keys',
  keys_boat: 'On the boat',
  keys_land: 'On land',
  settings: 'Settings',
  settings_turn: 'How fast the view turns',
  tip_both: 'Tap where you want to go. Drag to look around.',
  tip_keys: 'Walk with W, A, S and D. Move the mouse to look around.',
  tip_mouse: 'Click where you want to go. Move the mouse to look around.',
  tip_stick: 'Slide your left thumb to walk. Drag on the right to look around.',
  tip_tap: 'Tap where you want to go. Drag to look around.',
};
