import type { Paint } from './soukPaint';

// Every picture of the souk's own making, on one sheet of square cells, so that they are drawn together.
export const SHEET_COLUMNS = 8;

export const SIGNS = ['BABOUCHES', 'ÉPICES ZAHRA', 'LANTERNES', 'BIJOUX', 'CUIR & SACS', 'NAIKE SPORT', 'ADIDOS', 'THÉ À LA MENTHE', 'TAILLEUR', 'GUICHET', "JUS D'ORANGE", 'PARFUMS', 'HAMMAM', 'CHEZ HASSAN', 'WI-FI GRATOS', 'RAYBANE', 'باب السوق · BAB SOUK'] as const;

const many = <T extends string>(name: T, count: number) => Array.from({ length: count }, (_, i) => `${name}${i}` as `${T}${number}`);

export const TILES: readonly string[] = [...many('rug', 8), ...many('door', 4), ...many('zellige', 4), ...many('sign', 17), ...many('stain', 4), ...many('mat', 2), 'drain', 'lattice', 'hide0', 'hide1', 'shutter', 'arch', 'cloth', 'mirror', 'label', 'menu'];

// The cell's rectangle in texture coordinates; a sign is its cell's middle band.
export function tileUv(name: string): [number, number, number, number] {
  const index = TILES.indexOf(name);
  const column = index % SHEET_COLUMNS;
  const row = Math.floor(index / SHEET_COLUMNS);
  const inset = 0.006;
  const [top, bottom] = name.startsWith('sign') ? [0.33, 0.67] : [inset, 1 - inset];
  return [(column + inset) / SHEET_COLUMNS, 1 - (row + bottom) / SHEET_COLUMNS, (column + 1 - inset) / SHEET_COLUMNS, 1 - (row + top) / SHEET_COLUMNS];
}

type Draw = (c: CanvasRenderingContext2D, s: number, r: () => number) => void;

const RED = '#8f2a20';
const CREAM = '#eadfc4';
const NAVY = '#22345a';
const OCHRE = '#c98a2c';
const TEAL = '#1f6d68';
const BLACK = '#2a211d';
const ROSE = '#b8506a';

const speckle = (c: CanvasRenderingContext2D, s: number, r: () => number, n: number) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,240,210,0.12)';
    c.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
  }
};
const diamond = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string) => {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(x, y - h);
  c.lineTo(x + w, y);
  c.lineTo(x, y + h);
  c.lineTo(x - w, y);
  c.fill();
};
const frame = (c: CanvasRenderingContext2D, s: number, inset: number, width: number, colour: string) => {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.strokeRect(inset, inset, s - inset * 2, s - inset * 2);
};

// A knotted rug: fringes, borders, and a field of its own.
const rug = (field: string, ink: string, second: string, style: 'medallion' | 'lattice' | 'stripes' | 'zigzag' | 'grid'): Draw => (c, s, r) => {
  c.fillStyle = field;
  c.fillRect(0, 0, s, s);
  if (style === 'stripes') {
    const bands = [ink, second, field, CREAM, ink, OCHRE, second];
    for (let y = 0, i = 0; y < s; i++) {
      const h = s * (0.025 + r() * 0.07);
      c.fillStyle = bands[i % bands.length]!;
      c.fillRect(0, y, s, h);
      if (h > s * 0.06) for (let x = 0; x < s; x += h) diamond(c, x, y + h / 2, h * 0.4, h * 0.4, i % 2 ? CREAM : BLACK);
      y += h;
    }
  } else if (style === 'zigzag') {
    for (let j = 0; j < 9; j++) {
      c.strokeStyle = j % 3 === 0 ? ink : j % 3 === 1 ? second : CREAM;
      c.lineWidth = s * 0.04;
      c.beginPath();
      for (let i = 0; i <= 8; i++) c.lineTo((i * s) / 8, s * 0.06 + (j * s) / 9 + (i % 2) * s * 0.07);
      c.stroke();
    }
  } else if (style === 'lattice') {
    for (let j = 0; j <= 4; j++) {
      for (let i = 0; i <= 3; i++) {
        const x = (i * s) / 3 + (j % 2 ? s / 6 : 0);
        const y = (j * s) / 4;
        diamond(c, x, y, s * 0.17, s * 0.13, ink);
        diamond(c, x, y, s * 0.135, s * 0.1, field);
        if (r() < 0.6) diamond(c, x, y, s * 0.05, s * 0.04, r() < 0.5 ? second : ink);
      }
    }
  } else if (style === 'grid') {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      c.fillStyle = [ink, second, field, OCHRE][Math.floor(r() * 4)]!;
      c.fillRect((i * s) / 8, (j * s) / 8, s / 8, s / 8);
      diamond(c, ((i + 0.5) * s) / 8, ((j + 0.5) * s) / 8, s / 30, s / 30, CREAM);
    }
  } else {
    for (const [w, h, colour] of [[0.36, 0.42, ink], [0.3, 0.35, second], [0.2, 0.24, CREAM], [0.12, 0.15, ink], [0.05, 0.06, OCHRE]] as const) diamond(c, s / 2, s / 2, s * w, s * h, colour);
    for (const [x, y] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]] as const) {
      diamond(c, s * x, s * y, s * 0.09, s * 0.09, second);
      diamond(c, s * x, s * y, s * 0.045, s * 0.045, CREAM);
    }
    for (let i = 0; i < 60; i++) diamond(c, s * (0.12 + r() * 0.76), s * (0.12 + r() * 0.76), s / 70, s / 70, r() < 0.5 ? CREAM : OCHRE);
  }
  frame(c, s, s * 0.04, s * 0.08, ink);
  frame(c, s, s * 0.045, s * 0.02, CREAM);
  frame(c, s, s * 0.1, s * 0.03, second);
  for (let i = 0; i < 16; i++) {
    for (const [x, y] of [[i / 16, 0.04], [i / 16, 0.96], [0.04, i / 16], [0.96, i / 16]] as const) diamond(c, s * x + s / 32, s * y, s / 50, s / 50, OCHRE);
  }
  speckle(c, s, r, s * 6);
};

