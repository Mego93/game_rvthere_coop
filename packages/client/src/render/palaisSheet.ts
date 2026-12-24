import { CASINO_CLOTH, CASINO_RED, CASINO_TABLE, CASINO_WHEEL_ORDER } from '@lodgy/shared';
import * as THREE from 'three';
import { seeded } from './soukDressing';
import type { Paint } from './soukPaint';

// The painted surfaces of the rooms: one picture a layer, so that everything built from shapes is one draw.
// Pale layers take the colour of what they are laid on; the bright parts of a layer stand out in relief.

type Context = CanvasRenderingContext2D;
const shade = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

function mottle(c: Context, s: number, random: () => number, count: number, dark: string, light: string, size: number): void {
  for (let i = 0; i < count; i++) {
    const [x, y, r] = [random() * s, random() * s, s * size * (0.3 + random())];
    for (const [ox, oy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]] as const) {
      const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      const tone = i % 2 ? dark : light;
      g.addColorStop(0, tone);
      g.addColorStop(1, tone.replace(/[\d.]+\)$/, '0)'));
      c.fillStyle = g;
      c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}

function grain(c: Context, s: number, random: () => number, count: number, alpha: number): void {
  for (let i = 0; i < count; i++) {
    c.fillStyle = shade(random() < 0.5 ? 0 : 255, alpha * random());
    c.fillRect(random() * s, random() * s, 1 + random() * 1.6, 1 + random() * 1.6);
  }
}

function star(c: Context, x: number, y: number, r: number, points = 8, inner = 0.72, turn = 0): void {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i * Math.PI) / points;
    const q = i % 2 ? r * inner : r;
    c.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q);
  }
  c.closePath();
}

// Draws the same lines dark below, light above and in their own tone between: a carving.
function carve(c: Context, s: number, width: number, tone: string, lines: () => void): void {
  for (const [d, style] of [[1, 'rgba(0,0,0,0.55)'], [-1, 'rgba(255,255,255,0.55)'], [0, tone]] as const) {
    c.save();
    c.translate((d * s) / 260, (d * s) / 260);
    c.lineWidth = width;
    c.strokeStyle = style;
    lines();
    c.restore();
  }
}

const plain: Paint = (c, s, random) => {
  c.fillStyle = shade(238);
  c.fillRect(0, 0, s, s);
  grain(c, s, random, 2500, 0.05);
};

const plaster: Paint = (c, s, random) => {
  c.fillStyle = shade(205);
  c.fillRect(0, 0, s, s);
  mottle(c, s, random, 60, 'rgba(90,80,80,0.16)', 'rgba(255,250,240,0.2)', 0.16);
  mottle(c, s, random, 90, 'rgba(60,50,50,0.1)', 'rgba(255,250,240,0.14)', 0.05);
  c.lineCap = 'round';
  for (let i = 0; i < 130; i++) {
    c.strokeStyle = shade(random() < 0.5 ? 90 : 255, 0.07);
    c.lineWidth = s * 0.004 * (1 + random() * 4);
    const [x, y, a] = [random() * s, random() * s, random() * 6.3];
    c.beginPath();
    c.arc(x, y, s * (0.03 + random() * 0.08), a, a + 0.6 + random());
    c.stroke();
  }
  grain(c, s, random, 5000, 0.08);
};

// Eight-pointed stars and crosses in glazed colours, each tile a little different.
const zellige: Paint = (c, s, random) => {
  c.fillStyle = '#d8d0ba';
  c.fillRect(0, 0, s, s);
  const n = 6;
  const step = s / n;
  const tone = (hex: string) => `#${new THREE.Color(hex).offsetHSL((random() - 0.5) * 0.02, (random() - 0.5) * 0.12, (random() - 0.5) * 0.09).getHexString()}`;
  const gap = step * 0.035;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    c.fillStyle = tone((i % n + (j % n)) % 2 ? '#0f6f73' : '#123f8c');
    star(c, i * step, j * step, step * 0.5 - gap, 8, 0.765);
    c.fill();
    c.fillStyle = tone('#f1ead6');
    star(c, i * step, j * step, step * 0.24, 8, 0.72);
    c.fill();
    c.fillStyle = tone('#b3402b');
    star(c, i * step, j * step, step * 0.09, 8, 0.8);
    c.fill();
    const [x, y] = [(i + 0.5) * step, (j + 0.5) * step];
    c.fillStyle = tone((i + j) % 3 ? '#d79b2f' : '#1d7f56');
    star(c, x, y, step * 0.42, 4, 0.36, 0);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.3)';
    c.lineWidth = s / 500;
    c.stroke();
  }
};

