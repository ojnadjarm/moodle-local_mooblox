import type { Object3D } from 'three';
import type { AudioEngine } from '../audio/engine';
import type { Destination } from '../domain/destination';
import type { EarnedPart } from '../domain/rewards';
import type { WorldData } from '../domain/types';
import type { Pointing } from '../interaction/pointing';
import type { Outfitter } from '../player/attachments';
import type { AvatarKit } from '../player/avatar-kit';
import type { Controls } from '../player/controls';
import type { ChartLink } from '../sea/chart-world';
import type { LaidOut } from '../sea/course-dressing';
import type { FarClear, FarIsles } from '../sea/far-isles';
import type { Find } from '../sea/pickups';
import type { Harbour } from '../sea/ports';
import type { DemoPhase } from '../sea/sea-demo';
import type { SeaEvents, SeaIsland } from '../sea/sea-life';
import type { SeaMap } from '../sea/sea-map';
import type { LightAt } from '../sea/mark-light';
import type { Way } from '../sea/way';
import type { PhenomenonKind } from '../sea/weather-plan';
import type { AwayHops } from '../travel/away';
import type { AwayRow } from '../travel/teleport-model';
import type { Bag } from '../ui/bag';
import type { Settings } from '../ui/settings';
import type { Dressing, HomeFixtures } from '../world/dressing';
import type { HallwayLog } from '../world/hallway';
import type { HomeSignText } from '../world/home-sign';
import type { HomeLand } from '../world/island-builder';
import type { Island } from '../world/coast';
import type { Circle, WorldLayout } from '../world/layout';
import type { LookPalette } from '../world/look';
import type { ModelLibrary } from '../world/model-library';
import type { Stage } from '../world/stage';
import type { PlayerRig, WorldView } from './app';

/** What the sea needs from its host page. */
export interface SeaDeps {
  readonly world: WorldData;
  readonly models: ModelLibrary;
  readonly assets: string;
  /** Stored `local_mooblox_avatar`, `local_mooblox_sound` and boat preferences. */
  readonly avatar: string;
  readonly sound: string;
  readonly boat: string;
  readonly savePreference: (name: string, value: string) => Promise<void>;
  /** Forget woken islands, lit guardians and treasures (dev). */
  readonly fresh?: boolean;
  /** The course already being laid out in the build worker; laid out here when left out or null (no worker). */
  readonly laid?: Promise<LaidOut | null>;
  /** Start in the boat off the home port, heading for island `to`; `autopilot` sails it there, docks and goes ashore (measures, shots). */
  readonly start?: { readonly to: number; readonly autopilot: boolean };
  /** Where the sea memory and the logbook live (the course's sea preference); localStorage when left out. */
  readonly store?: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** The page's sound engine (the course world's sound); the sea runs its own when left out (dev). */
  readonly audio?: () => AudioEngine | null;
  /** Lang strings of the screen. */
  readonly strings?: Readonly<Record<string, string>>;
  /** The course gained or lost islands (sections): the sea cannot lay them out live; gets the section of the island the kid is on. */
  readonly restructured?: (sectionId: number | null) => void;
  /** Start on this spot of the island of a section (0: the central island), the boat moored at its port (a course built again). */
  readonly stay?: SeaStay;
  /** Runs inside the course page beside its HUD (book, rewards, sound, avatar): the sea HUD moves out of their way. */
  readonly course?: boolean;
  /** Start on the home port's quay facing the sea, the boat moored below (the hub). */
  readonly quay?: boolean;
  /** The home island's name on its arch (the course's name from `homeSigns`, else 'Home', when left out). */
  readonly homeName?: string;
  /** The course main island's signs: the course's name over its gateway, its two small shops' names (none: no signs). */
  readonly homeSigns?: HomeSignText;
  /** Ground kept free of the designer's dressing round the home port (the hub's own fixtures stand there). */
  readonly clear?: (home: Harbour) => readonly Circle[];
  /** The arches the horizon makes way for, read every frame. */
  readonly farClear?: () => FarClear;
  /** Holding E (long press) on a port's Dock prompt marks that island (the island's index). */
  readonly markIsland?: (island: number) => void;
  /** The student's choice of controls. */
  readonly controls?: Controls;
  /** Rocks off the home port the boat sails round (the feet of the hub's course arches); read every frame, so the list may change. */
  readonly rocks?: (home: Harbour) => readonly Circle[];
  /** The chart's world level and marking (L7); the course chart alone when left out. */
  readonly chart?: ChartLink;
  /** The home island built by its own plan instead of the course designer (the hub; a world of that one island). */
  readonly home?: HomeIsland;
  /** Arrived by a keeper's hop: start beside the keeper of this section's island (0: the central island), the boat moored there. */
  readonly keeper?: number;
  /** The keeper's hops beyond this sea (the hub, other courses and their islands). */
  readonly away?: AwayHops;
}