const archPath = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  c.beginPath();
  c.moveTo(x, y + h);
  c.lineTo(x, y + w * 0.45);
  c.quadraticCurveTo(x, y + w * 0.05, x + w / 2, y);
  c.quadraticCurveTo(x + w, y + w * 0.05, x + w, y + w * 0.45);
  c.lineTo(x + w, y + h);
  c.closePath();
};

// A studded double door with painted panels.
const door = (wood: string, trim: string): Draw => (c, s, r) => {
  c.fillStyle = wood;
  c.fillRect(0, 0, s, s);
  for (let x = 0; x < s; x += s / 10) {
    c.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.2})`;
    c.fillRect(x, 0, 2, s);
  }
  speckle(c, s, r, s * 8);
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.fillRect(s / 2 - 2, 0, 4, s);
  for (const x of [0.07, 0.57]) {
    archPath(c, s * x, s * 0.16, s * 0.36, s * 0.34);
    c.strokeStyle = trim;
    c.lineWidth = s * 0.018;
    c.stroke();
    for (const [y, h] of [[0.56, 0.16], [0.77, 0.18]] as const) {
      c.strokeRect(s * x, s * y, s * 0.36, s * h);
      diamond(c, s * (x + 0.18), s * (y + h / 2), s * 0.1, s * h * 0.36, trim);
    }
  }
  c.fillStyle = '#c9a05a';
  for (const y of [0.08, 0.52, 0.745, 0.97]) for (let i = 0; i < 14; i++) c.fillRect(s * (0.03 + i * 0.071), s * y, s * 0.018, s * 0.018);
  c.strokeStyle = '#c9a05a';
  c.lineWidth = s * 0.012;
  for (const x of [0.43, 0.57]) {
    c.beginPath();
    c.arc(s * x, s * 0.52, s * 0.028, 0, Math.PI * 2);
    c.stroke();
  }
};

// Cut tilework: eight-pointed stars on a grid.
const zellige = (ground: string, star: string, heart: string): Draw => (c, s, r) => {
  c.fillStyle = CREAM;
  c.fillRect(0, 0, s, s);
  const n = 4;
  const w = s / n;
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const x = i * w;
      const y = j * w;
      for (const turn of [0, Math.PI / 4]) {
        c.save();
        c.translate(x, y);
        c.rotate(turn);
        c.fillStyle = star;
        c.fillRect(-w * 0.3, -w * 0.3, w * 0.6, w * 0.6);
        c.restore();
      }
      diamond(c, x, y, w * 0.16, w * 0.16, heart);
      diamond(c, x + w / 2, y + w / 2, w * 0.2, w * 0.2, ground);
    }
  }
  speckle(c, s, r, s * 4);
};

const sign = (text: string, board: string, ink: string): Draw => (c, s, r) => {
  c.fillStyle = board;
  c.fillRect(0, s * 0.33, s, s * 0.34);
  c.strokeStyle = ink;
  c.lineWidth = s / 60;
  c.strokeRect(s * 0.02, s * 0.355, s * 0.96, s * 0.29);
  c.fillStyle = ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${s / 6}px Georgia, serif`;
  c.fillText(text, s / 2, s * 0.505, s * 0.86);
  speckle(c, s, r, s * 3);
};