const slate: Paint = (c, s, random) => {
  c.fillStyle = '#10161a';
  c.fillRect(0, 0, s, s);
  const n = 4;
  const step = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 105 + random() * 60;
    c.fillStyle = `rgb(${v * 0.82},${v * 0.95},${v})`;
    c.beginPath();
    c.roundRect(i * step + s * 0.006, j * step + s * 0.006, step - s * 0.012, step - s * 0.012, s * 0.01);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = s / 300;
    star(c, (i + 0.5) * step, (j + 0.5) * step, step * 0.34, 8, 0.765);
    c.stroke();
  }
  mottle(c, s, random, 60, 'rgba(0,10,20,0.24)', 'rgba(190,220,230,0.12)', 0.08);
};

const wood: Paint = (c, s, random) => {
  const boards = 5;
  for (let b = 0; b < boards; b++) {
    const v = 150 + random() * 50;
    c.fillStyle = `rgb(${v},${v * 0.93},${v * 0.88})`;
    c.fillRect(0, (b * s) / boards, s, s / boards);
    for (let i = 0; i < 34; i++) {
      c.strokeStyle = `rgba(${random() < 0.7 ? '50,25,10' : '255,235,210'},${0.08 + random() * 0.16})`;
      c.lineWidth = 0.6 + random() * (s / 260);
      const y = ((b + random()) * s) / boards;
      const lift = (random() - 0.5) * s * 0.02;
      c.save();
      c.beginPath();
      c.rect(0, (b * s) / boards, s, s / boards);
      c.clip();
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(s * 0.3, y + lift, s * 0.7, y - lift, s, y);
      c.stroke();
      c.restore();
    }
    c.fillStyle = 'rgba(15,6,0,0.75)';
    c.fillRect(0, (b * s) / boards, s, s / 220);
  }
};

// Cedar carved with a net of stars, for ceilings and doors.
const cedar: Paint = (c, s, random) => {
  c.fillStyle = '#8f6a48';
  c.fillRect(0, 0, s, s);
  mottle(c, s, random, 30, 'rgba(40,18,6,0.25)', 'rgba(255,214,160,0.18)', 0.12);
  const r = s / 4;
  for (const [x, y] of [[r, r], [3 * r, r], [r, 3 * r], [3 * r, 3 * r]] as const) {
    c.fillStyle = 'rgba(25,8,2,0.75)';
    star(c, x, y, r * 0.98, 8, 0.765);
    c.fill();
    c.fillStyle = '#a5794f';
    star(c, x, y, r * 0.62, 8, 0.765);
    c.fill();
    c.fillStyle = '#b3402b';
    star(c, x, y, r * 0.4, 8, 0.6);
    c.fill();
    c.fillStyle = '#e8bf6a';
    star(c, x, y, r * 0.2, 8, 0.72);
    c.fill();
    carve(c, s, s / 60, '#c69a66', () => {
      star(c, x, y, r * 0.98, 8, 0.765);
      c.stroke();
      star(c, x, y, r * 0.62, 8, 0.765);
      c.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        c.beginPath();
        c.moveTo(x + Math.sin(a) * r * 0.62, y - Math.cos(a) * r * 0.62);
        c.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r);
        c.stroke();
      }
    });
  }
  carve(c, s, s / 34, '#7b5433', () => c.strokeRect(0, 0, s, s));
};

const velvet: Paint = (c, s, random) => {
  c.fillStyle = shade(215);
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = shade(random() < 0.5 ? 40 : 255, 0.06);
    c.fillRect(random() * s, random() * s, 1 + random() * 2, s * (0.02 + random() * 0.08));
  }
};

