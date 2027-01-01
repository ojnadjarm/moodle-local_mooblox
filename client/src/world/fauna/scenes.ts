import type { BeastKind } from '../beasts';
import type { Season } from '../climate';
import type { PoseName } from './poses';

/** A place in a den, in shares of its room: +z to the avenue, +x to the left; or the animal's own bed or perch, the stream's edge, the child, the animal before it. */
export type Spot = readonly [number, number] | 'bed' | 'bank' | 'kid' | 'mate';
/** What an animal turns to once it stands. */
export type Face = readonly [number, number] | 'kid' | 'mate' | 'toy' | 'bank' | 'bed';
/** A small movement on top of a pose: a wagging tail, a shaken coat, a rump that wiggles before the leap, legs that kick, a head that turns right round. */
export type Over = 'wag' | 'shake' | 'wiggle' | 'kick' | 'around';

/** What one animal does for a while. */
export interface Act {
  readonly p: PoseName;
  readonly to?: Spot;
  /** Its pace on the way (m/s). */
  readonly v?: number;
  /** It gets there through the air, this high (m), over the whole beat; `loop`: round a loop this wide (m). */
  readonly hop?: number;
  readonly loop?: number;
  /** It runs round the den at this share of its room, the other way when negative. */
  readonly ring?: number;
  readonly face?: Face;
  readonly over?: Over;
}

/** Where a toy goes in a beat: in shares of the room with a height (m), or onto an animal's head; `hop`: in an arc; no size: put away. */
export interface Toss {
  readonly to?: readonly [number, number, number] | 'head' | 'bank' | 'bankend';
  readonly hop?: number;
  readonly gone?: boolean;
}

/** Some seconds of a game: what each animal does (the last one's part is for all after it), the toy, and where snow or water flies up. */
export interface Beat {
  readonly s: number;
  readonly who: readonly Act[];
  readonly toy?: Toss;
  readonly puff?: number;
}

/** The air as the animals feel it. */
export interface Air {
  readonly night: boolean;
  readonly wet: boolean;
  readonly snow: boolean;
  readonly windy: boolean;
  readonly season: Season;
}
export type Mood = 'rest' | 'sleep' | 'shelter';

/** A moment worth watching: what it takes, what it plays with, and its beats. */
export interface Scene {
  readonly name: string;
  readonly when: (a: Air, mood: Mood, bank: boolean) => boolean;
  readonly toy?: 'flutter' | 'leaf' | 'thing' | 'spout';
  readonly beats: readonly Beat[];
}

/** One family's life: what each does at rest (a list it goes through slowly), asleep and in the rain, where its beds are, and its games. */
export interface Life {
  readonly mood: (a: Air) => Mood;
  readonly rest: readonly (readonly Act[])[];
  readonly sleep: readonly Act[];
  readonly shelter: readonly Act[];
  readonly beds: readonly (readonly [number, number, number])[];
  readonly scenes: readonly Scene[];
}

const usual = (a: Air): Mood => (a.wet ? 'shelter' : a.night ? 'sleep' : 'rest');
const warm = (a: Air): boolean => a.season === 'spring' || a.season === 'summer';
const SHAKE: Act = { p: 'stand', over: 'shake' };
const HELLO: Act = { p: 'sit', to: [0.3, 0.62], v: 1.1, face: 'kid', over: 'wag' };

