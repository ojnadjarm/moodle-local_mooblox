import { CircleGeometry, Group, Mesh, MeshBasicMaterial, type PerspectiveCamera } from 'three';
import type { Model } from '../ui/creator/preview';
import type { Portrait, Sitter, View } from '../ui/creator/portraits';
import type { TileGroup } from '../ui/creator/tiles';
import { WATER_Y } from '../world/dressing';
import { WATER_ORDER } from '../world/water';
import type { Boat } from './boat';
import { encodeBoat, EXTRAS, FRONTS, HULLS, isBlank, PATTERNS, SAILS, TRIMS, TYPES, type BoatExtra, type BoatLook, type BoatType } from './boat-look';
import { PLANS } from './boat-model';
import { boatAt } from './boat-motion';

/** Words of the boatyard, by key. */
export const DEFAULT_YARD_STRINGS = {
  yard_title: 'Boatyard',
  yard_undo: 'Undo',
  yard_redo: 'Redo',
  yard_done: 'Done',
  yard_tab_boat: 'Boat',
  yard_tab_sail: 'Sail and flag',
  yard_tab_front: 'Front',
  yard_tab_extras: 'Extras',
  yard_sail: 'Sail',
  yard_flag: 'Flag',
  yard_draw: 'Draw your own',
  yard_hull: 'Boat colour',
  yard_sailc: 'Sail colour',
  yard_trim: 'Trim colour',
  yard_sailboat: 'Sailing boat',
  yard_outrigger: 'Outrigger',
  yard_paddle: 'Paddle boat',
  yard_plain: 'Plain',
  yard_stripes: 'Stripes',
  yard_half: 'Two colours',
  yard_checks: 'Checks',
  yard_drawing: 'Your drawing',
  yard_dragon: 'Dragon',
  yard_lanterns: 'Lanterns',
  yard_bunting: 'Bunting',
  yard_petbed: "Pet's bed",
};
export type YardStrings = Readonly<Record<keyof typeof DEFAULT_YARD_STRINGS, string>>;

/** What a tile looks at: `z` metres ahead of the boat's middle, `x` to its side. */
type Shot = View & { readonly z?: number; readonly x?: number };
const FRONT: Shot = { y: 1.8, size: 4.1, yaw: -0.95, z: 3.2 };
/** The whole boat, turned so that its sail shows. */
const whole = ({ type }: BoatLook): Shot => ({ y: 2.75, size: 8.2, yaw: { sailboat: -1.3, outrigger: -1.4, paddle: -0.7 }[type], above: 0.12 });
/** The mainsail, from its broad side. */
const SAIL: Readonly<Record<BoatType, Shot>> = {
  sailboat: { y: 3.3, size: 5.2, yaw: -2, z: -0.5 },
  outrigger: { y: 2.9, size: 5.4, yaw: -2, z: 0 },
  paddle: { y: 3.5, size: 4.6, yaw: -0.45, z: 0.6 },
};

/** Boats for the pictures on the tiles: one model, dressed for each. */
export class BoatSitters {
  private boat: Boat | null = null;
  private readonly root = new Group();

  constructor(private readonly make: () => Boat) {}

  portrait(look: BoatLook, shot: Shot): Portrait {
    return { view: shot, id: encodeBoat(look), model: async () => this.sit(look, shot) };
  }

  private sit(look: BoatLook, { x = 0, z = 0 }: Shot): Sitter {
    if (!this.boat) this.root.add((this.boat = this.make()).group);
    this.boat.setLook(look);
    this.boat.group.position.set(-x, 0, -z);
    return { root: this.root, dispose: () => undefined };
  }

  dispose(): void {
    this.boat?.dispose();
    this.boat = null;
  }
}

