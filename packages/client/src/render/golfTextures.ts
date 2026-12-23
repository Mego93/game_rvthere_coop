import { noise } from './golfKit';
import { canvasTexture } from './signTexture';
import * as THREE from 'three';

type Painter = (context: CanvasRenderingContext2D, width: number, height: number) => void;

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

const speckle = (context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, count: number, light: string, dark: string, size = 2) => {
  for (let i = 0; i < count; i++) {
    context.fillStyle = i % 2 === 0 ? light : dark;
    context.fillRect(x + noise(i) * (w - size), y + noise(i + 0.37) * (h - size), size, size + (i % 3));
  }
};

// A tiling surface; `uv` of 1 is one repeat.
function tile(width: number, height: number, draw: Painter): THREE.CanvasTexture | null {
  const texture = canvasTexture(width, height, draw);
  if (!texture) return null;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// Two mown stripes across, faint squares along them and grain all over.
export const turfTexture = (light: boolean) =>
  tile(light ? 128 : 256, light ? 128 : 256, (c, w, h) => {
    for (let stripe = 0; stripe < 2; stripe++) {
      c.fillStyle = stripe === 0 ? '#55a146' : '#478c3b';
      c.fillRect(0, (stripe * h) / 2, w, h / 2);
      c.fillStyle = 'rgba(255, 255, 220, 0.05)';
      for (let x = stripe; x < 8; x += 2) c.fillRect((x * w) / 8, (stripe * h) / 2, w / 8, h / 2);
    }
    speckle(c, 0, 0, w, h, (w * h) / 18, 'rgba(190, 230, 120, 0.25)', 'rgba(20, 60, 20, 0.25)');
  });

export const roughTexture = () =>
  tile(128, 128, (c, w, h) => {
    c.fillStyle = '#6d7f45';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = i % 2 === 0 ? 'rgba(150, 130, 80, 0.3)' : 'rgba(50, 90, 40, 0.3)';
      c.beginPath();
      c.ellipse(noise(i) * w, noise(i + 9) * h, 6 + noise(i + 3) * 14, 4 + noise(i + 5) * 9, noise(i) * 3, 0, Math.PI * 2);
      c.fill();
    }
    speckle(c, 0, 0, w, h, 900, 'rgba(200, 200, 130, 0.35)', 'rgba(40, 60, 25, 0.35)');
  });

export const plankTexture = () =>
  tile(256, 256, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = css([0xab7a48, 0x9c6c3e, 0xb68553, 0x936438][Math.floor(noise(i + 2) * 4)]!);
      c.fillRect((i * w) / 8, 0, w / 8, h);
      c.fillStyle = 'rgba(40, 22, 8, 0.6)';
      c.fillRect((i * w) / 8, 0, 2, h);
      c.fillRect((i * w) / 8, noise(i) * h, w / 8, 2);
    }
    speckle(c, 0, 0, w, h, 700, 'rgba(255, 225, 180, 0.2)', 'rgba(60, 35, 15, 0.25)');
  });

// The forecourt: brown gravel, pebbles of several sizes.
export const gravelTexture = () =>
  tile(256, 256, (c, w, h) => {
    c.fillStyle = '#8a6c50';
    c.fillRect(0, 0, w, h);
    const tones = ['#a98a6a', '#6b5038', '#c0a585', '#7d6049', '#5a4433', '#9b7c5c'];
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = tones[i % tones.length]!;
      c.beginPath();
      c.ellipse(noise(i) * w, noise(i + 0.31) * h, 1 + noise(i + 7) * 3, 1 + noise(i + 11) * 2, noise(i + 3) * 3, 0, Math.PI * 2);
      c.fill();
    }
  });

// Rough render: pale grain to be tinted by the wall's own colour.
export const roughcastTexture = () =>
  tile(256, 256, (c, w, h) => {
    c.fillStyle = '#d2d2d2';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      c.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(60, 40, 30, 0.3)';
      c.beginPath();
      c.arc(noise(i) * w, noise(i + 0.53) * h, 0.8 + noise(i + 2) * 1.8, 0, Math.PI * 2);
      c.fill();
    }
  });

// One cell of netting.
export const netTexture = () =>
  tile(64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(28, 38, 34, 1)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(w, h);
    c.moveTo(w, 0);
    c.lineTo(0, h);
    c.stroke();
  });