const FOX: Life = {
  mood: usual,
  rest: [
    [{ p: 'sit', to: [0.25, 0.6], face: 'kid' }, { p: 'stand', to: [0.5, 0.35], face: [0.9, 1] }, { p: 'lie', to: [0.35, 0.5], face: 'kid' }],
    [{ p: 'lie', to: [-0.5, 0.2], face: [-0.2, 1] }, { p: 'roll', face: [-1, 0.4], over: 'kick' }, { p: 'sit', to: [-0.45, 0.35], face: 'mate' }],
    [{ p: 'sleep', to: [0.02, 0.08], face: [0.3, 1] }, { p: 'peek', face: [0.3, 1] }],
  ],
  sleep: [{ p: 'sleep', to: 'bed', face: [0.5, 1] }],
  shelter: [{ p: 'huddle', to: 'bed', face: [0.1, 1] }],
  beds: [[-0.2, -0.06, 0], [0.16, 0.02, 0], [-0.02, 0.24, 0]],
  scenes: [
    {
      name: 'chase', when: (a, m) => m === 'rest' && !a.snow, beats: [
        { s: 1.7, who: [{ p: 'bow', to: [0.35, 0.5], v: 2.2, face: 'mate', over: 'wag' }, { p: 'stand', face: 'mate' }, { p: 'peek', face: 'mate' }] },
        { s: 0.55, who: [{ p: 'leap', hop: 0.45, to: [-0.05, 0.4] }, { p: 'leap', hop: 0.5, to: [-0.65, 0.05] }, { p: 'sit', face: 'mate' }] },
        { s: 4.6, who: [{ p: 'stand', ring: 0.78, v: 3.1 }, { p: 'stand', ring: 0.78, v: 3.5 }, { p: 'bow', face: 'mate', over: 'wag' }] },
        { s: 2.4, who: [{ p: 'stand', ring: -0.7, v: 3.3 }, { p: 'stand', ring: -0.7, v: 3.1 }, { p: 'stand', ring: -0.8, v: 2.8 }] },
        { s: 0.6, who: [{ p: 'bow', face: 'mate' }, { p: 'leap', hop: 0.8, to: 'mate' }, { p: 'sit', face: 'mate' }] },
        { s: 2.3, who: [{ p: 'roll', over: 'kick' }, { p: 'roll', over: 'kick' }, { p: 'bow', face: 'mate', over: 'wag' }] },
        { s: 1.1, who: [SHAKE, { p: 'sit', face: 'mate' }, { p: 'sit', face: 'mate' }] },
        { s: 3, who: [HELLO, { p: 'lie', to: [-0.45, 0.35], v: 1, face: 'kid' }, { p: 'lie', to: [-0.45, 0.35], v: 1, face: 'kid' }] },
      ],
    },
    {
      name: 'leaf', toy: 'leaf', when: (a, m) => m === 'rest' && !a.snow && (a.season === 'autumn' || a.windy), beats: [
        { s: 2.6, toy: { to: [0.3, 0.45, 0.06] }, who: [{ p: 'stalk', to: [-0.15, 0.3], v: 0.8, face: 'toy' }, { p: 'sit', face: 'toy' }] },
        { s: 1.5, who: [{ p: 'stalk', face: 'toy', over: 'wiggle' }, { p: 'stalk', face: 'toy' }] },
        { s: 0.6, toy: { to: [0.55, 0.3, 1.25] }, who: [{ p: 'leap', hop: 0.5, to: [0.3, 0.42] }, { p: 'stand', face: 'toy' }] },
        { s: 1, who: [{ p: 'reach', face: 'toy' }, { p: 'stalk', face: 'toy', over: 'wiggle' }], toy: { to: [0.45, 0.38, 1.45] } },
        { s: 0.7, toy: { to: [0.1, 0.55, 1.1] }, who: [{ p: 'stand', face: 'toy' }, { p: 'leap', hop: 0.9, to: [0.05, 0.5] }] },
        { s: 1.2, toy: { to: 'head' }, who: [{ p: 'sit', face: 'kid' }, { p: 'roll', over: 'kick' }] },
        { s: 2.6, toy: { to: 'head' }, who: [{ p: 'sit', face: 'kid' }, { p: 'sit', to: [-0.3, 0.4], v: 1.3, face: 'mate' }] },
        { s: 0.9, toy: { to: [0.5, 0.6, 0.05], hop: 0.5 }, who: [{ p: 'sit', over: 'shake' }, { p: 'sit', face: 'toy' }] },
        { s: 1.6, toy: { to: [0.9, 1, 1.6], gone: true }, who: [HELLO, { p: 'lie', to: [-0.45, 0.35], v: 1, face: 'toy' }] },
      ],
    },
    {
      name: 'butterfly', toy: 'flutter', when: (a, m) => m === 'rest' && warm(a) && !a.windy, beats: [
        { s: 2.6, toy: { to: [0.3, 0.3, 0.95] }, who: [{ p: 'sit', to: [0.25, 0.55], face: 'toy' }, { p: 'lie', face: 'toy' }] },
        { s: 1.6, toy: { to: 'head' }, who: [{ p: 'sit', face: 'kid' }, { p: 'stand', face: 'mate' }] },
        { s: 2.4, toy: { to: 'head' }, who: [{ p: 'sit', face: 'kid' }, { p: 'stalk', to: [-0.15, 0.5], v: 0.7, face: 'mate' }] },
        { s: 0.7, toy: { to: [-0.1, 0.5, 1.5] }, who: [{ p: 'sit', over: 'shake' }, { p: 'stalk', face: 'toy', over: 'wiggle' }] },
        { s: 0.6, toy: { to: [0.35, 0.3, 1.5] }, who: [{ p: 'stand', face: 'toy' }, { p: 'leap', hop: 0.8, to: [0.05, 0.45] }] },
        { s: 1.3, toy: { to: [0.5, 0.35, 1.4] }, who: [{ p: 'reach', face: 'toy' }, { p: 'reach', face: 'toy' }] },
        { s: 2, toy: { to: [1, 1.3, 2.6], gone: true }, who: [{ p: 'stand', face: 'toy' }, { p: 'sit', face: 'toy' }] },
        { s: 2, who: [HELLO, { p: 'lie', to: [-0.45, 0.35], v: 1, face: 'kid' }] },
      ],
    },
    {
      name: 'mouse', when: (a, m) => m === 'rest' && a.snow, beats: [
        { s: 2, who: [{ p: 'stalk', to: [-0.1, 0.3], v: 0.8, face: [0.5, 0.55] }, { p: 'sit', face: 'mate' }] },
        { s: 1.7, who: [{ p: 'stalk', face: [0.5, 0.55], over: 'wiggle' }, { p: 'sit', face: 'mate' }] },
        { s: 0.8, who: [{ p: 'leap', hop: 1.35, to: [0.5, 0.55] }, { p: 'stand', face: 'mate' }] },
        { s: 1.9, puff: 7, who: [{ p: 'dive', over: 'kick' }, { p: 'stalk', to: [0.1, 0.5], v: 1, face: 'mate' }] },
        { s: 1, puff: 5, who: [SHAKE, { p: 'stand', face: 'mate' }] },
        { s: 0.8, who: [{ p: 'sit', face: 'mate' }, { p: 'leap', hop: 1, to: [0.05, 0.75] }] },
        { s: 1.5, puff: 5, who: [{ p: 'sit', face: 'mate' }, { p: 'dive', over: 'kick' }] },
        { s: 2.6, who: [HELLO, { ...SHAKE, to: [-0.4, 0.42], v: 1.4 }] },
      ],
    },
    { name: 'turnover', when: (_, m) => m === 'sleep', beats: [
      { s: 2, who: [{ p: 'sleep', face: [0.5, 1] }, { p: 'peek', face: [0.5, 1] }] },
      { s: 2.2, who: [{ p: 'sleep', face: [0.5, 1] }, { p: 'bow', to: [0.3, 0.3], face: [0.5, 1] }] },
      { s: 2.6, who: [{ p: 'sleep', face: [0.5, 1] }, { p: 'sit', face: 'kid' }] },
      { s: 2.5, who: [{ p: 'sleep', face: [0.5, 1] }, { p: 'sleep', to: 'bed', face: [0.5, 1] }] },
    ] },
    { name: 'shake', when: (_, m) => m === 'shelter', beats: [
      { s: 1.6, who: [{ p: 'stand', to: [0.2, 0.3], v: 1.4, face: 'kid' }, { p: 'huddle', face: 'mate' }] },
      { s: 1.3, puff: 8, who: [SHAKE, { p: 'huddle', face: 'mate' }] },
      { s: 2, who: [{ p: 'sit', face: 'kid' }, { p: 'huddle', face: 'kid' }] },
      { s: 1.8, who: [{ p: 'huddle', to: 'bed', v: 1.8, face: [0.1, 1] }, { p: 'huddle', face: [0.1, 1] }] },
    ] },
  ],
};

