import type { Material } from 'three';
import type { AvatarFactory } from '../player/avatar-kit';
import { WAVE } from '../player/idle-acts';
import { keeperPoint, type Harbour } from '../sea/ports';
import { makeKeeper, umbrellaGeometry, type Keeper } from './keeper';

/** Metres within which the keeper waves (re-armed past `again`), offers the menu, and animates at all. */
export const KEEPER_REACH = { wave: 6, again: 10, talk: 3, live: 45 } as const;
/** Umbrella spin (rad/s) idle and while casting. */
const SPIN = { idle: 0.6, cast: 14 } as const;

/** The rainbow keepers, one on every island's quay: they wave at the kid, offer the hop menu up close, twirl while casting. */
export class Teleporter {
  private readonly waved: boolean[];
  /** ROUGH: how each keeper faces when nobody is near. */
  private readonly rest = new Map<Keeper, number>();
  /** The keeper casting a hop, or null. */
  casting: Keeper | null = null;

  private constructor(
    private readonly all: Keeper[],
    private readonly umbrella: ReturnType<typeof umbrellaGeometry>,
  ) {
    this.waved = all.map(() => false);
  }

  get keepers(): readonly Keeper[] {
    return this.all;
  }

  /** One keeper per port, placed from the port's own frame. */
  static async create(avatars: AvatarFactory, ports: readonly Harbour[], material: Material, add: (k: Keeper) => void): Promise<Teleporter> {
    const umbrella = umbrellaGeometry();
    const keepers = await Promise.all(ports.map((h) => makeKeeper(avatars, h.island, keeperPoint(h), umbrella, material)));
    for (const k of keepers) add(k);
    return new Teleporter(keepers, umbrella);
  }

  /** Keepers for more ports (islands that came into the course). */
  async more(avatars: AvatarFactory, ports: readonly Harbour[], material: Material, add: (k: Keeper) => void): Promise<void> {
    const keepers = await Promise.all(ports.map((h) => makeKeeper(avatars, h.island, keeperPoint(h), this.umbrella, material)));
    for (const k of keepers) {
      add(k);
      this.all.push(k);
      this.waved.push(false);
    }
  }

  /** The keeper of island `i`. */
  at(i: number): Keeper | undefined {
    return this.keepers.find((k) => k.island === i);
  }

  /** The keeper within talking reach of (x, z), nearest first, and its distance. */
  near(x: number, z: number): { keeper: Keeper; metres: number } | null {
    let best: { keeper: Keeper; metres: number } | null = null;
    for (const k of this.keepers) {
      const p = k.avatar.root.position;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= KEEPER_REACH.talk && (!best || d < best.metres)) best = { keeper: k, metres: d };
    }
    return best;
  }

  /** Shows a keeper only while its island shows; animates the ones near (x, z): a wave on approach, the umbrella turning. */
  update(dt: number, x: number, z: number, shows: (island: number) => boolean): void {
    this.keepers.forEach((k, i) => {
      const root = k.avatar.root;
      root.visible = shows(k.island);
      const d = Math.hypot(root.position.x - x, root.position.z - z);
      if (!root.visible || d > KEEPER_REACH.live) return;
      // His place is reached from the boat and from the sky: he turns to whoever is near.
      if (!this.rest.has(k)) this.rest.set(k, root.rotation.y);
      const to = d <= KEEPER_REACH.again ? Math.atan2(x - root.position.x, z - root.position.z) : this.rest.get(k)!;
      root.rotation.y += Math.atan2(Math.sin(to - root.rotation.y), Math.cos(to - root.rotation.y)) * Math.min(1, dt * 4);
      if (d <= KEEPER_REACH.wave && !this.waved[i]) this.waved[i] = k.avatar.emote(WAVE);
      else if (d > KEEPER_REACH.again) this.waved[i] = false;
      k.umbrella.rotation.y += dt * (this.casting === k ? SPIN.cast : SPIN.idle);
      k.avatar.update(dt);
    });
  }

  dispose(): void {
    this.umbrella.dispose();
    for (const k of this.keepers) {
      k.avatar.root.removeFromParent();
      k.avatar.dispose();
    }
  }
}
