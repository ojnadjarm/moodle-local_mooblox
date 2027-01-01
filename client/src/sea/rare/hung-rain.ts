import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Points, ShaderMaterial, TetrahedronGeometry, Vector3, Vector4 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { smooth } from '../../world/climate';
import { lathe } from '../../world/landmarks/shapes';
import { seededRandom } from '../../world/random';
import { Trail, TRAIL } from './trail';

type Point = { readonly x: number; readonly y: number; readonly z: number };
/** Drops round the eye, and beside each place of the child's way; on a computer and on a phone. */
const DROPS = { air: [3400, 1400], beside: [22, 12] } as const;
/** The box (m) of drops that goes with the eye. */
const BOX = [28, 11, 28] as const;
/** Splashes that stand, and how near (m) the child breaks one. */
const CROWNS = 12;
const BREAK = 0.55;
/** Metres a second a drop falls. */
const FALL = 9;

/** Rain that hangs in the air: the child's way is cut through it. Points, a dozen standing splashes and the one great drop that stuck in the works. */
export class HungRain {
  readonly group = new Group();
  readonly trail = new Trail();
  private readonly rain: Points<BufferGeometry, ShaderMaterial>;
  private readonly water = new MeshLambertMaterial({ color: 0xbfe9f7, emissive: 0x2a6f86, flatShading: true, transparent: true, opacity: 0.88, side: DoubleSide });
  private readonly crowns: InstancedMesh;
  private readonly great: Mesh;
  private hung = false;
  private readonly spots: { at: Point; size: number; left: number }[] = [];

