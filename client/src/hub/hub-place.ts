import { Box3, Raycaster, Vector2, Vector3 } from 'three';
import { AudioEngine, audioFormat } from '../audio/engine';
import { Footfall } from '../audio/cues';
import { Music } from '../audio/music';
import { encodeSound, parseSound, SOUND_PREFERENCE } from '../audio/settings';
import { MUSIC } from '../audio/sounds';
import { preloadAssets } from '../boot/asset-preload';
import { BOOT_MODELS } from '../boot/boot-assets';
import { startAvatarPicker } from '../boot/app';
import { startSea, type SeaRig } from '../boot/sea';
import { MARK_PREFERENCE, MarkStore } from '../domain/destination';
import { HubBook } from '../book/hub-book';
import { BvhCollider } from '../player/collider';
import { decodeLook, encodeLook } from '../player/look';
import type { Player } from '../player/player';
import type { SeaIsland } from '../sea/sea-life';
import { toPort } from '../sea/harbour';
import type { Harbour, Pose } from '../sea/ports';
import { releaseGpu } from '../shell/gpu-release';
import type { Place, PlaceContext } from '../shell/place';
import type { PlaceScope } from '../shell/place-scope';
import { DEFAULT_AVATAR_PICKER_STRINGS } from '../ui/avatar-picker';
import { dropEKey, eKey } from '../ui/e-key';
import { ActivityPrompt } from '../ui/prompt';
import { DEFAULT_SOUND_STRINGS, SoundControl } from '../ui/sound-control';
import { CAMPUS } from '../world/look';
import { hallCapacity } from '../world/trophy-hall';
import { hubTotals, type HubData, type HubGateway } from './courses';
import { CoursePick, pickable } from './course-pick';
import { boardCount, boardRows, DepartureBoard, type BoardRow } from './departure-board';
import { HorizonCards, type ScreenBox } from './horizon-cards';
import { ISLET_R, laneClear, plan, type Slot } from './horizon-plan';
import { hubIsland } from './hub-island';
import { groundY } from './hub-island-plan';
import { clearGround, HALL_R, HUB_WORLD, hubSpots, REACH, type Spot } from './hub-layout';
import { BOARD_CARDS, buildHubScene, CELL } from './hub-scene';
import type { SignEntry } from './hub-signs';
import { fill, hubStrings, type HubStrings } from './hub-strings';
import { CARD_Y, CUPS, flagColour, Placeholders, type PlaceholderState } from './placeholders';
import { Showcase } from './showcase';

const AVATAR_PREFERENCE = 'local_mooblox_avatar';
const SAVE_DELAY_MS = 800;
/** Metres from a placeholder within which E (or the prompt) picks it from the boat. */
const ISLET_REACH = 16;
/** Where a hub Go there hands the helm back: this far short of the course's placeholder, its gate just ahead (m). */
const GO_STOP = 30;
/** HUD elements the horizon cards drop below, and how often (ms) their boxes are read again. */
const HUD = '.mooblox-sound, .mooblox-hud-avatar, .mooblox-next .strip, .mooblox-next .flag, .mooblox-sea-hud .tools, .mooblox-sea-hud .counts';
const HUD_READ_MS = 500;
/** A tap: at most this long (ms) and this far (px) between press and release. */
const TAP = { ms: 450, px: 10 } as const;

/** The hub island: the sea's home island with its one port, the student's boat moored, and the hub's fixtures round the quay. */
export class HubPlace implements Place {
  readonly id = 'hub';
  private rig: SeaRig | null = null;
  private scope: PlaceScope | null = null;

  get islands(): readonly SeaIsland[] {
    return this.rig?.sea.islands ?? [];
  }

  get ports(): readonly Harbour[] {
    return this.rig?.sea.ports ?? [];
  }

