import { Group } from 'three';
import type { Activity, WorldData } from '../domain/types';
import { ActivityInteraction } from '../interaction/activity-interaction';
import type { OpenerRegistry } from '../interaction/opener';
import type { Pointing, PointTarget } from '../interaction/pointing';
import type { MoodleGateway } from '../moodle/gateway';
import type { CourseStore } from '../state/course-store';
import { AccessClock } from '../state/access-clock';
import { CourseSync } from '../state/course-sync';
import { nextActivity } from '../domain/next-step';
import { completionToggle } from '../ui/completion-toggle';
import { FrameGate } from '../perf/frame-gate';
import { gpuName } from '../perf/gpu';
import { isTier, pickTier, type QualityTier } from '../perf/quality';
import { Steady } from '../perf/steady';
import type { AvatarFactory, AvatarLook } from '../player/avatar-kit';
import { FollowCamera } from '../player/follow-camera';
import { GuidedWalk, type Waypoint } from '../player/guided-walk';
import { GatedInput } from '../player/input';
import { MouseLook } from '../player/mouse-look';
import { Player } from '../player/player';
import type { Plot, WorldLayout } from '../world/layout';
import { type Dressing } from '../world/dressing';
import { CompositeCollider } from '../player/composite-collider';
import { MaterialKit } from '../world/material-kit';
import { PropsLayer } from '../world/props/props-layer';
import { Panel } from '../ui/panel';
import { ActivityPrompt } from '../ui/prompt';
import { AvatarPicker, type AvatarPickerStrings } from '../ui/avatar-picker';
import { BookController } from '../ui/book-controller';
import { LookTip } from '../ui/look-tip';
import type { Bag } from '../ui/bag';
import type { Settings } from '../ui/settings';
import { Controls } from '../player/controls';
import { DEFAULT_SCREEN_STRINGS } from '../ui/screen-strings';
import { plotRoute, STAND_OFF } from '../world/plot-route';
import { islandGrid, WalkGrid } from '../world/walk-grid';
import type { LandPacer } from '../world/land-pacer';
import type { Ground } from '../world/fauna/fauna';
import type { HomeWorks } from '../world/clockwork';
import { Stage } from '../world/stage';
import { HallwayLog } from '../world/hallway';

/** Runs after a structural rebuild with the old and the new layout. */
export type RebuildListener = (before: WorldLayout, after: WorldLayout) => void;

/** The running world, handed to later wiring (player, UI) and to the dev page. */
export interface WorldView {
  readonly world: WorldData;
  readonly layout: WorldLayout;
  readonly stage: Stage;
  readonly gate: FrameGate;
  readonly islands: Group;
  readonly props: PropsLayer;
  readonly kit: MaterialKit;
  /** The tier the page runs at. */
  readonly quality: { readonly tier: QualityTier };
  /** The designer's dressing of the current layout (paths, life spots, obstacles). */
  readonly dressing: Dressing;
  /** Static world collision: islands plus every built district's solids (follows streaming and rebuilds). */
  readonly collider: CompositeCollider;
  /** Districts still to build near the camera (0 once the surroundings are complete). */
  readonly streaming: { readonly pending: number };
  /** Shows a fresh course: locks, gates and completion; rebuilds the islands when sections or activities came or went. */
  apply(world: WorldData): void;
  /** Adds a listener for structural rebuilds; returns its remover. */
  onRebuild(listener: RebuildListener): () => void;
  /** Index (hubs, then zones) of the island the player is on. */
  readonly island: number;
  /** Whether a point can be seen through the haze : life and effects skip the rest. */
  sees(x: number, z: number): boolean;
  /** Adds a per-frame step that runs before the render; returns its remover. */
  onFrame(step: (dt: number) => void): () => void;
  /** A burst of gold sparkles at a point (pick-ups, completions). */
  sparkle(x: number, y: number, z: number): void;
  /** Island-change log: background build times, safety-net builds, how hazed each island was when it switched on. */
  readonly hallway: HallwayLog;
  /** At sea: the bell and the record of the course's main island. */
  readonly works?: HomeWorks;
  /** At sea: clicks and taps on the world; places and activities add what they offer. */
  readonly pointing?: Pointing;
  /** On the boat, where no activity is in reach (at sea). */
  readonly afloat?: boolean;
  /** The student's bag (at sea). */
  readonly bag?: Bag;
  readonly settings?: Settings;
  /** At sea: how fast the world goes round the child (0..1); 1 when left out. */
  readonly pace?: number;
  /** At sea: when something may happen round a child on foot. */
  readonly pacer?: LandPacer;
  /** At sea: the sea's surface (y), white puffs of water or snow, and how near the painted way runs. */
  readonly ground?: Omit<Ground, 'seen'>;
  /** The activity of the student's own mark, when it stands on this island. */
  readonly marked?: number | null;
  /** At sea: walks to a spot on this island and runs `use` once within `reach` m of `at` (any other move lets go of it). */
  goUse?(at: { readonly x: number; readonly z: number }, reach: number, use: () => void): boolean;
  /** At sea: takes the player to a plot no walk reaches (another island, or afloat); undefined when a walk gets there. */
  travel?(plot: Plot): boolean | undefined;
}