  constructor(low: boolean) {
    const k = low ? 1 : 0;
    const rand = seededRandom(77);
    const [air, beside] = [DROPS.air[k], DROPS.beside[k] * TRAIL.slots];
    const seed = new Float32Array((air + beside) * 3).map(() => rand());
    const slot = new Float32Array(air + beside).map((_, i) => (i < air ? -1 : (i - air) % TRAIL.slots));
    this.rain = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(seed, 3)).setAttribute('slot', new BufferAttribute(slot, 1)), new ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { uK: { value: 0 }, uFell: { value: 0 }, uLoose: { value: 0 }, uPx: { value: 1 }, uHead: { value: 0 }, uWay: { value: Array.from({ length: TRAIL.slots }, () => new Vector4()) } },
      vertexShader: /* glsl */ `
        attribute float slot;
        uniform float uK, uFell, uLoose, uPx;
        uniform int uHead;
        uniform vec4 uWay[${TRAIL.slots}];
        varying float vShow;
        void main() {
          vec3 box = vec3(${BOX.map((v) => v.toFixed(1)).join(', ')}), q = position * box;
          float size = 0.1 + 0.11 * fract(position.x * 91.7) * fract(position.z * 57.3);
          q.y -= uFell * (0.85 + 0.3 * position.x);
          vec3 at = cameraPosition + mod(q - cameraPosition, box) - box * 0.5;
          vShow = uK;
          if (slot < 0.0) {
            // Out of the child's way, to the nearer side.
            vec2 side = vec2(0.0);
            float d = 9.0;
            for (int i = 0; i < ${TRAIL.slots}; i++) {
              vec4 a = uWay[i], b = uWay[i == uHead ? i : (i + 1) % ${TRAIL.slots}];
              vec2 ab = b.xz - a.xz;
              float k = clamp(dot(at.xz - a.xz, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
              vec2 off = at.xz - a.xz - ab * k;
              float y = at.y - mix(a.y, b.y, k), far = length(off) + 9.0 * (1.0 - min(a.w, b.w)) + 9.0 * step(2.5, abs(y));
              if (far < d) d = far, side = off;
            }
            float wide = 0.74 + 0.22 * position.z;
            if (d < wide) at.xz += side * (wide / max(d, 0.02) - 1.0);
          } else {
            // Those it has pushed aside hang close along it.
            int i = int(slot + 0.5), j = (i + 1) % ${TRAIL.slots};
            vec4 a = uWay[i], b = uWay[j];
            vec2 ab = b.xz - a.xz;
            float on = i == uHead ? 0.0 : min(a.w, b.w), l = max(length(ab), 0.05);
            float out_ = (position.z > 0.5 ? 1.0 : -1.0) * (0.76 + 0.3 * pow(fract(position.z * 2.0), 2.0));
            at = vec3(mix(a.x, b.x, position.x), mix(a.y, b.y, position.x) + 0.12 + 2.1 * position.y - uLoose, mix(a.z, b.z, position.x));
            at.xz += vec2(ab.y, -ab.x) / l * out_;
            size *= 0.85;
            vShow *= on * step(0.05, position.y * 2.1 + 0.12 - uLoose);
          }
          vec4 mv = viewMatrix * vec4(at, 1.0);
          vShow *= smoothstep(2.0, 3.6, -mv.z) * (1.0 - smoothstep(9.0, 13.8, length(at.xz - cameraPosition.xz)) * 0.9);
          gl_PointSize = vShow > 0.01 ? size * 1.5 * uPx / -mv.z : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vShow;
        void main() {
          vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
          // Round below, drawn out to a point above.
          float w = q.y < -0.35 ? sqrt(max(0.0, 0.36 - (q.y + 0.35) * (q.y + 0.35))) : 0.6 * pow(max(0.0, 1.0 - (q.y + 0.35) / 1.3), 1.35);
          float e = abs(q.x) / max(w, 0.001);
          if (w <= 0.0 || e > 1.0) discard;
          // A drop holds the world upside down: the bright sky at its foot.
          float h = clamp((q.y + 0.95) / 1.5, 0.0, 1.0);
          vec3 c = mix(vec3(0.86, 0.95, 1.0), vec3(0.16, 0.34, 0.50), smoothstep(0.0, 0.62, h));
          c = mix(c, vec3(0.45, 0.95, 1.0), smoothstep(0.66, 1.0, e) * 0.75);
          c = mix(c, vec3(1.0), smoothstep(0.17, 0.08, length(q - vec2(-0.2, -0.12))));
          gl_FragColor = vec4(c, 0.93 * vShow * smoothstep(1.0, 0.88, e));
          #include <colorspace_fragment>
        }`,
    }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 8;
    this.crowns = new InstancedMesh(crown(), this.water, CROWNS);
    this.crowns.frustumCulled = false;
    this.great = new Mesh(lathe([[0, -0.3], [0.2, -0.24], [0.3, -0.06], [0.26, 0.12], [0.12, 0.34], [0, 0.56]], 8, 0xffffff), this.water);
    this.great.name = 'great-drop';
    for (const o of [this.rain, this.crowns, this.great]) o.raycast = () => undefined;
    this.group.name = 'hung-rain';
    this.group.visible = false;
    this.group.add(this.rain, this.crowns, this.great);
  }

  /** The splashes stand at `spots`, the great drop at `stuck`; the way starts where the child is. */
  lay(spots: readonly Point[], stuck: Point, kid: Point): void {
    this.trail.start(kid.x, kid.y, kid.z);
    this.spots.splice(0, Infinity, ...spots.slice(0, CROWNS).map((at, i) => ({ at, size: 1.1 + 0.5 * ((i * 0.618) % 1), left: 1 })));
    this.great.position.set(stuck.x, stuck.y, stuck.z);
    this.rain.material.uniforms['uFell']!.value = 0;
    this.hung = false;
  }

  /** One frame: `k` of it hangs there, the world goes at `pace`, `stuck` of the great drop is left; the spots of the splashes the child breaks. */
  step(dt: number, k: number, pace: number, stuck: number, kid: Point | null, px: number): Point[] {
    this.group.visible = k > 0.002;
    const u = this.rain.material.uniforms;
    u['uK']!.value = smooth(k);
    u['uFell']!.value += FALL * pace * pace * dt;
    // Nothing hangs beside a way that was not walked yet.
    this.hung ||= pace === 0;
    u['uLoose']!.value = this.hung ? u['uLoose']!.value + FALL * pace * pace * dt : 0;
    u['uPx']!.value = px;
    if (kid) this.trail.walk(kid.x, kid.y, kid.z);
    u['uHead']!.value = this.trail.head;
    (u['uWay']!.value as Vector4[]).forEach((v, i) => v.fromArray(this.trail.at, i * 4));
    this.great.visible = stuck > 0.01;
    this.great.scale.setScalar(smooth(stuck));
    const broken: Point[] = [];
    this.crowns.count = this.spots.length;
    this.spots.forEach((s, i) => {
      const near = kid && Math.hypot(kid.x - s.at.x, kid.z - s.at.z) < BREAK && Math.abs(kid.y - s.at.y) < 1;
      if (near && s.left === 1 && k > 0.9) broken.push(s.at);
      if (near || s.left < 1) s.left = Math.max(0, s.left - dt * 5);
      const size = s.size * s.left * smooth(k);
      this.crowns.setMatrixAt(i, M.makeRotationY(i * 2.4).scale(V.set(size, size, size)).setPosition(s.at.x, s.at.y, s.at.z));
    });
    this.crowns.instanceMatrix.needsUpdate = true;
    return broken;
  }
}

const M = new Matrix4();
const V = new Vector3();

/** A drop's splash, standing. */
function crown(): BufferGeometry {
  const wall = new CylinderGeometry(0.25, 0.13, 0.15, 7, 1, true).toNonIndexed().translate(0, 0.075, 0);
  const tips = Array.from({ length: 7 }, (_, i) => {
    const a = ((i + 0.5) / 7) * Math.PI * 2;
    return [
      new ConeGeometry(0.06, 0.16, 3, 1, true).toNonIndexed().rotateX(0.5).translate(0, 0.2, 0.26).rotateY(a),
      new TetrahedronGeometry(0.036).translate(0, 0.34 + 0.06 * (i % 2), 0.34).rotateY(a),
    ];
  });
  return mergeGeometries([wall, ...tips.flat()])!;
}
