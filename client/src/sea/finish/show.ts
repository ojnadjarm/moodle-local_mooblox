import { Quaternion, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { BeastKind } from '../../world/beasts';
import { ease, FinishPlan, type Clear, type Route } from './plan';
import { LightBeast } from './light-beast';
import { ShowScreen } from './show-screen';

/** Seconds: the night closes over a skipped flight, and opens again on the child; the sky's way back to the day after a skip. */
const CUT = { close: 0.3, open: 0.6, sky: 1.8 } as const;
/** Reduced motion: how far off (m) the animal stands in the child's sky, and how far up the picture (0 middle, 1 top). */
const STAND = { off: 120, up: 0.66 } as const;

/** What a show tells the sea as it goes. */
export interface ShowCalls {
  /** The colour starts to run from the dock. */
  landed(): void;
  /** The child has the controls back; what opened is theirs, seen to the end or not. */
  done(): void;
}

/** One finish show at a time over the sea: its light, its sky, its camera, and a tap that ends it. */
export class FinishShow {
  plan: FinishPlan | null = null;
  t = 0;
  /** The circle of sea clear of the haze for this frame. */
  readonly clear: Clear = { x: 0, z: 0, r: 0 };
  private readonly light: LightBeast;
  private readonly screen: ShowScreen;
  private calls: ShowCalls | null = null;
  private landed = false;
  /** Seconds since a skip: first the night closes, then `fade` runs the sky back from where it was. */
  private cut: number | null = null;
  private fade: { since: number; readonly dark: number; readonly glow: number; readonly light: number } | null = null;
  private readonly was = { at: new Vector3(), turn: new Quaternion(), taken: false };
  private readonly look = new Vector3();
  private readonly spot = new Vector3();

  constructor(host: HTMLElement, low: boolean, words: { readonly skip: string }) {
    this.light = new LightBeast(low);
    this.screen = new ShowScreen(host, words.skip, () => this.skip());
  }

  get group(): Object3D {
    return this.light.group;
  }

  /** The show has the controls and the screen. */
  get on(): boolean {
    return this.calls !== null;
  }

  start(route: Route, kind: BeastKind, calls: ShowCalls): void {
    this.plan = new FinishPlan(route);
    this.calls = calls;
    this.t = 0;
    this.landed = false;
    this.cut = this.fade = null;
    this.light.become(kind);
    this.light.ready(this.plan);
    this.light.group.visible = true;
    this.screen.open();
  }

  /** Ends it: at once while the camera is still with the child, else under a moment of night. */
  skip(): void {
    if (!this.on || this.cut !== null || !this.plan) return;
    if (this.plan.away(this.t) > 0.001) this.cut = 0;
    else this.home();
  }

  /** Moves on by `dt` s; before anything is drawn. */
  step(dt: number): void {
    const { plan } = this;
    if (this.cut !== null) {
      const closed = this.cut >= CUT.close;
      this.cut += dt;
      if (!closed && this.cut >= CUT.close) this.home();
      if (this.cut > CUT.close + CUT.open) this.cut = null;
      this.screen.night(this.cut === null ? 0 : Math.min(ease(this.cut, 0, CUT.close), 1 - ease(this.cut, CUT.close + 0.05, CUT.close + CUT.open)));
    }
    if (!plan) return;
    if (this.fade) {
      this.fade.since += dt;
      if (this.fade.since >= CUT.sky) this.stop();
      return;
    }
    this.t += dt;
    if (!this.landed && this.t >= plan.at.touch) {
      this.landed = true;
      this.calls?.landed();
    }
    if (this.on && this.t >= plan.at.end) this.release();
    if (this.t >= plan.at.over) this.stop();
  }

  /** How dark the show has the sky, and its northern light. */
  get sky(): { readonly dark: number; readonly glow: number } {
    const { plan, t, fade } = this;
    if (!plan) return { dark: 0, glow: 0 };
    if (!fade) return { dark: plan.dark(t), glow: plan.glow(t) };
    const k = 1 - ease(fade.since, 0, CUT.sky);
    return { dark: fade.dark * k, glow: fade.glow * k };
  }

  /** How far the colour has run from the dock (m), or null once it is over. */
  get front(): number | null {
    return this.plan && !this.fade && this.t < this.plan.at.spread ? this.plan.front(this.t) : null;
  }

  /** The camera is off on its own way. */
  get afield(): boolean {
    return this.plan !== null && !this.fade && this.plan.away(this.t) > 0;
  }

  /** Gives the camera back where the child's own view left it, before that view moves on. */
  giveBack(camera: PerspectiveCamera): void {
    if (!this.was.taken) return;
    this.was.taken = false;
    camera.position.copy(this.was.at);
    camera.quaternion.copy(this.was.turn);
  }

  /** Takes the camera for this frame and moves the light; `clear`: what the child's own view has clear of the haze. */
  film(camera: PerspectiveCamera, dt: number, px: number, clear: Clear): void {
    const { plan, t } = this;
    Object.assign(this.clear, { x: clear.x, z: clear.z, r: clear.r });
    if (!plan) return;
    const { route } = plan;
    Object.assign(route.clear, this.clear);
    route.eye.copy(camera.position);
    route.look.copy(camera.getWorldDirection(this.look)).multiplyScalar(11).add(camera.position);
    if (this.fade) {
      if (route.still) this.stand(camera, plan, this.fade.light * (1 - ease(this.fade.since, 0, 0.8)));
      return;
    }
    if (route.still) this.stand(camera, plan, plan.light(t));
    else this.light.update(plan, t, dt, px);
    if (plan.away(t) <= 0) return;
    plan.clear(t, this.clear);
    this.was.taken = true;
    this.was.at.copy(camera.position);
    this.was.turn.copy(camera.quaternion);
    plan.camera(t, this.spot, this.look);
    camera.position.copy(this.spot);
    camera.lookAt(this.look);
  }

  private stand(camera: PerspectiveCamera, plan: FinishPlan, on: number): void {
    const way = camera.getWorldDirection(this.look);
    const yaw = Math.atan2(way.x, way.z);
    const up = Math.asin(way.y) + Math.atan(STAND.up / camera.projectionMatrix.elements[5]!);
    this.spot.set(camera.position.x + Math.sin(yaw) * STAND.off, camera.position.y + Math.tan(up) * STAND.off, camera.position.z + Math.cos(yaw) * STAND.off);
    // Side on, looking to where the island lies that opened.
    const { dock } = plan.route;
    const side = Math.sign((dock.x - camera.position.x) * Math.cos(yaw) - (dock.z - camera.position.z) * Math.sin(yaw)) || 1;
    this.light.hold(this.spot, yaw + side * 1.35, on);
  }

  /** The child's view and controls are back; the sky goes the rest of its way alone. */
  private home(): void {
    const { plan, t } = this;
    if (!plan) return;
    this.fade = { since: 0, dark: plan.dark(t), glow: plan.glow(t), light: plan.light(t) };
    if (!plan.route.still) this.light.group.visible = false;
    if (!this.landed) this.calls?.landed();
    this.landed = true;
    this.release();
  }

  private release(): void {
    const { calls } = this;
    this.calls = null;
    this.screen.close();
    calls?.done();
  }

  private stop(): void {
    this.plan = this.fade = null;
    this.light.group.visible = false;
  }
}
