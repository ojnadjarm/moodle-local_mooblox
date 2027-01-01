import { AdditiveBlending, Box3, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Points, ShaderMaterial, Vector3 } from 'three';
import { seededRandom } from '../../world/random';
import type { BeastKind } from '../../world/beasts';
import { BREEDS } from '../../world/fauna/breeds';
import { FamilyRig, J, pose, POSE, type Pose, type PoseSpec } from '../../world/fauna/rig';
import type { FinishPlan } from './plan';

/** How an animal moves through the sky: the two ends of its stroke, seconds for a whole one, and how big it is (m, its longest side). */
interface Gait {
  readonly out: Pose;
  readonly in: Pose;
  readonly every: number;
  readonly size: number;
}
const gait = (out: PoseSpec, back: PoseSpec, every: number, size: number): Gait => ({ out: pose(out), in: pose(back), every, size });
const SKY_GAIT: Readonly<Record<BeastKind, Gait>> = {
  fox: gait(
    { nod: -0.1, arms: [0, -1.25, 0], legs: [0, 1.15, 0], head: [0, 0.08, 0], ears: [0.3, -0.7, -0.35], tail: [0, 0.25, 0], tip: [0, 0.2, 0] },
    { nod: 0.14, arms: [0, 0.6, 0], legs: [0, -0.75, 0], head: [0, -0.12, 0], ears: [0.15, -0.35, -0.2], tail: [0, -0.1, 0], tip: [0, -0.2, 0] }, 1.5, 37),
  bear: gait(
    { nod: -0.12, arms: [0, -1.2, 0], legs: [0, 1.05, 0], head: [0, 0.05, 0] },
    { nod: 0.16, arms: [0, 0.5, 0], legs: [0, -0.7, 0], head: [0, -0.14, 0] }, 1.8, 32),
  dragon: gait(
    { nod: -0.05, arms: [0, 0.75, 0, 0.8], legs: [0, 1.0, 0], head: [0, -0.02, 0], ears: [0.1, 0, 0.75], tail: [0, 0.12, 0], tip: [0, 0.2, 0] },
    { nod: 0.05, arms: [0, 0.55, 0, 0.8], legs: [0, 0.8, 0], head: [0, 0.1, 0], ears: [0.1, 0, -0.45], tail: [0, -0.12, 0], tip: [0, -0.15, 0] }, 1.7, 38),
  owl: gait(
    { nod: 1.0, head: [0, -0.9, 0], tail: [0, 0.15, 0], ears: [0, -0.5, -0.2], arms: [-0.05, -0.9, 0.6], legs: [0.1, 0, 0] },
    { nod: 1.05, head: [0, -0.95, 0], tail: [0, -0.1, 0], ears: [0, -0.5, -0.2], arms: [-0.05, -0.9, -0.5], legs: [0.1, 0, 0] }, 1.9, 40),
  whale: gait(
    { nod: -0.06, arms: [0, 0, 0.4], rump: [0, 0.28, 0], tail: [0, 0.35, 0] },
    { nod: 0.08, arms: [0, 0, -0.25], rump: [0, -0.26, 0], tail: [0, -0.4, 0] }, 3, 42),
};