// A dark blot with a soft, ragged edge, on a clear cell.
const stain = (colour: string): Draw => (c, s, r) => {
  for (let i = 0; i < 26; i++) {
    const x = s / 2 + (r() - 0.5) * s * 0.55;
    const y = s / 2 + (r() - 0.5) * s * 0.55;
    const radius = s * (0.04 + r() * 0.16);
    const soft = c.createRadialGradient(x, y, 0, x, y, radius);
    soft.addColorStop(0, `rgba(${colour},0.34)`);
    soft.addColorStop(1, `rgba(${colour},0)`);
    c.fillStyle = soft;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
};

const drain: Draw = (c, s) => {
  c.fillStyle = '#3c342d';
  c.beginPath();
  c.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#8d8175';
  c.lineWidth = s * 0.05;
  c.stroke();
  c.fillStyle = '#0d0b09';
  for (let i = -3; i <= 3; i++) c.fillRect(s / 2 + i * s * 0.11 - s * 0.028, s / 2 - s * 0.32 + Math.abs(i) * s * 0.035, s * 0.056, s * 0.64 - Math.abs(i) * s * 0.07);
};

const lattice: Draw = (c, s) => {
  c.fillStyle = '#1b120c';
  c.fillRect(0, 0, s, s);
  c.strokeStyle = '#8a5a32';
  c.lineWidth = s * 0.035;
  for (let i = -s; i < s * 2; i += s / 6) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i + s, s);
    c.moveTo(i, 0);
    c.lineTo(i - s, s);
    c.stroke();
  }
  frame(c, s, s * 0.03, s * 0.06, '#6d4426');
};

// A skin pegged out: brown patches on a tan shape with legs.
const hide = (base: string, patch: string): Draw => (c, s, r) => {
  c.fillStyle = base;
  c.beginPath();
  const points = [[0.5, 0.03], [0.62, 0.12], [0.93, 0.08], [0.82, 0.28], [0.86, 0.55], [0.97, 0.9], [0.68, 0.82], [0.5, 0.97], [0.32, 0.82], [0.03, 0.9], [0.14, 0.55], [0.18, 0.28], [0.07, 0.08], [0.38, 0.12]];
  for (const [x, y] of points) c.lineTo(x! * s, y! * s);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = patch;
  for (let i = 0; i < 9; i++) {
    c.beginPath();
    const x = r() * s;
    const y = r() * s;
    for (let k = 0; k < 9; k++) c.lineTo(x + Math.cos(k / 1.43) * s * (0.04 + r() * 0.11), y + Math.sin(k / 1.43) * s * (0.04 + r() * 0.11));
    c.fill();
  }
  speckle(c, s, r, s * 14);
  c.restore();
};

