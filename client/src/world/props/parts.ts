import {
  BoxGeometry,
  BufferAttribute,
  Euler,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from '../landmarks/shapes';

/** Collects painted, placed primitives and merges them into one mesh (one draw call). */
export class Parts {
  private readonly list: BufferGeometry[] = [];

  box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, yaw = 0, pitch = 0): this {
    return this.add(new BoxGeometry(w, h, d), color, x, y, z, yaw, pitch);
  }

  /** A mark lying on a face that looks to +z: ink, a label, a stitch. */
  flat(w: number, h: number, color: number, x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0): this {
    return this.add(new PlaneGeometry(w, h), color, x, y, z, yaw, pitch, roll);
  }

  /** Places a primitive painted `color`; null keeps its own vertex colours (striped or banded pieces). */
  add(g: BufferGeometry, color: number | null, x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0): this {
    g.applyMatrix4(placed(x, y, z, yaw, pitch, roll));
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

  /** Moves another set's primitives in after this one's, turned and shifted to (x, y, z). */
  append(other: Parts, x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0): this {
    const m = placed(x, y, z, yaw, pitch, roll);
    for (const g of other.list.splice(0)) this.list.push(g.applyMatrix4(m));
    return this;
  }

  /** Merges everything into one geometry; where only some pieces carry a surface tag, the rest go by their colour (0). */
  geometry(name = 'parts'): BufferGeometry {
    if (this.list.some((g) => g.getAttribute('surface'))) {
      for (const g of this.list) if (!g.getAttribute('surface')) g.setAttribute('surface', new BufferAttribute(new Float32Array(g.getAttribute('position').count), 1));
    }
    const merged = mergeGeometries(this.list, false);
    for (const g of this.list) g.dispose();
    if (!merged) throw new Error(`mooblox: cannot merge ${name}`);
    return merged;
  }

  /** Merges everything into one mesh. */
  mesh(name: string, material: Material): Mesh {
    const mesh = new Mesh(this.geometry(name), material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

const placed = (x: number, y: number, z: number, yaw: number, pitch: number, roll: number): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ')), new Vector3(1, 1, 1));
