import { mulberry32 } from '@lodgy/shared';
import * as THREE from 'three';
import { canvasTexture } from '../signTexture';
import type { TerminalAssets } from './terminalAssets';
import type { Surface } from './terminalBatch';

// The terminal's materials. The pictures are drawn in code but for the zellige and the carved plaster (the trolley run's too); without a canvas (tests) a surface shows its flat colour.

type Draw = (context: CanvasRenderingContext2D, width: number, height: number, rand: () => number) => void;

function drawn(width: number, height: number, seed: number, draw: Draw): THREE.CanvasTexture | null {
  const texture = canvasTexture(width, height, (context) => draw(context, width, height, mulberry32(seed)));
  if (texture) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
  }
  return texture;
}

// Pale polished stone: large slabs, each its own shade, with faint grey veins and thin joints.
const stone: Draw = (context, w, h, rand) => {
  const tiles = 4;
  const size = w / tiles;
  for (let i = 0; i < tiles; i++) {
    for (let j = 0; j < tiles; j++) {
      context.fillStyle = `hsl(38, ${10 + rand() * 6}%, ${77 + rand() * 5}%)`;
      context.fillRect(i * size, j * size, size, size);
      context.save();
      context.beginPath();
      context.rect(i * size, j * size, size, size);
      context.clip();
      // Clouds and a few long soft veins.
      for (let v = 0; v < 5; v++) {
        const x = i * size + rand() * size;
        const y = j * size + rand() * size;
        const r = size * (0.2 + rand() * 0.35);
        const cloud = context.createRadialGradient(x, y, 0, x, y, r);
        const tone = rand() < 0.5 ? '255,255,252' : '150,148,144';
        cloud.addColorStop(0, `rgba(${tone},0.09)`);
        cloud.addColorStop(1, `rgba(${tone},0)`);
        context.fillStyle = cloud;
        context.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let v = 0; v < 2; v++) {
        context.strokeStyle = `hsla(${200 + rand() * 20}, 8%, ${60 + rand() * 30}%, ${0.14 + rand() * 0.12})`;
        context.lineWidth = 0.8 + rand() * 2;
        context.beginPath();
        context.moveTo(i * size, j * size + rand() * size);
        context.bezierCurveTo(i * size + size * 0.3, j * size + rand() * size, i * size + size * 0.65, j * size + rand() * size, (i + 1) * size, j * size + rand() * size);
        context.stroke();
      }
      context.restore();
      context.strokeStyle = 'rgba(128,128,124,0.4)';
      context.lineWidth = 1.2;
      context.strokeRect(i * size + 0.5, j * size + 0.5, size - 1, size - 1);
    }
  }
};

// White wall panels with thin joints, two to a repeat each way, and a soft shade under each joint.
const panels: Draw = (context, w, h) => {
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, w, h);
  for (const y of [0, h / 2]) {
    const soft = context.createLinearGradient(0, y, 0, y + h / 2);
    soft.addColorStop(0, 'rgba(120,130,140,0.08)');
    soft.addColorStop(0.25, 'rgba(120,130,140,0)');
    context.fillStyle = soft;
    context.fillRect(0, y, w, h / 2);
    context.fillStyle = 'rgba(96,104,112,0.3)';
    context.fillRect(0, y, w, 2);
  }
  context.fillStyle = 'rgba(96,104,112,0.3)';
  context.fillRect(0, 0, 2, h);
  context.fillRect(w / 2, 0, 2, h);
};

function diamond(context: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, colour: string): void {
  context.fillStyle = colour;
  context.beginPath();
  context.moveTo(x, y - ry);
  context.lineTo(x + rx, y);
  context.lineTo(x, y + ry);
  context.lineTo(x - rx, y);
  context.closePath();
  context.fill();
}

// The lounge's carpet: a quiet grey-blue with a faint lattice of diamonds.
const carpet: Draw = (context, w, h, rand) => {
  context.fillStyle = '#7d93a6';
  context.fillRect(0, 0, w, h);
  const step = w / 2;
  for (let i = 0; i <= 2; i++) {
    for (let j = 0; j <= 2; j++) {
      diamond(context, i * step, j * step, step * 0.42, step * 0.42, '#859bad');
      diamond(context, i * step, j * step, step * 0.08, step * 0.08, '#a9bac7');
    }
  }
  for (let k = 0; k < 9000; k++) {
    context.fillStyle = rand() < 0.5 ? 'rgba(20,35,50,0.12)' : 'rgba(230,240,250,0.1)';
    context.fillRect(rand() * w, rand() * h, 2, 2);
  }
};