const mat = (colour: string, line: string): Draw => (c, s, r) => {
  c.fillStyle = colour;
  c.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 7) {
    c.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.2})`;
    c.fillRect(0, y, s, 3);
  }
  frame(c, s, s * 0.08, s * 0.04, line);
  speckle(c, s, r, s * 6);
};

const shutter: Draw = (c, s, r) => {
  c.fillStyle = '#9a9288';
  c.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += s / 16) {
    c.fillStyle = 'rgba(255,255,255,0.3)';
    c.fillRect(0, y, s, 3);
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(0, y + s / 16 - 4, s, 4);
  }
  speckle(c, s, r, s * 8);
};

// Carved plaster above a doorway.
const carved: Draw = (c, s, r) => {
  c.fillStyle = '#eddcc0';
  c.fillRect(0, 0, s, s);
  c.strokeStyle = 'rgba(130,90,55,0.55)';
  c.lineWidth = s / 90;
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.arc(((i + (j % 2) * 0.5) * s) / 6, (j * s) / 6, s / 12, 0, Math.PI * 2);
    c.stroke();
    diamond(c, ((i + (j % 2) * 0.5) * s) / 6, (j * s) / 6, s / 40, s / 40, 'rgba(130,90,55,0.55)');
  }
  speckle(c, s, r, s * 5);
};

const cloth: Draw = (c, s, r) => {
  c.fillStyle = '#d9cdb5';
  c.fillRect(0, 0, s, s);
  for (let x = 0; x < s; x += s / 8) {
    c.fillStyle = x % (s / 4) === 0 ? 'rgba(143,42,32,0.75)' : 'rgba(34,52,90,0.55)';
    c.fillRect(x, 0, s / 30, s);
  }
  speckle(c, s, r, s * 8);
};

const mirror: Draw = (c, s) => {
  const sky = c.createLinearGradient(0, 0, s, s);
  sky.addColorStop(0, '#dfeaf0');
  sky.addColorStop(0.45, '#9db4c0');
  sky.addColorStop(0.55, '#c8d8de');
  sky.addColorStop(1, '#5d6e78');
  c.fillStyle = sky;
  c.fillRect(0, 0, s, s);
};

const label = (title: string, lines: readonly string[]): Draw => (c, s) => {
  c.fillStyle = '#20322d';
  c.fillRect(0, 0, s, s);
  frame(c, s, s * 0.04, s * 0.05, '#9a6b3a');
  c.fillStyle = '#f4ecd8';
  c.textAlign = 'center';
  c.font = `700 ${s / 8}px Georgia, serif`;
  c.fillText(title, s / 2, s * 0.2, s * 0.84);
  c.font = `${s / 11}px Georgia, serif`;
  lines.forEach((line, i) => c.fillText(line, s / 2, s * (0.38 + i * 0.14), s * 0.84));
};

const draws: Record<string, Draw> = {
  rug0: rug(RED, NAVY, OCHRE, 'medallion'),
  rug1: rug(CREAM, BLACK, BLACK, 'lattice'),
  rug2: rug(NAVY, RED, TEAL, 'medallion'),
  rug3: rug(RED, CREAM, NAVY, 'stripes'),
  rug4: rug(OCHRE, RED, NAVY, 'zigzag'),
  rug5: rug(TEAL, CREAM, ROSE, 'lattice'),
  rug6: rug(ROSE, NAVY, CREAM, 'grid'),
  rug7: rug(BLACK, RED, OCHRE, 'stripes'),
  door0: door('#2f6f8a', '#e8d8b0'),
  door1: door('#6b3f22', '#c98a52'),
  door2: door('#2f6b4f', '#e2cf9c'),
  door3: door('#8a3a2a', '#e5c48a'),
  zellige0: zellige('#1f6d68', '#22558c', '#c98a2c'),
  zellige1: zellige('#22345a', '#1f7a70', '#eadfc4'),
  zellige2: zellige('#c98a2c', '#8f2a20', '#22345a'),
  zellige3: zellige('#2a7fa0', '#2a211d', '#d9a441'),
  stain0: stain('40,28,18'),
  stain1: stain('70,45,25'),
  stain2: stain('25,20,16'),
  stain3: stain('110,70,30'),
  mat0: mat('#a9854f', '#6e3d24'),
  mat1: mat('#7d3b2c', '#d8b56a'),
  drain,
  lattice,
  hide0: hide('#c89a68', '#6b4026'),
  hide1: hide('#8a5c38', '#d9c3a0'),
  shutter,
  arch: carved,
  cloth,
  mirror,
  label: label('MENU', ['thé 10 dh', 'café 12 dh', 'jus 8 dh', 'msemen 6 dh']),
  menu: label("JUS D'ORANGE", ['pressé minute', '4 dh le verre', 'sans sucre', '(promis)']),
};
const BOARDS = [['#8c2f22', '#f6e7c3'], ['#1d4d43', '#eef3d8'], ['#22345a', '#f1d9a0'], ['#e8d6b0', '#5a2a1a'], ['#2a211d', '#e9b949']] as const;
SIGNS.forEach((text, i) => (draws[`sign${i}`] = sign(text, BOARDS[i % BOARDS.length]![0], BOARDS[i % BOARDS.length]![1])));

export const paintSheet: Paint = (c, size, random) => {
  const cell = size / SHEET_COLUMNS;
  TILES.forEach((name, i) => {
    c.save();
    c.translate((i % SHEET_COLUMNS) * cell, Math.floor(i / SHEET_COLUMNS) * cell);
    c.beginPath();
    c.rect(0, 0, cell, cell);
    c.clip();
    draws[name]!(c, cell, random);
    c.restore();
  });
};