const BEAR: Life = {
  // Under lying snow a bear sleeps the winter through.
  mood: (a) => (a.wet ? 'shelter' : a.night || a.snow ? 'sleep' : 'rest'),
  rest: [
    [{ p: 'sit', to: [0.3, 0.5], face: 'kid' }, { p: 'lie', to: [0.35, 0.45], face: [0.6, 1] }, { p: 'stand', to: [0.5, 0.3], face: 'bank' }],
    [{ p: 'lie', to: [-0.45, 0.15], face: [0, 1] }, { p: 'roll', face: [-1, 0.5], over: 'kick' }, { p: 'sit', to: [-0.4, 0.3], face: 'mate' }],
  ],
  sleep: [{ p: 'sleep', to: 'bed', face: [-0.2, 1] }, { p: 'sleep', to: 'bed', face: [0.6, 1] }],
  shelter: [{ p: 'huddle', to: 'bed', face: [0.2, 1] }],
  beds: [[-0.2, 0.02, 0], [0.24, 0.06, 0]],
  scenes: [
    { name: 'wrestle', when: (_, m) => m === 'rest', beats: [
      { s: 1.8, who: [{ p: 'bow', to: [0.3, 0.4], v: 1.8, face: 'mate', over: 'wag' }, { p: 'stand', to: [-0.3, 0.35], v: 1.6, face: 'mate' }] },
      { s: 1, who: [{ p: 'stand', to: [0.13, 0.4], v: 1.6, face: 'mate' }, { p: 'stand', to: [-0.13, 0.38], v: 1.6, face: 'mate' }] },
      { s: 2.4, who: [{ p: 'reach', face: 'mate', over: 'wiggle' }, { p: 'reach', face: 'mate', over: 'wiggle' }] },
      { s: 2.2, who: [{ p: 'roll', over: 'kick' }, { p: 'sit', face: 'mate' }] },
      { s: 2.8, who: [{ p: 'stand', ring: 0.75, v: 2.4 }, { p: 'stand', ring: 0.75, v: 2.6 }] },
      { s: 2, who: [{ p: 'sit', face: 'mate' }, { p: 'roll', over: 'kick' }] },
      { s: 1, who: [SHAKE, SHAKE] },
      { s: 2.5, who: [HELLO, { p: 'sit', to: [-0.4, 0.42], v: 1, face: 'kid' }] },
    ] },
    { name: 'fish', toy: 'thing', when: (_, m, bank) => bank && m === 'rest', beats: [
      { s: 2.4, who: [{ p: 'stand', to: 'bank', v: 1.3, face: 'bank' }, { p: 'sit', face: 'bank' }] },
      { s: 1.6, who: [{ p: 'stalk', face: 'bank' }, { p: 'stand', face: 'bank' }] },
      { s: 0.1, toy: { to: 'bank', gone: true }, who: [{ p: 'stalk', face: 'bank' }, { p: 'stand', face: 'bank' }] },
      { s: 1.1, toy: { to: 'bankend', hop: 1.5 }, who: [{ p: 'reach', face: 'toy' }, { p: 'stand', face: 'toy' }] },
      { s: 1.8, toy: { to: 'bankend', gone: true }, who: [{ p: 'sit', face: 'bank' }, { p: 'roll', over: 'kick' }] },
      { s: 1.1, toy: { to: 'bank', hop: 1.8 }, who: [{ p: 'reach', face: 'toy', over: 'wiggle' }, { p: 'sit', face: 'toy' }] },
      { s: 1, toy: { to: 'bank', gone: true }, who: [{ p: 'bow', face: 'bank' }, { p: 'sit', face: 'bank' }] },
      { s: 1.2, puff: 8, who: [SHAKE, { p: 'sit', face: 'mate' }] },
      { s: 2.4, who: [HELLO, { p: 'sit', to: [-0.4, 0.42], v: 1, face: 'kid' }] },
    ] },
    { name: 'dream', when: (_, m) => m === 'sleep', beats: [
      { s: 2.2, who: [{ p: 'sleep', face: [-0.2, 1], over: 'kick' }, { p: 'peek', face: [0.6, 1] }] },
      { s: 2.6, who: [{ p: 'sleep', face: [-0.2, 1] }, { p: 'sit', face: 'mate' }] },
      { s: 2.4, who: [{ p: 'peek', face: [-0.2, 1] }, { p: 'sleep', to: 'bed', face: [0.2, 1] }] },
      { s: 2, who: [{ p: 'sleep', face: [-0.2, 1] }, { p: 'sleep', face: [0.2, 1] }] },
    ] },
    { name: 'shake', when: (_, m) => m === 'shelter', beats: [
      { s: 1.6, who: [{ p: 'stand', to: [0.25, 0.35], v: 1.3, face: 'kid' }, { p: 'huddle', face: 'mate' }] },
      { s: 1.3, puff: 9, who: [SHAKE, { p: 'huddle', face: 'mate' }] },
      { s: 2.2, who: [{ p: 'huddle', to: 'bed', v: 1.5, face: [0.2, 1] }, { p: 'huddle', face: 'mate' }] },
    ] },
  ],
};