/** Northern light in an animal's shape: bright along its edges, violet at the tail and mint at the head, slow rays going through it. */
function lightMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexColors: true, transparent: true, blending: AdditiveBlending, fog: false, toneMapped: false,
    uniforms: { uT: { value: 0 }, uShow: { value: 0 }, uLong: { value: new Vector3(-1, 1, 1) } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      uniform vec3 uLong;
      varying vec3 vRest, vTint, vN, vV;
      varying float vAlong, vEye;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vRest = position;
        vTint = color;
        vAlong = (position.z - uLong.x) / (uLong.y - uLong.x);
        vEye = 1.0 - step(0.5, abs(skinIndex.x - ${J.eyes}.0));
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vN = transformedNormal;
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uT, uShow;
      varying vec3 vRest, vTint, vN, vV;
      varying float vAlong, vEye;
      void main() {
        float rim = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 1.6);
        float ray = 0.78 + 0.22 * sin(vRest.z * 9.0 + sin(vRest.y * 5.0 + uT * 0.6) * 1.5 - uT * 1.6);
        vec3 c = mix(vec3(0.62, 0.20, 0.86), vec3(0.10, 0.86, 0.50), smoothstep(0.05, 0.5, vAlong));
        c = mix(c, vec3(0.32, 0.96, 0.66), smoothstep(0.55, 0.95, vAlong));
        float lum = dot(vTint, vec3(0.333));
        c *= (0.20 + 1.0 * rim) * ray * (0.5 + 1.1 * lum);
        c = mix(c, vec3(0.95, 1.0, 0.85), vEye * 0.9);
        gl_FragColor = vec4(c * uShow, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

const FOLDS = 44;
/** Seconds of flight the curtain hangs behind, how high it has grown by its end (m), and how soon it lets go. */
const TRAIL = { long: 4.6, tall: 30, gone: 1.1 } as const;

/** The curtain the animal draws across the sky, hung from the way its tail went. */
function curtainMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false, toneMapped: false,
    uniforms: { uT: { value: 0 }, uShow: { value: 0 } },
    vertexShader: 'varying vec2 vAt; attribute vec2 at; void main() { vAt = at; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uT, uShow;
      varying vec2 vAt;
      void main() {
        float x = vAt.x * 11.0, y = vAt.y;
        float ray = 0.6 + 0.22 * sin(x * 2.3 + uT * 0.5) + 0.18 * sin(x * 6.1 - uT * 0.7 + sin(x * 0.9) * 2.0);
        float age = clamp(1.0 - (uT - vAt.x) / ${TRAIL.long.toFixed(1)}, 0.0, 1.0);
        vec3 c = mix(vec3(0.05, 0.70, 0.34), vec3(0.10, 0.22, 0.85), smoothstep(0.1, 0.5, y));
        c = mix(c, vec3(0.55, 0.10, 0.70), smoothstep(0.4, 0.95, y));
        float body = smoothstep(0.0, 0.08, y) * pow(clamp(1.0 - y, 0.0, 1.0), 1.5) * smoothstep(0.0, 0.5, age) * smoothstep(1.0, 0.93, age);
        gl_FragColor = vec4(c * body * ray * uShow, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Sparks: how many the animal sheds on its way and how many it bursts into at the dock; a phone has half. */
const SPARKS = { way: 110, burst: 230 } as const;

/** Every spark knows when it leaves the animal and where it comes down; those of the dive come down on the island just as the colour gets there. */
function sparkMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false,
    uniforms: { uT: { value: 0 }, uPx: { value: 500 } },
    vertexShader: /* glsl */ `
      attribute vec3 to;
      attribute vec4 life;
      uniform float uT, uPx;
      varying float vA, vWarm;
      void main() {
        float k = (uT - life.x) / life.y;
        vec3 p = mix(position, to, vec3(1.0 - (1.0 - k) * (1.0 - k), k, 1.0 - (1.0 - k) * (1.0 - k)));
        p.y += life.z * 4.0 * k * (1.0 - k);
        vA = step(0.0, k) * smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.8, k);
        vWarm = step(0.5, life.z) * smoothstep(0.3, 1.0, k);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = vA > 0.0 ? clamp(life.w * uPx / -mv.z, 1.5, 26.0) : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA, vWarm;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        vec3 c = mix(vec3(0.22, 0.95, 0.50), vec3(1.0, 0.66, 0.26), vWarm);
        gl_FragColor = vec4(c * vA * (smoothstep(1.0, 0.0, d) * 0.45 + smoothstep(0.4, 0.1, d) * 0.8), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** The animal of light with its curtain and its sparks; made once, shaped anew for each show. */
export class LightBeast {
  readonly group = new Group();
  private readonly skin = lightMaterial();
  private readonly veil = curtainMaterial();
  private readonly glint = sparkMaterial();
  private readonly curtain: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly sparks: Points<BufferGeometry, ShaderMaterial>;
  private rig: FamilyRig | null = null;
  private gait = SKY_GAIT.fox;
  private size = 1;
  private readonly now: Pose = new Float32Array(POSE);
  private readonly at = new Vector3();
  private readonly way = new Vector3();
  private readonly tail = new Vector3();
  private bank = 0;
  private yaw = 0;

  constructor(private readonly low: boolean) {
    const hung = new BufferGeometry();
    hung.setAttribute('position', new BufferAttribute(new Float32Array((FOLDS + 1) * 6), 3));
    hung.setAttribute('at', new BufferAttribute(new Float32Array((FOLDS + 1) * 4), 2));
    const index: number[] = [];
    for (let i = 0; i < FOLDS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    hung.setIndex(index);
    this.curtain = new Mesh(hung, this.veil);
    const n = this.count;
    const dots = new BufferGeometry();
    for (const [name, size] of [['position', 3], ['to', 3], ['life', 4]] as const) dots.setAttribute(name, new BufferAttribute(new Float32Array(n * size), size));
    this.sparks = new Points(dots, this.glint);
    this.curtain.renderOrder = 4;
    this.sparks.renderOrder = 7;
    this.group.add(this.curtain, this.sparks);
    for (const o of [this.curtain, this.sparks]) o.frustumCulled = false;
    this.group.name = 'finish-light';
    this.group.visible = false;
    this.become('fox');
  }

  private get count(): number {
    return (SPARKS.way + SPARKS.burst) / (this.low ? 2 : 1);
  }

  /** Takes the shape of `kind`. */
  become(kind: BeastKind): void {
    this.rig?.dispose();
    const rig = (this.rig = new FamilyRig(this.skin, { ...BREEDS[kind](), toys: [] }, 1));
    rig.mesh.castShadow = rig.mesh.receiveShadow = false;
    rig.mesh.name = 'light-beast';
    rig.mesh.renderOrder = 6;
    const box = new Box3().setFromBufferAttribute(rig.mesh.geometry.getAttribute('position') as BufferAttribute);
    const s = box.getSize(new Vector3());
    this.gait = SKY_GAIT[kind];
    this.size = this.gait.size / Math.max(s.x, s.y, s.z);
    (this.skin.uniforms['uLong']!.value as Vector3).set(box.min.z, box.max.z, 0);
    this.group.add(rig.mesh);
  }

  /** Lays out the sparks of one show. */
  ready(plan: FinishPlan): void {
    const rand = seededRandom(15);
    const g = this.sparks.geometry;
    const [from, to, life] = ['position', 'to', 'life'].map((n) => g.getAttribute(n) as BufferAttribute) as [BufferAttribute, BufferAttribute, BufferAttribute];
    const { leap, land } = plan.at;
    const { dock, to: isle } = plan.route;
    const way = this.count * (SPARKS.way / (SPARKS.way + SPARKS.burst));
    for (let i = 0; i < this.count; i++) {
      const size = 0.35 + rand() ** 2 * 0.55;
      if (i < way) {
        // Shed from under its belly and paws, down to the water.
        const s = (0.1 + 0.86 * ((i + rand()) / way)) * (land - leap);
        const p = plan.place(s, this.at);
        const [dx, dz] = [(rand() - 0.5) * 12, (rand() - 0.5) * 12];
        from.setXYZ(i, p.x + dx, p.y - 4 - rand() * 3, p.z + dz);
        to.setXYZ(i, p.x + dx * 1.8, 0, p.z + dz * 1.8);
        life.setXYZW(i, leap + s, 2.6 + rand() * 1.6, 0, size);
      } else {
        const [a, r] = [rand() * 2 * Math.PI, Math.sqrt(rand()) * isle.radius * 0.96];
        const [x, z] = [isle.x + Math.cos(a) * r, isle.z + Math.sin(a) * r];
        const born = land - 0.1 + rand() * 0.25;
        const d = Math.hypot(x - dock.x, z - dock.z);
        from.setXYZ(i, dock.x, 2, dock.z);
        to.setXYZ(i, x, 1, z);
        life.setXYZW(i, born, Math.max(0.5, plan.reached(d) - born), 5 + d * 0.16 + rand() * 4, size);
      }
    }
    for (const a of [from, to, life]) a.needsUpdate = true;
    this.bank = 0;
    this.yaw = NaN;
  }

  /** One frame, `t` seconds into the show; `px`: canvas pixels a metre covers at 1 m. */
  update(plan: FinishPlan, t: number, dt: number, px: number): void {
    const { leap, land } = plan.at;
    const s = t - leap;
    this.at.set(0, 0, 0);
    plan.place(s, this.at);
    plan.heading(Math.max(0, s), this.way);
    const yaw = Math.atan2(this.way.x, this.way.z);
    const turn = Number.isNaN(this.yaw) || dt <= 0 ? 0 : Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) / dt;
    this.yaw = yaw;
    this.bank += (Math.max(-0.5, Math.min(0.5, -turn * 0.45)) - this.bank) * Math.min(1, dt * 3);
    this.stand(this.at, yaw, -Math.asin(Math.max(-1, Math.min(1, this.way.y))), this.bank, s);
    const on = plan.light(t);
    this.skin.uniforms['uT']!.value = this.veil.uniforms['uT']!.value = this.glint.uniforms['uT']!.value = t;
    this.skin.uniforms['uShow']!.value = on;
    this.rig!.mesh.visible = on > 0.002;
    const left = 1 - Math.min(1, Math.max(0, (t - land + 0.5) / TRAIL.gone));
    this.curtain.visible = s > 0 && left > 0;
    this.veil.uniforms['uShow']!.value = left * left;
    if (this.curtain.visible) this.hang(plan, t);
    this.sparks.visible = s > 0;
    this.glint.uniforms['uPx']!.value = px;
  }

  /** Reduced motion: the animal stands still in the sky at `at`, side on to the one who looks up. */
  hold(at: Vector3, yaw: number, on: number): void {
    this.stand(at, yaw, -0.22, 0, 0);
    this.skin.uniforms['uT']!.value = 0;
    this.skin.uniforms['uShow']!.value = on;
    this.rig!.mesh.visible = on > 0.002;
    this.curtain.visible = this.sparks.visible = false;
  }

  private stand(at: Vector3, yaw: number, pitch: number, bank: number, s: number): void {
    const { out, in: back, every } = this.gait;
    const k = 0.5 + 0.5 * Math.cos((2 * Math.PI * s) / every);
    for (let i = 0; i < POSE; i++) this.now[i] = back[i]! + (out[i]! - back[i]!) * k;
    this.now[1]! += pitch;
    this.now[2]! += bank;
    this.rig!.put(0, at.x, at.y - 0.55 * this.size, at.z, yaw, this.size, this.now);
  }

  /** Hangs the curtain along the last seconds of the tail's way. */
  private hang(plan: FinishPlan, t: number): void {
    const { leap, land } = plan.at;
    const g = this.curtain.geometry;
    const [pos, at] = [g.getAttribute('position') as BufferAttribute, g.getAttribute('at') as BufferAttribute];
    for (let i = 0; i <= FOLDS; i++) {
      const back = (i / FOLDS) * TRAIL.long;
      const when = Math.max(leap, Math.min(land - 0.3, t - back));
      const age = Math.min(1, (t - when) / TRAIL.long);
      // The tail follows half a length behind the middle.
      const p = plan.place(Math.max(0, when - leap - 0.42), this.tail);
      const sway = Math.sin(when * 2.6 + t * 0.35) * 3.2 * age;
      const y = p.y + 1 + age * 3;
      pos.setXYZ(i * 2, p.x + sway, y, p.z - sway);
      pos.setXYZ(i * 2 + 1, p.x + sway * 1.5, y + 3 + TRAIL.tall * Math.sqrt(age), p.z - sway * 1.5);
      at.setXY(i * 2, when, 0);
      at.setXY(i * 2 + 1, when, 1);
    }
    pos.needsUpdate = at.needsUpdate = true;
  }

  dispose(): void {
    this.rig?.dispose();
    this.group.removeFromParent();
    for (const o of [this.curtain, this.sparks]) o.geometry.dispose(), o.material.dispose();
    this.skin.dispose();
  }
}
