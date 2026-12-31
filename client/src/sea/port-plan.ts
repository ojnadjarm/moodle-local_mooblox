import type { LookPalette } from '../world/look';
import type { WorldLayout } from '../world/layout';
import type { BeastKind } from '../world/beasts';
import { portArt, type PortArt } from './port-art';
import { harbours, portSites, type Harbour } from './ports';
import type { PortSite } from '../world/dressing';

/** One port per island: where it lies, its harbour and its art. A course that changes shape moves only the ports it has to. */
export class PortPlan {
  readonly sites: PortSite[];
  readonly ports: Harbour[];
  private readonly drawn: PortArt[] = [];

  constructor(layout: WorldLayout) {
    this.sites = portSites(layout);
    this.ports = harbours(layout, this.sites);
  }

  /** Every port's art, drawn once: `named` tells which arches carry a board, `beast` whose head stands on them. */
  arts(palette: LookPalette, named: (island: number) => boolean, beast: (island: number) => BeastKind | undefined): readonly PortArt[] {
    this.ports.forEach((h, i) => (this.drawn[i] ??= portArt(h, palette, named(i), beast(i))));
    return this.drawn;
  }

  /** Lays the ports of islands `fresh` for the new layout; one that stays put keeps its art, one that moves stays the same object. */
  relay(layout: WorldLayout, fresh: readonly number[]): void {
    const sites = portSites(layout);
    const next = harbours(layout, sites);
    for (const i of fresh) {
      this.sites[i] = sites[i]!;
      const [was, now] = [this.ports[i], next[i]!];
      if (was && was.x === now.x && was.z === now.z && was.yaw === now.yaw && was.radius === now.radius) continue;
      if (was) Object.assign(was, now);
      else this.ports[i] = now;
      delete this.drawn[i];
    }
  }
}