  /** Builds the hub from `local_mooblox_get_hub`; the student starts on the quay facing the sea. */
  async enter(ctx: PlaceContext): Promise<void> {
    const { root, config, assets, scope } = ctx;
    const gateway = ctx.gateway as PlaceContext['gateway'] & HubGateway;
    this.scope = scope;
    const s = hubStrings(config.strings);
    const preloaded = preloadAssets(assets, BOOT_MODELS);
    const hub = await gateway.getHub();
    await preloaded;
    const models = await ctx.models();
    let mouth: Pose = { x: 0, z: 0, yaw: 0 };
    let slots: Slot[] = [];
    const sound = hubSound(root, assets, config.sound, (v) => gateway.savePreference(SOUND_PREFERENCE, v), config.strings);
    scope.defer(sound.close);
    const rig = await startSea(root, {
      world: HUB_WORLD,
      models,
      assets,
      avatar: config.avatar,
      sound: config.sound,
      boat: config.boat,
      savePreference: (name, value) => gateway.savePreference(name, value),
      store: ctx.progress(HUB_WORLD.courseId),
      audio: () => sound.engine,
      strings: config.strings,
      course: true,
      quay: true,
      homeName: s.hub_port,
      greeting: s.hub_hint,
      yardButton: false,
      clear: clearGround,
      home: hubIsland(),
      rocks: (home) => {
        mouth = home.mouth;
        slots = plan(hub.courses, mouth);
        return slots.map((p) => ({ x: p.x, z: p.z, radius: ISLET_R + 1 }));
      },
    });
    this.rig = rig;
    const { view, player, sea } = rig;
    scope.defer(() => {
      view.gate.stop();
      if (document.pointerLockElement) document.exitPointerLock();
      releaseGpu(view.stage.scene, view.stage.renderer);
      view.stage.dispose();
      view.stage.renderer.forceContextLoss();
    });
    view.onFrame((dt) => sound.step(player, dt));

    // The fixtures on the lawns behind the quay, the treasury's models over their plinths.
    const port = sea.ports[0]!;
    const spots = hubSpots(port);
    const down = new Vector3(0, -1, 0);
    // The paving under a fixture, or the hill terrace it stands on.
    const ground = (p: Spot): number => {
      const hit = view.collider.cast?.(new Vector3(p.x, 8, p.z), down, 16);
      return Math.max(groundY(toPort(port, p.x, p.z)), hit ? Math.min(0.6, 8 - hit.distance) : 0);
    };
    const scene = buildHubScene(CAMPUS.palette, spots, ground, view.kit.plastic);
    view.stage.add(scene.group);
    scope.defer(scene.dispose);
    const site = { x: spots.hall.x, z: spots.hall.z, r: HALL_R, face: spots.hall.yaw };
    const showcase = new Showcase(view.kit, hub.badges, site, spots.treasury, () => view.gate.invalidate(), view.stage.renderer.shadowMap.enabled);
    view.stage.add(showcase.group);
    scope.defer(() => showcase.dispose());
    for (const m of [...scene.solids, showcase.hall]) m.updateMatrixWorld(true);
    view.collider.addStatic({ collider: BvhCollider.fromMeshes([...scene.solids, showcase.hall]), bounds: new Box3().setFromObject(scene.group).union(new Box3().setFromObject(showcase.hall)) });
    scene.signs.paint(signs(s, hub));
    let clock = 0;
    view.onFrame((dt) => showcase.update((clock += dt)));

    // The mark: a board pick is the student's one mark (D15); the gate it raises comes with the horizon.
    const marks = new MarkStore(hub.mark, (v) => gateway.savePreference(MARK_PREFERENCE, v));
    const picked = (): number | null => (marks.mark?.kind === 'course' ? marks.mark.course : null);
    const board = new DepartureBoard(root, s);
    const look = decodeLook(config.avatar, rig.avatars.bodies.map((b) => b.id));
    const picker = startAvatarPicker(view, player, rig.outfitter, look, (l) => gateway.savePreference(AVATAR_PREFERENCE, encodeLook(l)), { ...DEFAULT_AVATAR_PICKER_STRINGS, ...config.strings });
    scope.defer(() => picker.preview.dispose());
    const busy = (): boolean => board.isOpen || picker.isOpen || book.isOpen;
    const book = new HubBook({
      root,
      hub,
      strings: s,
      store: marks,
      world: (id) => gateway.getWorld(id),
      pause: () => view.gate.pause(),
      resume: () => view.gate.resume(),
      busy: () => board.isOpen || picker.isOpen,
      go: (id) => {
        const slot = slots.find((p) => p.course === id);
        if (slot) sea.sailTo(slot.x, slot.z, GO_STOP, hub.courses.find((c) => c.id === id)?.fullname ?? '');
      },
    });
    scope.defer(() => book.marks.dispose());
    // The compass points at the marked course's placeholder; a mark on the hub itself is reached here.
    marks.leg({ place: 'hub' });
    sea.setAim({
      mark: () => {
        const m = marks.mark;
        if (!m) return null;
        const slot = m.kind === 'hub' ? undefined : slots.find((p) => p.course === m.course);
        return { dest: m, name: book.marks.name() ?? '', ...(slot ? { at: { x: slot.x, z: slot.z, near: ISLET_REACH } } : {}) };
      },
      clear: () => marks.clear(),
    });
    const openBoard = (): void => {
      if (busy()) return;
      view.gate.pause();
      void board.open(hub.courses, picked, (id) => marks.set({ kind: 'course', course: id })).then(() => view.gate.resume());
    };
    const fixtures: { spot: Spot; name: string; label: string; run: () => void }[] = [
      { spot: spots.board, name: s.hub_board, label: s.hub_open, run: openBoard },
      { spot: spots.tailor, name: s.hub_tailor, label: s.hub_open, run: () => !busy() && picker.open() },
      { spot: spots.boatyard, name: s.hub_boatyard, label: s.hub_open, run: () => !busy() && sea.openYard(true) },
    ];
    const near = (f: (typeof fixtures)[number]): number | null => {
      const b = player.body.position;
      const d = Math.hypot(b.x - f.spot.x, b.z - f.spot.z);
      return d <= REACH && !busy() && sea.mode === 'walk' ? d : null;
    };
    for (const f of fixtures) {
      const prompt = new ActivityPrompt(root, f.run, f.label);
      prompt.element.dataset['fixture'] = f.name;
      let shown = false;
      eKey().add({ distance: () => near(f), run: f.run });
      view.onFrame(() => {
        const on = near(f) !== null;
        if (on !== shown) prompt.show((shown = on) ? { name: f.name, locked: null, openable: true } : null);
      });
    }
    const horizon = startHorizon(root, rig, hub.courses, boardRows(hub.courses, s), slots, mouth, marks, picked, s, openBoard);
    scope.defer(horizon.dispose);

    Object.assign(window, {
      mooblox: Object.assign(Object.create(sea) as object, {
        view,
        player,
        place: 'hub',
        hub: {
          data: hub,
          totals: hubTotals(hub.courses),
          hall: { shown: showcase.shown, capacity: hallCapacity(HALL_R) },
          spots,
          get picked() {
            return picked();
          },
          openBoard,
          rows: (q = '') => boardRows(hub.courses, s, q),
          horizon: horizon.probe,
        },
        marks: {
          get mark() {
            return marks.mark;
          },
          leg: () => book.leg(),
          book,
          chip: book.marks.element,
        },
      }),
    });
    scope.defer(() => {
      dropEKey();
      delete (window as { mooblox?: unknown }).mooblox;
      delete root.dataset['ready'];
    });
  }

