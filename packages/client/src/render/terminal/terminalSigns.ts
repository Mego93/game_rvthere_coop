import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { SIGN_CELLS, SIGN_SIZE, defaultSignsAtlas } from '../arrivalFacesMesh';
import type { CellRect } from '../arrivalGround';
import { canvasTexture } from '../signTexture';
import type { Surface, TerminalBatch } from './terminalBatch';
import { block, panel, tube, type Brush } from './terminalShapes';
import { CEILING, PALETTE } from './terminalShell';
import type { Surfaces } from './terminalSurfaces';
import { zoneAt } from './terminalZones';

// Wayfinding in French, English and Arabic, and the posters. An arrow is worked out from where the sign hangs and where the thing it names is, so it cannot point the wrong way.

export interface Sign {
  id: string;
  fr: string;
  en: string;
  ar: string;
  x: number;
  y: number;
  z: number;
  // The face looks along (sin yaw, cos yaw).
  yaw: number;
  w: number;
  // Where the named place is, when the sign shows the way there.
  to?: readonly [number, number];
  // Hung on two cords from this height.
  from?: number;
}

const NORTHWARD = 0;
const SOUTHWARD = Math.PI;
const EASTWARD = Math.PI / 2;
const WESTWARD = -Math.PI / 2;

const sign = (id: string, texts: readonly [string, string, string], x: number, y: number, z: number, yaw: number, w: number, extra: Partial<Pick<Sign, 'to' | 'from'>> = {}): Sign => ({ id, fr: texts[0], en: texts[1], ar: texts[2], x, y, z, yaw, w, ...extra });

const EXIT = ['Sortie', 'Exit', 'خروج'] as const;
const ARRIVALS = ['Arrivées', 'Arrivals', 'الوصول'] as const;
const BAGGAGE = ['Bagages', 'Baggage', 'الأمتعة'] as const;
const PASSPORT = ['Contrôle des passeports', 'Passport control', 'مراقبة الجوازات'] as const;
const DUTY = ['Boutique hors taxes', 'Duty Free', 'السوق الحرة'] as const;
const CAFE = ['Café Atlas', 'Coffee & pastries', 'مقهى الأطلس'] as const;
const LOUNGE = ['Salon', 'Lounge', 'الصالون'] as const;
const GATE = ['Porte 2', 'Gate 2', 'البوابة 2'] as const;
const TOILETS = ['Toilettes', 'Toilets', 'المراحيض'] as const;
const CHECKIN = ['Enregistrement', 'Check-in', 'التسجيل'] as const;
const BOOKS = ['Livres et presse', 'Books & press', 'كتب وصحف'] as const;
const SWEETS = ['Douceurs', 'Sweets', 'حلويات'] as const;
const AIRSIDE = ['Accès piste', 'Airside', 'منطقة الطائرات'] as const;