const query = (): string | null => new URLSearchParams(location.search).get('quality');

let pickedTier: QualityTier | null = null;

/** Keeps every place of this page smooth; `?quality=` holds one level still. */
export const steady = typeof window === 'undefined' ? new Steady(null) : new Steady(storage(), isTier(query()));

/** The tier a place opens at: `?quality=` wins, else picked once from the device and its GPU, lower where that proved too slow. */
export function bootTier(): QualityTier {
  if (!pickedTier) {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    pickedTier = pickTier({ query: query(), memoryGb: memory, cores: navigator.hardwareConcurrency || 4, coarse, gpu: gpuName(), ua: navigator.userAgent });
  }
  return steady.open(pickedTier);
}

/** localStorage, or null where it is blocked. */
export function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The local player plus its guided walk and, on PC, its mouse-look. */
export type PlayerRig = Player & { readonly guided: GuidedWalk; readonly mouseLook: MouseLook | null; readonly freeze: GatedInput };

const MOVE_KEYS = /^(Key[WASD]|Arrow)/;

/** The tip on how to move, and the view that turns with a mouse; what opens over the world holds it still. */
export function startMouseLook(view: WorldView, camera: FollowCamera, strings: Readonly<Record<string, string>> = {}, controls = new Controls()): { mouse: MouseLook | null; tip: LookTip } {
  const tip = new LookTip(view.stage.canvasHost, strings, window.matchMedia('(pointer: coarse)').matches, controls);
  window.addEventListener('keydown', (e) => MOVE_KEYS.test(e.code) && tip.used());
  const mouse = window.matchMedia('(any-pointer: fine)').matches ? new MouseLook(view.stage.renderer.domElement, camera) : null;
  view.onFrame((dt) => {
    mouse?.step();
    tip.step(dt);
  });
  view.gate.onPause((paused) => mouse?.panel(paused));
  return { mouse, tip };
}

/** The course the world shows and the gateway that changes it. */
export interface Course {
  readonly store: CourseStore;
  readonly gateway: MoodleGateway;
}

/** The activity interaction plus the course book it shares the panel with. */
export type Activities = ActivityInteraction & { readonly book: BookController };

/** Prompts at each plot, opens activities in the panel, re-reads the course after each close. */
export function startActivities(view: WorldView, player: PlayerRig, openers: OpenerRegistry, course: Course, texts: Readonly<Record<string, string>> = {}): Activities {
  const host = view.stage.canvasHost;
  const panel = new Panel(host);
  const words = { ...DEFAULT_SCREEN_STRINGS, ...texts };
  const prompt = new ActivityPrompt(host, () => void interaction.openCurrent(), words.do_open, words.do_locked);
  prompt.element.dataset['kind'] = 'activity';
  let plotsOf: WorldLayout | null = null;
  let allPlots: readonly Plot[] = [];
  const plots = () => {
    if (plotsOf !== view.layout) {
      plotsOf = view.layout;
      allPlots = plotsOf.zones.flatMap((z) => z.plots);
    }
    return allPlots;
  };
  const toggle = (a: Activity) => completionToggle(a, (done) => course.gateway.setManualCompletion(a.id, done));
  const interaction = new ActivityInteraction(plots, () => course.store.world ?? view.world, openers, panel, prompt, view.gate, toggle);
  const sync = new CourseSync(course.gateway, course.store, view.world.courseId);
  interaction.onClosed(() => void sync.refresh());
  const clock = new AccessClock(() => void sync.refresh());
  clock.schedule(view.world.nextChange);
  course.store.subscribe((world) => {
    view.apply(world);
    interaction.refreshPrompt();
    clock.schedule(world.nextChange);
  });
  view.onFrame((dt) => {
    interaction.update(player.body.position.x, player.body.position.z);
    view.props.play(interaction.nearId, dt);
  });
  // A click on an activity walks up to it and opens it; at a locked one its prompt says why.
  const targets = (): PointTarget[] => {
    if (view.afloat) return [];
    const activities = new Map((course.store.world ?? view.world).sections.flatMap((s) => s.activities).map((a) => [a.id, a]));
    const world = course.store.world ?? view.world;
    const next = nextActivity(world)?.id;
    return (view.layout.zones[view.island - view.layout.hubs.length]?.plots ?? []).flatMap((plot): PointTarget[] => {
      const a = activities.get(plot.activityId);
      const y = view.props.get(plot.activityId)?.root.position.y ?? 0;
      if (!a) return [];
      return [{
        key: `activity:${a.id}`, name: a.name, x: plot.x, y: y + 1.4, z: plot.z, r: 1.9, up: 1.4, pinY: y + 4.4, ...(a.available && (a.id === view.marked || a.id === next) ? { lead: { own: a.id === view.marked } } : {}),
        run: () => void view.goUse?.({ x: plot.x + Math.sin(plot.facing) * STAND_OFF, z: plot.z + Math.cos(plot.facing) * STAND_OFF }, 0.9, () => void interaction.open(a)),
      }];
    });
  };
  view.pointing?.add(targets);
  // The kid's section; -1 on a hub, where no activity stands.
  const here = (): number => view.layout.zones[view.island - view.layout.hubs.length]?.sectionId ?? -1;
  const book = new BookController(view.bag ?? null, words.bag_book, panel, view.gate, () => course.store.world ?? view.world, (id) => walkToPlot(view, player, id), here);
  return Object.assign(interaction, { book });
}