  /** Frees the hub: stops its loop, drops its GPU context, sound, listeners and nodes. */
  dispose(): void {
    this.scope?.close();
    this.scope = null;
    this.rig = null;
  }
}

/**
 * The horizon: one placeholder per course on `slots` (flag colour, grey, gold), the course cards over them, and the pick
 * rules at sea: tap or E on a placeholder, the bow held on one (up to 10 courses), the "Pick a course" chip over 10.
 */
function startHorizon(root: HTMLElement, rig: SeaRig, courses: HubData['courses'], rows: readonly BoardRow[], slots: readonly Slot[], mouth: Pose, marks: MarkStore, picked: () => number | null, s: HubStrings, openBoard: () => void) {
  const { view, sea } = rig;
  const byId = new Map(courses.map((c) => [c.id, c]));
  const rowOf = new Map(rows.map((r) => [r.id, r]));
  const placeholders = new Placeholders(slots, mouth);
  placeholders.set(new Map(courses.map((c, i): [number, { colour: number; state: PlaceholderState }] => [c.id, { colour: flagColour(i), state: c.state }])));
  view.stage.add(placeholders.mesh);
  const entry = (course: number): SignEntry => {
    const r = rowOf.get(course)!;
    return { kind: 'pad', name: r.name, status: r.status, progress: r.progress, completed: r.state === 'done', isNew: r.isNew ? s.hub_new : '', gems: r.gems, trophies: r.trophies };
  };
  const cards = new HorizonCards(slots, entry, CARD_Y);
  view.stage.add(cards.mesh);
  const open = (course: number): boolean => pickable(byId.get(course)?.state ?? 'locked');
  const pick = (course: number): void => {
    if (!open(course)) return;
    marks.set({ kind: 'course', course });
    view.gate.invalidate();
  };
  const offMark = marks.onChange(() => view.gate.invalidate());

  // Tap (or a click; under mouse-look the centre of view) on a card or a placeholder picks its course.
  const canvas = view.stage.renderer.domElement;
  const ray = new Raycaster();
  const ndc = new Vector2();
  const tapAt = (x: number, y: number): number | null => {
    const hit = cards.rects.find((r) => Math.abs(x - r.x) <= r.w / 2 && Math.abs(y - r.y) <= r.h / 2);
    if (hit) return hit.course;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(ndc.set((x / box.width) * 2 - 1, 1 - (y / box.height) * 2), view.stage.camera);
    const id = ray.intersectObject(placeholders.mesh, false)[0]?.instanceId;
    return id === undefined ? null : (slots[id]?.course ?? null);
  };
  let down: { x: number; y: number; t: number } | null = null;
  const onDown = (e: PointerEvent): void => {
    down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  };
  const onUp = (e: PointerEvent): void => {
    const d = down;
    down = null;
    if (!d || performance.now() - d.t > TAP.ms || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP.px) return;
    const box = canvas.getBoundingClientRect();
    const locked = document.pointerLockElement === canvas;
    const course = tapAt(locked ? box.width / 2 : e.clientX - box.left, locked ? box.height / 2 : e.clientY - box.top);
    if (course !== null) pick(course);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);

  // From the boat: E or the prompt picks the placeholder alongside.
  const alongside = (): { course: number; d: number } | null => {
    if (sea.mode !== 'sail') return null;
    let best: { course: number; d: number } | null = null;
    for (const p of slots) {
      const d = Math.hypot(sea.boat.x - p.x, sea.boat.z - p.z);
      if (d <= ISLET_REACH && open(p.course) && p.course !== picked() && (!best || d < best.d)) best = { course: p.course, d };
    }
    return best;
  };
  const pickAlongside = (): void => {
    const a = alongside();
    if (a) pick(a.course);
  };
  const islet = new ActivityPrompt(root, pickAlongside, s.hub_pick);
  islet.element.dataset['fixture'] = 'placeholder';
  const offE = eKey().add({ distance: () => alongside()?.d ?? null, run: pickAlongside });
  const chip = new ActivityPrompt(root, openBoard, s.hub_board);
  chip.element.dataset['fixture'] = 'pick-hint';

  let hud: ScreenBox[] = [];
  let hudRead = -Infinity;
  const hudBoxes = (): ScreenBox[] => {
    const now = performance.now();
    if (now - hudRead < HUD_READ_MS) return hud;
    hudRead = now;
    const box = canvas.getBoundingClientRect();
    hud = [...root.querySelectorAll(HUD)].flatMap((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? [{ left: r.left - box.left, right: r.right - box.left, top: r.top - box.top, bottom: r.bottom - box.top }] : [];
    });
    return hud;
  };

  const rules = new CoursePick(mouth, open);
  let isletShown: number | null = null;
  let hintShown = false;
  view.onFrame((dt) => {
    const boat = { x: sea.boat.x, z: sea.boat.z, yaw: sea.boat.yaw, afloat: sea.mode === 'sail' };
    const heading = rules.step(dt, boat, slots, marks.mark !== null);
    if (heading) pick(heading.course);
    const a = alongside()?.course ?? null;
    if (a !== isletShown) {
      isletShown = a;
      islet.show(a === null ? null : { name: rowOf.get(a)!.name, locked: null, openable: true });
    }
    if (rules.hint !== hintShown) chip.show((hintShown = rules.hint) ? { name: s.hub_pickhint, locked: null, openable: true } : null);
    if (placeholders.update(dt)) view.gate.invalidate();
    if (cards.update(view.stage.camera, canvas.clientWidth, canvas.clientHeight, picked(), null, hudBoxes())) view.gate.invalidate();
  });

  return {
    probe: {
      slots,
      mouth,
      placeholders,
      cards,
      entry,
      cups: CUPS,
      get courses() {
        return cards.courses;
      },
      get rects() {
        return cards.rects;
      },
      get hint() {
        return rules.hint;
      },
      pick,
      lane: (course: number) => laneClear(slots, course, mouth),
    },
    dispose: (): void => {
      offMark();
      offE();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      islet.element.remove();
      chip.element.remove();
      placeholders.dispose();
      cards.dispose();
    },
  };
}