function rug(ground: string, field: string, accent: string): Paint {
  return (c, s, random) => {
    c.fillStyle = ground;
    c.fillRect(0, 0, s, s);
    for (const [inset, colour, width] of [[0.02, accent, 0.012], [0.05, field, 0.05], [0.095, accent, 0.01], [0.115, '#17324f', 0.018]] as const) {
      c.strokeStyle = colour;
      c.lineWidth = s * width;
      c.strokeRect(s * inset, s * inset, s * (1 - inset * 2), s * (1 - inset * 2));
    }
    for (let i = 0; i < 22; i++) {
      const t = 0.06 + (i * 0.88) / 21;
      for (const [x, y] of [[t, 0.052], [t, 0.948], [0.052, t], [0.948, t]] as const) {
        c.fillStyle = i % 2 ? accent : '#e9dcc0';
        star(c, x * s, y * s, s * 0.016, 4, 0.5);
        c.fill();
      }
    }
    c.save();
    c.beginPath();
    c.rect(s * 0.14, s * 0.14, s * 0.72, s * 0.72);
    c.clip();
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      c.fillStyle = (i + j) % 2 ? field : '#17324f';
      star(c, s * (0.14 + i * 0.09), s * (0.14 + j * 0.09), s * 0.034, 8, 0.7);
      c.fill();
      c.fillStyle = accent;
      star(c, s * (0.14 + i * 0.09), s * (0.14 + j * 0.09), s * 0.013, 8, 0.6);
      c.fill();
    }
    c.restore();
    for (const [r, colour] of [[0.27, '#17324f'], [0.25, accent], [0.235, field], [0.17, '#e9dcc0'], [0.155, ground], [0.09, accent], [0.07, '#17324f'], [0.03, '#e9dcc0']] as const) {
      c.fillStyle = colour;
      star(c, s / 2, s / 2, s * r, 16, 0.86);
      c.fill();
    }
    for (let y = 0; y < s; y += 2) {
      c.fillStyle = `rgba(0,0,0,${0.05 + random() * 0.09})`;
      c.fillRect(0, y, s, 1);
    }
    grain(c, s, random, 5000, 0.12);
  };
}

// Mint leaves and fans, for the casino's floor.
const casinoCarpet: Paint = (c, s, random) => {
  c.fillStyle = '#5c0f1e';
  c.fillRect(0, 0, s, s);
  const n = 4;
  const step = s / n;
  for (let j = -1; j <= n * 2; j++) for (let i = -1; i <= n; i++) {
    const [x, y] = [(i + (j % 2 ? 0.5 : 0)) * step, (j * step) / 2];
    for (const [r, colour] of [[0.5, '#c8963c'], [0.475, '#0d4a3f'], [0.36, '#c8963c'], [0.34, '#5c0f1e'], [0.2, '#c8963c'], [0.18, '#0d4a3f']] as const) {
      c.fillStyle = colour;
      c.beginPath();
      c.arc(x, y + step / 2, step * r, Math.PI, 0);
      c.fill();
    }
    c.strokeStyle = 'rgba(232,190,100,0.8)';
    c.lineWidth = s / 380;
    for (let k = 1; k < 6; k++) {
      const a = Math.PI + (k * Math.PI) / 6;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * step * 0.36, y + step / 2 + Math.sin(a) * step * 0.36);
      c.lineTo(x + Math.cos(a) * step * 0.475, y + step / 2 + Math.sin(a) * step * 0.475);
      c.stroke();
    }
  }
  grain(c, s, random, 9000, 0.16);
};