export const poolTexture = () =>
  canvasTexture(64, 64, (c, w, h) => {
    const glow = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
  });

// Every sign of the range on one sheet, so they are one draw: [x, y, w, h] in pixels of a 1024 x 512 canvas.
export const ATLAS = { width: 1024, height: 512 } as const;
export const RING_POINTS = [10, 15, 20, 25, 30, 40, 50, 150] as const;
export const SIGN_CELLS: Record<string, readonly [number, number, number, number]> = {
  logo: [0, 0, 1024, 224],
  ...Object.fromEntries([50, 100, 150, 200].map((m, i) => [`m${m}`, [i * 256, 224, 256, 160]])),
  ...Object.fromEntries(RING_POINTS.map((p, i) => [`p${p}`, [i * 128, 384, 128, 64]])),
  ...Object.fromEntries([1, 2, 4, 5].map((b, i) => [`bay${b}`, [i * 128, 448, 128, 64]])),
  ours: [512, 448, 256, 64],
  bar: [768, 448, 256, 64],
};

const round = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string, line = 6) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (!stroke) return;
  c.strokeStyle = stroke;
  c.lineWidth = line;
  c.stroke();
};

const words = (c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = 'center', max?: number) => {
  c.fillStyle = colour;
  c.font = `900 ${size}px system-ui, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(text, x, y, max);
};

export const signAtlas = (ringColours: readonly number[]) =>
  canvasTexture(ATLAS.width, ATLAS.height, (c) => {
    // The range's own mark: a sun setting behind a rounded hill, and a ball flying over it on a dotted arc.
    round(c, 4, 4, 1016, 216, 30, '#0d3526', '#f2b134', 8);
    c.save();
    c.beginPath();
    c.arc(130, 112, 86, 0, Math.PI * 2);
    c.fillStyle = '#eadfc6';
    c.fill();
    c.clip();
    c.fillStyle = '#f2b134';
    c.beginPath();
    c.arc(150, 130, 46, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2f8a57';
    c.beginPath();
    c.ellipse(90, 205, 130, 75, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.arc(70 + i * 19, 130 - Math.sin((i / 6) * Math.PI * 0.75) * 80, 3 + i * 0.9, 0, Math.PI * 2);
      c.fillStyle = '#c9744a';
      c.fill();
    }
    words(c, 'Prime', 250, 96, 138, '#eadfc6', 'left');
    words(c, 'Golf', 660, 96, 138, '#f2b134', 'left');
    words(c, 'D R I V I N G   R A N G E', 612, 184, 34, '#eadfc6', 'center', 720);
    for (const m of [50, 100, 150, 200]) {
      const [x, y, w, h] = SIGN_CELLS[`m${m}`]!;
      round(c, x + 6, y + 6, w - 12, h - 12, 18, '#f3f1ea', '#0d3526', 10);
      words(c, String(m), x + w / 2, y + h * 0.46, 92, '#0d3526');
      words(c, 'METRES', x + w / 2, y + h * 0.8, 24, '#9c5236');
    }
    RING_POINTS.forEach((points, i) => {
      const [x, y, w, h] = SIGN_CELLS[`p${points}`]!;
      round(c, x + 4, y + 4, w - 8, h - 8, 20, '#14100c', css(ringColours[i]!), 6);
      words(c, String(points), x + w / 2, y + h / 2 + 2, 36, '#ffffff');
    });
    for (const bay of [1, 2, 4, 5]) {
      const [x, y, w, h] = SIGN_CELLS[`bay${bay}`]!;
      round(c, x + 4, y + 4, w - 8, h - 8, 10, '#eadfc6', '#0d3526', 5);
      words(c, `BAY ${bay}`, x + w / 2, y + h / 2 + 2, 30, '#0d3526');
    }
    const [x, y, w, h] = SIGN_CELLS.ours!;
    round(c, x + 4, y + 4, w - 8, h - 8, 10, '#f2b134', '#0d3526', 5);
    words(c, 'BAY 3 · YOURS', x + w / 2, y + h / 2 + 2, 30, '#0d3526');
    const [bx, by, bw, bh] = SIGN_CELLS.bar!;
    round(c, bx + 4, by + 4, bw - 8, bh - 8, 24, '#0d3526', '#f2b134', 4);
    words(c, 'THE 19TH HOLE', bx + bw / 2, by + bh / 2 + 2, 26, '#f2b134');
  });
