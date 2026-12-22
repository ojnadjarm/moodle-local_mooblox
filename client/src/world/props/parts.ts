import {
  BoxGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from '../material-kit';

/** Collects painted, placed primitives and merges them into one mesh (one draw call). */
export class Parts {
  private readonly list: BufferGeometry[] = [];

  box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, yaw = 0, pitch = 0): this {
    return this.add(new BoxGeometry(w, h, d), color, x, y, z, yaw, pitch);
  }

  cylinder(r: number, h: number, color: number, x: number, y: number, z: number, segments = 12): this {
    return this.add(new CylinderGeometry(r, r, h, segments), color, x, y, z);
  }

  /** Places a primitive painted `color`; null keeps its own vertex colours (striped or banded pieces). */
  add(g: BufferGeometry, color: number | null, x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0): this {
    const q = new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
    g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(1, 1, 1)));
    g.deleteAttribute('uv');
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    this.list.push(color === null ? flat : paint(flat, color));
    return this;
  }

  /** Vertices collected so far. */
  get vertices(): number {
    return this.list.reduce((n, g) => n + g.getAttribute('position').count, 0);
  }

  /** Moves another set's primitives in after this one's, shifted by (x, y, z). */
  append(other: Parts, x = 0, y = 0, z = 0): this {
    for (const g of other.list.splice(0)) this.list.push(g.translate(x, y, z));
    return this;
  }

  /** Merges everything into one mesh. */
  mesh(name: string, material: Material): Mesh {
    const merged = mergeGeometries(this.list, false);
    for (const g of this.list) {
      g.dispose();
    }
    if (!merged) {
      throw new Error(`mooblox: cannot merge ${name}`);
    }
    const mesh = new Mesh(merged, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}
