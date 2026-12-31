import type { CanvasTexture } from 'three';
import { TILES, type TileRect } from '../player/character/atlas';

/** Drawings of 16 x 12, as a child makes them in the flag drawer; one letter per colour. */
const INK: Record<string, string> = { W: '#f8f8f8', K: '#2b2f3a', R: '#e23d2b', O: '#ff9a2e', Y: '#f5cd30', G: '#2fbf4a', B: '#1e88e5', P: '#8e5ad8', T: '#5ed8d2', M: '#ff7fb6' };
export const ART: Record<string, readonly string[]> = {
  cat: ['................', '..K..........K..', '..KK........KK..', '..KKKKKKKKKKKK..', '..KKKKKKKKKKKK..', '..KKYKKKKKKYKK..', '..KKYKKKKKKYKK..', '..KKKKKMMKKKKK..', '..KKKKKKKKKKKK..', '...KKKWKKWKKK...', '....KKKKKKKK....', '................'],
  rocket: ['.......WW.......', '......WWWW......', '......WBBW......', '......WBBW......', '......WWWW......', '.....RWWWWR.....', '....RRWWWWRR....', '....RRWWWWRR....', '....R.OOOO.R....', '......OYYO......', '.......YY.......', '........Y.......'],
  octopus: ['BBBBBBBBBBBBBBBB', 'BBBBBOOOOOOBBBBB', 'BBBBOOOOOOOOBBBB', 'BBBOOWWOOWWOOBBB', 'BBBOOWKOOWKOOBBB', 'BBBOOOOOOOOOOBBB', 'BBBBOOOKKOOOBBBB', 'BBOOOOOOOOOOOOBB', 'BOOBOOBOOBOOBOOB', 'BOBBOBBOOBBOBBOB', 'BOBOOBOBBOBOOBOB', 'BBBOBBOBBOBBOBBB'],
  sun: ['TTTTTTTYTTTTTTTT', 'TTTYTTTYTTTYTTTT', 'TTTTYTYYYTYTTTTT', 'TTTTTYYYYYTTTTTT', 'TTTYYYYYYYYYTTTT', 'TTTTTYYYYYTTTTTT', 'TTTTYYYYYYYTTTTT', 'BBBBBBYYYBBBBBBB', 'BBWWBBBBBBWWBBBB', 'BWBBWBBBBWBBWBBB', 'BBBBBBWWBBBBBBWW', 'BBBBBWBBWBBBBWBB'],
};
const tiles: Record<string, TileRect> = {
  'art-cat': [384, 128, 128, 96],
  'art-rocket': [384, 224, 128, 96],
  freckles: [0, 350, 128, 40],
  whiskers: [132, 350, 64, 40],
  'paint-star': [200, 350, 48, 48],
  'paint-bars': [252, 350, 48, 48],
  'mouth-gap': [304, 350, 64, 32],
  'mouth-tongue': [304, 384, 64, 32],
  'mouth-smirk': [304, 418, 64, 32],
  'eye-cat': [0, 400, 64, 64],
  'hl-cat': [64, 400, 64, 64],
  'eye-lash': [132, 400, 64, 64],
  'hl-lash': [200, 400, 64, 64],
  'number-7': [384, 330, 64, 80],
  'mouth-warm': [304, 452, 64, 32],
};
Object.assign(TILES, tiles);