const DRAGON: Life = {
  mood: (a) => (a.wet || (a.snow && !a.night) ? 'shelter' : a.night ? 'sleep' : 'rest'),
  rest: [
    [{ p: 'sit', to: [0.3, 0.55], face: 'kid' }, { p: 'show', to: [0.45, 0.35], face: [0.3, 1] }, { p: 'lie', to: [0.35, 0.45], face: [0.5, 1] }],
    [{ p: 'lie', to: [-0.45, 0.15], face: [0.1, 1] }, { p: 'sleep', face: [0.1, 1] }, { p: 'sit', to: [-0.45, 0.3], face: 'mate' }],
  ],
  sleep: [{ p: 'sleep', to: 'bed', face: [0.7, 1] }, { p: 'sleep', to: 'bed', face: [-0.8, 0.6] }],
  shelter: [{ p: 'huddle', to: 'bed', face: [0.25, 1] }, { p: 'huddle', to: 'bed', face: [-0.15, 1] }],
  beds: [[-0.22, 0.02, 0], [0.24, 0.02, 0]],
  scenes: [
    { name: 'flight', when: (_, m) => m === 'rest', beats: [
      { s: 1.6, who: [{ p: 'show', to: [0.35, 0.35], v: 1.8, face: 'mate', over: 'wag' }, { p: 'stand', face: 'mate' }] },
      { s: 2.3, who: [{ p: 'leap', hop: 1.2, loop: 0.9, to: [-0.35, 0.55] }, { p: 'bow', face: 'mate', over: 'wag' }] },
      { s: 1, who: [{ p: 'bow', face: 'mate', over: 'wag' }, { p: 'show', face: 'mate' }] },
      { s: 2.6, who: [{ p: 'leap', hop: 1, loop: -1, to: [0.4, 0.5] }, { p: 'leap', hop: 1.35, loop: -1.1, to: [0, 0.3] }] },
      { s: 0.6, who: [{ p: 'bow', face: 'mate' }, { p: 'leap', hop: 0.6, to: 'mate' }] },
      { s: 2, who: [{ p: 'roll', over: 'kick' }, { p: 'roll', over: 'kick' }] },
      { s: 2.6, who: [HELLO, { p: 'show', to: [-0.4, 0.42], v: 1, face: 'kid' }] },
    ] },
    { name: 'spark', toy: 'thing', when: (a) => !a.wet && !a.night, beats: [
      { s: 1.6, who: [{ p: 'sit', to: [0.05, 0.45], v: 1.5, face: [0.7, 0.6] }, { p: 'sit', face: 'mate' }] },
      { s: 0.9, who: [{ p: 'reach', face: [0.7, 0.6] }, { p: 'stand', face: 'mate' }] },
      { s: 0.7, toy: { to: [0.62, 0.6, 0.12], hop: 0.5 }, who: [{ p: 'bow', face: [0.7, 0.6] }, { p: 'stand', face: 'toy' }] },
      { s: 1.3, who: [{ p: 'sit', face: 'toy' }, { p: 'stalk', to: [0.2, 0.25], v: 1.2, face: 'toy', over: 'wiggle' }] },
      { s: 0.6, toy: { to: [0.68, 0.45, 0.6], hop: 0.5 }, who: [{ p: 'stand', face: 'toy' }, { p: 'leap', hop: 0.6, to: [0.6, 0.6] }] },
      { s: 0.9, toy: { to: [0.6, 0.5, 1.5] }, who: [{ p: 'show', face: 'toy' }, { p: 'reach', face: 'toy' }] },
      { s: 1, toy: { to: [0.6, 0.5, 2.1], gone: true }, who: [{ p: 'sit', face: 'toy' }, { p: 'sit', face: 'toy' }] },
      { s: 2.4, who: [HELLO, { p: 'sit', to: [-0.4, 0.42], v: 1, face: 'kid' }] },
    ] },
    { name: 'tail', when: (_, m) => m === 'sleep', beats: [
      { s: 1.8, who: [{ p: 'sleep', face: [0.7, 1] }, { p: 'peek', face: [-0.8, 0.6] }] },
      { s: 1.6, who: [{ p: 'sleep', face: [0.7, 1] }, { p: 'stand', to: [0.3, 0.4], v: 1.4, face: [1, 0] }] },
      { s: 3.2, who: [{ p: 'peek', face: [0.7, 1] }, { p: 'stand', ring: 0.3, v: 1.9 }] },
      { s: 1.4, who: [{ p: 'peek', face: [0.7, 1] }, { p: 'roll', over: 'kick' }] },
      { s: 2.8, who: [{ p: 'sleep', face: [0.7, 1] }, { p: 'sleep', to: 'bed', face: [-0.8, 0.6] }] },
    ] },
    { name: 'wing', when: (_, m) => m === 'shelter', beats: [
      { s: 2.4, who: [{ p: 'show', face: [0.25, 1] }, { p: 'huddle', face: 'mate' }] },
      { s: 1.2, puff: 6, who: [{ p: 'stand', over: 'shake' }, { p: 'huddle', face: 'mate' }] },
      { s: 2.4, who: [{ p: 'huddle', face: [0.25, 1] }, { p: 'huddle', face: 'mate' }] },
    ] },
  ],
};

