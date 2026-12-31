import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { glass, GLASS_LIGHT } from '../hub/rainbow-arch-art';
import { RAINBOW } from '../travel/keeper';
import { landingOf, portPoint, type Harbour, type Landing } from './ports';
import { angleAt, bow, BOW, FLOOR, RING } from './rainbow-landing';

/** Pieces along each band of light, and round each ring. */
const PIECES = 40;
const ROUND = 28;
/** Seconds the light takes to run through the seven rings and out along the rainbow. */
const RUN_S = 1.1;
/** Where the kid's way down starts (m of rainbow above the floor), how deep the feet hang in the red band where it lies flatter, the share of the ride spent on it. */
const RIDE = { from: 19, off: -0.2, sink: 1.3, on: 0.84 } as const;
/** A landing in its own space: the middle at 0, its rainbow leaving along x. */
const OWN: Landing = { u: 0, v: 0, r: 0, out: { u: 0, v: 1 }, face: { u: -1, v: 0 }, keeper: { u: 0, v: 0 }, arm: [{ u: 0, v: 0 }, { u: 0, v: 0 }, { u: 0, v: 0 }], rails: [] };

/** The light of a hop: the seven rings of a landing's floor, and the rainbow going on from its stone bands to past the horizon. One mesh, set on the port it serves. */
export class HopRainbow {
  readonly mesh: Mesh;
  /** How far the light has run: 0 dark, 1 all rings, 2 the whole rainbow. */
  private readonly run = { value: 0 };

  constructor() {
    const material = new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide, depthWrite: false });
    glass(material);
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uRun'] = this.run;
      shader.vertexShader = `attribute float run;\nvarying float vRun;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = run;');
      shader.fragmentShader = `uniform float uRun;\nvarying float vRun;\n${shader.fragmentShader}`.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float lit = smoothstep(0.0, 0.12, uRun * 1.06 - vRun);
        gl_FragColor.rgb *= (gl_FragColor.a + ${(GLASS_LIGHT * 1.6).toFixed(2)}) * lit;
        gl_FragColor.a *= lit;`,
      );
    };
    this.mesh = new Mesh(geometry(), material);
    this.mesh.name = 'hop-rainbow';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Moves the light to port `h`, `lit` or dark; false where no rainbow lands. */
  at(h: Harbour, lit: boolean): boolean {
    const l = landingOf(h);
    this.run.value = l && lit ? 2 : 0;
    if (!l) return false;
    const p = portPoint(h, l.u, l.v);
    this.mesh.position.set(p.x, 0, p.z);
    this.mesh.rotation.y = h.yaw + Math.atan2(-l.out.u, l.out.v);
    this.mesh.updateMatrixWorld();
    return true;
  }

  /** One frame: the light runs out along the rainbow, or back into the stone. */
  update(dt: number, on: boolean): void {
    this.run.value = Math.max(0, Math.min(2, this.run.value + ((on ? 2 : -2) * dt) / RUN_S));
    this.mesh.visible = this.run.value > 0;
  }

  /** Where the kid's feet are at `k` of the way down (0 to 1): along the red band's back, then a small hop onto the sun. */
  ride(k: number, to: Vector3): Vector3 {
    const s = Math.min(1, k / RIDE.on);
    const t = angleAt(RIDE.from * (1 - s) * (1 - s * 0.35));
    to.copy(bow(OWN, t, RIDE.off + t * RIDE.sink, 0));
    if (k > RIDE.on) {
      const j = (k - RIDE.on) / (1 - RIDE.on);
      to.x *= 1 - j;
      to.y += Math.sin(j * Math.PI) * 0.35;
    }
    return to.applyMatrix4(this.mesh.matrixWorld);
  }
}

/** Every band's light with its place in the run (`run`): the rings 0 to 1 from the inside out, the bands 1 to 2 from the stone on. */
function geometry(): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const run: number[] = [];
  const quad = (v: readonly Vector3[], c: Color, a: readonly number[], r: readonly number[]): void =>
    [0, 1, 2, 0, 2, 3].forEach((i) => (pos.push(v[i]!.x, v[i]!.y, v[i]!.z), col.push(c.r, c.g, c.b, a[i]!), run.push(r[i]!)));
  RAINBOW.forEach((hex, k) => {
    // Light has no navy: that band shines indigo.
    const c = new Color(k === 5 ? 0x4a5cf5 : hex);
    const [q0, q1] = [k * RING.w, (k + 1) * RING.w];
    const ring = (q: number, i: number): Vector3 => new Vector3(Math.cos((i / ROUND) * Math.PI * 2) * (RING.r0 + q), FLOOR + 0.03, Math.sin((i / ROUND) * Math.PI * 2) * (RING.r0 + q));
    const [r0, r1] = [k / 8, (k + 1) / 8];
    for (let i = 0; i < ROUND; i++) quad([ring(q0, i), ring(q0, i + 1), ring(q1, i + 1), ring(q1, i)], c, [0.5, 0.5, 0.5, 0.5], [r0, r0, r1, r1]);
    const from = angleAt((BOW.red - k) * BOW.block);
    for (let i = 0; i < PIECES; i++) {
      const [t0, t1] = [i, i + 1].map((j) => from + (Math.PI - from) * (j / PIECES) ** 1.5) as [number, number];
      const fade = (t: number): number => 0.74 * Math.min(1, (Math.PI - t) * 1.6);
      const a = [fade(t0), fade(t1), fade(t1), fade(t0)];
      const r = [i, i + 1, i + 1, i].map((j) => 1 + (j / PIECES) * 0.9);
      for (const e of [-BOW.deep, BOW.deep]) quad([bow(OWN, t0, q0, e), bow(OWN, t1, q0, e), bow(OWN, t1, q1, e), bow(OWN, t0, q1, e)], c, a.map((x) => x * 0.95), r);
      for (const q of k === 0 ? [q0] : k === 6 ? [q1] : []) quad([bow(OWN, t0, q, -BOW.deep), bow(OWN, t1, q, -BOW.deep), bow(OWN, t1, q, BOW.deep), bow(OWN, t0, q, BOW.deep)], c, a, r);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  g.setAttribute('run', new Float32BufferAttribute(run, 1));
  return g;
}
