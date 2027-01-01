/** What the weather does: `fair` is the rest between two spells. */
export type Sky = 'fair' | 'clouds' | 'wind' | 'rain' | 'snow';
export type Spell = Exclude<Sky, 'fair'>;
/** What the Weather House foretells: a sky, or a clear night. */
export type Sign = Sky | 'night';

/** A year in the world, in the order the seasons come. */
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

/** How often each season brings each spell: snow belongs to the winter, which has no rain. */
const SPELLS: Readonly<Record<Season, Readonly<Record<Spell, number>>>> = {
  spring: { clouds: 1, wind: 1.2, rain: 1.6, snow: 0 },
  summer: { clouds: 1.2, wind: 1, rain: 0.8, snow: 0 },
  autumn: { clouds: 0.8, wind: 2.2, rain: 1, snow: 0 },
  winter: { clouds: 0.7, wind: 0.6, rain: 0, snow: 2.6 },
};

/** Seconds: to the first spell, between two, one lasts; to the first dusk, from a dawn to the next dusk, from a dusk to its dawn; a season of play, its change; away from the game to still find the same weather, and the same season. */
export const PACE = {
  first: [70, 130],
  gap: [170, 330],
  spell: [110, 190],
  calmGap: 2.5,
  dusk: [400, 560],
  day: [780, 960],
  night: [440, 540],
  season: 1500,
  turn: 150,
  same: 600,
  visit: 1800,
} as const;
/** Seconds each part takes from nothing to full, and back. */
const EASE = { cloud: [50, 60], wind: [35, 50], rain: [25, 25], snow: [35, 35], lying: [95, 420], wet: [25, 120], dark: [200, 160], aurora: [40, 30] } as const;
/** The cloud it takes before anything falls, the share of spells that are wild, the wind of a fair day. */
const LOADED = 0.6;
const WILD = 0.14;
export const BREEZE = 0.4;
/** How dark a night gets for a player who asked for calm. */
export const CALM_NIGHT = 0.7;

/** What falls and blows at each spell's full strength. */
const AIM: Readonly<Record<Sky, { readonly cloud: number; readonly wind: number }>> = {
  fair: { cloud: 0, wind: BREEZE },
  clouds: { cloud: 0.85, wind: 0.5 },
  wind: { cloud: 0.25, wind: 1 },
  rain: { cloud: 1, wind: 0.65 },
  snow: { cloud: 0.95, wind: 0.3 },
};

/** All of the weather, as it is kept between two pages. */
const START = { season: 1, age: PACE.turn as number, sky: 'fair' as Sky, next: 'clouds' as Spell, left: PACE.first[0] as number, force: 1, cloud: 0, wind: BREEZE, rain: 0, snow: 0, lying: 0, wet: 0, night: false, turn: PACE.dusk[0] as number, dark: 0, aurora: 0 };
type State = typeof START;

/** localStorage key of the season and weather the player last saw. */
const KEPT = 'mooblox-climate';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * The one weather of the world, over the Lobby, every island and the sea: fair most of the time, a spell of clouds, wind, rain or snow
 * every few minutes, each coming and going over about a minute. A visit has a season. Snow falls only in winter and lies until it
 * has melted. A visit starts by day; after a good while it gets dark over minutes, and light again after a shorter while. Pure:
 * `climate-look.ts` shows it.
 */
export class Climate {
  /** The player asked for calm: rarer and gentler. */
  calm = false;
  /** A show's own sky over the weather: how dark it is, how much northern light and morning mist there is, how far the wind has dropped, how much of the rain hangs still; never kept. */
  readonly veil = { dark: 0, aurora: 0, mist: 0, lull: 0, hang: 0 };
  /** The hour stands still: it gets no darker and no lighter. */
  dwell = false;
  /** When this visit began (ms); the same after a reload. */
  visit = 0;
  private readonly veiled: State = { ...START };
  private at: State = { ...START };
  private store: Store | null = null;
  private saved = 0;
  private opened = false;

  constructor(private readonly rand: () => number = Math.random) {}

  /** Takes up the weather `store` kept: as it was after a reload, the next season for a new visit. Only the first call counts. */
  open(store: Store | null, now = Date.now()): void {
    if (this.opened) return;
    this.opened = true;
    this.store = store;
    const kept = read(store);
    const away = kept ? (now - kept.seen) / 1000 : Infinity;
    this.visit = now;
    if (kept && away < PACE.same) {
      this.visit = kept.visit ?? now;
      this.at = kept.at;
      return;
    }
    const season = kept ? (kept.at.season + (away < PACE.visit ? 0 : 1)) % SEASONS.length : SEASONS.indexOf('autumn');
    this.at = { ...START, season, left: this.between(PACE.first), turn: this.between(PACE.dusk) };
    this.at.next = this.draw(null);
  }