const OWL: Life = {
  // The night is an owl's day.
  mood: (a) => (a.wet ? 'shelter' : a.night ? 'rest' : 'sleep'),
  rest: [
    [{ p: 'stand', to: 'bed', face: 'kid' }, { p: 'sit', face: 'kid' }, { p: 'stand', face: [0.8, 0.6], over: 'around' }],
    [{ p: 'sit', to: 'bed', face: 'mate' }, { p: 'stand', face: [-0.6, 1] }, { p: 'show', face: [-0.3, 1] }],
  ],
  sleep: [{ p: 'sleep', to: 'bed', face: [0.3, 1] }, { p: 'sleep', to: 'bed', face: [-0.3, 1] }],
  shelter: [{ p: 'huddle', to: 'bed', face: [0.2, 1] }, { p: 'huddle', to: 'bed', face: [-0.2, 1] }],
  beds: [[0, 0, 0], [0, 0, 1]],
  scenes: [
    { name: 'glide', when: (_, m) => m === 'rest', beats: [
      { s: 1.4, who: [{ p: 'bow', face: 'kid' }, { p: 'stand', face: 'mate' }] },
      { s: 1, who: [{ p: 'show', face: [1, 1] }, { p: 'stand', face: 'mate' }] },
      { s: 6, who: [{ p: 'leap', hop: 0.9, loop: 3.6, to: 'bed' }, { p: 'stand', face: 'mate' }] },
      { s: 1.6, who: [{ p: 'show', face: [0.3, 1] }, { p: 'bow', face: 'mate' }] },
      { s: 5.2, who: [{ p: 'stand', face: 'mate' }, { p: 'leap', hop: 0.5, loop: -3, to: 'bed' }] },
      { s: 2.4, who: [{ p: 'sit', face: 'kid' }, { p: 'sit', face: 'kid' }] },
    ] },
    { name: 'moth', toy: 'flutter', when: (_, m) => m === 'rest', beats: [
      { s: 2.6, toy: { to: [0.3, 0.2, 1.7] }, who: [{ p: 'stand', face: 'toy' }, { p: 'stand', face: 'toy' }] },
      { s: 2.2, toy: { to: [-0.35, 0.35, 2.1] }, who: [{ p: 'sit', face: 'toy' }, { p: 'sit', face: 'toy' }] },
      { s: 3, toy: { to: [0.4, 0.5, 1.4] }, who: [{ p: 'stand', face: 'toy' }, { p: 'leap', hop: 0.3, loop: 2.6, to: 'bed' }] },
      { s: 1.6, toy: { to: 'head' }, who: [{ p: 'stand', face: 'kid' }, { p: 'stand', face: 'mate' }] },
      { s: 3, toy: { to: 'head' }, who: [{ p: 'sit', face: 'kid' }, { p: 'bow', face: 'mate' }] },
      { s: 2.4, toy: { to: [0.9, 0.8, 3.4], gone: true }, who: [{ p: 'show', face: 'toy' }, { p: 'stand', face: 'toy' }] },
    ] },
    { name: 'eye', when: (_, m) => m === 'sleep', beats: [
      { s: 1.6, who: [{ p: 'peek', face: 'kid' }, { p: 'sleep', face: [-0.3, 1] }] },
      { s: 3.4, who: [{ p: 'stand', face: [0.3, 1], over: 'around' }, { p: 'sleep', face: [-0.3, 1] }] },
      { s: 1.6, who: [{ p: 'bow', face: 'kid' }, { p: 'peek', face: [-0.3, 1] }] },
      { s: 2, who: [{ p: 'sleep', face: [0.3, 1] }, { p: 'sleep', face: [-0.3, 1] }] },
    ] },
    { name: 'fluff', when: (_, m) => m === 'shelter', beats: [
      { s: 1.4, puff: 5, who: [{ p: 'show', face: [0.2, 1], over: 'shake' }, { p: 'huddle', face: 'mate' }] },
      { s: 2.4, who: [{ p: 'huddle', face: 'mate' }, { p: 'huddle', face: 'mate' }] },
    ] },
  ],
};

