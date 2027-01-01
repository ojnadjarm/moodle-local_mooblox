import { Color, CustomBlending, CylinderGeometry, DoubleSide, Group, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three';

/** The beam's light: warm in its heart, the lighthouse's teal where it thins out. */
const HEART = 0xffe9b0;
const EDGE = 0x5fd0c4;

/** The beam's cone: its radius at the lamp and at the far end (m), and how strong it is at the lamp. */
const CONE = { near: 0.5, far: 7.5, strength: 0.34 } as const;

/** Soft light: strongest where the eye looks through the middle of the cone, gone at its edge and at its far end. */
const SHADER = {
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vEye;
    varying vec3 vAxis;
    varying float vAlong;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalMatrix * normal;
      vEye = -p.xyz;
      vAxis = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;
      vAlong = position.z;
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    uniform vec3 uHeart;
    uniform vec3 uEdge;
    uniform float uOn;
    varying vec3 vNormal;
    varying vec3 vEye;
    varying vec3 vAxis;
    varying float vAlong;
    void main() {
      // Looked at along its length it is as bright as from aside.
      vec3 eye = normalize(vEye);
      float deep = min(1.0, abs(dot(normalize(vNormal), eye)) / max(0.16, length(cross(eye, normalize(vAxis)))));
      float a = uOn * pow(deep, 2.2) * pow(max(0.0, 1.0 - vAlong), 1.2) * smoothstep(0.0, 0.006, vAlong);
      gl_FragColor = vec4(mix(uEdge, uHeart, deep * deep), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.55);
    }`,
};

/** How fast (1/s) a swinging beam closes on its aim. */
const SWING_RATE = 2.6;

/** A lighthouse's beam at the marked course's arch: a soft cone of light from the lantern, gone with the mark; it can swing round to it. */
export class MarkBeam {
  readonly group = new Group();
  private readonly cone: Mesh<CylinderGeometry, ShaderMaterial>;
  private t = 0;
  private readonly goal = { yaw: 0, pitch: 0 };
  private readonly now = { yaw: 0, pitch: 0 };
  private swinging = false;

  constructor(private readonly lamp: { readonly x: number; readonly y: number; readonly z: number }) {
    this.group.name = 'mark-beam';
    this.group.visible = false;
    this.group.position.set(lamp.x, lamp.y, lamp.z);
    // A unit cone along +z from the lamp to its far end.
    const g = new CylinderGeometry(CONE.far, CONE.near, 1, 20, 8, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
    this.cone = new Mesh(g, new ShaderMaterial({
      ...SHADER,
      uniforms: { uHeart: { value: new Color(HEART) }, uEdge: { value: new Color(EDGE) }, uOn: { value: CONE.strength } },
      transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    this.cone.renderOrder = 2;
    this.group.add(this.cone);
  }

  /** Where the beam looks now. */
  get yaw(): number {
    return this.now.yaw;
  }

  /** Aims the beam at (x, y, z), or puts it out with null. */
  aim(at: { readonly x: number; readonly y: number; readonly z: number } | null): void {
    this.group.visible = at !== null;
    if (!at) return;
    const dx = at.x - this.lamp.x;
    const dy = at.y - this.lamp.y;
    const dz = at.z - this.lamp.z;
    const length = Math.hypot(dx, dy, dz);
    this.goal.yaw = Math.atan2(dx, dz);
    this.goal.pitch = -Math.atan2(dy, Math.hypot(dx, dz));
    if (!this.swinging) Object.assign(this.now, this.goal);
    this.group.rotation.set(this.now.pitch, this.now.yaw, 0, 'YXZ');
    this.group.scale.set(1, 1, length);
  }

  /** Swings the beam round to its aim from yaw `from`, else from its left (a pick's reveal). */
  swing(from = this.goal.yaw - 1.3): void {
    this.now.yaw = from;
    this.now.pitch = this.goal.pitch;
    this.swinging = true;
  }

  /** Radians still to swing (probes). */
  get left(): number {
    return Math.abs(Math.atan2(Math.sin(this.goal.yaw - this.now.yaw), Math.cos(this.goal.yaw - this.now.yaw)));
  }

  /** A slow breathing glow; call once per frame. */
  update(dt: number): void {
    if (!this.group.visible) return;
    this.t += dt;
    if (this.swinging) {
      const d = Math.atan2(Math.sin(this.goal.yaw - this.now.yaw), Math.cos(this.goal.yaw - this.now.yaw));
      const k = 1 - Math.exp(-SWING_RATE * dt);
      this.now.yaw += d * k;
      this.now.pitch += (this.goal.pitch - this.now.pitch) * k;
      if (Math.abs(d) < 0.002) {
        this.swinging = false;
        Object.assign(this.now, this.goal);
      }
      this.group.rotation.set(this.now.pitch, this.now.yaw, 0, 'YXZ');
    }
    this.cone.material.uniforms['uOn']!.value = CONE.strength * (0.87 + 0.13 * Math.sin(this.t * 1.6));
  }

  dispose(): void {
    this.group.removeFromParent();
    this.cone.geometry.dispose();
    this.cone.material.dispose();
  }
}