// The terminal's own rugs: pale stone-blue with one quiet diamond.
const mat: Draw = (context, w, h, rand) => {
  context.fillStyle = '#5f7488';
  context.fillRect(0, 0, w, h);
  context.fillStyle = '#c9d1d6';
  context.fillRect(12, 12, w - 24, h - 24);
  context.fillStyle = '#93a7b8';
  context.fillRect(20, 20, w - 40, h - 40);
  diamond(context, w / 2, h / 2, w * 0.38, h * 0.4, '#c9d1d6');
  diamond(context, w / 2, h / 2, w * 0.31, h * 0.33, '#8298ab');
  diamond(context, w / 2, h / 2, w * 0.08, h * 0.085, '#e8e6df');
  for (let k = 0; k < 3000; k++) {
    context.fillStyle = rand() < 0.5 ? 'rgba(20,35,50,0.1)' : 'rgba(255,255,255,0.09)';
    context.fillRect(rand() * w, rand() * h, 2, 2);
  }
};

// The glass's pattern, drawn in metres over one diamond of the lattice: small eight-point stars just inside its edges.
function glassCell(context: CanvasRenderingContext2D, x0: number, y0: number, width: number, height: number, metres: number): void {
  const cell = 3.2;
  context.save();
  context.translate(x0, y0);
  context.scale(width / cell, height / metres);
  context.fillStyle = 'rgba(196,222,236,0.13)';
  context.fillRect(0, 0, cell, metres);
  const edge = Math.hypot(cell / 2, metres / 2);
  for (const [inset, size, alpha] of [[0.8, 0.12, 0.4], [0.64, 0.07, 0.22]] as const) {
    const n = Math.max(2, Math.round((edge * inset) / 0.34));
    const corners = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
    for (let c = 0; c < 4; c++) {
      const [ax, ay] = corners[c]!;
      const [bx, by] = corners[(c + 1) % 4]!;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        star(context, cell / 2 + (ax + (bx - ax) * t) * (cell / 2) * inset, metres / 2 + (ay + (by - ay) * t) * (metres / 2) * inset, size, size * 0.45, 8, `rgba(255,255,255,${alpha})`);
      }
    }
  }
  // Half stars in the triangles between.
  for (const [x, y] of [[0, 0], [cell, 0], [0, metres], [cell, metres]] as const) star(context, x, y, 0.3, 0.13, 8, 'rgba(255,255,255,0.4)');
  context.restore();
}

const glazed: Draw = (context, w, h) => {
  context.clearRect(0, 0, w, h);
  glassCell(context, 0, 0, w, h / 2, 6.3);
  glassCell(context, 0, h / 2, w, h / 2, 2.35);
};

// The lattice's light on a floor: its openings bright and soft, fading away from the glass. One repeat along x, the glass at the top.
const sun: Draw = (context, w, h) => {
  context.clearRect(0, 0, w, h);
  // The shapes are drawn off the canvas and only their blurred shadows fall on it.
  const away = h * 2;
  context.shadowColor = 'rgba(255,232,178,1)';
  context.shadowBlur = w * 0.035;
  context.shadowOffsetY = away;
  const shape = (points: readonly (readonly [number, number])[]) => {
    context.fillStyle = '#000000';
    context.beginPath();
    for (const [i, [x, y]] of points.entries()) {
      if (i === 0) context.moveTo(x * w, y * h - away);
      else context.lineTo(x * w, y * h - away);
    }
    context.closePath();
    context.fill();
  };
  shape([[0.5, 0.1], [0.9, 0.48], [0.5, 0.86], [0.1, 0.48]]);
  for (const x of [0, 1]) {
    shape([[x - 0.34, 0.06], [x + 0.34, 0.06], [x, 0.4]]);
    shape([[x, 0.56], [x + 0.34, 0.9], [x - 0.34, 0.9]]);
  }
  context.shadowColor = 'transparent';
  context.globalCompositeOperation = 'destination-in';
  const fade = context.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, 'rgba(0,0,0,0.85)');
  fade.addColorStop(0.2, 'rgba(0,0,0,1)');
  fade.addColorStop(0.75, 'rgba(0,0,0,0.6)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = fade;
  context.fillRect(0, 0, w, h);
  context.globalCompositeOperation = 'source-over';
};