/** A spot on an island, kept across a rebuild of the course: the island's section (0: the central island, -n: the nth further plaza), the offset from its centre and the facing. */
export interface SeaStay {
  readonly section: number;
  readonly dx: number;
  readonly dz: number;
  readonly yaw: number;
}

/** A home island of its own: the radius its port stands on, and round that port all its land, its ground and its dressing. */
export interface HomeIsland {
  readonly radius: number;
  shape(port: Harbour): Island;
  land(port: Harbour): HomeLand;
  design(layout: WorldLayout, port: Harbour, palette: LookPalette): Dressing;
}

/** The sea as the course world: the `WorldView` and player the course modules wire onto, plus the sea's own handle. */
export interface SeaRig {
  readonly view: WorldView;
  readonly player: PlayerRig;
  readonly sea: SeaView;
  readonly avatars: AvatarKit;
  readonly outfitter: Outfitter;
}

/** The student's mark as the sea reads it each frame. */
export interface OwnAim {
  mark(): { readonly dest: Destination; readonly name: string; readonly at?: { readonly x: number; readonly z: number; readonly near: number } } | null;
}

/** The running sea, exposed on `window.mooblox` for the headless checks. */
/** The finish show as the course sees it: what else answers a finished section waits for it. */
export interface SeaFinish {
  /** One is waiting for its moment or running. */
  readonly pending: boolean;
  /** The one running and where it has got to (probes). */
  readonly show: { readonly t: number; readonly at: Readonly<Record<string, number>>; readonly on: boolean; readonly from?: number; readonly to?: number } | null;
  /** Whether the course has room for one now: no card, no reward, no crossing. */
  ready: () => boolean;
  /** The island the last show opened, or null. */
  island: number | null;
}

