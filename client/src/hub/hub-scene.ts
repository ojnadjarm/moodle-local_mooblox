import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { alternate, box, cone, prism } from '../world/landmarks/shapes';
import { THEMES } from '../world/landmarks/themes';
import type { LookPalette } from '../world/look';
import { SIGN_CELLS, signCell, SignAtlas } from './hub-signs';
import { LOGO_SCALE, type HubSpots, type Spot } from './hub-layout';
import { logoSignParts } from './logo-sign';

/** Sign cells: the board's four course cards and its title, the treasury's four plaques, the tailor's and the boatyard's names. */
export const CELL = { cards: 0, title: 4, treasury: 5, tailor: 9, boatyard: 10 } as const;
/** Course cards the board itself shows (the rest are in its list). */
export const BOARD_CARDS = 4;
/** The departure board: posts, face (w x h from `y`), the card grid on it. */
const BOARD = { w: 3.8, h: 2.7, y: 1.0, post: 0.16, title: { w: 1.62, h: 0.81 }, card: { w: 1.62, h: 0.81 } } as const;
/** A treasury plinth (radius, height) and its plaque. */
export const PLINTH = { r: 0.8, h: 1.05 } as const;
const PLAQUE = { w: 2.2, h: 1.1, y: 0.62 } as const;
const STALL = { w: 3.2, d: 2.2, h: 2.5 } as const;
const NAME = { w: 2.4, h: 1.2 } as const;
const AWNING = THEMES.arts;

/** The hub's own fixtures: one merged mesh, the sign atlas they show, and the meshes the kid collides with. */
export interface HubScene {
  readonly group: Group;
  readonly signs: SignAtlas;
  readonly solids: readonly Mesh[];
  dispose(): void;
}

/** Builds the departure board, the treasury plinths, the tailor's stall, the boatyard and the logo gateway at `spots`, on ground `y` per spot. */
export function buildHubScene(p: LookPalette, spots: HubSpots, ground: (s: Spot) => number, plastic: Material): HubScene {
  const parts: BufferGeometry[] = [];
  const put = (g: BufferGeometry[], s: Spot): void => {
    const y = ground(s);
    for (const x of g) parts.push(x.rotateY(s.yaw).translate(s.x, y, s.z));
  };
  put(boardParts(p), spots.board);
  for (const s of spots.treasury) put([prism(PLINTH.r, PLINTH.r + 0.15, PLINTH.h, 8, p.trim), prism(PLINTH.r + 0.04, PLINTH.r + 0.04, 0.08, 8, AWNING.accent, 0, 0, PLINTH.h)], s);
  put(stallParts(p), spots.tailor);
  put(yardParts(p), spots.boatyard);
  put(logoSignParts(p).map((g) => g.scale(LOGO_SCALE, LOGO_SCALE, LOGO_SCALE)), spots.logo);
  const solid = merged('hub-fixtures', parts, plastic);
  solid.castShadow = true;

  const signs = new SignAtlas();
  const material = new MeshBasicMaterial({ map: signs.texture, alphaTest: 0.5, toneMapped: false });
  const quads: BufferGeometry[] = [];
  const on = (g: BufferGeometry, s: Spot): BufferGeometry => g.rotateY(s.yaw).translate(s.x, ground(s), s.z);
  const face = BOARD.y + BOARD.h;
  quads.push(on(quad(BOARD.title.w, BOARD.title.h, CELL.title).translate(0, face - 0.48, 0.13), spots.board));
  for (let i = 0; i < BOARD_CARDS; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    quads.push(on(quad(BOARD.card.w, BOARD.card.h, CELL.cards + i).translate((col - 0.5) * (BOARD.card.w + 0.12), face - 1.42 - row * (BOARD.card.h + 0.1), 0.13), spots.board));
  }
  spots.treasury.forEach((s, i) => quads.push(on(quad(PLAQUE.w, PLAQUE.h, CELL.treasury + i).rotateX(-0.25).translate(0, PLAQUE.y, PLINTH.r + 0.17), s)));
  quads.push(on(quad(NAME.w, NAME.h, CELL.tailor).translate(0, STALL.h + 0.75, STALL.d / 2 + 0.06), spots.tailor));
  quads.push(on(quad(NAME.w, NAME.h, CELL.boatyard).translate(0, 2.9, -0.55), spots.boatyard));
  if (CELL.boatyard >= SIGN_CELLS) throw new Error('hub: more signs than atlas cells');
  const signMesh = new Mesh(mergeGeometries(quads, false)!, material);
  signMesh.name = 'hub-signs';
  for (const g of quads) g.dispose();

  const group = new Group();
  group.name = 'hub';
  group.add(solid, signMesh);
  return {
    group,
    signs,
    solids: [solid],
    dispose: () => {
      solid.geometry.dispose();
      signMesh.geometry.dispose();
      signs.dispose();
      material.dispose();
    },
  };
}