const WHALE: Life = {
  mood: (a) => (a.night ? 'sleep' : 'rest'),
  rest: [
    [{ p: 'stand', to: [0.3, 0.35], v: 0.5, face: [1, 0.3] }, { p: 'sit', face: 'kid' }, { p: 'stand', to: [-0.35, 0.45], v: 0.5, face: [-1, 0.5] }],
    [{ p: 'stand', to: [-0.35, -0.25], v: 0.5, face: [-1, 0] }, { p: 'roll', face: [-1, 0.2], over: 'kick' }, { p: 'stand', to: [0.35, -0.3], v: 0.5, face: [1, 0.2] }],
  ],
  sleep: [{ p: 'sleep', to: [0.15, 0.2], v: 0.4, face: [1, 0.35] }, { p: 'sleep', to: [0.0, -0.3], v: 0.4, face: [1, 0.3] }],
  shelter: [{ p: 'stand' }],
  beds: [[0.15, 0.2, 0], [0, -0.3, 0]],
  scenes: [
    { name: 'breach', when: (_, m) => m === 'rest', beats: [
      { s: 1.6, who: [{ p: 'dive', to: [-0.7, 0.1], v: 1.6 }, { p: 'stand', to: [0.1, -0.6], v: 0.8, face: 'kid' }] },
      { s: 0.8, who: [{ p: 'dive' }, { p: 'sit', face: 'mate' }] },
      { s: 1.5, who: [{ p: 'leap', hop: 2.1, to: [0.55, 0.3] }, { p: 'sit', face: 'mate' }] },
      { s: 1.2, puff: 12, who: [{ p: 'dive', to: [0.8, 0.1], v: 1.4 }, { p: 'sit', face: 'mate' }] },
      { s: 1.4, who: [{ p: 'stand', to: [0.3, 0.4], v: 1.2, face: 'kid' }, { p: 'show', face: [1, 0] }] },
      { s: 3, who: [{ p: 'sit', face: 'kid' }, { p: 'stand', to: [-0.3, -0.2], v: 0.8, face: 'kid' }] },
    ] },
    { name: 'porpoise', when: (_, m) => m === 'rest', beats: [
      { s: 1.4, who: [{ p: 'stand', to: [-0.75, 0.3], v: 1.9, face: [1, 0.3] }, { p: 'stand', to: [-0.8, -0.35], v: 1.9, face: [1, 0] }] },
      { s: 0.95, who: [{ p: 'leap', hop: 0.95, to: [-0.15, 0.35] }, { p: 'dive', to: [-0.5, -0.35], v: 1.6 }] },
      { s: 0.95, who: [{ p: 'dive', to: [0.2, 0.3], v: 1.9 }, { p: 'leap', hop: 0.95, to: [0.1, -0.35] }] },
      { s: 0.95, who: [{ p: 'leap', hop: 0.95, to: [0.8, 0.1] }, { p: 'dive', to: [0.45, -0.35], v: 1.6 }] },
      { s: 1.6, who: [{ p: 'stand', to: [0.5, 0.45], v: 1.4 }, { p: 'leap', hop: 0.8, to: [0.75, -0.5] }] },
      { s: 2.6, who: [{ p: 'sit', face: 'kid' }, { p: 'stand', to: [-0.2, -0.2], v: 1.2, face: 'kid' }] },
    ] },
    { name: 'spout', toy: 'spout', when: () => true, beats: [
      { s: 1.6, who: [{ p: 'peek', to: [0.2, 0.3], v: 0.8, face: [1, 0.4] }, { p: 'peek' }] },
      { s: 1.5, toy: { to: 'head' }, who: [{ p: 'peek' }, { p: 'peek' }] },
      { s: 0.7, toy: { to: 'head', gone: true }, who: [{ p: 'peek' }, { p: 'peek' }] },
      { s: 2, who: [{ p: 'peek' }, { p: 'sleep' }] },
    ] },
    { name: 'slap', when: (a, m) => m === 'rest' && (a.wet || a.windy), beats: [
      { s: 1.3, who: [{ p: 'show', face: [1, 0.3] }, { p: 'stand', face: 'mate' }] },
      { s: 0.5, who: [{ p: 'bow' }, { p: 'stand', face: 'mate' }] },
      { s: 1.3, puff: 9, who: [{ p: 'show' }, { p: 'show', face: [-1, 0.2] }] },
      { s: 0.5, puff: 9, who: [{ p: 'bow' }, { p: 'bow' }] },
      { s: 2.4, who: [{ p: 'sit', face: 'kid' }, { p: 'stand', face: 'kid' }] },
    ] },
  ],
};

export const LIVES: Readonly<Record<BeastKind, Life>> = { fox: FOX, owl: OWL, bear: BEAR, dragon: DRAGON, whale: WHALE };