export const SIGNS: readonly Sign[] = [
  // Passport hall, read by the friends as they start.
  sign('passport-booths', PASSPORT, 0, 3.18, 16.2, NORTHWARD, 4.6, { from: 3.7 }),
  sign('passport-baggage', BAGGAGE, -6.4, 3.05, 19.4, NORTHWARD, 3, { to: [-20, 19], from: 3.7 }),
  sign('passport-duty', DUTY, 6.4, 3.05, 19.4, NORTHWARD, 3, { to: [20, 19], from: 3.7 }),
  sign('passport-arrivals', ARRIVALS, 0, 3.05, 7.6, NORTHWARD, 3.2, { to: [0, -4], from: 3.7 }),
  // The hall, read coming out of passport control.
  sign('hall-exit', EXIT, 0, 4.4, -1, NORTHWARD, 3.4, { to: [0, -24], from: CEILING }),
  sign('hall-cafe', CAFE, 6.6, 4.4, -1, NORTHWARD, 3.4, { to: [22, -10], from: CEILING }),
  sign('hall-lounge', LOUNGE, -6.8, 4.4, -1, NORTHWARD, 3.4, { to: [-36, -4], from: CEILING }),
  ...([-30, 0, 30] as const).map((x) => sign(`exit-${x}`, EXIT, x, 3.55, -23.55, NORTHWARD, 3.6, { from: 6.4 })),
  // Over the doors from the hall into the rooms.
  sign('door-baggage', BAGGAGE, -26, 3.3, 3.55, SOUTHWARD, 3.4),
  sign('door-passport', PASSPORT, 0, 3.3, 3.55, SOUTHWARD, 4.6),
  sign('door-duty', DUTY, 26, 3.3, 3.55, SOUTHWARD, 3.4),
  sign('stairs-lounge', LOUNGE, -36, 3.3, -5.2, SOUTHWARD, 3, { to: [-36, 4], from: CEILING }),
  sign('escalator-lounge', LOUNGE, 36, 3.3, -5.2, SOUTHWARD, 3, { to: [36, 4], from: CEILING }),
  ...([-8, -16] as const).flatMap((z) => [sign(`checkin-${z}`, CHECKIN, -18, 2.9, z, NORTHWARD, 3.6, { from: CEILING }), sign(`checkin-back-${z}`, CHECKIN, -18, 2.9, z - 0.07, SOUTHWARD, 3.6)]),
  sign('cafe', CAFE, 21.8, 2.95, -4.5, SOUTHWARD, 3.8, { from: CEILING }),
  // Baggage hall and duty-free.
  sign('baggage-lounge', GATE, -13.6, 3.1, 19, EASTWARD, 3, { to: [-36, 22], from: 3.7 }),
  sign('airside', AIRSIDE, -30, 3.1, 25.8, SOUTHWARD, 2.6),
  sign('books', BOOKS, 36.5, 2.75, 25.8, SOUTHWARD, 2.8),
  sign('sweets', SWEETS, 16.5, 2.75, 25.8, SOUTHWARD, 2.8),
  // The lounge.
  sign('lounge-gate', GATE, -23, 6.75, 6.8, WESTWARD, 3, { to: [7.5, 26], from: CEILING }),
  sign('lounge-toilets', TOILETS, 24, 6.75, 14, WESTWARD, 2.8, { to: [30, 20.5], from: CEILING }),
  sign('gate-door', GATE, 7.5, 6.85, 25.75, SOUTHWARD, 3),
  sign('toilet-block', TOILETS, 30, 6.75, 20.4, SOUTHWARD, 2.6),
  sign('lounge-bar', CAFE, -20.2, 7.42, 25.75, SOUTHWARD, 3.6),
  // Seen from the apron.
  sign('apron-gate', GATE, 0, 5.6, 26.2, NORTHWARD, 4),
];

export type Arrow = 'up' | 'left' | 'right' | 'down';

// Which way the place lies for someone facing the sign.
export function arrowOf(s: Sign): Arrow | null {
  if (!s.to) return null;
  const dx = -Math.sin(s.yaw);
  const dz = -Math.cos(s.yaw);
  const tx = s.to[0] - s.x;
  const tz = s.to[1] - s.z;
  const ahead = tx * dx + tz * dz;
  const right = -tx * dz + tz * dx;
  const angle = Math.atan2(right, ahead);
  if (Math.abs(angle) <= Math.PI / 4) return 'up';
  if (Math.abs(angle) >= (3 * Math.PI) / 4) return 'down';
  return angle > 0 ? 'right' : 'left';
}

export const SIGN_HEIGHT_RATIO = 6.4;
const CELL_W = 1024;
const CELL_H = 160;
export const WAY_ATLAS = { width: CELL_W * 2, height: CELL_H * 16 };

export function signCell(index: number): CellRect {
  return [(index % 2) * CELL_W, Math.floor(index / 2) * CELL_H, CELL_W, CELL_H];
}

const uvOf = (rect: CellRect, width: number, height: number): [number, number, number, number] => [rect[0] / width, 1 - (rect[1] + rect[3]) / height, (rect[0] + rect[2]) / width, 1 - rect[1] / height];

