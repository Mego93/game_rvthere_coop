import { canvasTexture } from '../signTexture';
import type { Surface } from './terminalBatch';
import { panel, type Brush } from './terminalShapes';

// The lettered boards drawn in code: the departures, the café's menu, the counters' headers. All on one canvas.

const SIZE = 2048;
export type BoardName = 'departures' | 'menu' | 'exchange' | 'hire' | 'lost' | 'duty' | 'screen' | 'step';

// x, y, width, height of each on the canvas.
export const BOARD_CELLS: Record<BoardName, readonly [number, number, number, number]> = {
  departures: [0, 0, 1280, 720],
  screen: [1280, 0, 768, 720],
  menu: [0, 720, 1024, 512],
  exchange: [1024, 720, 1024, 256],
  hire: [1024, 976, 1024, 256],
  lost: [0, 1232, 1024, 256],
  duty: [1024, 1232, 1024, 256],
  step: [0, 1488, 1024, 256],
};

const FONT = '"Segoe UI", system-ui, Arial, sans-serif';

const FLIGHTS: readonly (readonly [string, string, string])[] = [
  ['09:15', 'Casablanca', 'LG 204'],
  ['09:40', 'Paris', 'LG 118'],
  ['10:05', 'Essaouira', 'LG 310'],
  ['10:30', 'Madrid', 'LG 442'],
  ['11:00', 'Agadir', 'LG 208'],
  ['11:20', 'London', 'LG 126'],
  ['11:55', 'Ouarzazate', 'LG 316'],
];

export function drawBoards(context: CanvasRenderingContext2D): void {
  const fill = (name: BoardName, colour: string) => {
    const [x, y, w, h] = BOARD_CELLS[name];
    context.fillStyle = colour;
    context.fillRect(x, y, w, h);
    return { x, y, w, h };
  };
  const write = (text: string, x: number, y: number, size: number, colour: string, width: number, align: CanvasTextAlign = 'left', weight = 700) => {
    context.font = `${weight} ${size}px ${FONT}`;
    context.fillStyle = colour;
    context.textAlign = align;
    context.textBaseline = 'middle';
    context.direction = /[\u0600-\u06ff]/.test(text) ? 'rtl' : 'ltr';
    context.fillText(text, x, y, width);
    context.direction = 'ltr';
  };
  const d = fill('departures', '#0d1b22');
  write('Départs · Departures', d.x + 36, d.y + 56, 58, '#ffd36b', 700);
  write('المغادرة', d.x + d.w - 36, d.y + 56, 62, '#ffd36b', 420, 'right');
  FLIGHTS.forEach(([time, to, flight], i) => {
    const y = d.y + 150 + i * 80;
    context.fillStyle = i % 2 ? '#122630' : '#17303b';
    context.fillRect(d.x + 16, y - 36, d.w - 32, 72);
    write(time, d.x + 36, y, 46, '#ffffff', 150);
    write(to, d.x + 210, y, 46, '#ffffff', 420);
    write(flight, d.x + 660, y, 40, '#9fd3d0', 190);
    write(i % 3 === 2 ? 'ANNULÉ' : 'RETARDÉ', d.x + d.w - 40, y, 46, i % 3 === 2 ? '#ff6b5a' : '#ffb03a', 320, 'right');
  });
  const s = fill('screen', '#10242d');
  write('Information', s.x + s.w / 2, s.y + 80, 66, '#ffffff', 700, 'center');
  write('⚠', s.x + s.w / 2, s.y + 260, 220, '#ffb03a', 500, 'center');
  write('Vols retardés', s.x + s.w / 2, s.y + 450, 72, '#ffd36b', 700, 'center');
  write('Flights delayed', s.x + s.w / 2, s.y + 545, 52, '#9fd3d0', 700, 'center', 500);
  write('الرحلات متأخرة', s.x + s.w / 2, s.y + 635, 68, '#ffd36b', 700, 'center');
  const m = fill('menu', '#2c2420');
  write('Café Atlas · مقهى الأطلس', m.x + m.w / 2, m.y + 56, 58, '#ffd36b', 960, 'center');
  [['Thé à la menthe', '18'], ['Café nous-nous', '16'], ['Jus d’orange', '20'], ['Msemen au miel', '15'], ['Corne de gazelle', '12'], ['Sandwich kefta', '45']].forEach(([item, price], i) => {
    write(item!, m.x + 60, m.y + 144 + i * 62, 46, '#f5ecd8', 640, 'left', 500);
    write(`${price} dh`, m.x + m.w - 60, m.y + 144 + i * 62, 46, '#9fd3d0', 200, 'right');
  });
  const header = (name: BoardName, colour: string, fr: string, en: string, ar: string) => {
    const c = fill(name, colour);
    write(fr, c.x + 30, c.y + 88, 80, '#ffffff', 600);
    write(en, c.x + 30, c.y + 188, 58, '#ffe2a8', 600, 'left', 500);
    write(ar, c.x + c.w - 30, c.y + c.h / 2, 90, '#ffd36b', 340, 'right');
  };
  header('exchange', '#1d5c4a', 'Bureau de change', 'Currency exchange', 'صرف العملات');
  header('hire', '#8a3327', 'Location de voitures', 'Car hire', 'كراء السيارات');
  header('lost', '#1d3a5f', 'Bagages perdus', 'Lost luggage', 'الأمتعة الضائعة');
  header('step', '#9a6a12', 'Attention à la marche', 'Mind the step', 'انتبه للدرجة');
  header('duty', '#5a2a4e', 'Boutique hors taxes', 'Duty Free', 'السوق الحرة');
}

let surface: Surface | null = null;

export function boardSurface(): Surface {
  if (!surface) {
    const map = canvasTexture(SIZE, SIZE, (context) => drawBoards(context));
    if (map) map.anisotropy = 8;
    surface = { key: 'boards', kind: 'glow', map, fallback: 0x123f4a };
  }
  return surface;
}

export function board(pen: Brush, name: BoardName, x: number, y: number, z: number, w: number, h: number, yaw: number): void {
  const [cx, cy, cw, ch] = BOARD_CELLS[name];
  panel(pen, boardSurface(), x, y, z, w, h, yaw, { cell: [cx / SIZE, 1 - (cy + ch) / SIZE, (cx + cw) / SIZE, 1 - cy / SIZE] });
}