/** The boat on the turntable, afloat. */
export class BoatModel implements Model {
  readonly root = new Group();
  private readonly boat: Boat;
  private readonly state = boatAt(0, 0, 0);
  private readonly sea = new Mesh(new CircleGeometry(4.4, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x3fa4e4 }));
  private t = 0;

  constructor(make: () => Boat) {
    this.boat = make();
    this.sea.position.y = WATER_Y;
    this.sea.renderOrder = WATER_ORDER;
    this.root.add(this.boat.group, this.sea);
    this.update(0);
  }

  /** The turntable's `create`: the one boat, in `look`. */
  async create(look: BoatLook): Promise<Model> {
    this.boat.setLook(look);
    return this;
  }

  update(dt: number): void {
    this.t += dt;
    this.boat.update(this.state, this.t, dt);
  }

  /** The turntable lets go of a model it swaps; this one stays (`free`). */
  dispose(): void {}

  free(): void {
    this.boat.dispose();
    this.sea.geometry.dispose();
    this.sea.material.dispose();
  }
}

/** The whole boat, turning, in a stage of any shape. */
export function frameBoat(camera: PerspectiveCamera, w: number, h: number): void {
  const away = Math.max(3.9, 5.1 / (w / h)) / Math.tan((camera.fov * Math.PI) / 360);
  camera.position.set(0, WATER_Y + 2.5 + away * 0.2, away);
  camera.lookAt(0, WATER_Y + 2.4, 0);
}

/** What the boatyard's groups need to know and do. */
export interface YardDeps {
  readonly words: YardStrings;
  readonly sitters: BoatSitters;
  look(): BoatLook;
  keep(change: Partial<BoatLook>): void;
  /** To the drawing board. */
  draw(): void;
}

type Tiles = TileGroup<BoatLook>;
export type YardTab = 'boat' | 'sail' | 'front' | 'extras';

/** The picture tiles of each tab; the flag's own group is the drawing board. */
export function yardGroups({ words, sitters, look, keep, draw }: YardDeps): Readonly<Record<YardTab, Tiles>> {
  const tiles = <K extends 'type' | 'pattern' | 'front'>(field: K, ids: readonly BoatLook[K][], shot: (l: BoatLook) => Shot): Tiles['tiles'] =>
    ids.map((id) => ({
      name: words[`yard_${id}`],
      data: { part: field, option: id },
      drawn: id === 'drawing',
      on: () => look()[field] === id,
      pick: () => {
        keep({ [field]: id });
        if (id === 'drawing' && isBlank(look().flag)) draw();
      },
      portrait: (l) => sitters.portrait({ ...l, [field]: id }, shot({ ...l, [field]: id })),
    }));
  const colours = (field: 'hull' | 'sail' | 'trim', label: string, list: readonly number[]): Tiles['colours'] => ({
    label,
    swatches: list.map((colour, i) => ({ name: `${label} ${i + 1}`, colour, data: { part: field, option: String(colour) }, on: () => look()[field] === colour, pick: () => keep({ [field]: colour }) })),
  });
  const extra = (id: BoatExtra): Tiles['tiles'][number] => ({
    name: words[`yard_${id}`],
    data: { part: id },
    on: () => look()[id],
    pick: () => keep({ [id]: !look()[id] }),
    portrait: (l) => {
      const [x, y, z] = PLANS[l.type].pet;
      return sitters.portrait({ ...l, lanterns: false, bunting: false, petbed: false, [id]: true }, id === 'petbed' ? { y: y + 0.1, size: 2.4, yaw: z < -1 ? 0.6 : -0.8, above: 1.5, x, z } : whole(l));
    },
  });
  return {
    boat: { id: 'type', label: words.yard_tab_boat, tiles: tiles('type', TYPES, whole), colours: colours('hull', words.yard_hull, HULLS)! },
    sail: { id: 'sail', label: words.yard_sail, tiles: tiles('pattern', PATTERNS, (l) => SAIL[l.type]), colours: colours('sail', words.yard_sailc, SAILS)!, action: { label: words.yard_draw, shown: (l) => l.pattern === 'drawing', run: draw } },
    front: { id: 'front', label: words.yard_tab_front, tiles: tiles('front', FRONTS, () => FRONT), colours: colours('trim', words.yard_trim, TRIMS)! },
    extras: { id: 'extras', label: words.yard_tab_extras, several: true, tiles: EXTRAS.map(extra) },
  };
}
