import { BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, InstancedMesh, Matrix4, MeshLambertMaterial, OctahedronGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seededRandom } from '../world/random';
import { attr, group, place, px, type Live, type Shot } from './moments';

/** A drop's splash, standing. */
function crown(): BufferGeometry {
  const wall = new CylinderGeometry(0.25, 0.13, 0.15, 9, 1, true).toNonIndexed().translate(0, 0.075, 0);
  const tips = Array.from({ length: 9 }, (_, i) => {
    const a = ((i + 0.5) / 9) * Math.PI * 2;
    return [
      new ConeGeometry(0.055, 0.15, 3, 1, true).toNonIndexed().rotateX(0.5).translate(0, 0.2, 0.26).rotateY(a),
      new OctahedronGeometry(0.032).translate(0, 0.34 + 0.06 * (i % 2), 0.34).rotateY(a),
    ];
  });
  return mergeGeometries([wall, ...tips.flat()])!;
}

/** 3. Rain on the main island: a drop has got into the Timekeeper's works, his clock stops, and so does everything but the child. */
export function still(m: Live): Shot {
  const at = place(m, 0);
  const rand = seededRandom(77);
  const kid = at(5.3, -0.9);
  const tower = at(-14, 0);
  m.player.teleport(kid.x, kid.z, Math.atan2(tower.x - kid.x, tower.z - kid.z) - 0.15);
  // The way the child came, free of drops.
  const path = [[5, -0.95], [7.5, -0.5], [10, -0.15], [12.5, 0], [16, 0.1]].map(([u, v]) => at(u!, v!));
  const gap = (p: Vector3): number => Math.min(...path.slice(1).map((b, i) => {
    const a = path[i]!, [dx, dz] = [b.x - a.x, b.z - a.z];
    const k = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
  }));
  const drops: number[] = [];
  const sizes: number[] = [];
  const p = new Vector3();
  while (sizes.length < 2400) {
    p.copy(at(17 - rand() * 27, (rand() - 0.5) * 26, 0.15 + rand() * 9));
    const d = gap(p);
    if (p.y < 2.6 && d < 0.85) continue;
    drops.push(p.x, p.y, p.z), sizes.push(0.11 + rand() ** 2 * 0.11);
  }
  // Those the child pushed aside hang along its way.
  for (let i = 0; i < 900; i++) {
    const k = rand() * (path.length - 1);
    const [a, b] = [path[Math.floor(k)]!, path[Math.floor(k) + 1]!];
    p.lerpVectors(a, b, k % 1);
    const s = (rand() > 0.5 ? 1 : -1) * (0.88 + rand() ** 2 * 0.3) / Math.hypot(b.x - a.x, b.z - a.z);
    drops.push(p.x + (b.z - a.z) * s, 0.15 + rand() * 1.9, p.z + (a.x - b.x) * s), sizes.push(0.09 + rand() * 0.05);
  }
  const rain = new Points(new BufferGeometry().setAttribute('position', attr(drops, 3)).setAttribute('size', attr(sizes, 1)), new ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false, uniforms: { uPx: { value: 1 } },
    vertexShader: 'attribute float size; uniform float uPx; varying float vNear; void main() { vec4 mv = viewMatrix * vec4(position, 1.0); vNear = smoothstep(1.3, 2.2, -mv.z) * (1.0 - smoothstep(13.0, 24.0, -mv.z) * 0.75); gl_PointSize = vNear > 0.0 ? size * 1.5 * uPx / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `
      varying float vNear;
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
        gl_FragColor = vec4(c, 0.93 * vNear * smoothstep(1.0, 0.88, e));
        #include <colorspace_fragment>
      }`,
  }));
  rain.frustumCulled = false;
  rain.renderOrder = 8;
  const water = new MeshLambertMaterial({ color: 0xbfe9f7, emissive: 0x2a6f86, flatShading: true, transparent: true, opacity: 0.88, side: DoubleSide });
  const crowns = new InstancedMesh(crown(), water, 40);
  const mat = new Matrix4();
  for (let i = 0; i < 40;) {
    const [a, r] = [rand() * Math.PI * 2, 3.5 + rand() * 3.7];
    const q = at(Math.cos(a) * r, Math.sin(a) * r, 0.14);
    if (gap(q) < 0.6) continue;
    crowns.setMatrixAt(i++, mat.makeRotationY(rand() * 6).scale(new Vector3(1, 1, 1).multiplyScalar(1.0 + rand() * 0.6)).setPosition(q));
  }
  const g = group(m, crowns);
  g.add(rain);
  return {
    island: 0, eye: [14.2, 1.5, 3.7], look: [-3.5, -1.6, 4.3], fov: 58,
    each: () => void (rain.material.uniforms['uPx']!.value = px(m)),
  };
}