const rubber: Draw = (context, w, h, rand) => {
  context.fillStyle = '#3d3f41';
  context.fillRect(0, 0, w, h);
  for (let x = 16; x < w; x += 32) {
    for (let y = 16; y < h; y += 32) {
      context.fillStyle = 'rgba(255,255,255,0.09)';
      context.beginPath();
      context.arc(x, y, 7, 0, Math.PI * 2);
      context.fill();
    }
  }
  for (let k = 0; k < 2500; k++) {
    context.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.05)';
    context.fillRect(rand() * w, rand() * h, 2, 2);
  }
};

// The stand's concrete: pale slabs with their joints, patched and stained.
const apron: Draw = (context, w, h, rand) => {
  context.fillStyle = '#b9b7b0';
  context.fillRect(0, 0, w, h);
  const size = w / 2;
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      context.fillStyle = `hsl(48, 6%, ${69 + rand() * 6}%)`;
      context.fillRect(i * size, j * size, size, size);
    }
  }
  for (let k = 0; k < 9000; k++) {
    context.fillStyle = rand() < 0.5 ? 'rgba(60,58,50,0.14)' : 'rgba(255,255,250,0.14)';
    context.fillRect(rand() * w, rand() * h, 2, 2);
  }
  for (let k = 0; k < 4; k++) {
    const x = 40 + rand() * (w - 80);
    const y = 40 + rand() * (h - 80);
    const r = 6 + rand() * 24;
    const stain = context.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, 'rgba(40,36,30,0.22)');
    stain.addColorStop(1, 'rgba(40,36,30,0)');
    context.fillStyle = stain;
    context.fillRect(x - r, y - r, r * 2, r * 2);
  }
  context.fillStyle = '#6f6c64';
  for (const at of [0, size]) {
    context.fillRect(at, 0, 3, h);
    context.fillRect(0, at, w, 3);
  }
};

// Cedar slats along the texture's x.
const wood: Draw = (context, w, h, rand) => {
  const slats = 6;
  const step = h / slats;
  context.fillStyle = '#6f5340';
  context.fillRect(0, 0, w, h);
  for (let i = 0; i < slats; i++) {
    context.fillStyle = `hsl(${26 + rand() * 6}, ${28 + rand() * 8}%, ${47 + rand() * 8}%)`;
    context.fillRect(0, i * step + 4, w, step - 8);
    for (let k = 0; k < 26; k++) {
      context.fillStyle = `rgba(${rand() < 0.5 ? '40,22,10' : '210,160,110'},${0.1 + rand() * 0.14})`;
      context.fillRect(rand() * w, i * step + 5 + rand() * (step - 12), 30 + rand() * 120, 1 + rand() * 1.5);
    }
  }
};

export function star(context: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, points: number, colour: string, turn = 0): void {
  context.fillStyle = colour;
  context.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outer : inner;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
  context.fill();
}

// The large quiet diamond in the middle of the hall: nested diamonds of pale stone, clear outside.
const medallion: Draw = (context, w) => {
  const c = w / 2;
  for (const [r, colour] of [[1, '#5f7488'], [0.945, '#e4e0d6'], [0.8, '#93a5b5'], [0.76, '#d6d2c8'], [0.5, '#7b90a3'], [0.455, '#b9c4cc'], [0.22, '#5f7488'], [0.18, '#ece8df']] as const) diamond(context, c, c, c * r, c * r, colour);
  star(context, c, c, c * 0.14, c * 0.06, 8, '#c47f5e');
};

// A soft round shadow.
const blob: Draw = (context, w, h) => {
  context.clearRect(0, 0, w, h);
  const round = context.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  round.addColorStop(0, 'rgba(0,0,0,0.95)');
  round.addColorStop(0.66, 'rgba(0,0,0,0.78)');
  round.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = round;
  context.fillRect(0, 0, w, h);
};

