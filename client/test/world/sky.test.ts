import { describe, expect, it } from 'vitest';
import { IcosahedronGeometry, PerspectiveCamera, SphereGeometry, Vector3 } from 'three';
import { CLOUD_HIGH, CLOUD_RING, cloudPuffs } from '../../src/world/sky-data';
import { compassHalf, FaceRing, facing } from '../../src/world/sky';

describe('cloud layer design', () => {
  it('is the same for the same seed', () => {
    expect(cloudPuffs(7)).toEqual(cloudPuffs(7));
    expect(cloudPuffs(7)).not.toEqual(cloudPuffs(8));
  });

  it('puts ring clouds in every eighth of the sky, just above an eye-level horizon', () => {
    const ring = cloudPuffs(7).slice(0, CLOUD_RING.count);
    const sectors = new Set(ring.map((c) => Math.floor(((Math.atan2(c.z, c.x) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4))));
    expect(sectors.size).toBe(8);
    for (const c of ring) {
      const elevation = (Math.atan2(c.y - 3, Math.hypot(c.x, c.z)) * 180) / Math.PI;
      expect(elevation).toBeGreaterThan(3);
      expect(elevation).toBeLessThan(16);
    }
  });

  it('builds each cloud as a cumulus of 4-7 billows on one flat base, biggest first', () => {
    const all = cloudPuffs(7);
    expect(all).toHaveLength(CLOUD_RING.count + CLOUD_HIGH.count);
    for (const c of all) {
      expect(c.lumps.length).toBeGreaterThanOrEqual(4);
      expect(c.lumps.length).toBeLessThanOrEqual(7);
      expect(Math.max(...c.lumps.map((l) => l.r))).toBe(c.lumps[0]!.r);
      expect(Math.min(...c.lumps.map((l) => l.dy - l.r * 0.8))).toBeLessThan(0);
      const width = Math.max(...c.lumps.map((l) => l.dx + l.r)) - Math.min(...c.lumps.map((l) => l.dx - l.r));
      const height = Math.max(...c.lumps.map((l) => l.dy + l.r * 0.8));
      expect(width / height).toBeGreaterThan(1.8);
      expect(width / height).toBeLessThan(3.6);
    }
  });
});

describe('cloud faces kept for the eye-level ring', () => {
  const faces = (g: ReturnType<typeof facing>) => {
    const p = g.getAttribute('position');
    return Array.from({ length: p.count / 3 }, (_, f) => [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, f * 3 + k)));
  };
  const front = (t: Vector3[], y: number) => new Vector3().subVectors(t[1]!, t[0]!).cross(new Vector3().subVectors(t[2]!, t[0]!)).dot(new Vector3(t[0]!.x, t[0]!.y - y, t[0]!.z)) < 0;
  const key = (t: Vector3[]) => t.map((v) => v.toArray().map((n) => n.toFixed(4)).join()).join('|');

  it('keeps every face a camera anywhere in the height range sees, and drops the far side', () => {
    const billow = () => new IcosahedronGeometry(12, 1).translate(260, 40, -90);
    const all = faces(billow());
    const kept = new Set(faces(facing(billow(), [-5, 200])).map(key));
    for (const y of [-5, 0, 3, 12, 40, 41, 120, 200]) for (const t of all) if (front(t, y)) expect(kept.has(key(t))).toBe(true);
    expect(kept.size).toBeLessThan(all.length * 0.75);
    expect(kept.size).toBeGreaterThan(all.length * 0.4);
  });
});

describe('sky faces drawn for a view', () => {
  const ball = new SphereGeometry(50, 40, 18, 0, 2 * Math.PI, 0.01, Math.PI - 0.02).toNonIndexed().getAttribute('position').array;
  const ring = new FaceRing(ball);

  it('hold every face the camera sees, and less than half of all in a level view', () => {
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 200);
    const v = new Vector3();
    for (const pitch of [0, 0.4, -0.7, 1.5]) for (let yaw = -3.1; yaw < 3.2; yaw += 0.31) {
      camera.lookAt(v.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)));
      camera.updateMatrixWorld();
      const dir = camera.getWorldDirection(new Vector3());
      const { start, count } = ring.run(Math.atan2(dir.z, dir.x), compassHalf(camera, dir.y));
      const drawn = new Set(ring.order.slice(start, start + count));
      expect(drawn.size).toBe(count);
      if (pitch === 0) expect(count).toBeLessThan(ball.length / 9 / 2);
      for (let f = 0; f < ball.length / 9; f++) {
        const seen = [0, 3, 6].some((k) => {
          v.fromArray(ball, f * 9 + k).project(camera);
          return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && Math.abs(v.z) < 1;
        });
        if (seen) expect(drawn.has(f)).toBe(true);
      }
    }
  });
});
