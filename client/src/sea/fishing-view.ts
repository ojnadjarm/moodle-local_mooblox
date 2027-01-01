import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Line, LineBasicMaterial, Mesh, SphereGeometry, Vector3 } from 'three';
import { injectStyle, UI_FONT } from '../ui/style';
import { paintPlace, WATER_Y } from '../world/dressing';
import type { MaterialKit } from '../world/material-kit';
import { BOAT } from './boat-model';
import type { BoatState } from './boat-motion';
import { FISH, fishGeometry, mergeParts } from './creatures';
import { Fishing, type FishingPhase } from './fishing';
import { besideBoat } from './sea-life';

const CSS = `
.mooblox-fishing { position: absolute; z-index: 15; left: 50%; transform: translateX(-50%); bottom: calc(max(16px, env(safe-area-inset-bottom)) + 4px);
  width: min(420px, calc(100% - 20px)); box-sizing: border-box; padding: 10px 14px 12px; border-radius: 22px; border: 4px solid #fff;
  background: rgba(255, 252, 244, .97); color: #2b2f3a; font: 800 16px ${UI_FONT}; box-shadow: 0 6px 20px rgba(0,40,80,.3); text-align: center; }
@media (pointer: coarse) { .mooblox-fishing { bottom: calc(clamp(110px, 26vmin, 180px) + 20px); } }
.mooblox-fishing[hidden] { display: none; }
.mooblox-fishing p { margin: 0 0 8px; }
.mooblox-fishing .bar { height: 14px; border-radius: 999px; background: #e3e7ee; overflow: hidden; margin: 6px 0; }
.mooblox-fishing .bar i { display: block; height: 100%; width: 0; background: #2fbf4a; border-radius: 999px; }
.mooblox-fishing .bar.strain i { background: #ff9a2e; }
.mooblox-fishing .bar.strain.hot i { background: #e23d2b; }
.mooblox-fishing .mooblox-fishing-row { display: flex; gap: 8px; justify-content: center; }
.mooblox-fishing button { font: 900 17px ${UI_FONT}; min-height: 48px; padding: 0 20px; border-radius: 999px; border: 0; background: #1e88e5; color: #fff; cursor: pointer; touch-action: none; user-select: none; }
.mooblox-fishing button.stop { background: #e9f4ff; color: #1e3a5f; }
.mooblox-fishing button.hot { background: #e23d2b; animation: mooblox-fish-pulse .4s infinite alternate; }
@keyframes mooblox-fish-pulse { to { transform: scale(1.08); } }
.mooblox-fishing kbd { font: inherit; opacity: .7; margin-left: 6px; }
@media (pointer: coarse) { .mooblox-fishing kbd { display: none; } }
`;

const SAY: Record<FishingPhase, string> = {
  idle: 'Ready to fish!',
  cast: 'Casting…',
  wait: 'Wait for a bite…',
  bite: 'A BITE! Strike now!',
  reel: 'Hold to reel. Let go when the fish tugs!',
  caught: '',
  lost: 'It got away! Try again.',
};

const UP = new Vector3(0, 1, 0);

/** Where a kid fishes on foot: the feet, and the yaw the line goes out. */
export interface Stand {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

/** Hands, rod tip and bobber: metres ahead and to the side, and the height, off the boat's middle and off a kid's feet. */
const BY_BOAT = { hands: [BOAT.benchZ + 0.35, -0.35, WATER_Y + 1.6], tip: [BOAT.benchZ + 0.8, -2, WATER_Y + 3], bob: [BOAT.benchZ + 1, -5.5], home: [BOAT.benchZ, 0] } as const;
const ON_FOOT = { hands: [0.12, 0.62, 1.02], tip: [2.6, 0.2, 2.9], bob: [6.5, 0.2], home: [0.6, 0] } as const;

/** Fishing on screen: the panel (strike, hold to reel, bars), the rod line and bobber, and the catch leaping into the boat. */
export class FishingView {
  readonly element: HTMLElement;
  readonly game: Fishing;
  private readonly text: HTMLElement;
  private readonly reel: HTMLElement;
  private readonly strain: HTMLElement;
  private readonly bars: HTMLElement;
  private readonly action: HTMLButtonElement;
  private hold = false;
  private readonly bobber: Mesh;
  private readonly line: Line;
  private readonly rod: Mesh;
  private readonly rodDir = new Vector3();
  private readonly caught: Mesh;
  private readonly shapes = new Map<string, BufferGeometry>();
  private at = { x: 0, z: 0 };
  private shown = -1;
  private last: FishingPhase = 'idle';
  private stand: Stand | null = null;

