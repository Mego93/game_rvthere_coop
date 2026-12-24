import * as THREE from 'three';
import { groundTexture, type TextureSet } from './groundTextures';
import { painted, type Paint } from './villaKit';

const rgb = (r: number, g: number, b: number) => `rgb(${r | 0}, ${g | 0}, ${b | 0})`;
const shade = (hex: number, by: number) => rgb(Math.min(255, ((hex >> 16) & 255) * by), Math.min(255, ((hex >> 8) & 255) * by), Math.min(255, (hex & 255) * by));

// Grainy render or plaster.
const grain = (hex: number, spread: number): Paint => (c, s, r) => {
  c.fillStyle = shade(hex, 1);
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < s * s * 0.12; i++) {
    c.fillStyle = shade(hex, 1 + (r() - 0.5) * spread);
    c.fillRect(r() * s, r() * s, 1 + r() * 2.5, 1 + r() * 2.5);
  }
};
// Stones or tiles in a grid with joints; `offset` staggers alternate rows.
const tiles = (hex: number, joint: number, cols: number, rows: number, spread: number, gap: number, offset = 0): Paint => (c, s, r) => {
  c.fillStyle = shade(joint, 1);
  c.fillRect(0, 0, s, s);
  const w = s / cols;
  const h = s / rows;
  for (let j = 0; j < rows; j++) {
    for (let i = -1; i < cols; i++) {
      const x = i * w + (j % 2) * w * offset;
      const tone = 1 + (r() - 0.5) * spread;
      c.fillStyle = shade(hex, tone);
      c.fillRect(x + gap / 2, j * h + gap / 2, w - gap, h - gap);
      for (let k = 0; k < 12; k++) {
        c.fillStyle = shade(hex, tone * (1 + (r() - 0.5) * 0.12));
        c.fillRect(x + gap + r() * (w - gap * 3), j * h + gap + r() * (h - gap * 3), 2, 2);
      }
    }
  }
};
// Planks with grain.
const wood = (hex: number, planks: number): Paint => (c, s, r) => {
  const h = s / planks;
  for (let j = 0; j < planks; j++) {
    const tone = 1 + (r() - 0.5) * 0.25;
    c.fillStyle = shade(hex, tone);
    c.fillRect(0, j * h, s, h);
    for (let k = 0; k < 40; k++) {
      c.fillStyle = shade(hex, tone * (0.78 + r() * 0.34));
      c.fillRect(r() * s, j * h + r() * h, 8 + r() * 40, 1);
    }
    c.fillStyle = shade(hex, 0.6);
    c.fillRect(0, j * h, s, 1);
    c.fillRect(r() * s, j * h, 1, h);
  }
};
// A woven rug with a border and diamonds.
const rug = (field: number, line: number, second: number): Paint => (c, s, r) => {
  grain(field, 0.18)(c, s, r);
  for (const [inset, width, colour] of [[6, 8, line], [18, 3, second], [26, 2, line]] as const) {
    c.fillStyle = shade(colour, 1);
    c.fillRect(inset, inset, s - inset * 2, width);
    c.fillRect(inset, s - inset - width, s - inset * 2, width);
    c.fillRect(inset, inset, width, s - inset * 2);
    c.fillRect(s - inset - width, inset, width, s - inset * 2);
  }
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 6; i++) {
      const x = 40 + (i * (s - 80)) / 5;
      const y = 46 + (j * (s - 92)) / 3;
      c.fillStyle = shade((i + j) % 2 ? line : second, 1);
      c.beginPath();
      c.moveTo(x, y - 14);
      c.lineTo(x + 10, y);
      c.lineTo(x, y + 14);
      c.lineTo(x - 10, y);
      c.fill();
    }
  }
};
// Narrow bands of colour, as a flat-woven runner has.
const striped = (field: number, bands: readonly number[]): Paint => (c, s, r) => {
  grain(field, 0.2)(c, s, r);
  for (let y = 10, i = 0; y < s - 16; y += 22, i++) {
    c.fillStyle = shade(bands[i % bands.length]!, 1);
    c.fillRect(4, y, s - 8, i % 2 ? 5 : 11);
  }
};
// Cream wool with a dark lattice.
const lattice: Paint = (c, s, r) => {
  grain(0xe9e0cb, 0.22)(c, s, r);
  c.strokeStyle = shade(0x4a3a30, 1);
  c.lineWidth = 3;
  for (let i = -s; i < s * 2; i += 46) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i + s, s);
    c.moveTo(i, 0);
    c.lineTo(i - s, s);
    c.stroke();
  }
};
// Four weaves on one sheet, so that all the rugs are drawn together.
const weaves: Paint = (c, s, r) => {
  const half = s / 2;
  [rug(0xa8452f, 0xf0dfc0, 0x243b5a), rug(0xe6dcc6, 0x3a5f6b, 0xc0764a), striped(0x2f4a63, [0xd9b36a, 0xe8e0cc, 0xa8452f]), lattice].forEach((weave, i) => {
    c.save();
    c.translate((i % 2) * half, Math.floor(i / 2) * half);
    c.beginPath();
    c.rect(0, 0, half, half);
    c.clip();
    weave(c, half, r);
    c.restore();
  });
};
// Large pale travertine slabs with soft veins along them.
const travertine: Paint = (c, s, r) => {
  tiles(0xdbc7a4, 0xae9976, 2, 2, 0.08, 3)(c, s, r);
  c.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    c.strokeStyle = r() < 0.5 ? 'rgba(255, 250, 238, 0.3)' : 'rgba(168, 140, 104, 0.16)';
    c.lineWidth = 1 + r() * 4;
    const x = r() * s;
    const y = r() * s;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 1; k <= 4; k++) c.lineTo(x + k * s * 0.06, y + (r() - 0.5) * s * 0.03 + k * 2);
    c.stroke();
  }
};
// Pale beige marble in 60 by 30 cm slabs: thin joints, soft cloudy brown veins.
const marble: Paint = (c, s, r) => {
  tiles(0xe4d9c4, 0xc3b49a, 4, 8, 0.04, 1, 0.5)(c, s, r);
  c.lineCap = c.lineJoin = 'round';
  for (let i = 0; i < 34; i++) {
    let [x, y, a] = [r() * s, r() * s, 0.5 + (r() - 0.5) * 1.6];
    const points = Array.from({ length: 9 }, (): [number, number] => {
      a += (r() - 0.5) * 0.9;
      return [(x += Math.cos(a) * s * 0.024), (y += Math.sin(a) * s * 0.024)];
    });
    // A wide pale wash with a finer darker thread inside it.
    for (const [width, ink] of [[s * 0.045, 'rgba(164, 140, 112, 0.08)'], [s * 0.018, 'rgba(154, 128, 100, 0.09)'], [1 + r(), i % 3 ? 'rgba(128, 108, 88, 0.08)' : 'rgba(120, 100, 82, 0.2)']] as const) {
      c.strokeStyle = ink;
      c.lineWidth = width;
      c.beginPath();
      for (const [px, py] of points) c.lineTo(px, py);
      c.stroke();
    }
  }
};
// Broad stripes of two colours across the u direction.
const bands = (first: number, second: number, pairs: number): Paint => (c, s, r) => {
  grain(first, 0.08)(c, s, r);
  c.fillStyle = shade(second, 1);
  for (let i = 0; i < pairs; i++) c.fillRect(((i + 0.5) * s) / pairs, 0, s / pairs / 2, s);
};
// What a window shows: the sky in the glass, and a drawn-back curtain at each side of the room behind.
const windowView: Paint = (c, s) => {
  for (const [from, colour] of [[0, '#a9c9e0'], [0.18, '#97b8d1'], [0.36, '#83a3ba'], [0.55, '#5a6a70'], [0.78, '#3f4a4e']] as const) {
    c.fillStyle = colour;
    c.fillRect(0, from * s, s, s);
  }
  c.fillStyle = '#d8cfbd';
  for (const [from, to] of [[0, 0.2], [0.8, 1]] as const) for (let x = from * s; x < to * s; x += 10) c.fillRect(x, 0, 6, s);
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.beginPath();
  c.moveTo(s * 0.3, 0);
  c.lineTo(s * 0.52, 0);
  c.lineTo(s * 0.22, s);
  c.lineTo(0, s);
  c.fill();
};
// What a lit opening shows from a room: sky over the garden and its wall, or at night the dark with a faint reflection.
export type SkyTime = 'day' | 'sunset' | 'night' | 'rain';
const SKIES: Record<SkyTime, { sky: readonly [string, string]; wall: string; leaves: readonly [string, string]; glow: number; holes: number }> = {
  day: { sky: ['#8fc4f2', '#eef7ff'], wall: '#e3c497', leaves: ['#8fb862', '#4f7a3c'], glow: 0xc4dcf0, holes: 0x6fd6c4 },
  sunset: { sky: ['#8f86b8', '#ffb972'], wall: '#d98e58', leaves: ['#7c7440', '#41432a'], glow: 0xf0a868, holes: 0xd8a076 },
  night: { sky: ['#0a1530', '#1d3158'], wall: '#1a1c2a', leaves: ['#101a24', '#080d14'], glow: 0x16264a, holes: 0x1c3a5c },
  rain: { sky: ['#697786', '#aab4be'], wall: '#8d7d6a', leaves: ['#56704a', '#2c4230'], glow: 0x8794a4, holes: 0x4a8a88 },
};
const outlook = (time: SkyTime): Paint => (c, s, r) => {
  const { sky, wall, leaves } = SKIES[time];
  // The sky pales toward the horizon.
  const [top, low] = sky.map((tone) => parseInt(tone.slice(1), 16)) as [number, number];
  for (let i = 0; i < 24; i++) {
    const mix = (by: number) => Math.round(((top >> by) & 255) * (1 - i / 23) + ((low >> by) & 255) * (i / 23));
    c.fillStyle = `rgb(${mix(16)}, ${mix(8)}, ${mix(0)})`;
    c.fillRect(0, (i * s) / 24, s, i === 23 ? s : s / 24 + 1);
  }
  c.fillStyle = wall;
  c.fillRect(0, s * 0.6, s, s * 0.14);
  for (let i = 0; i < 90; i++) {
    c.fillStyle = leaves[i % 2]!;
    c.beginPath();
    c.arc(r() * s, s * (0.74 + r() * 0.3 - (i % 9 ? 0 : 0.16)), s * (0.025 + r() * 0.07), 0, Math.PI * 2);
    c.fill();
  }
  if (time !== 'night') return;
  // The room given back by the dark glass.
  c.fillStyle = 'rgba(255, 214, 160, 0.07)';
  c.beginPath();
  c.moveTo(s * 0.42, 0);
  c.lineTo(s * 0.62, 0);
  c.lineTo(s * 0.3, s);
  c.lineTo(s * 0.1, s);
  c.fill();
  c.fillStyle = 'rgba(255, 226, 180, 0.3)';
  c.fillRect(s * 0.68, s * 0.14, s * 0.12, s * 0.012);
};
// A painting of our own: a low sun over layered hills.
const landscape = (sky: number, sun: number, hills: readonly number[]): Paint => (c, s, r) => {
  c.fillStyle = shade(sky, 1);
  c.fillRect(0, 0, s, s);
  c.fillStyle = shade(sun, 1);
  c.beginPath();
  c.arc(s * (0.3 + r() * 0.4), s * 0.34, s * 0.12, 0, Math.PI * 2);
  c.fill();
  hills.forEach((hill, i) => {
    c.fillStyle = shade(hill, 1);
    c.beginPath();
    c.moveTo(0, s);
    for (let x = 0; x <= s; x += s / 6) c.lineTo(x, s * (0.45 + i * 0.16) + (r() - 0.5) * s * 0.16);
    c.lineTo(s, s);
    c.fill();
  });
};
const words = (text: string, ground: string, ink: string): Paint => (c, s) => {
  c.fillStyle = ground;
  c.fillRect(0, 0, s, s);
  c.strokeStyle = ink;
  c.lineWidth = s / 40;
  c.strokeRect(s * 0.04, s * 0.3, s * 0.92, s * 0.4);
  c.fillStyle = ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${s / 6}px Georgia, serif`;
  c.fillText(text, s / 2, s / 2, s * 0.84);
};

interface Look {
  colour: number;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture | null;
  // Metres of world the picture covers.
  tile?: number;
  glow?: number;
  glowStrength?: number;
  opacity?: number;
  double?: boolean;
  noShadow?: boolean;
}

export interface VillaMaterials {
  get(name: MaterialName): THREE.MeshStandardMaterial;
  // The materials whose glow is turned up at night, with their day strength.
  lamps: readonly THREE.MeshStandardMaterial[];
  setNight(on: boolean): void;
  setWarm(): void;
  setSky(time: SkyTime): void;
}

const WARM = 0xffae5c;
// The light the gym's surfaces give back: daylight from the open side, the low sun, the lamps.
const GYM_LIT: Record<SkyTime, { colour: number; strength: number }> = {
  day: { colour: 0xfff1de, strength: 0.6 },
  sunset: { colour: 0xffb878, strength: 0.6 },
  night: { colour: 0xffc890, strength: 0.6 },
  rain: { colour: 0xffd8ae, strength: 0.45 },
};
const GYM_SURFACES: readonly MaterialName[] = ['gymBoards', 'gymFloor', 'gymMirror'];
const INDOORS: ReadonlySet<string> = new Set(['ceiling', 'renderInside', 'floorLiving', 'rugs', 'linen', 'velvet', 'curtain', 'cabinet', 'chair']);
const WARM_SHARE = 0.16;
const LAMPLIGHT = 0xff8f38;
export const NIGHT_LIT: readonly (readonly [MaterialName, number, number])[] = [
  ['ceiling', 0xf4f0f4, 0.66], ['renderInside', 0xfff0dc, 0.95], ['floorLiving', 0xfff4e6, 0.92],
  ['rugs', WARM, 0.32], ['linen', 0xffecd6, 0.82], ['velvet', 0xfff0e0, 0.75], ['curtain', 0xffe8d0, 0.7], ['cabinet', 0xd8dce8, 0.2], ['chair', 0xc0c8e0, 0.08],
  ['woodDark', WARM, 0.35], ['woodLight', WARM, 0.3], ['paving', 0xffc084, 0.5], ['flag', 0xffc084, 0.55], ['coping', 0xffc084, 0.45],
  ['gravel', 0xd9b48c, 0.45], ['poolStone', 0xffc084, 0.45], ['ochre', 0xd9a878, 0.36], ['cobalt', 0x9ec4ff, 0.5], ['stripes', WARM, 0.3], ['awning', WARM, 0.3], ['cloth', WARM, 0.3], ['render', 0xd9a878, 0.28], ['lawn', 0x93abd8, 0.46], ['court', 0xa8c8e8, 0.45], ['courtBlue', 0xa8c8e8, 0.45],
  ['plinth', 0xd9a878, 0.28], ['soil', 0x93abd8, 0.25], ['street', 0x93abd8, 0.3], ['leaf', 0x5f7aa0, 0.14],
];

export function createVillaMaterials(lite: boolean): VillaMaterials {
  const size = lite ? 128 : 256;
  let seed = 7;
  const paint = (p: Paint, s = size, repeat = true) => painted(s, ++seed, p, repeat);
  // A picture of the ground set, on a copy whose repeat is its own.
  const ground = (set: TextureSet) => {
    const found = groundTexture(set, 'diffuse');
    if (!found) return null;
    const copy = found.clone();
    copy.userData = {};
    copy.repeat.set(1, 1);
    copy.wrapS = copy.wrapT = THREE.RepeatWrapping;
    return copy;
  };
  // A textured look takes its colour from the picture; without one (tests, a failed load) it takes `colour`.
  const textured = (colour: number, map: THREE.Texture | null, tile: number, more: Partial<Look> = {}): Look => ({ colour: map ? 0xffffff : colour, map, tile, ...more });
  const looks: Record<string, () => Look> = {
    render: () => textured(0xe3c9a0, paint(grain(0xe6cba2, 0.14)), 1.6),
    renderInside: () => textured(0xe9e4da, paint(grain(0xebe6dc, 0.05)), 1.6, { glow: 0x46433d, glowStrength: 0.12 }),
    plinth: () => textured(0xa9825c, paint(tiles(0xad865f, 0x7d6045, 4, 4, 0.3, 4, 0.5)), 1.2, { noShadow: true }),
    ceiling: () => textured(0xeeeae1, paint(grain(0xefebe2, 0.04)), 2, { glow: 0xd8d4cc, glowStrength: 0.45, noShadow: true }),
    beam: () => textured(0x6b4a2e, paint(wood(0x70492c, 4)), 1, { noShadow: true }),
    // Casts shadows, so that the sun stays out of the rooms.
    roofTop: () => textured(0xc9a982, paint(tiles(0xc9a880, 0x9a805f, 5, 5, 0.2, 3)), 2.5),
    floorLiving: () => textured(0xe4d9c4, paint(marble, size * 2), 2.4, { roughness: 0.22, metalness: 0.08, noShadow: true }),
    floorWing: () => textured(0xa97a4e, paint(wood(0xac7c4f, 8)), 1.6, { noShadow: true }),
    paving: () => textured(0xd8c5a2, paint(travertine), 2.4),
    poolStone: () => textured(0xae7a68, paint(tiles(0xb17d6a, 0x86594a, 2, 4, 0.16, 2, 0.5)), 1, { noShadow: true }),
    ochre: () => textured(0xd8a662, paint(grain(0xdca965, 0.16)), 1.6),
    cobalt: () => textured(0x1f46b4, paint(tiles(0x2049ba, 0x6f8fd8, 14, 14, 0.5, 2)), 1.2, { roughness: 0.3, noShadow: true }),
    stripes: () => textured(0x3560b8, paint(bands(0xf4f1e8, 0x2a55ac, 4)), 1),
    awning: () => textured(0xc03a2e, paint(bands(0xf4efe4, 0xc2392c, 4)), 1, { double: true, noShadow: true }),
    cloth: () => textured(0x8a5f3e, paint(grain(0x8c603f, 0.22)), 0.6, { double: true, noShadow: true }),
    flag: () => textured(0xc3ab89, paint(grain(0xc6ad8a, 0.3)), 1.1, { noShadow: true }),
    coping: () => textured(0xeee4d2, paint(grain(0xefe5d3, 0.1)), 1, { noShadow: true }),
    poolTile: () => textured(0x86dcd4, paint(tiles(0x74d6d0, 0xcdf0ea, 16, 16, 0.22, 1)), 1.2, { glow: 0x145860, glowStrength: 0.5 }),
    // Watered and mown: the ground set's dry grass is tinted green.
    lawn: () => {
      const map = ground('grass');
      return { colour: map ? 0x9fe870 : 0x5f9a3c, map, tile: 3.2, noShadow: true };
    },
    gravel: () => textured(0xb9a58a, ground('gravel'), 2.2),
    earth: () => textured(0xa3603f, ground('red-earth'), 6),
    street: () => textured(0x55565a, ground('asphalt'), 4),
    soil: () => textured(0x5c3f2a, paint(grain(0x5e402b, 0.5)), 0.8),
    court: () => textured(0x3f8f6a, paint(grain(0x3f8a68, 0.14)), 2, { noShadow: true }),
    courtBlue: () => textured(0x2f6fa8, paint(grain(0x2e6ea6, 0.14)), 2, { noShadow: true }),
    woodDark: () => textured(0x4a2f1f, paint(wood(0x4e3120, 5)), 0.8),
    woodLight: () => textured(0xb98a55, paint(wood(0xbd8d57, 5)), 0.8, { noShadow: true }),
    // The gym's own: under a roof they would be black, so they give daylight back by themselves (GYM_LIT).
    gymBoards: () => textured(0xa57c56, paint(wood(0xa98059, 5)), 0.9, { roughness: 0.6 }),
    gymFloor: () => textured(0x86705f, paint(grain(0x89725f, 0.14)), 1.2),
    gymMirror: () => ({ colour: 0x9fb2bb, roughness: 0.05, metalness: 0.6 }),
    gymRoof: () => ({ colour: 0xf2f0ea, noShadow: true }),
    blackWood: () => textured(0x1c1a19, paint(wood(0x22201e, 5)), 0.9, { roughness: 0.35 }),
    stoneTop: () => textured(0x232326, paint(grain(0x252529, 0.55)), 0.7, { roughness: 0.12, metalness: 0.2 }),
    // Matt anthracite.
    cabinet: () => ({ colour: 0x494a50, roughness: 0.45, metalness: 0.15 }),
    chair: () => ({ colour: 0x202229, roughness: 0.9 }),
    // The black shaggy rug and the sofa's black cushions.
    shag: () => textured(0x141316, paint(grain(0x151417, 0.9)), 0.35, { roughness: 1, noShadow: true }),
    white: () => ({ colour: 0xf1efe8, roughness: 0.5 }),
    linen: () => textured(0xe9e2d2, paint(grain(0xe8e1d1, 0.16)), 0.5, { noShadow: true }),
    velvet: () => textured(0x6e6054, paint(grain(0x716356, 0.26)), 0.4, { roughness: 1, noShadow: true }),
    curtain: () => textured(0x8f8276, paint(grain(0x93867a, 0.16)), 0.5, { double: true }),
    towelBlue: () => textured(0x2f5fb0, paint(tiles(0x2f5fb0, 0xf2f0ea, 6, 1, 0.1, 14)), 0.7, { noShadow: true }),
    canvas: () => textured(0x2f5fb0, paint(tiles(0x2e5cac, 0xf3f0e6, 1, 4, 0.05, 20)), 0.9, { double: true }),
    fabricRed: () => textured(0xb5442f, paint(grain(0xb8462f, 0.35)), 0.4, { noShadow: true }),
    fabricMustard: () => textured(0xd39a2f, paint(grain(0xd59c30, 0.35)), 0.4, { noShadow: true }),
    rugs: () => ({ colour: 0xffffff, map: paint(weaves, size * 2, false), noShadow: true }),
    artOne: () => ({ colour: 0xffffff, map: paint(landscape(0xf3c98b, 0xfff1c9, [0xc9704a, 0x8c4a3c, 0x3f3040]), size, false) }),
    artTwo: () => ({ colour: 0xffffff, map: paint(landscape(0x9cc7d6, 0xfff6dc, [0x7fa06a, 0x46704f, 0x27463c]), size, false) }),
    artThree: () => ({ colour: 0xffffff, map: paint(landscape(0x2b3060, 0xe9e4ff, [0x6b4f86, 0x3f3361, 0x1c1c36]), size, false) }),
    plate: () => ({ colour: 0xffffff, map: paint(words('Dar Lodgy', '#1f3b57', '#f1d9a0'), size, false), roughness: 0.4 }),
    signShop: () => ({ colour: 0xffffff, map: paint(words('Hanout', '#8c2f22', '#f6e7c3'), size, false) }),
    signBank: () => ({ colour: 0xffffff, map: paint(words('Guichet', '#1d4d43', '#eef3d8'), size, false) }),
    black: () => ({ colour: 0x17181a, roughness: 0.4, metalness: 0.4 }),
    iron: () => ({ colour: 0x22272b, roughness: 0.5, metalness: 0.7 }),
    chrome: () => ({ colour: 0xc9ced3, roughness: 0.2, metalness: 0.9 }),
    brass: () => ({ colour: 0xc9a256, roughness: 0.3, metalness: 0.85 }),
    terracotta: () => textured(0xb4603a, paint(grain(0xb8633b, 0.2)), 0.5, { noShadow: true }),
    roofTile: () => textured(0xa8502f, paint(grain(0xac5331, 0.3)), 0.7, { noShadow: true }),
    glass: () => ({ colour: 0xcfeaf7, roughness: 0.02, metalness: 0.2, opacity: 0.16, double: true }),
    window: () => {
      const map = paint(windowView, size, false);
      return { colour: map ? 0xffffff : 0x7e9bb0, map, roughness: 0.08, metalness: 0.2, glow: 0xffb45e, glowStrength: 0 };
    },
    mirror: () => ({ colour: 0x56646c, roughness: 0.04, metalness: 0.95, glow: 0x1b2226, glowStrength: 1 }),
    crystal: () => ({ colour: 0xf4fbff, roughness: 0.05, metalness: 0.3, glow: 0xffe2b0, glowStrength: 0.7, noShadow: true }),
    screen: () => ({ colour: 0x10161f, roughness: 0.15, glow: 0x3f74b8, glowStrength: 0.55 }),
    solar: () => textured(0x16263f, paint(tiles(0x182a46, 0x8b9bb0, 6, 4, 0.1, 2)), 1.6, { roughness: 0.15, metalness: 0.6 }),
    lamp: () => ({ colour: 0xfff1d0, glow: 0xffcf87, glowStrength: 0.45, noShadow: true }),
    poolLamp: () => ({ colour: 0xdff8ff, glow: 0x9be8ff, glowStrength: 0.45, noShadow: true }),
    // The holes of the kitchen's screens, and the openings that show the outdoors: lit by themselves, whatever the room's light.
    strip: () => ({ colour: 0x000000, glow: SKIES.day.holes, glowStrength: 1, noShadow: true }),
    daylight: () => ({ colour: 0x000000, roughness: 0.3, glow: SKIES.day.glow, glowStrength: 1, noShadow: true }),
    leaf: () => ({ colour: 0x4f7a37, double: true, noShadow: true }),
    leafGrey: () => ({ colour: 0x7f9470, double: true, noShadow: true }),
    flowerPink: () => ({ colour: 0xc8246e, double: true, noShadow: true, glow: 0x3a0a1e, glowStrength: 0.6 }),
    flowerPurple: () => ({ colour: 0x7a5bb5, double: true, noShadow: true }),
    orange: () => ({ colour: 0xe98a20 }),
    lemon: () => ({ colour: 0xe8d33a }),
    bread: () => textured(0xc08a45, paint(grain(0xc48d46, 0.3)), 0.3),
    copper: () => ({ colour: 0xb4683f, roughness: 0.3, metalness: 0.8 }),
  };
  const made = new Map<string, THREE.MeshStandardMaterial>();
  const get = (name: string): THREE.MeshStandardMaterial => {
    let material = made.get(name);
    if (material) return material;
    const look = looks[name]!();
    material = new THREE.MeshStandardMaterial({ color: look.colour, roughness: look.roughness ?? 0.85, metalness: look.metalness ?? 0, map: look.map ?? null });
    material.name = name;
    if (look.glow !== undefined) {
      material.emissive.setHex(look.glow);
      material.emissiveIntensity = look.glowStrength ?? 1;
    }
    if (look.opacity !== undefined) {
      material.transparent = true;
      material.opacity = look.opacity;
      material.depthWrite = false;
    }
    if (look.double) {
      material.side = THREE.DoubleSide;
      material.forceSinglePass = true;
    }
    if (look.tile && look.map) material.userData.tile = look.tile;
    if (look.noShadow) material.userData.noShadow = true;
    made.set(name, material);
    return material;
  };
  const lamps = ['lamp', 'poolLamp', 'window'].map(get);
  for (const lamp of lamps) lamp.emissiveMap = lamp.map;
  // Surfaces that give light back after dark: warm in the rooms and on the terrace, moonlight on the lawn.
  const night = NIGHT_LIT.map(([name, colour, strength]) => {
    const material = get(name);
    const day = { colour: material.emissive.getHex(), strength: material.emissiveIntensity };
    material.emissiveMap ??= material.map;
    return { material, day, colour, strength };
  });
  const setNight = (on: boolean) => {
    for (const { material, day, colour, strength } of night) {
      material.emissive.setHex(on ? colour : day.colour);
      material.emissiveIntensity = on ? strength : day.strength;
    }
  };
  setNight(false);
  // The lamps lit indoors under a grey sky: a share of the night's glow, on what is under the roof.
  const setWarm = () => {
    setNight(false);
    for (const { material, strength } of night) {
      if (!INDOORS.has(material.name)) continue;
      material.emissive.setHex(LAMPLIGHT);
      material.emissiveIntensity = strength * WARM_SHARE;
    }
  };
  const views = { day: null, sunset: null, night: null, rain: null } as Record<SkyTime, THREE.Texture | null>;
  for (const time of Object.keys(views) as SkyTime[]) views[time] = paint(outlook(time), size, false);
  const setSky = (time: SkyTime) => {
    const window = get('daylight');
    // With a picture the colour comes from it; without one (tests, no canvas) from the sky's own tone.
    window.emissiveMap = views[time];
    window.emissive.setHex(views[time] ? 0xffffff : SKIES[time].glow);
    get('strip').emissive.setHex(SKIES[time].holes);
    for (const name of GYM_SURFACES) {
      const material = get(name);
      material.emissiveMap ??= material.map;
      material.emissive.setHex(GYM_LIT[time].colour);
      material.emissiveIntensity = GYM_LIT[time].strength;
      // A mirror gives back less than boards do, and cooler, or it reads as a window.
      if (name === 'gymMirror') material.emissive.multiply(material.color);
    }
  };
  setSky('day');
  return { get, lamps, setNight, setWarm, setSky };
}

export type MaterialName =
  | 'poolStone' | 'ochre' | 'cobalt' | 'stripes' | 'awning' | 'cloth'
  | 'render' | 'renderInside' | 'plinth' | 'ceiling' | 'beam' | 'roofTop' | 'floorLiving' | 'floorWing' | 'paving' | 'flag' | 'coping'
  | 'poolTile' | 'lawn' | 'gravel' | 'earth' | 'street' | 'soil' | 'court' | 'courtBlue' | 'woodDark' | 'woodLight' | 'blackWood' | 'gymBoards' | 'gymFloor' | 'gymMirror' | 'gymRoof' | 'stoneTop'
  | 'cabinet' | 'chair' | 'shag' | 'white' | 'linen' | 'velvet' | 'curtain' | 'towelBlue' | 'canvas' | 'fabricRed' | 'fabricMustard' | 'rugs'
  | 'artOne' | 'artTwo' | 'artThree' | 'plate' | 'signShop' | 'signBank' | 'black' | 'iron' | 'chrome' | 'brass' | 'terracotta' | 'roofTile'
  | 'glass' | 'window' | 'mirror' | 'crystal' | 'screen' | 'daylight' | 'solar' | 'lamp' | 'poolLamp' | 'strip' | 'leaf' | 'leafGrey' | 'flowerPink' | 'flowerPurple'
  | 'orange' | 'lemon' | 'bread' | 'copper';