const marble: Paint = (c, s, random) => {
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    c.save();
    c.beginPath();
    c.rect((i * s) / 2, (j * s) / 2, s / 2, s / 2);
    c.clip();
    c.fillStyle = (i + j) % 2 ? '#e2d3b8' : '#6f4a34';
    c.fillRect((i * s) / 2, (j * s) / 2, s / 2, s / 2);
    for (let k = 0; k < 16; k++) {
      c.strokeStyle = `rgba(${(i + j) % 2 ? '120,90,60' : '235,200,160'},${0.08 + random() * 0.2})`;
      c.lineWidth = 0.5 + random() * (s / 180);
      let [x, y] = [((i + random()) * s) / 2, ((j + random()) * s) / 2];
      c.beginPath();
      c.moveTo(x, y);
      for (let q = 0; q < 6; q++) c.lineTo((x += (random() - 0.4) * s * 0.12), (y += (random() - 0.5) * s * 0.12));
      c.stroke();
    }
    c.restore();
  }
  c.fillStyle = '#c8963c';
  for (const x of [0, 1, 2]) for (const y of [0, 1, 2]) {
    star(c, (x * s) / 2, (y * s) / 2, s * 0.05, 8, 0.7);
    c.fill();
  }
  c.strokeStyle = 'rgba(40,20,10,0.7)';
  c.lineWidth = s / 300;
  c.strokeRect(0, 0, s / 2, s / 2);
  c.strokeRect(s / 2, s / 2, s / 2, s / 2);
};

// Plaster carved into leaves between a net of arches.
const stucco: Paint = (c, s, random) => {
  c.fillStyle = shade(120);
  c.fillRect(0, 0, s, s);
  const n = 4;
  const w = s / n;
  carve(c, s, s / 70, shade(225), () => {
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
      const [x, y] = [(i + (j % 2 ? 0.5 : 0) + 0.5) * w, j * w];
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + w * 0.1, y + w * 0.4, x + w * 0.5, y + w * 0.4, x + w * 0.5, y + w);
      c.moveTo(x, y);
      c.bezierCurveTo(x - w * 0.1, y + w * 0.4, x - w * 0.5, y + w * 0.4, x - w * 0.5, y + w);
      c.stroke();
    }
  });
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    const [x, y] = [(i + (j % 2 ? 0.5 : 0) + 0.5) * w, (j + 1.02) * w];
    carve(c, s, s / 150, shade(235), () => {
      for (let k = -2; k <= 2; k++) {
        c.beginPath();
        c.ellipse(x + k * w * 0.085, y - w * (0.16 - Math.abs(k) * 0.03), w * 0.045, w * 0.15, k * 0.5, 0, 6.3);
        c.stroke();
      }
    });
  }
  grain(c, s, random, 3000, 0.08);
};

const leather: Paint = (c, s, random) => {
  c.fillStyle = shade(200);
  c.fillRect(0, 0, s, s);
  const n = 4;
  const w = s / n;
  for (let j = -1; j <= n * 2; j++) for (let i = -1; i <= n; i++) {
    const [x, y] = [(i + (j % 2 ? 0.5 : 0)) * w, (j * w) / 2];
    const g = c.createRadialGradient(x + w / 2, y, w * 0.05, x + w / 2, y, w * 0.5);
    g.addColorStop(0, shade(255, 0.5));
    g.addColorStop(1, shade(20, 0.35));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w / 2, y - w / 2);
    c.lineTo(x + w, y);
    c.lineTo(x + w / 2, y + w / 2);
    c.fill();
  }
  for (let j = 0; j <= n * 2; j++) for (let i = 0; i <= n; i++) {
    c.fillStyle = shade(70);
    c.beginPath();
    c.arc((i + (j % 2 ? 0.5 : 0)) * w, (j * w) / 2, w * 0.05, 0, 6.3);
    c.fill();
  }
  grain(c, s, random, 2000, 0.08);
};