/** The atlas: the board's first course cards and title, the treasury's four plaques, the tailor's and boatyard's names. */
function signs(s: HubStrings, hub: HubData): SignEntry[] {
  const out: SignEntry[] = Array.from({ length: CELL.boatyard + 1 }, () => ({ kind: 'blank' }) as const);
  boardRows(hub.courses, s).slice(0, BOARD_CARDS).forEach((r, i) => {
    out[CELL.cards + i] = { kind: 'pad', name: r.name, status: r.status, progress: r.progress, completed: r.state === 'done', isNew: r.isNew ? s.hub_new : '', gems: r.gems, trophies: r.trophies };
  });
  out[CELL.title] = { kind: 'display', title: s.hub_board_title, value: boardCount(s, hub.courses.length), sub: '' };
  const t = hubTotals(hub.courses);
  out[CELL.treasury] = { kind: 'display', title: s.hub_gems, value: String(t.gems), sub: '' };
  out[CELL.treasury + 1] = { kind: 'display', title: s.hub_crystals, value: String(t.crystals), sub: '' };
  out[CELL.treasury + 2] = { kind: 'display', title: s.hub_stars, value: String(t.stars), sub: '' };
  out[CELL.treasury + 3] = { kind: 'display', title: fill(s.hub_level, { level: t.level }), value: fill(s.hub_xp, { xp: t.xp }), sub: `${s.hub_trophies}: ${hub.badges.length}` };
  out[CELL.tailor] = { kind: 'display', title: s.hub_tailor, value: s.hub_tailor_sub, sub: '' };
  out[CELL.boatyard] = { kind: 'display', title: s.hub_boatyard, value: s.hub_boatyard_sub, sub: '' };
  return out;
}

