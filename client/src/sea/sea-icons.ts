/** One flat facet of an icon: SVG path data on a 24 × 24 grid and its colour. */
export interface Facet {
  readonly d: string;
  readonly fill: string;
}

/** The sea's low-poly icon set: straight-edged facets in two or three tones, drawn by the DOM (SVG) and the chart (Path2D). */
export const SEA_ICONS = {
  anchor: [
    { d: 'M11 5h2v14h-2z', fill: '#3b4252' },
    { d: 'M8 8h8v2H8z', fill: '#3b4252' },
    { d: 'M12 1.5l2.6 2.6L12 6.7 9.4 4.1z', fill: '#59627a' },
    { d: 'M3.5 12.5L6 11l1.2 3.2L12 17l4.8-2.8L18 11l2.5 1.5-1.5 4.5L12 21.5 5 17z', fill: '#3b4252' },
  ],
  guardian: [
    { d: 'M5 9L4 1.5 10 6zM19 9l1-7.5L14 6z', fill: '#6f5f8d' },
    { d: 'M7 5h10l3 3v6l-3 3H7l-3-3V8z', fill: '#8d7dab' },
    { d: 'M6 9.5h4.6v3.6H6zM13.4 9.5H18v3.6h-4.6z', fill: '#ffd65a' },
    { d: 'M11 12.5h2L12 15.5z', fill: '#f2b14a' },
    { d: 'M5 17h14l1.5 6h-17z', fill: '#e6d3b2' },
  ],
  fish: [
    { d: 'M3 12l5-5h7l4 5-4 5H8z', fill: '#ff9a2e' },
    { d: 'M8 7h7l4 5H3z', fill: '#ffb75e' },
    { d: 'M19 12l3.5-4v8z', fill: '#e2741b' },
    { d: 'M6.5 10.2h1.8V12H6.5z', fill: '#2b2f3a' },
  ],
  dolphin: [
    { d: 'M2 14l4-4 7-2 5 1 3 3-3 1-5-1-6 3z', fill: '#5b8fd6' },
    { d: 'M6 10l7-2 5 1-4 1.5z', fill: '#7eaae6' },
    { d: 'M11 8.5l1-4 2.5 3.8z', fill: '#4673b5' },
    { d: 'M2 14l-1 4 4-3.2zM9 13.5l1 4 2-4.2z', fill: '#4673b5' },
  ],
  turtle: [
    { d: 'M5 13l3-5h8l3 5-3 4H8z', fill: '#3fa34d' },
    { d: 'M8 8h8l-4 5zM5 13h14l-7 0z', fill: '#5cc46a' },
    { d: 'M19 11l3.5-.5L22 14l-3 .5z', fill: '#9bd08a' },
    { d: 'M6 16l-2.5 3 3 .5 1.5-2.5zM17 16l2.5 3-3 .5-1.5-2.5zM6 9.5L3.5 7l3-.5L8 8zM17.5 9.5L20 7l-3-.5L16 8z', fill: '#9bd08a' },
  ],
  whale: [
    { d: 'M1.5 13l3-5h9l6 3 3 4-4 3H6z', fill: '#3f6fb3' },
    { d: 'M5 16l11 0 2.5 2H6z', fill: '#cfe0f5' },
    { d: 'M4.5 8h9l6 3z', fill: '#5584c8' },
    { d: 'M18.5 11.5l3.5-6 1 2-2.5 5zM18.5 11.5l5-1.5-.5 2.5z', fill: '#2f5a99' },
    { d: 'M6 11h1.6v1.6H6z', fill: '#1d2a3f' },
  ],
  flyingFish: [
    { d: 'M3 13l5-3h8l4 3-4 2H8z', fill: '#4aa8e0' },
    { d: 'M9 10l3-6 3 6zM10 15l2 4 2-4z', fill: '#a9dcf7' },
    { d: 'M20 13l3-3v6z', fill: '#2f86c0' },
  ],
  rainbow: [
    { d: 'M2 19a10 10 0 0 1 20 0h-2.6a7.4 7.4 0 0 0-14.8 0z', fill: '#e23d2b' },
    { d: 'M4.6 19a7.4 7.4 0 0 1 14.8 0h-2.4a5 5 0 0 0-10 0z', fill: '#ffd65a' },
    { d: 'M7 19a5 5 0 0 1 10 0h-2.4a2.6 2.6 0 0 0-5.2 0z', fill: '#3fc96a' },
  ],
  gull: [
    { d: 'M1 10l6 1 5 3 5-3 6-1-5 4-6 2-6-2z', fill: '#f4f1ea' },
    { d: 'M7 11l5 3 5-3-5 5z', fill: '#c9ced8' },
    { d: 'M11 14.5h2l-1 2.5z', fill: '#ffb02e' },
  ],
  star: [
    { d: 'M12 1.8l3 6.4 7 .9-5.1 4.8 1.3 7-6.2-3.4-6.2 3.4 1.3-7L2 9.1l7-.9z', fill: '#f6c445' },
    { d: 'M12 1.8l3 6.4 7 .9-5.1 4.8L12 12z', fill: '#ffdc72' },
    { d: 'M12 12l6.2 8.9-6.2-3.4z', fill: '#e0a92a' },
  ],
  gem: [
    { d: 'M5 9l3-5h8l3 5-7 11z', fill: '#a774f0' },
    { d: 'M5 9h14l-7 11z', fill: '#8b56dc' },
    { d: 'M8 4h8l-4 5z', fill: '#c9a6ff' },
  ],
  chest: [
    { d: 'M3 11h18v10H3z', fill: '#b07a48' },
    { d: 'M3 11l2-5h14l2 5z', fill: '#c99561' },
    { d: 'M3 11h18v2H3zM10.5 11h3v5h-3z', fill: '#ffd65a' },
  ],
  page: [
    { d: 'M5 3l12-1 2 19-12 1z', fill: '#fff6e0' },
    { d: 'M17 2l2 19-5 .4z', fill: '#e8d9b8' },
    { d: 'M8.2 14.2l7-.6.1 1.4-7 .6zM8.5 17.4l5-.4.1 1.4-5 .4z', fill: '#59627a' },
    { d: 'M11.6 5l1.2 2.3 2.6.1-1.9 1.8.7 2.5-2.3-1.2-2.1 1.5.4-2.6-2-1.6 2.5-.4z', fill: '#f6c445' },
  ],
  fallenStar: [
    { d: 'M12 1l2.2 7 5.8-3.4L16.6 10l6.4 2-6.4 2 3.4 5.4-5.8-3.4L12 23l-2.2-7L4 19.4 7.4 14 1 12l6.4-2L4 4.6 9.8 8z', fill: '#4fc9f5' },
    { d: 'M12 1l2.2 7L12 12zM23 12l-6.4 2L12 12zM12 23l-2.2-7L12 12zM1 12l6.4-2L12 12z', fill: '#b9f0ff' },
    { d: 'M12 8.6l3.4 3.4-3.4 3.4L8.6 12z', fill: '#ffffff' },
  ],
  moonPearl: [
    { d: 'M2 15l4-3h12l4 3-4 5-6 2.5L6 20z', fill: '#4f9f8f' },
    { d: 'M2 15l4-3h12l4 3-10 2z', fill: '#8fdcc5' },
    { d: 'M12 2.5l4.6 1.9L18.5 9l-1.9 4.6L12 15.5l-4.6-1.9L5.5 9l1.9-4.6z', fill: '#cfdcf2' },
    { d: 'M12 2.5L7.4 4.4 5.5 9l6.5 1 3-4z', fill: '#ffffff' },
  ],
  bottle: [
    { d: 'M9.5 1.5h5V4h-5z', fill: '#b07a48' },
    { d: 'M10 4h4v4l3 3v11H7V11l3-3z', fill: '#5cc4a6' },
    { d: 'M10 4h2v4l-2 3H7z', fill: '#8fdcc5' },
    { d: 'M9 13h6v6H9z', fill: '#f4e4bf' },
  ],
  boot: [
    { d: 'M6 2h8v11l6 3v6H4V13z', fill: '#7a5a3a' },
    { d: 'M4 19h16v3H4z', fill: '#4f3a26' },
    { d: 'M6 2h8v3H6z', fill: '#96724c' },
  ],
  sandbar: [
    { d: 'M1 20l5-4h12l5 4z', fill: '#f2dca0' },
    { d: 'M12 17l.6-10h1.4l-.4 10z', fill: '#9a6a3a' },
    { d: 'M13 7L6 9l2.5-4zM13 7l7 1.5-3-4zM13 7l-3-5.5 4.5 1.5zM13 7l2 6 2.5-3z', fill: '#3fa34d' },
  ],
  wreck: [
    { d: 'M2 15l3 6h12l4-9z', fill: '#7a5a3a' },
    { d: 'M2 15l19-3-2 3z', fill: '#96724c' },
    { d: 'M10 14l2-11h1.4l-1.4 11z', fill: '#4f3a26' },
    { d: 'M13 4l6 2.5-5.5 3z', fill: '#d9d2c1' },
  ],
  arch: [
    { d: 'M2 21l2-13 5-4h6l5 4 2 13h-5l-1-8-4-3-4 3-1 8z', fill: '#9aa0ab' },
    { d: 'M4 8l5-4h6l5 4-4 2-4-1-4 1z', fill: '#b8bdc6' },
  ],
  island: [
    { d: 'M2 18l4-6 5-2 6 1 5 7z', fill: '#5cc46a' },
    { d: 'M6 12l5-2 6 1-5 3z', fill: '#7fd88a' },
    { d: 'M1 18h22l-3 3H4z', fill: '#f2dca0' },
  ],
  sail: [
    { d: 'M11 2h1.6v15H11z', fill: '#6b4a2e' },
    { d: 'M12.6 3L21 15h-8.4z', fill: '#fffaf0' },
    { d: 'M12.6 9L21 15h-8.4z', fill: '#e3dccb' },
    { d: 'M11 5L4 15h7z', fill: '#f4efe2' },
    { d: 'M2 17h20l-3 4H5z', fill: '#c8763a' },
  ],
  pennant: [
    { d: 'M4 2h2v20H4z', fill: '#6b4a2e' },
    { d: 'M6 3l15 5-15 5z', fill: '#ff9a2e' },
    { d: 'M6 3l15 5H6z', fill: '#ffb75e' },
  ],
  cloud: [
    { d: 'M2 15l3-5 4-1 3-4 5 1 2 4 3 2v3z', fill: '#c9d3e0' },
    { d: 'M9 9l3-4 5 1 2 4-5 1z', fill: '#e6ecf4' },
    { d: 'M6 17h1.8l-1.4 4H4.6zM11.5 17h1.8l-1.4 4h-1.8zM17 17h1.8l-1.4 4h-1.8z', fill: '#4aa8e0' },
  ],
  sun: [
    { d: 'M12 6.5l4 1.6 1.6 3.9-1.6 3.9-4 1.6-4-1.6L6.4 12 8 8.1z', fill: '#f6c445' },
    { d: 'M12 6.5l4 1.6L12 12 8 8.1z', fill: '#ffdc72' },
    { d: 'M11 1.5h2V5h-2zM11 19h2v3.5h-2zM1.5 11H5v2H1.5zM19 11h3.5v2H19zM4 5.4L5.4 4l2.4 2.4-1.4 1.4zM16.2 17.6l1.4-1.4L20 18.6 18.6 20zM4 18.6l2.4-2.4 1.4 1.4L5.4 20zM16.2 6.4L18.6 4 20 5.4l-2.4 2.4z', fill: '#ffb75e' },
  ],
  wave: [
    { d: 'M1 21l3-9 5-6 7-2 5 4-5-.5-3 2.5 1 5 4 3 5 3z', fill: '#2f86c0' },
    { d: 'M4 12l5-6 7-2 5 4-5-.5-6 1.5z', fill: '#7ed3ee' },
    { d: 'M1 21l5-3 6 1 5-1 6 3z', fill: '#4aa8e0' },
  ],
} as const satisfies Record<string, readonly Facet[]>;