// Four pictures of our own: dunes at dusk, a kasbah and palms, a blue door, tea at night.
const art: Paint = (c, s, random) => {
  const h = s / 2;
  const frame = (x: number, y: number, top: string, bottom: string, draw: () => void) => {
    c.save();
    c.translate(x * h, y * h);
    c.beginPath();
    c.rect(0, 0, h, h);
    c.clip();
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    c.fillStyle = g;
    c.fillRect(0, 0, h, h);
    draw();
    for (let i = 0; i < 500; i++) {
      c.fillStyle = `rgba(${random() < 0.5 ? '255,240,210' : '30,10,0'},0.07)`;
      c.fillRect(random() * h, random() * h, h * 0.05 * random() + 2, 2 + random() * 2);
    }
    c.restore();
  };
  const disc = (x: number, y: number, r: number, colour: string) => {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x * h, y * h, r * h, 0, 6.3);
    c.fill();
  };
  const shape = (colour: string, ...points: (readonly [number, number])[]) => {
    c.fillStyle = colour;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x * h, y * h);
    c.fill();
  };
  const palm = (x: number, y: number, size: number, colour: string) => {
    c.strokeStyle = colour;
    c.lineWidth = size * h * 0.06;
    c.beginPath();
    c.moveTo(x * h, y * h);
    c.quadraticCurveTo((x + size * 0.08) * h, (y - size * 0.5) * h, x * h, (y - size) * h);
    c.stroke();
    c.lineWidth = size * h * 0.045;
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI;
      c.beginPath();
      c.moveTo(x * h, (y - size) * h);
      c.quadraticCurveTo((x - Math.cos(a) * size * 0.3) * h, (y - size - Math.sin(a) * size * 0.3 - size * 0.1) * h, (x - Math.cos(a) * size * 0.52) * h, (y - size - Math.sin(a) * size * 0.2 + size * 0.16) * h);
      c.stroke();
    }
  };
  frame(0, 0, '#3a2260', '#f08a3c', () => {
    disc(0.66, 0.46, 0.11, '#ffd27a');
    for (const [y, colour, phase] of [[0.55, '#c9602f', 0], [0.66, '#a3431f', 2], [0.78, '#6d2612', 4]] as const) shape(colour, [0, 1], ...Array.from({ length: 21 }, (_, i) => [i / 20, y + Math.sin(i * 0.4 + phase) * 0.05] as const), [1, 1]);
    for (let i = 0; i < 4; i++) {
      const x = 0.2 + i * 0.13;
      shape('#2a0f0a', [x, 0.66], [x + 0.01, 0.58], [x + 0.03, 0.54], [x + 0.045, 0.57], [x + 0.07, 0.58], [x + 0.09, 0.53], [x + 0.11, 0.53], [x + 0.1, 0.55], [x + 0.08, 0.6], [x + 0.07, 0.66], [x + 0.06, 0.61], [x + 0.02, 0.61]);
    }
  });
  frame(1, 0, '#7fc4cf', '#f3d9a4', () => {
    shape('#8f9fc2', [0, 0.55], [0.2, 0.36], [0.4, 0.5], [0.65, 0.3], [1, 0.52], [1, 0.7], [0, 0.7]);
    for (const [x, w, y] of [[0.16, 0.24, 0.46], [0.34, 0.34, 0.56], [0.62, 0.2, 0.42]] as const) {
      shape('#c9713f', [x, 0.86], [x, y], ...Array.from({ length: 9 }, (_, i) => [x + (w * i) / 8, y - (i % 2 ? 0.03 : 0)] as const), [x + w, 0.86]);
      for (let i = 0; i < 3; i++) shape('#5a2413', [x + w * (0.2 + i * 0.25), 0.66], [x + w * (0.2 + i * 0.25), 0.6], [x + w * (0.3 + i * 0.25), 0.6], [x + w * (0.3 + i * 0.25), 0.66]);
    }
    shape('#7a8f3a', [0, 0.84], [1, 0.8], [1, 1], [0, 1]);
    palm(0.1, 0.9, 0.42, '#2f5a2a');
    palm(0.86, 0.94, 0.55, '#24491f');
  });
  frame(0, 1, '#e8a25a', '#c8743a', () => {
    shape('#f3e3c2', [0.24, 1], [0.24, 0.42], [0.36, 0.2], [0.5, 0.12], [0.64, 0.2], [0.76, 0.42], [0.76, 1]);
    shape('#1b4fa0', [0.3, 1], [0.3, 0.44], [0.4, 0.26], [0.5, 0.2], [0.6, 0.26], [0.7, 0.44], [0.7, 1]);
    shape('#123876', [0.495, 0.2], [0.505, 0.2], [0.505, 1], [0.495, 1]);
    for (const x of [0.4, 0.6]) for (const y of [0.45, 0.6, 0.75, 0.9]) disc(x, y, 0.018, '#e8c25a');
    for (const x of [0.12, 0.88]) {
      shape('#7a3216', [x - 0.07, 0.98], [x - 0.09, 0.8], [x + 0.09, 0.8], [x + 0.07, 0.98]);
      for (let i = 0; i < 12; i++) disc(x + Math.sin(i * 2.4) * 0.08, 0.72 + Math.cos(i * 1.9) * 0.08, 0.03, i % 3 ? '#2f6b34' : '#d8325a');
    }
  });
  frame(1, 1, '#0b1640', '#31215e', () => {
    for (let i = 0; i < 60; i++) disc(random(), random() * 0.6, 0.003 + random() * 0.004, '#fff3c8');
    disc(0.78, 0.2, 0.09, '#ffeec0');
    disc(0.82, 0.18, 0.08, '#101a48');
    shape('#7a2f1c', [0, 0.8], [1, 0.8], [1, 1], [0, 1]);
    teapot(c, h * 0.42, h * 0.56, h * 0.26, '#e9c46a', '#8a5c1c');
    for (const x of [0.72, 0.86]) {
      shape('#4ca06a', [x - 0.035, 0.68], [x + 0.035, 0.68], [x + 0.026, 0.82], [x - 0.026, 0.82]);
      shape('#e9c46a', [x - 0.037, 0.66], [x + 0.037, 0.66], [x + 0.036, 0.69], [x - 0.036, 0.69]);
    }
  });
};

