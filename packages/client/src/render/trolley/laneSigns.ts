import type { Surface } from '../terminal/terminalBatch';
import { panel, type Brush } from '../terminal/terminalShapes';
import { canvasTexture } from '../signTexture';

// The lettering along the lane, on one canvas: French, English and Arabic, like Sunday's. No brand is named.

export interface LaneSign {
  name: string;
  fr: string;
  en?: string;
  ar?: string;
  back: string;
  // Colour of the French line.
  ink?: string;
  arrow?: boolean;
}

// The terminal's dark blue-grey; the shops keep their own colours.
const DARK = '#26323e';

export const LANE_SIGNS: readonly LaneSign[] = [
  { name: 'lounge', fr: 'Salon', en: 'Lounge', ar: 'الصالون', back: DARK },
  { name: 'duty', fr: 'Boutique hors taxes', en: 'Duty free', ar: 'السوق الحرة', back: '#6b2f5e' },
  { name: 'belts', fr: 'Bagages', en: 'Baggage', ar: 'الأمتعة', back: DARK },
  { name: 'walkways', fr: 'Portes 1 à 5', en: 'Gates 1 to 5', ar: 'البوابات', back: DARK, arrow: true },
  { name: 'boarding', fr: 'Embarquement', en: 'Boarding', ar: 'الصعود', back: DARK, arrow: true },
  { name: 'gate', fr: 'Porte 2', en: 'Gate 2', ar: 'البوابة 2', back: DARK, arrow: true },
  { name: 'toilets', fr: 'Toilettes', en: 'Toilets', ar: 'المراحيض', back: DARK },
  { name: 'welcome', fr: 'Bon voyage', en: 'Have a good trip', ar: 'رحلة سعيدة', back: '#a5533c', ink: '#ffe2a8' },
  { name: 'scents', fr: 'Parfums', en: 'Scents', ar: 'عطور', back: '#b5607c' },
  { name: 'sale', fr: 'Offre du jour', en: '3 for the price of 4', ar: 'عرض اليوم', back: '#c9862f' },
  { name: 'staff', fr: 'Accès réservé', en: 'Staff only', ar: 'للموظفين فقط', back: DARK },
  { name: 'calm', fr: 'Restez calmes', en: 'Keep calm', ar: 'هدوء من فضلكم', back: DARK },
  { name: 'last', fr: 'Paris · dernier appel', en: 'Last call', ar: 'باريس', back: '#141a1f', ink: '#ffb03a' },
  { name: 'mind', fr: 'Bagages fous', en: 'Mind the suitcases', ar: 'انتبه للأمتعة', back: DARK },
  { name: 'bar', fr: 'Café Atlas', en: 'Tea and pastries', ar: 'مقهى الأطلس', back: '#2c2420', ink: '#ffd36b' },
  { name: 'fragile', fr: 'Fragile', en: 'Like Luiz', ar: 'قابل للكسر', back: DARK },
];

const CELL_W = 1024;
const CELL_H = 256;
const WIDTH = CELL_W * 2;
const HEIGHT = CELL_H * 8;
export const SIGN_RATIO = CELL_W / CELL_H;
const FONT = '"Rubik Variable", "Segoe UI", system-ui, Arial, sans-serif';

function draw(context: CanvasRenderingContext2D): void {
  LANE_SIGNS.forEach((s, i) => {
    const x = (i % 2) * CELL_W;
    const y = Math.floor(i / 2) * CELL_H;
    context.fillStyle = s.back;
    context.fillRect(x, y, CELL_W, CELL_H);
    context.fillStyle = 'rgba(255,226,168,0.9)';
    context.fillRect(x, y + CELL_H - 12, CELL_W, 6);
    let left = x + 46;
    if (s.arrow) {
      context.fillStyle = '#ffd36b';
      context.beginPath();
      [[0, -26], [62, -26], [62, -66], [140, 0], [62, 66], [62, 26], [0, 26]].forEach(([px, py], k) => (k ? context.lineTo(x + CELL_W - 190 + px!, y + CELL_H / 2 + py!) : context.moveTo(x + CELL_W - 190 + px!, y + CELL_H / 2 + py!)));
      context.fill();
    }
    const right = x + CELL_W - (s.arrow ? 215 : 46);
    context.textBaseline = 'middle';
    context.textAlign = 'left';
    context.fillStyle = s.ink ?? '#ffffff';
    context.font = `800 92px ${FONT}`;
    context.fillText(s.fr, left, y + 88, right - left - 250);
    context.fillStyle = '#ffe2a8';
    context.font = `500 58px ${FONT}`;
    if (s.en) context.fillText(s.en, left, y + 182, right - left - 250);
    if (s.ar) {
      context.direction = 'rtl';
      context.textAlign = 'right';
      context.font = '700 84px "Noto Naskh Arabic", "Segoe UI", Tahoma, Arial, sans-serif';
      context.fillText(s.ar, right, y + CELL_H / 2, 235);
      context.direction = 'ltr';
    }
  });
}

export function laneSignSurface(): Surface {
  const map = canvasTexture(WIDTH, HEIGHT, (context) => draw(context));
  if (map) map.anisotropy = 8;
  return { key: 'lane-signs', kind: 'glow', map, fallback: 0x26323e };
}

// A sign `w` metres wide facing the camera (or turned `yaw`), by its middle.
export function laneSign(pen: Brush, surface: Surface, name: string, x: number, y: number, z: number, w: number, yaw = 0): void {
  const i = LANE_SIGNS.findIndex((s) => s.name === name);
  const [cx, cy] = [(i % 2) * CELL_W, Math.floor(i / 2) * CELL_H];
  panel(pen, surface, x, y, z, w, w / SIGN_RATIO, yaw, { cell: [cx / WIDTH, 1 - (cy + CELL_H) / HEIGHT, (cx + CELL_W) / WIDTH, 1 - cy / HEIGHT], colour: surface.map ? undefined : Number.parseInt(LANE_SIGNS[i]!.back.slice(1), 16) });
}
