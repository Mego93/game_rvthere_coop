import { QUARTER_LANDMARKS, QUARTER_ROADS } from '@lodgy/shared';
import * as THREE from 'three';

// Every written thing of the quarter on one sheet, so that all signs are one draw.

export type Measure = (text: string, px: number) => number;

export interface SignLine {
  text: string;
  // Its middle and tallest size, as parts of the plate's height.
  at: number;
  height: number;
  // The name that must be read from the car.
  big?: true;
}

export interface SignPlate {
  look: 'street' | 'hotel' | 'casino' | 'restaurant' | 'works' | 'car';
  lines: SignLine[];
}

export const SIGN_ATLAS = { width: 2048, height: 1536 };
const CELL = { w: 512, h: 256 };

export const fitText = (text: string, maxWidth: number, maxHeight: number, measure: Measure): number => Math.min(maxHeight, (maxHeight * maxWidth) / Math.max(1e-6, measure(text, maxHeight)));

export function splitStreet(name: string): [string, string] {
  const found = /^((?:Avenue|Rue|Boulevard)(?: des| du| de la| de l'))\s?(.+)$/.exec(name);
  return found ? [found[1]!, found[2]!] : ['', name];
}

export const streetPlate = (name: string): string => `street:${name}`;

const HOTELS_AR: Record<string, string> = {
  'hotel-snooze': 'فندق سيدي سنوز',
  'hotel-oreiller': 'فندق الوسادة الملكية الكبير',
  'hotel-siestes': 'رياض القيلولات الثلاث',
  'hotel-palmier': 'فندق النخلة المتعبة',
};

function plates(): Record<string, SignPlate> {
  const out: Record<string, SignPlate> = {};
  for (const { name, nameAr } of QUARTER_ROADS.edges) {
    const [kind, own] = splitStreet(name);
    out[streetPlate(name)] = { look: 'street', lines: [{ text: kind, at: 0.16, height: 0.2 }, { text: own, at: 0.43, height: 0.36, big: true }, { text: nameAr, at: 0.77, height: 0.34, big: true }] };
  }
  for (const mark of QUARTER_LANDMARKS.filter((l) => l.kind === 'hotel')) {
    out[mark.id] = { look: 'hotel', lines: [{ text: mark.label, at: 0.34, height: 0.36 }, { text: HOTELS_AR[mark.id]!, at: 0.7, height: 0.34 }] };
  }
  out['casino'] = { look: 'casino', lines: [{ text: 'Casino Thé à la Menthe', at: 0.36, height: 0.44 }, { text: 'كازينو أتاي بالنعناع', at: 0.76, height: 0.34 }] };
  out['restaurant'] = { look: 'restaurant', lines: [{ text: 'Palais Jade Mahalle', at: 0.36, height: 0.44 }, { text: 'قصر اليشم المحلة', at: 0.76, height: 0.34 }] };
  out['works'] = { look: 'works', lines: [{ text: 'TRAVAUX', at: 0.22, height: 0.3, big: true }, { text: 'Route barrée', at: 0.52, height: 0.26, big: true }, { text: 'أشغال - الطريق مقطوعة', at: 0.8, height: 0.24 }] };
  out['plate-coupe'] = { look: 'car', lines: [{ text: 'PORCHA', at: 0.5, height: 0.6 }] };
  out['plate-limousine'] = { look: 'car', lines: [{ text: 'ROULE ROYAL', at: 0.5, height: 0.6 }] };
  return out;
}

export const SIGN_PLATES: Readonly<Record<string, SignPlate>> = plates();

// Twice as wide for the two great fronts, one cell for the rest, filled row by row.
const cells = (() => {
  const out = new Map<string, { x: number; y: number; w: number; h: number }>();
  let x = 0;
  let y = 0;
  for (const [key, plate] of Object.entries(SIGN_PLATES)) {
    const w = plate.look === 'casino' || plate.look === 'restaurant' ? CELL.w * 2 : CELL.w;
    if (x + w > SIGN_ATLAS.width) {
      x = 0;
      y += CELL.h;
    }
    out.set(key, { x, y, w, h: CELL.h });
    x += w;
  }
  return out;
})();

export const signCell = (key: string): { x: number; y: number; w: number; h: number } => cells.get(key)!;

// The cell's corners as places on the picture: bottom left, bottom right, top right, top left.
export function signUv(key: string): [number, number][] {
  const { x, y, w, h } = signCell(key);
  const [u0, u1, v0, v1] = [x / SIGN_ATLAS.width, (x + w) / SIGN_ATLAS.width, 1 - (y + h) / SIGN_ATLAS.height, 1 - y / SIGN_ATLAS.height];
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

const LOOKS: Record<SignPlate['look'], { ground: string; ink: string; edge: string }> = {
  street: { ground: '#143a8c', ink: '#ffffff', edge: '#ffffff' },
  hotel: { ground: '#1c1410', ink: '#ffd98a', edge: '#b98a35' },
  casino: { ground: '#20060c', ink: '#ffe6a3', edge: '#3fe08a' },
  restaurant: { ground: '#07102e', ink: '#f6e3b4', edge: '#d8404a' },
  works: { ground: '#f2b51f', ink: '#181410', edge: '#181410' },
  car: { ground: '#e8e6da', ink: '#16161a', edge: '#16161a' },
};

export const ARABIC_FONT = 'Quarter Arabic';
const FONT = `"Rubik Variable", "${ARABIC_FONT}", system-ui, sans-serif`;

function draw(canvas: HTMLCanvasElement): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const scale = canvas.width / SIGN_ATLAS.width;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, SIGN_ATLAS.width, SIGN_ATLAS.height);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const measure: Measure = (text, px) => {
    c.font = `800 ${px}px ${FONT}`;
    return c.measureText(text).width;
  };
  for (const [key, plate] of Object.entries(SIGN_PLATES)) {
    const { x, y, w, h } = signCell(key);
    const look = LOOKS[plate.look];
    c.fillStyle = look.ground;
    c.beginPath();
    c.roundRect(x + 4, y + 4, w - 8, h - 8, 18);
    c.fill();
    c.strokeStyle = look.edge;
    c.lineWidth = 8;
    c.beginPath();
    c.roundRect(x + 12, y + 12, w - 24, h - 24, 12);
    c.stroke();
    c.fillStyle = look.ink;
    for (const line of plate.lines) {
      if (!line.text) continue;
      const px = fitText(line.text, w * 0.9, line.height * h, measure);
      c.font = `800 ${px}px ${FONT}`;
      c.fillText(line.text, x + w / 2, y + line.at * h);
    }
  }
}

// The sheet, redrawn once the Arabic font is in; null where there is no page.
export function signTexture(lite: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_ATLAS.width / (lite ? 2 : 1);
  canvas.height = SIGN_ATLAS.height / (lite ? 2 : 1);
  if (!canvas.getContext('2d')) return null;
  draw(canvas);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (typeof FontFace !== 'undefined') {
    const face = new FontFace(ARABIC_FONT, 'url(/fonts/quarter-arabic.woff2)', { weight: '700 800' });
    document.fonts.add(face);
    void face.load().then(() => {
      draw(canvas);
      texture.needsUpdate = true;
    }, (error: unknown) => console.warn('the quarter\'s Arabic font did not load', error));
  }
  return texture;
}