/** The departure board: two wooden posts, a deep-blue face in a cream frame under a little roof; it faces +z. */
function boardParts(p: LookPalette): BufferGeometry[] {
  const { w, h, y, post } = BOARD;
  const top = y + h;
  return [
    ...[-1, 1].map((side) => box(post * 2, top + 0.5, post * 2, p.woodDark, side * (w / 2 + post), 0, 0)),
    box(w + 0.3, h + 0.3, 0.16, p.trim, 0, y - 0.15, 0),
    box(w, h, 0.2, 0x24477a, 0, y, 0.02),
    box(w + 0.9, 0.14, 1.0, p.trimShade, 0, top + 0.5, 0),
    cone((w + 0.9) / 2, 0.55, 4, AWNING.accent, 0, top + 0.64, 0, Math.PI / 4).scale(1, 1, 0.32),
  ];
}

/** The tailor's stall: four posts, a counter, a striped awning, a mannequin and a clothes rail; open to +z. */
function stallParts(p: LookPalette): BufferGeometry[] {
  const { w, d, h } = STALL;
  const out: BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(box(0.16, h, 0.16, p.woodDark, sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1)));
  out.push(box(w, 0.9, 0.5, p.wood, 0, 0, d / 2 - 0.3), box(w + 0.1, 0.08, 0.6, p.trim, 0, 0.9, d / 2 - 0.3));
  out.push(alternate(box(w + 0.5, 0.5, d + 0.5, AWNING.accent, 0, h, 0), 0xfff4e0, 2));
  out.push(cone(Math.hypot(w, d) / 2 + 0.3, 0.6, 4, AWNING.accentShade, 0, h + 0.5, 0, Math.PI / 4).scale(w / Math.hypot(w, d) * 1.2, 1, d / Math.hypot(w, d) * 1.2));
  // Mannequin in a bright tunic, and a rail of shirts behind the counter.
  out.push(prism(0.06, 0.06, 1.0, 6, p.woodDark, -0.8, 0, -0.2), prism(0.28, 0.36, 0.75, 8, 0x4f8fe6, -0.8, 1.0, -0.2), prism(0.18, 0.18, 0.3, 8, p.trim, -0.8, 1.75, -0.2));
  out.push(box(1.6, 0.06, 0.06, p.woodDark, 0.5, 1.95, -0.6));
  [0xe5484d, 0xf6c445, 0x5db761, 0x8e5ad8].forEach((c, i) => out.push(box(0.32, 0.7, 0.1, c, -0.1 + i * 0.4, 1.2, -0.6)));
  return out;
}

/** The boatyard: a little hull upside down on two trestles, paint pots and a name board on a post; it faces +z. */
function yardParts(p: LookPalette): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (const x of [-0.9, 0.9]) out.push(box(0.12, 0.8, 1.2, p.woodDark, x, 0, 0), box(0.5, 0.1, 1.3, p.wood, x, 0.8, 0));
  out.push(prism(0.55, 0.85, 0.45, 6, 0x2fa39a, 0, 0.9, 0).scale(1.9, 1, 0.8), prism(0.86, 0.86, 0.08, 6, p.trim, 0, 0.9, 0).scale(1.9, 1, 0.8));
  [0xe5484d, 0xf6c445, 0x2f7fe0].forEach((c, i) => out.push(prism(0.16, 0.14, 0.28, 8, c, -0.5 + i * 0.5, 0, 0.95)));
  out.push(box(0.14, 2.6, 0.14, p.woodDark, 1.45, 0, -0.55), box(0.14, 2.6, 0.14, p.woodDark, -1.45, 0, -0.55));
  return out;
}

/** A sign quad w x h facing +z, mapped to atlas cell `cell`. */
function quad(w: number, h: number, cell: number): BufferGeometry {
  const [u0, v0, u1, v1] = signCell(cell);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0]), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([u0, v0, u1, v0, u1, v1, u0, v1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g.toNonIndexed();
}

/** One mesh of many parts, each reduced to position, normal, colour and (when any part is tagged) surface. */
function merged(name: string, parts: readonly BufferGeometry[], material: Material): Mesh {
  const tagged = parts.some((g) => g.getAttribute('surface'));
  const clean = parts.map((g) => {
    const flat = g.index ? g.toNonIndexed() : g;
    for (const key of Object.keys(flat.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'color' && key !== 'surface') flat.deleteAttribute(key);
    if (!flat.getAttribute('normal')) flat.computeVertexNormals();
    if (tagged && !flat.getAttribute('surface')) flat.setAttribute('surface', new BufferAttribute(new Float32Array(flat.getAttribute('position').count), 1));
    return flat;
  });
  const mesh = new Mesh(mergeGeometries(clean, false)!, material);
  for (const g of clean) g.dispose();
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}