/** The hub's sound: its own engine, the hub lullaby, steps and jumps, the mute and volume control; `close` stops it all. */
function hubSound(root: HTMLElement, assets: string, stored: string, save: (v: string) => Promise<void>, strings: Readonly<Record<string, string>>) {
  let sound = parseSound(stored);
  const mix = { on: sound.on, volume: sound.volume, video: false, panel: false, hidden: document.hidden };
  const engine = new AudioEngine(assets, audioFormat(document.createElement('audio')), mix);
  const music = new Music(engine);
  const unlock = (): void => {
    if (!engine.unlock()) return;
    for (const type of ['pointerdown', 'keydown', 'touchend'] as const) window.removeEventListener(type, unlock, true);
    music.setPaused(!engine.audible);
    music.play(MUSIC.hub);
  };
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(type, unlock, true);
  const remix = (change: Partial<typeof mix>): void => {
    Object.assign(mix, change);
    engine.setMix(mix);
    music.setPaused(!engine.audible);
  };
  document.addEventListener('visibilitychange', () => remix({ hidden: document.hidden }));
  let saving = 0;
  new SoundControl(root, sound, { ...DEFAULT_SOUND_STRINGS, ...strings }, (next) => {
    sound = next;
    remix({ on: next.on, volume: next.volume });
    window.clearTimeout(saving);
    saving = window.setTimeout(() => void save(encodeSound(next)).catch((e: unknown) => console.warn('mooblox: saving the sound choice failed', e)), SAVE_DELAY_MS);
  }, false);
  root.addEventListener('click', (e) => e.target instanceof Element && e.target.closest('button') && engine.play('click'), true);
  const footfall = new Footfall();
  return {
    engine,
    /** Steps and landings of `player` over `dt` seconds. */
    step: (player: Player, dt: number): void => {
      const b = player.body.position;
      const step = footfall.update(b.x, b.z, player.body.onGround, dt);
      if (step === 'step') engine.play('step-stone');
      else if (step === 'land') engine.play('land');
    },
    close: (): void => {
      window.clearTimeout(saving);
      music.stop();
      engine.close();
    },
  };
}