export interface SeaView {
  readonly stage: Stage;
  readonly hallway: HallwayLog;
  readonly islands: readonly SeaIsland[];
  readonly boat: { readonly x: number; readonly z: number; readonly yaw: number; readonly speed: number };
  readonly mode: string;
  /** A Go there autopilot holds the helm. */
  readonly autopilot: boolean;
  /** Where the kid on foot stands, or the grass they came from while the sea is out. */
  readonly stand: { readonly x: number; readonly z: number };
  /** The island the kid is on or last left (its port is where Go there boards). */
  readonly current: number;
  readonly frames: number;
  readonly pops: number;
  readonly events: SeaEvents;
  readonly counts: Readonly<Record<string, number>>;
  /** One port per island (shots and probes). */
  readonly ports: readonly Harbour[];
  /** What the running sea was built with: ports, and those of the home island (1). */
  readonly built: { readonly ports: number; readonly hubPorts: number };
  /** Whether island `index` is drawn now: false while it is still hidden in the sea haze. */
  drawn(index: number): boolean;
  /** Puts the boat at (x, z) heading `yaw`, under way at `speed` m/s (a portal crossing; dev, shots). */
  place(x: number, z: number, yaw: number, speed?: number): void;
  /** The student's own mark: its destination, name and, beyond this sea, the spot standing for it. */
  setAim(aim: OwnAim | null): void;
  /** Go there to open water: on foot the kid walks to the port and boards, then the autopilot sails to `stop` m short of (x, z); `skip` replaces Skip (offered once ready). */
  sailTo(x: number, z: number, stop: number, skip?: GateSkip): boolean;
  /** Go there to island `index`: the voyage docks at its port and lands the kid (false when already there or not free to sail). */
  sailToIsland(index: number): boolean;
  /** Fireworks over (x, z) (an unlock). */
  celebrate(x: number, z: number): void;
  /** The student got to their mark: sparkles round them and "You made it!". */
  arrived(): void;
  /** Holds sky tint `index`, or lets go of it with null. */
  tint(index: number | null): void;
  /** The light over the student's own mark and the way to it (probes). */
  readonly own: { readonly light: (LightAt & { readonly on: number; readonly activity: number | null }) | null; readonly way: Way };
  openYard(open: boolean): void;
  /** Opens the boatyard to draw; `done` runs once it is closed. */
  draw(done: () => void): void;
  /** Frees the boatyard's own picture of the boat (the place is left). */
  closeYard(): void;
  /** Where a pet rides while the kid is in the boat, else null. */
  petPerch(): Object3D | null;
  /** The student's bag. */
  readonly bag: Bag;
  readonly settings: Settings;
  openMap(open: boolean): void;
  openJournal(open: boolean): void;
  /** Clicks and taps on the world (probes). */
  readonly pointing: Pointing;
  /** The course's rewards are on or off: the HUD counter row, or only the finds so far. */
  setRewards(on: boolean): void;
  /** The boat parts to earn that the boatyard shows. */
  setEarned(parts: readonly EarnedPart[]): void;
  setLook(look: string): void;
  fish(): void;
  /** Where the chart's treasures lie (dev and probes). */
  readonly treasures: readonly { x: number; z: number }[];
  /** The floating finds (stars, chests, bottles) and whether each is taken (probes). */
  readonly finds: readonly Find[];
  /** Runs the named surprise as soon as it fits (dev and probes). */
  surprise(name: string): void;
  /** Starts a weather feature off the bow now, or holds a sky tint ('tint-0'..'tint-2') (dev and shots). */
  weather(kind: string): void;
  /** Starts a sea phenomenon ahead of the bow now (dev and shots). */
  phenomenon(kind: PhenomenonKind): boolean;
  /** Starts a rare moment now (dev and probes). */
  rareMoment(id: string): void;
  /** The rare moment running, or null (probes). */
  readonly rare: string | null;
  /** The rainbow keepers (one per island), the hop running and a hop started from the kid's spot (probes). */
  readonly keepers: { readonly count: number; readonly running: { readonly to: number; readonly phase: string } | null; open(): void; hop(island: number): boolean; away(row: AwayRow): boolean; built(island: number): boolean };
  /** The keeper's Next marker: the marked activity, whether its beam stands in the world, and marking by hand (probes). */
  readonly marker: { readonly activity: number | null; readonly shown: boolean; mark(id: number): boolean };
  /** What the sky and the sea show now, and where the Demo is (`?seademo=1`) (probes). */
  readonly show: { readonly sky: string | null; readonly sea: string | null; readonly swell: number; readonly demo: { readonly phase: DemoPhase; readonly index: number } | null };
  /** The course main island's name gateway and small shops (their door spots open the customisers), or null. */
  readonly home: HomeFixtures | null;
  /** The chart (probes). */
  readonly chart: SeaMap;
  readonly finish: SeaFinish;
  /** The far isles, null under `?farisles=0` (probes). */
  readonly far: FarIsles | null;
}

/** A Go there to an arch: Skip is offered once `ready`, and runs `run` (the crossing) instead of setting the boat down. */
export interface GateSkip {
  ready(): boolean;
  run(): void;
}