export function teapot(c: Context, x: number, y: number, r: number, fill: string, line: string): void {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = fill;
  c.strokeStyle = line;
  c.lineWidth = 0.05;
  c.lineJoin = 'round';
  const path = (draw: () => void, open = false) => {
    c.beginPath();
    draw();
    if (!open) c.fill();
    c.stroke();
  };
  path(() => {
    c.moveTo(0.5, 0.35);
    c.bezierCurveTo(0.95, 0.3, 0.8, -0.35, 1.25, -0.5);
    c.lineTo(1.12, -0.56);
    c.bezierCurveTo(0.68, -0.4, 0.75, 0, 0.45, 0.05);
  });
  c.save();
  c.lineWidth = 0.12;
  c.strokeStyle = fill === 'rgba(0,0,0,0)' ? line : fill;
  path(() => {
    c.moveTo(-0.42, -0.3);
    c.bezierCurveTo(-1.1, -0.6, -1.15, 0.5, -0.5, 0.42);
  }, true);
  c.restore();
  path(() => {
    c.moveTo(-0.36, -0.42);
    c.bezierCurveTo(-0.8, 0.1, -0.7, 0.62, -0.38, 0.72);
    c.lineTo(0.38, 0.72);
    c.bezierCurveTo(0.7, 0.62, 0.8, 0.1, 0.36, -0.42);
    c.closePath();
  });
  path(() => {
    c.moveTo(-0.4, -0.42);
    c.bezierCurveTo(-0.3, -0.85, -0.08, -0.8, -0.05, -1);
    c.lineTo(0.05, -1);
    c.bezierCurveTo(0.08, -0.8, 0.3, -0.85, 0.4, -0.42);
    c.closePath();
  });
  c.restore();
}