/** Adds the rough tiles to the shared face atlas. */
export function paintTiles(texture: CanvasTexture): void {
  const ctx = (texture.image as HTMLCanvasElement).getContext('2d')!;
  const DARK = '#151515';
  const LIP = '#6b2424';
  const disc = (x: number, y: number, rx: number, ry: number, c: string): void => {
    ctx.beginPath(), ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2), (ctx.fillStyle = c), ctx.fill();
  };
  const draw: Record<string, () => void> = {
    freckles: () => [[14, 14], [28, 24], [38, 12], [22, 6], [46, 24], [10, 28], [90, 24], [82, 12], [100, 14], [106, 6], [114, 24], [118, 12]].forEach(([x, y]) => disc(x!, y!, 3.4, 3.4, '#fff')),
    whiskers: () => [[8, 10, 3], [20, 20, 0], [32, 30, -3]].forEach(([y, y2, d]) => { ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(6, y!); ctx.quadraticCurveTo(30, y! - d!, 58, y2! - 6 + d!); ctx.stroke(); }),
    'paint-star': () => { ctx.fillStyle = '#fff'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 10 : 23; ctx.lineTo(24 + Math.cos(a) * r, 25 + Math.sin(a) * r); } ctx.fill(); },
    'paint-bars': () => { ctx.fillStyle = '#fff'; ctx.fillRect(3, 10, 42, 11); ctx.fillRect(3, 28, 42, 11); },
    'mouth-gap': () => { ctx.beginPath(); ctx.moveTo(8, 5); ctx.lineTo(56, 5); ctx.quadraticCurveTo(54, 30, 32, 30); ctx.quadraticCurveTo(10, 30, 8, 5); ctx.fillStyle = LIP; ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(12, 5, 16, 10); ctx.fillRect(36, 5, 16, 10); },
    'mouth-warm': () => { ctx.beginPath(); ctx.moveTo(8, 5); ctx.lineTo(56, 5); ctx.quadraticCurveTo(54, 31, 32, 31); ctx.quadraticCurveTo(10, 31, 8, 5); ctx.fillStyle = '#c9605c'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(12, 5, 40, 9); },
    'mouth-tongue': () => { ctx.fillStyle = LIP; ctx.fillRect(12, 6, 40, 7); disc(38, 18, 9, 11, '#ee6d7f'); ctx.fillStyle = LIP; ctx.fillRect(12, 6, 40, 6); },
    'mouth-smirk': () => { ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.strokeStyle = '#d07a68'; ctx.beginPath(); ctx.moveTo(14, 20); ctx.quadraticCurveTo(38, 24, 52, 8); ctx.stroke(); },
    'eye-cat': () => { disc(32, 32, 28, 22, '#fff'); disc(32, 32, 7, 20, DARK); ctx.lineWidth = 6; ctx.strokeStyle = DARK; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(5, 28); ctx.quadraticCurveTo(28, 4, 61, 16); ctx.stroke(); },
    'hl-cat': () => disc(42, 24, 6, 6, '#fff'),
    'eye-lash': () => { disc(32, 36, 24, 25, '#fff'); disc(32, 37, 12, 13, DARK); ctx.lineWidth = 7; ctx.strokeStyle = DARK; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(8, 28); ctx.quadraticCurveTo(30, 2, 56, 24); ctx.lineTo(62, 15); ctx.stroke(); },
    'hl-lash': () => { disc(41, 27, 7, 7, '#fff'); disc(24, 46, 4, 4, '#fff'); },
    'number-7': () => { ctx.fillStyle = '#fff'; ctx.beginPath(); for (const [x, y] of [[6, 4], [58, 4], [58, 20], [34, 76], [15, 76], [38, 21], [6, 21]] as const) ctx.lineTo(x, y); ctx.fill(); },
  };
  for (const [id, [x, y, w, h]] of Object.entries(tiles)) {
    ctx.save();
    ctx.beginPath(), ctx.rect(x, y, w, h), ctx.clip(), ctx.translate(x, y);
    const art = ART[id.slice(4)];
    if (id.startsWith('art-') && art) art.forEach((row, j) => [...row].forEach((c, i) => { if (INK[c]) { ctx.fillStyle = INK[c]!; ctx.fillRect(i * 8, j * 8, 8, 8); } }));
    else draw[id]?.();
    ctx.restore();
  }
  texture.needsUpdate = true;
}

/** A drawing as flag pixels (FLAG_COLOURS indices, the empty ones `ground`). */
export function flagOf(name: string, ground = 0): Uint8Array {
  const at = 'WKROYGBP';
  return Uint8Array.from(ART[name]!.join(''), (c) => (c === 'T' ? 6 : c === 'M' ? 3 : c === '.' ? ground : at.indexOf(c)));
}