// A Moroccan rug: a border of teeth round stacked diamonds; used on floors and hung on walls.
const rug: Draw = (context, w, h) => {
  context.fillStyle = '#8f2f26';
  context.fillRect(0, 0, w, h);
  context.fillStyle = '#e8d6b0';
  context.fillRect(14, 14, w - 28, h - 28);
  context.fillStyle = '#23486a';
  context.fillRect(26, 26, w - 52, h - 52);
  context.fillStyle = '#a63d2c';
  context.fillRect(38, 38, w - 76, h - 76);
  for (let x = 20; x < w - 20; x += 16) {
    diamond(context, x, 20, 6, 6, '#8f2f26');
    diamond(context, x, h - 20, 6, 6, '#8f2f26');
  }
  for (let k = 0; k < 3; k++) {
    const y = h * (0.25 + k * 0.25);
    diamond(context, w / 2, y, w * 0.3, h * 0.11, '#e8d6b0');
    diamond(context, w / 2, y, w * 0.22, h * 0.08, '#d9a23c');
    diamond(context, w / 2, y, w * 0.12, h * 0.045, '#1f7a78');
  }
};

export type SurfaceName =
  | 'plain' | 'plaster' | 'zellige' | 'stone' | 'carpet' | 'rubber' | 'wood' | 'medallion' | 'rug' | 'mat' | 'panel' | 'glazing' | 'sun' | 'blob' | 'paint' | 'glass' | 'glow' | 'lit' | 'shell' | 'concrete';

export type Surfaces = Record<SurfaceName, Surface>;

// Without a canvas the pane is plain thin glass and there is no sun to see.
function glazing(): Surface {
  const map = drawn(256, 1024, 15, glazed);
  return { key: 'glazing', kind: 'glass', map, opacity: map ? 1 : 0.16, fallback: 0x9fc6d8 };
}

function sunSurface(): Surface {
  const map = drawn(256, 512, 16, sun);
  if (map) map.wrapT = THREE.ClampToEdgeWrapping;
  return { key: 'sun', kind: 'decal', map, layer: 3, opacity: map ? 1 : 0, fallback: 0xfff2d4 };
}

export function createSurfaces(assets: TerminalAssets | null): Surfaces {
  return {
    plain: { key: 'plain', kind: 'baked', map: null },
    plaster: { key: 'plaster', kind: 'baked', map: assets?.textures.plaster ?? null, repeat: 1.1, fallback: 0xdccfb4 },
    zellige: { key: 'zellige', kind: 'baked', map: assets?.textures.zellige ?? null, repeat: 1.1, fallback: 0x2f7d7a, layer: 1 },
    stone: { key: 'stone', kind: 'baked', map: drawn(512, 512, 5, stone), repeat: 4.8, fallback: 0xc9c5bc },
    panel: { key: 'panel', kind: 'baked', map: drawn(256, 256, 13, panels), repeat: 2.4, fallback: 0xf2f2f0 },
    carpet: { key: 'carpet', kind: 'baked', map: drawn(512, 512, 6, carpet), repeat: 2.4, fallback: 0x7d93a6 },
    rubber: { key: 'rubber', kind: 'baked', map: drawn(256, 256, 7, rubber), repeat: 1.6, fallback: 0x3d3f41, layer: 1 },
    wood: { key: 'wood', kind: 'baked', map: drawn(512, 256, 8, wood), repeat: 1.6, fallback: 0x8a5a35 },
    medallion: { key: 'medallion', kind: 'baked', map: drawn(1024, 1024, 9, medallion), cutout: true, fallback: 0xc3ccd2, layer: 2 },
    rug: { key: 'rug', kind: 'baked', map: drawn(256, 384, 10, rug), fallback: 0x8f2f26, layer: 2, doubleSide: true },
    mat: { key: 'mat', kind: 'baked', map: drawn(256, 384, 14, mat), fallback: 0x93a7b8, layer: 2, doubleSide: true },
    glazing: glazing(),
    sun: sunSurface(),
    blob: { key: 'blob', kind: 'decal', map: drawn(128, 128, 11, blob), fallback: 0x000000, layer: 3, opacity: 0.75 },
    paint: { key: 'paint', kind: 'lit', map: null, layer: 3 },
    glass: { key: 'glass', kind: 'glass', map: null },
    glow: { key: 'glow', kind: 'glow', map: null, doubleSide: true },
    lit: { key: 'lit', kind: 'lit', map: null },
    shell: { key: 'shell', kind: 'lit', map: null, doubleSide: true },
    concrete: { key: 'concrete', kind: 'lit', map: drawn(512, 512, 12, apron), repeat: 9, fallback: 0xa7a49c, layer: 1 },
  };
}