  constructor(
    host: HTMLElement,
    kit: MaterialKit,
    add: (o: Mesh | Line) => void,
    private readonly onCatch: (name: string, size: number) => void,
    private readonly onStop: () => void,
  ) {
    injectStyle('mooblox-fishing-style', CSS);
    this.game = new Fishing(Math.random);
    const el = document.createElement('div');
    el.className = 'mooblox-fishing';
    el.hidden = true;
    this.element = el;
    this.text = document.createElement('p');
    this.bars = document.createElement('div');
    const bar = (cls: string) => {
      const b = document.createElement('div');
      b.className = `bar ${cls}`;
      const i = document.createElement('i');
      b.append(i);
      this.bars.append(b);
      return i;
    };
    this.reel = bar('reel');
    this.strain = bar('strain');
    const row = document.createElement('div');
    row.className = 'mooblox-fishing-row';
    this.action = document.createElement('button');
    this.action.type = 'button';
    const stop = document.createElement('button');
    stop.type = 'button';
    stop.className = 'stop';
    stop.textContent = 'Stop';
    stop.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    this.action.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.down();
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel'] as const) this.action.addEventListener(type, () => (this.hold = false));
    row.append(this.action, stop);
    el.append(this.text, this.bars, row);
    host.append(el);
    window.addEventListener('keydown', (e) => {
      if (el.hidden || e.repeat || (e.key !== 'e' && e.key !== 'E' && e.key !== ' ')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.down();
    }, true);
    window.addEventListener('keyup', (e) => {
      if (e.key === 'e' || e.key === 'E' || e.key === ' ') this.hold = false;
    }, true);
    this.bobber = new Mesh(mergeParts([paintPlace(new SphereGeometry(0.16, 8, 6), 0xe23d2b, 0, 0.06, 0, 0), paintPlace(new SphereGeometry(0.12, 8, 4), 0xffffff, 0, 0.2, 0, 0)]), kit.sceneryBare);
    this.line = new Line(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3)), new LineBasicMaterial({ color: 0xffffff }));
    this.line.frustumCulled = false;
    this.caught = new Mesh(new BoxGeometry(), kit.sceneryBare);
    this.rod = new Mesh(mergeParts([paintPlace(new CylinderGeometry(0.025, 0.05, 1, 5).translate(0, 0.5, 0), 0x6b4a2b, 0, 0, 0, 0)]), kit.sceneryBare);
    for (const o of [this.bobber, this.line, this.caught, this.rod]) {
      o.visible = false;
      add(o);
    }
  }

  get open(): boolean {
    return !this.element.hidden;
  }

  /** Starts fishing off the boat's side, or on foot from `stand`. */
  start(stand: Stand | null = null): void {
    this.stand = stand;
    this.element.hidden = false;
    this.game.cast();
  }

  /** Whether a kid on foot still stands where the line went out; always from the boat. */
  near(p: { readonly x: number; readonly z: number }): boolean {
    return !this.stand || Math.hypot(p.x - this.stand.x, p.z - this.stand.z) < 0.4;
  }

  close(): void {
    this.element.hidden = true;
    this.game.stop();
    this.bobber.visible = this.line.visible = false;
    this.onStop();
  }

  private down(): void {
    const p = this.game.phase;
    if (p === 'idle' || p === 'caught' || p === 'lost') this.game.cast();
    else if (p === 'bite') this.game.press();
    this.hold = true;
  }

  update(b: Readonly<BoatState>, t: number, dt: number): void {
    if (!this.element.hidden) {
      const was = this.game.phase;
      const p = this.game.step(dt, this.hold);
      if (was === 'cast' && p !== 'cast') this.at = this.spot(b, 'bob');
      if (p === 'caught' && this.last !== 'caught' && this.game.catch) {
        this.onCatch(this.game.catch.name, this.game.catch.size);
        this.leap(this.game.catch.id);
      }
      this.last = p;
      this.render(p, b, t);
    }
    if (this.shown >= 0) {
      this.shown += dt;
      const u = this.shown / 1.4;
      const tip = this.spot(b, 'home');
      this.caught.position.set(this.at.x + (tip.x - this.at.x) * u, WATER_Y + 0.2 + Math.sin(Math.min(1, u) * Math.PI) * 3.2, this.at.z + (tip.z - this.at.z) * u);
      this.caught.rotation.set(0, t * 6, Math.sin(t * 20) * 0.3);
      if (u >= 1) {
        this.shown = -1;
        this.caught.visible = false;
      }
    }
  }

