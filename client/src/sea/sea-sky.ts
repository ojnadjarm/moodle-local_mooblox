import { climate } from '../world/climate';
import type { BoatHooks } from './phenomenon';
import { Phenomena } from './phenomena';
import { DEMO_FLAG, SeaDemo } from './sea-demo';
import type { SeaEnv } from './sea-life';
import type { SeaMesh } from './swell';
import { Weather, type SkyLights, type WeatherWorld } from './weather';
import type { WeatherLevel } from './weather-plan';

/** localStorage key of the kid's weather choice (`lots` or `calm`). */
const PREFERENCE = 'mooblox-sea-weather';

/** What happens in the sky and on the open sea, and when: the weather, the big moments, the Demo (`?seademo=1`) and the kid's calm or lots. */
export class SeaSky {
  readonly weather: Weather;
  readonly phenomena: Phenomena;
  readonly demo: SeaDemo | null;
  /** The logbook's switch. */
  readonly choice: { readonly level: () => WeatherLevel; readonly set: (level: WeatherLevel) => void };
  private readonly ports: { x: number; z: number }[];

  constructor(env: SeaEnv, lights: SkyLights, root: HTMLElement, place: Omit<WeatherWorld, 'busy'>, hooks: BoatHooks, water: SeaMesh, o: { readonly seed: number; readonly store: Pick<Storage, 'getItem' | 'setItem'> | null }) {
    this.ports = [...place.ports];
    // The sky may change while a sea moment runs (the storm brings its own sky).
    const world: WeatherWorld = { islands: place.islands, ports: this.ports, target: () => place.target(), busy: () => env.pacer.held };
    // Reduce effects: the kid's logbook choice, else the device's reduced-motion setting.
    const saved = o.store?.getItem(PREFERENCE);
    const calm = saved ? saved === 'calm' : window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    climate.calm = calm;
    climate.open(o.store);
    this.weather = new Weather(env, world, calm ? 'calm' : 'lots', o.seed, lights);
    this.phenomena = new Phenomena(env, this.weather.plan, world, this.weather, hooks, water);
    this.demo = new URLSearchParams(location.search).get(DEMO_FLAG) === '1' ? new SeaDemo(root, this.phenomena, this.weather, env.pacer) : null;
    this.choice = {
      level: () => this.weather.level,
      set: (level) => {
        this.weather.level = level;
        climate.calm = level === 'calm';
        o.store?.setItem(PREFERENCE, level);
      },
    };
  }

  /** A new island's port, kept clear like the others. */
  addPort(mouth: { x: number; z: number }): void {
    this.ports.push(mouth);
  }
}