export type SeaIcon = keyof typeof SEA_ICONS;

/** The icon as an inline SVG; `ink` draws every facet in one colour (a not-yet-seen sticker's silhouette). */
export function iconSvg(id: SeaIcon, ink?: string): string {
  const facets = SEA_ICONS[id].map((f: Facet) => `<path d="${f.d}" fill="${ink ?? f.fill}"/>`).join('');
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${facets}</svg>`;
}

const paths = new Map<string, Path2D>();

/** Draws the icon centred at (x, y), `size` px across, on a 2D canvas. */
export function drawIcon(ctx: CanvasRenderingContext2D, id: SeaIcon, x: number, y: number, size: number, ink?: string): void {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  for (const f of SEA_ICONS[id] as readonly Facet[]) {
    let p = paths.get(f.d);
    if (!p) {
      p = new Path2D(f.d);
      paths.set(f.d, p);
    }
    ctx.fillStyle = ink ?? f.fill;
    ctx.fill(p);
  }
  ctx.restore();
}

/** The icon of a sighting, catch or find by its name in the game. */
export function iconOf(name: string): SeaIcon {
  const known: Record<string, SeaIcon> = {
    Dolphins: 'dolphin',
    'Sea turtle': 'turtle',
    Whale: 'whale',
    'Flying fish': 'flyingFish',
    Rainbow: 'rainbow',
    'Palm Sandbar': 'sandbar',
    'Old Wreck': 'wreck',
    'Rock Arch': 'arch',
    'Old Boot': 'boot',
    'Treasure chest': 'chest',
    'Message in a bottle': 'bottle',
    Gem: 'gem',
    'Lost page': 'page',
    'Fallen star': 'fallenStar',
    'Moon pearl': 'moonPearl',
    'Rain shower': 'cloud',
    'Fog bank': 'cloud',
    Thunderhead: 'cloud',
    'Storm cell': 'cloud',
    'Sun rays': 'sun',
    'Big waves': 'wave',
    Waterspout: 'wave',
    'Sea geyser': 'wave',
  };
  return known[name] ?? 'fish';
}