function lettering(c: Context, text: string, x: number, y: number, size: number, width: number, colour: string, glow = 0): void {
  c.save();
  c.font = `italic 700 ${size}px Georgia, 'Times New Roman', serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = colour;
  c.shadowColor = colour;
  for (const blur of glow ? [glow, glow / 2, 0] : [0]) {
    c.shadowBlur = blur;
    c.fillText(text, x, y, width);
  }
  c.restore();
}

// Where each sign stands on its layer, from the bottom left, 0..1.
export const SIGNS = {
  palais: { u0: 0, u1: 1, v0: 0.75, v1: 1 },
  casino: { u0: 0, u1: 1, v0: 0.5, v1: 0.75 },
  teapot: { u0: 0, u1: 0.5, v0: 0, v1: 0.5 },
  cashier: { u0: 0.5, u1: 1, v0: 0.375, v1: 0.5 },
  jackpot: { u0: 0.5, u1: 1, v0: 0.25, v1: 0.375 },
  screen: { u0: 0.5, u1: 1, v0: 0, v1: 0.25 },
} as const;

const signs: Paint = (c, s) => {
  c.fillStyle = '#000000';
  c.fillRect(0, 0, s, s);
  lettering(c, 'Palais Jade Mahalle', s / 2, s * 0.13, s * 0.115, s * 0.92, '#ffd98a', s * 0.03);
  lettering(c, 'Casino Thé à la Menthe', s / 2, s * 0.38, s * 0.1, s * 0.92, '#7dffb4', s * 0.03);
  c.shadowColor = '#46ff9a';
  c.shadowBlur = s * 0.03;
  teapot(c, s * 0.235, s * 0.79, s * 0.17, 'rgba(0,0,0,0)', '#9dffc8');
  c.shadowColor = '#ff5a7a';
  c.strokeStyle = '#ffb0c0';
  c.lineWidth = s * 0.008;
  for (const x of [0.17, 0.23, 0.29]) {
    c.beginPath();
    c.moveTo(s * x, s * 0.6);
    c.bezierCurveTo(s * (x - 0.03), s * 0.57, s * (x + 0.03), s * 0.55, s * x, s * 0.515);
    c.stroke();
  }
  c.shadowBlur = 0;
  lettering(c, 'Caisse', s * 0.75, s * 0.565, s * 0.075, s * 0.4, '#ffdf9a', s * 0.015);
  lettering(c, 'Jackpot 777', s * 0.75, s * 0.69, s * 0.075, s * 0.44, '#ff6a6a', s * 0.02);
  const g = c.createLinearGradient(s * 0.5, 0, s, 0);
  g.addColorStop(0, '#103d6a');
  g.addColorStop(1, '#5a1f7a');
  c.fillStyle = g;
  c.fillRect(s * 0.5, s * 0.75, s * 0.5, s * 0.25);
  // The last numbers of the wheel.
  [17, 0, 32, 8, 21, 14, 3, 26].forEach((n, i) => {
    c.fillStyle = n === 0 ? '#1f9a5a' : CASINO_RED.includes(n) ? '#c8283a' : '#15151c';
    const [x, y] = [s * (0.52 + (i % 4) * 0.12), s * (0.775 + Math.floor(i / 4) * 0.11)];
    c.fillRect(x, y, s * 0.1, s * 0.09);
    lettering(c, String(n), x + s * 0.05, y + s * 0.047, s * 0.06, s * 0.09, '#ffffff');
  });
};

// The table's cloth from above: the layer is the whole table top, u along x, v towards the north.
const cloth: Paint = (c, s, random) => {
  c.fillStyle = '#0b5a3c';
  c.fillRect(0, 0, s, s);
  mottle(c, s, random, 40, 'rgba(0,20,10,0.15)', 'rgba(120,220,160,0.08)', 0.1);
  grain(c, s, random, 16000, 0.1);
  const t = CASINO_TABLE;
  const [px, pz] = [s / t.w, s / t.d];
  const at = (x: number, z: number) => [(x - t.x + t.w / 2) * px, (z - t.z + t.d / 2) * pz] as const;
  c.lineWidth = s / 200;
  for (const { cell, x, z, w, d } of CASINO_CLOTH) {
    const [left, top] = at(x - w / 2, z - d / 2);
    const colour = typeof cell === 'number' ? (cell === 0 ? '#11804f' : CASINO_RED.includes(cell) ? '#b3202e' : '#16161c') : cell === 'red' ? '#b3202e' : cell === 'black' ? '#16161c' : null;
    if (colour) {
      c.fillStyle = colour;
      c.fillRect(left, top, w * px, d * pz);
    }
    c.strokeStyle = '#ead9a0';
    c.strokeRect(left, top, w * px, d * pz);
    const label = typeof cell === 'number' ? String(cell) : { 'dozen-1': '1 – 12', 'dozen-2': '13 – 24', 'dozen-3': '25 – 36', even: 'Pair', odd: 'Impair', red: '', black: '' }[cell];
    const [mx, my] = at(x, z);
    c.save();
    c.translate(mx, my);
    // The top is wider than it is deep and the layer is square.
    c.scale(px / pz, 1);
    lettering(c, label, 0, 0, pz * Math.min(0.12, d * 0.62), (w * pz) * 0.9, '#f4e8c8');
    c.restore();
  }
  c.save();
  const [gx, gy] = at(t.x + 0.65, t.z - 0.53);
  c.translate(gx, gy);
  c.scale(px / pz, 1);
  lettering(c, 'Thé à la Menthe', 0, 0, pz * 0.095, 3000, 'rgba(234,217,160,0.8)');
  c.restore();
};

// The wheel from above, its first pocket at the north.
const wheel: Paint = (c, s) => {
  c.fillStyle = '#3a1a0c';
  c.fillRect(0, 0, s, s);
  c.translate(s / 2, s / 2);
  const n = CASINO_WHEEL_ORDER.length;
  const slice = (Math.PI * 2) / n;
  CASINO_WHEEL_ORDER.forEach((number, i) => {
    c.save();
    c.rotate(i * slice);
    const colour = number === 0 ? '#11804f' : CASINO_RED.includes(number) ? '#b3202e' : '#121218';
    for (const [r, tone] of [[0.5, colour], [0.385, colour]] as const) {
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, s * r, -Math.PI / 2 - slice / 2, -Math.PI / 2 + slice / 2);
      c.fill();
    }
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, s * 0.385, -Math.PI / 2 - slice / 2, -Math.PI / 2 + slice / 2);
    c.fill();
    c.strokeStyle = '#e2b95c';
    c.lineWidth = s / 200;
    c.beginPath();
    c.moveTo(-Math.sin(slice / 2) * s * 0.28, -s * 0.28);
    c.lineTo(-Math.sin(slice / 2) * s * 0.5, -s * 0.5);
    c.stroke();
    lettering(c, String(number), 0, -s * 0.442, s * 0.052, s * 0.075, '#ffffff');
    c.restore();
  });
  for (const [r, tone] of [[0.385, ''], [0.28, '#7a3f1c'], [0.26, '#5a2a12'], [0.12, '#7a3f1c']] as const) {
    c.beginPath();
    c.arc(0, 0, s * r, 0, 6.3);
    if (tone) {
      c.fillStyle = tone;
      c.fill();
    }
    c.strokeStyle = '#e2b95c';
    c.lineWidth = s / 130;
    c.stroke();
  }
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    c.fillStyle = 'rgba(226,185,92,0.7)';
    c.fillRect(-s * 0.004, -s * 0.26, s * 0.008, s * 0.14);
  }
};

const PAINTS = { plain, plaster, zellige, slate, wood, cedar, velvet, rug: rug('#7a1420', '#a5231f', '#d9a441'), rugBlue: rug('#1c2f55', '#8a2a2a', '#d9a441'), carpet: casinoCarpet, marble, stucco, leather, art, signs, cloth, wheel } satisfies Record<string, Paint>;
export type Layer = keyof typeof PAINTS;
export const PALAIS_LAYERS: readonly Layer[] = ['plain', 'plaster', 'zellige', 'slate', 'wood', 'cedar', 'velvet', 'rug', 'rugBlue', 'marble', 'stucco', 'leather', 'art', 'signs'];
export const CASINO_LAYERS: readonly Layer[] = ['plain', 'plaster', 'zellige', 'wood', 'cedar', 'velvet', 'carpet', 'marble', 'stucco', 'leather', 'art', 'signs', 'cloth', 'wheel'];

export const SHEET_SIZE = { full: 768, lite: 384 } as const;

// All layers in one texture; white where there is no page (tests).
export function paintSheet(layers: readonly Layer[], lite: boolean): THREE.DataArrayTexture {
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  const size = canvas ? SHEET_SIZE[lite ? 'lite' : 'full'] : 1;
  const data = new Uint8Array(size * size * 4 * layers.length).fill(255);
  const context = canvas?.getContext('2d', { willReadFrequently: true });
  if (canvas && context) {
    canvas.width = canvas.height = size;
    layers.forEach((layer, index) => {
      context.reset();
      PAINTS[layer](context, size, seeded(index + 7));
      const rows = context.getImageData(0, 0, size, size).data;
      for (let y = 0; y < size; y++) data.set(rows.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), (index * size + y) * size * 4);
    });
  }
  const texture = new THREE.DataArrayTexture(data, size, size, layers.length);
  texture.format = THREE.RGBAFormat;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = lite ? 2 : 8;
  texture.needsUpdate = true;
  return texture;
}