  /** Advances by `dt` seconds of play; `busy`: a menu is open, nothing starts now. */
  step(dt: number, busy: boolean, now = Date.now()): void {
    if (dt <= 0) return;
    const s = this.at;
    s.age += dt;
    s.left -= dt;
    if (s.left <= 0 && s.sky !== 'fair') this.rest(s.sky);
    else if (s.left <= 0 && !busy) this.begin();
    s.turn -= dt;
    if (s.turn <= 0 && !busy) {
      s.night = !s.night;
      s.turn = s.night ? this.between(PACE.night) : this.between(PACE.day) * (this.calm ? PACE.calmGap : 1);
    }
    const soft = this.calm ? 0.55 : 1;
    const aim = AIM[s.sky];
    const falls = (kind: Sky): number => (s.sky === kind && s.cloud > LOADED ? s.force * soft : 0);
    s.rain = ease(s.rain, falls('rain'), dt, EASE.rain);
    s.snow = ease(s.snow, falls('snow'), dt, EASE.snow);
    // The clouds stay until the last drop is down.
    s.cloud = ease(s.cloud, s.rain + s.snow > 0.05 ? Math.max(aim.cloud, 0.9) : aim.cloud, dt, EASE.cloud);
    s.wind = ease(s.wind, BREEZE + (aim.wind - BREEZE) * soft * (aim.wind > BREEZE ? s.force : 1), dt, EASE.wind);
    // It does not melt in the dark.
    s.lying = s.snow > 0.1 ? ease(s.lying, 1, dt, EASE.lying) : ease(s.lying, 0, dt * (1 - s.dark), EASE.lying);
    s.wet = ease(s.wet, s.rain > 0.1 ? 1 : 0, dt, EASE.wet);
    if (!this.dwell) s.dark = ease(s.dark, s.night ? (this.calm ? CALM_NIGHT : 1) : 0, dt, EASE.dark);
    s.aurora = ease(s.aurora, this.season === 'winter' && s.dark > 0.65 && s.cloud < 0.3 && s.sky === 'fair' ? soft : 0, dt, EASE.aurora);
    this.saved += dt;
    if (this.saved > 5) this.save(now);
  }

  get now(): Readonly<State> {
    return this.at;
  }

  /** The weather as the sky shows it: clear and dark under a show's night, its wind as far down as a lull takes it. */
  get seen(): Readonly<State> {
    const { dark, aurora, lull, hang } = this.veil;
    if (!dark && !aurora && !lull && !hang) return this.at;
    const s = this.at;
    const dry = 1 - dark;
    return Object.assign(this.veiled, s, { dark: Math.max(s.dark, dark), aurora: Math.max(s.aurora, aurora), cloud: s.cloud * dry, rain: s.rain * dry * (1 - hang), snow: s.snow * dry, wind: s.wind * (1 - lull) });
  }

  get season(): Season {
    return SEASONS[this.at.season]!;
  }

  /** The season before this one, and how far this one has come in (0..1). */
  get turning(): { readonly from: Season; readonly k: number } {
    return { from: SEASONS[(this.at.season + 3) % 4]!, k: smooth(this.at.age / PACE.turn) };
  }

  /** What comes next, whichever is sooner: the spell drawn ahead or the fair sky after one, nightfall or the day. */
  get forecast(): Sign {
    const { sky, next, left, turn, night } = this.at;
    if (turn < left) return night ? 'fair' : 'night';
    return sky === 'fair' ? next : night ? 'night' : 'fair';
  }

  /** Snow falls or still lies. */
  get cold(): boolean {
    return this.at.snow > 0 || this.at.lying > 0.02 || this.at.sky === 'snow';
  }

  /** Something falls. */
  get falling(): boolean {
    return this.at.rain > 0 || this.at.snow > 0;
  }

  private begin(): void {
    const s = this.at;
    s.sky = s.next;
    s.force = this.rand() < WILD ? 1.35 : 0.6 + this.rand() * 0.4;
    s.left = this.between(PACE.spell);
  }

  /** A spell is over: fair weather, in the next season when this one has had its time and nothing of it is still coming down. */
  private rest(last: Sky): void {
    const s = this.at;
    s.sky = 'fair';
    if (s.age > PACE.season && last !== 'rain' && last !== 'snow') {
      s.season = (s.season + 1) % SEASONS.length;
      s.age = 0;
    }
    s.next = this.draw(last);
    s.left = this.between(PACE.gap) * (this.calm ? PACE.calmGap : 1);
  }

  /** A spell of this season, never the last one again. */
  private draw(last: Sky | null): Spell {
    const pool = (Object.entries(SPELLS[this.season]) as [Spell, number][]).filter(([k]) => k !== last);
    let r = this.rand() * pool.reduce((t, [, w]) => t + w, 0);
    return (pool.find(([, w]) => (r -= w) < 0) ?? pool.find(([, w]) => w > 0)!)[0];
  }

  private between([lo, hi]: readonly [number, number]): number {
    return lo + this.rand() * (hi - lo);
  }

  private save(now: number): void {
    this.saved = 0;
    try {
      this.store?.setItem(KEPT, JSON.stringify({ seen: now, visit: this.visit, at: this.at }));
    } catch {
      this.store = null;
    }
  }
}

/** The weather of this page, the same one from place to place. */
export const climate = new Climate();

const ease = (v: number, to: number, dt: number, [up, down]: readonly [number, number]): number => (v < to ? Math.min(to, v + dt / up) : Math.max(to, v - dt / down));
/** 0..1 without a kink at either end. */
export const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** What `store` kept, null when there is nothing or it makes no sense. */
function read(store: Store | null): { seen: number; visit?: number; at: State } | null {
  try {
    const { seen, visit, at } = JSON.parse(store?.getItem(KEPT) ?? 'null') as { seen: number; visit?: number; at: State };
    const sane = Number.isFinite(seen) && Object.entries(START).every(([k, v]) => typeof at[k as keyof State] === typeof v) && at.sky in AIM && at.next in SPELLS.summer && SEASONS[at.season];
    return sane ? { seen, ...(Number.isFinite(visit) ? { visit: visit! } : {}), at } : null;
  } catch {
    return null;
  }
}