/** The character creator: the world pauses behind it; Save swaps the player's model and keeps the look through `keep`. */
export function startAvatarPicker(
  view: WorldView,
  player: Player,
  avatars: AvatarFactory,
  look: AvatarLook,
  keep: (look: AvatarLook) => Promise<void>,
  strings: AvatarPickerStrings,
  draw: (done: () => void) => void,
): AvatarPicker {
  let latest = 0;
  return new AvatarPicker(view.stage.canvasHost, avatars, look, strings, {
    opened: () => view.gate.pause(),
    closed: () => {
      player.faceCamera();
      view.gate.resume();
    },
    picked: async (next) => {
      const ticket = ++latest;
      const avatar = await avatars.create(next);
      if (ticket === latest) {
        player.setAvatar(avatar).dispose();
        view.gate.invalidate();
      } else {
        avatar.dispose();
      }
    },
    kept: (next) => void keep(next).catch((e: unknown) => console.error('mooblox: saving the avatar failed', e)),
    draw,
  });
}

/** Whether the student cannot enter a section yet. */
const shut = (view: WorldView, sectionId: number): boolean => view.world.sections.some((s) => s.id === sectionId && !s.available);

/** Puts the player in front of an open activity's prop, facing it; refuses locked ones and closed zones. */
export function goToPlot(view: WorldView, player: Player, activityId: number): boolean {
  const plot = view.layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === activityId);
  const activity = view.world.sections.flatMap((s) => s.activities).find((a) => a.id === activityId);
  if (!plot || !activity?.available || shut(view, plot.sectionId)) {
    return false;
  }
  player.teleport(plot.x + Math.sin(plot.facing) * STAND_OFF, plot.z + Math.cos(plot.facing) * STAND_OFF, plot.facing + Math.PI);
  return true;
}

let walkGrid: { layout: WorldLayout; island: number; grid: WalkGrid } | null = null;

/** The walk grid under the player, built once per layout: at sea of the island they are on alone (no walk leaves it), else of the whole course. */
export function walkGridOf(view: WorldView): WalkGrid {
  const { layout, dressing } = view;
  const island = dressing.landings ? view.island : -1;
  if (walkGrid?.layout !== layout || walkGrid.island !== island) {
    walkGrid = { layout, island, grid: island < 0 ? new WalkGrid(layout, dressing) : islandGrid(layout, dressing, island) };
  }
  return walkGrid.grid;
}

/**
 * Walks the player over the paths to an open activity's prop (teleports when no walk gets there); refuses locked ones
 * and closed zones. A `lead` (up a port's stair) is walked before the grid walk.
 */
export function walkToPlot(view: WorldView, player: PlayerRig, activityId: number, lead: readonly Waypoint[] = []): boolean {
  const plot = view.layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === activityId);
  const activity = view.world.sections.flatMap((s) => s.activities).find((a) => a.id === activityId);
  if (!plot || !activity?.available || shut(view, plot.sectionId)) {
    return false;
  }
  const travelled = view.travel?.(plot);
  if (travelled !== undefined) return travelled;
  const route = plotRoute(walkGridOf(view), player.body.position, plot, lead);
  if (!route) return goToPlot(view, player, activityId);
  player.guided.start(route);
  return true;
}