  private spot(b: Readonly<BoatState>, of: keyof typeof BY_BOAT): { x: number; z: number } {
    const [ahead, side] = (this.stand ? ON_FOOT : BY_BOAT)[of];
    return besideBoat(this.stand ?? b, ahead, side);
  }

  private render(p: FishingPhase, b: Readonly<BoatState>, t: number): void {
    const g = this.game;
    this.text.textContent = p === 'caught' && g.catch ? `You caught a ${g.catch.name}! (${g.catch.size} m)` : SAY[p];
    this.bars.hidden = p !== 'reel';
    this.reel.style.width = `${Math.round(g.progress * 100)}%`;
    this.strain.style.width = `${Math.round(g.strain * 100)}%`;
    this.strain.parentElement!.classList.toggle('hot', g.tugging);
    const label = p === 'bite' ? 'Strike!' : p === 'reel' ? (g.tugging ? 'Let go!' : 'Hold to reel') : p === 'wait' || p === 'cast' ? 'Waiting…' : 'Cast';
    this.action.innerHTML = `${label}<kbd>E</kbd>`;
    this.action.classList.toggle('hot', p === 'bite' || (p === 'reel' && g.tugging));
    const fishing = p !== 'idle' && p !== 'cast' && p !== 'caught' && p !== 'lost';
    this.bobber.visible = this.line.visible = this.rod.visible = fishing;
    if (!fishing) return;
    const dip = p === 'bite' ? -0.25 + Math.sin(t * 25) * 0.1 : p === 'reel' && g.tugging ? -0.2 : Math.sin(t * 2.4) * 0.05;
    const reelIn = p === 'reel' ? g.progress : 0;
    const [on, feet] = this.stand ? [ON_FOOT, this.stand.y] : [BY_BOAT, b.hop];
    const tip = this.spot(b, 'tip');
    const tipY = feet + on.tip[2] + (p === 'reel' && g.tugging ? -0.25 : 0);
    // The rod from the kid's hands to the tip, bending down a little on a tug.
    const hands = this.spot(b, 'hands');
    const handsY = feet + on.hands[2];
    this.rodDir.set(tip.x - hands.x, tipY - handsY, tip.z - hands.z);
    const length = this.rodDir.length();
    this.rod.position.set(hands.x, handsY, hands.z);
    this.rod.quaternion.setFromUnitVectors(UP, this.rodDir.divideScalar(length));
    this.rod.scale.set(1, length, 1);
    const bx = this.at.x + (tip.x - this.at.x) * reelIn * 0.8;
    const bz = this.at.z + (tip.z - this.at.z) * reelIn * 0.8;
    this.bobber.position.set(bx, WATER_Y + dip, bz);
    const pos = this.line.geometry.getAttribute('position') as BufferAttribute;
    pos.setXYZ(0, tip.x, tipY, tip.z);
    pos.setXYZ(1, bx, WATER_Y + dip + 0.2, bz);
    pos.needsUpdate = true;
  }

  private leap(id: string): void {
    let g = this.shapes.get(id);
    if (!g) {
      const species = FISH.find((f) => f.id === id);
      g = id === 'boot' ? boot() : fishGeometry(species ?? { ...FISH[0], body: 0xffd23a, fin: 0xfff3a0, stripe: 0xffffff });
      this.shapes.set(id, g);
    }
    this.caught.geometry = g;
    this.caught.scale.setScalar(id === 'boot' ? 1.2 : 1.6);
    this.caught.visible = true;
    this.shown = 0;
  }
}

function boot(): BufferGeometry {
  return mergeParts([
    paintPlace(new BoxGeometry(0.3, 0.5, 0.32), 0x6e4a2a, 0, 0.35, -0.1, 0),
    paintPlace(new BoxGeometry(0.3, 0.22, 0.6), 0x6e4a2a, 0, 0.11, 0.05, 0),
    paintPlace(new BoxGeometry(0.32, 0.05, 0.62), 0x2b2f3a, 0, 0.0, 0.05, 0),
    paintPlace(new BoxGeometry(0.06, 0.2, 0.06), 0x3fae4a, 0.05, 0.7, -0.1, 0),
  ]);
}