function drawArrow(context: CanvasRenderingContext2D, x: number, y: number, arrow: Arrow): void {
  const turn = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[arrow];
  context.save();
  context.translate(x, y);
  context.rotate(turn);
  context.fillStyle = '#ffd36b';
  context.beginPath();
  for (const [i, [px, py]] of ([[0, -52], [46, -4], [17, -4], [17, 50], [-17, 50], [-17, -4], [-46, -4]] as const).entries()) {
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
  context.fill();
  context.restore();
}

export function drawWayAtlas(context: CanvasRenderingContext2D): void {
  SIGNS.forEach((s, i) => {
    const [x, y, w, h] = signCell(i);
    context.fillStyle = '#26323e';
    context.fillRect(x, y, w, h);
    context.strokeStyle = '#eef1f3';
    context.lineWidth = 6;
    context.strokeRect(x + 7, y + 7, w - 14, h - 14);
    const arrow = arrowOf(s);
    const left = arrow === 'right' ? x + 28 : arrow ? x + 150 : x + 28;
    const right = arrow === 'right' ? x + w - 150 : x + w - 28;
    if (arrow) drawArrow(context, arrow === 'right' ? x + w - 78 : x + 78, y + h / 2, arrow);
    const span = right - left;
    context.textBaseline = 'middle';
    context.direction = 'ltr';
    context.textAlign = 'left';
    context.fillStyle = '#ffffff';
    context.font = '700 60px "Segoe UI", system-ui, Arial, sans-serif';
    context.fillText(s.fr, left, y + 58, span * 0.62);
    context.fillStyle = '#b9d4e4';
    context.font = '500 42px "Segoe UI", system-ui, Arial, sans-serif';
    context.fillText(s.en, left, y + 116, span * 0.62);
    context.textAlign = 'right';
    context.direction = 'rtl';
    context.fillStyle = '#ffd36b';
    context.font = '700 62px "Noto Naskh Arabic", "Segoe UI", Tahoma, Arial, sans-serif';
    context.fillText(s.ar, right, y + h / 2, span * 0.34);
    context.direction = 'ltr';
  });
}

// Framed posters of places around Marrakech on the walls: x, y, z, the way they face, and which picture.
export const POSTERS: readonly { x: number; y: number; z: number; yaw: number; cell: string; scale?: number }[] = [
  ...[-13, -4].flatMap((z, i) => [
    { x: -39.83, y: 2.45, z, yaw: EASTWARD, cell: i ? 'poster-koutoubia' : 'poster-atlas' },
    { x: 39.83, y: 2.45, z, yaw: WESTWARD, cell: i ? 'poster-desert' : 'poster-majorelle' },
  ]),
  { x: -23.5, y: 2.2, z: 25.83, yaw: SOUTHWARD, cell: 'poster-atlas' },
  { x: -18.5, y: 2.2, z: 25.83, yaw: SOUTHWARD, cell: 'poster-desert' },
  { x: -6.5, y: 2.15, z: 25.83, yaw: SOUTHWARD, cell: 'poster-koutoubia' },
  { x: 6.5, y: 2.15, z: 25.83, yaw: SOUTHWARD, cell: 'poster-majorelle' },
  { x: 22.5, y: 2.2, z: 25.83, yaw: SOUTHWARD, cell: 'poster-palms' },
  { x: 30, y: 2.2, z: 25.83, yaw: SOUTHWARD, cell: 'poster-koutoubia' },
  { x: -11.83, y: 2.2, z: 9.5, yaw: EASTWARD, cell: 'poster-palms' },
  { x: 11.83, y: 2.2, z: 9.5, yaw: WESTWARD, cell: 'poster-desert' },
  { x: -12.17, y: 2.2, z: 9.5, yaw: WESTWARD, cell: 'poster-majorelle' },
  { x: -39.83, y: 2.2, z: 20, yaw: EASTWARD, cell: 'poster-palms' },
  { x: 39.83, y: 2.2, z: 9, yaw: WESTWARD, cell: 'poster-atlas' },
  { x: -39.83, y: 6, z: 11, yaw: EASTWARD, cell: 'poster-majorelle', scale: 1.1 },
  { x: 39.83, y: 6, z: 11, yaw: WESTWARD, cell: 'poster-koutoubia', scale: 1.1 },
  { x: 39.83, y: 6, z: 17, yaw: WESTWARD, cell: 'poster-palms', scale: 1.1 },
];

export const posterCell = (name: string): [number, number, number, number] => uvOf(SIGN_CELLS[name]!, SIGN_SIZE.width, SIGN_SIZE.height);

export interface SignSurfaces {
  way: Surface;
  posters: Surface;
}

export function signSurfaces(): SignSurfaces {
  const way = canvasTexture(WAY_ATLAS.width, WAY_ATLAS.height, (context) => drawWayAtlas(context));
  if (way) way.anisotropy = 8;
  return {
    way: { key: 'way', kind: 'glow', map: way, fallback: 0x26323e },
    posters: { key: 'posters', kind: 'baked', map: defaultSignsAtlas().texture, fallback: 0x4a6b8a },
  };
}

export function buildSigns(batch: TerminalBatch, s: Surfaces, surfaces: SignSurfaces): void {
  SIGNS.forEach((item, i) => {
    const outside = item.id === 'apron-gate';
    const zone: ZoneName = outside ? 'apron' : zoneAt(item.x + Math.sin(item.yaw) * 0.3, item.y > 4 ? item.y - 2 : item.y - 1, item.z + Math.cos(item.yaw) * 0.3);
    const pen: Brush = { batch, group: zone, zone };
    const h = item.w / SIGN_HEIGHT_RATIO;
    panel(pen, surfaces.way, item.x, item.y, item.z, item.w, h, item.yaw, { cell: uvOf(signCell(i), WAY_ATLAS.width, WAY_ATLAS.height), gain: 0.95 });
    block(pen, s.plain, item.x - Math.sin(item.yaw) * 0.035, item.y, item.z - Math.cos(item.yaw) * 0.035, item.w + 0.08, h + 0.08, 0.05, 0x566878, item.yaw);
    // A thin white frame line, so that the plain back does not read as a slab.
    const [bx, bz] = [item.x - Math.sin(item.yaw) * 0.062, item.z - Math.cos(item.yaw) * 0.062];
    const [wide, high] = [item.w - 0.16, h - 0.14];
    for (const dy of [-high / 2, high / 2]) block(pen, s.plain, bx, item.y + dy, bz, wide, 0.022, 0.004, PALETTE.white, item.yaw);
    for (const end of [-wide / 2, wide / 2]) block(pen, s.plain, bx + Math.cos(item.yaw) * end, item.y, bz - Math.sin(item.yaw) * end, 0.022, high, 0.004, PALETTE.white, item.yaw);
    if (item.from === undefined) return;
    const top = item.from - (item.y + h / 2);
    for (const side of [-1, 1]) {
      const along = side * (item.w / 2 - 0.25);
      tube(pen, s.plain, item.x + Math.cos(item.yaw) * along, item.y + h / 2 + top / 2, item.z - Math.sin(item.yaw) * along - Math.cos(item.yaw) * 0.04, 0.012, top, PALETTE.frame, 5);
    }
  });
  for (const poster of POSTERS) {
    const zone = zoneAt(poster.x + Math.sin(poster.yaw) * 0.3, poster.y > 4 ? poster.y - 1 : 1, poster.z + Math.cos(poster.yaw) * 0.3);
    const pen: Brush = { batch, group: zone, zone };
    const k = poster.scale ?? 1;
    const w = 1.45 * k;
    const h = 2.05 * k * 0.95;
    panel(pen, surfaces.posters, poster.x, poster.y, poster.z, w, h, poster.yaw, { cell: uvOf(SIGN_CELLS[poster.cell]!, SIGN_SIZE.width, SIGN_SIZE.height) });
    block(pen, s.plain, poster.x - Math.sin(poster.yaw) * 0.03, poster.y, poster.z - Math.cos(poster.yaw) * 0.03, w + 0.16, h + 0.16, 0.04, PALETTE.slate, poster.yaw);
  }
}
