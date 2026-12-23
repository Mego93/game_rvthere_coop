import { mulberry32 } from '@lodgy/shared';
import * as THREE from 'three';
import { canvasTexture } from '../signTexture';
import type { TerminalAssets } from './terminalAssets';
import type { Surface } from './terminalBatch';

// The terminal's materials. The pictures are drawn in code but for the zellige and the carved plaster; without a canvas (tests) a surface shows its flat colour.

type Draw = (context: CanvasRenderingContext2D, width: number, height: number, rand: () => number) => void;

function drawn(width: number, height: number, seed: number, draw: Draw): THREE.CanvasTexture | null {
  const texture = canvasTexture(width, height, (context) => draw(context, width, height, mulberry32(seed)));
  if (texture) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
  }
  return texture;
}

// Polished stone: four tiles across, each its own shade, with soft veins and thin joints.
const stone: Draw = (context, w, h, rand) => {
  const tiles = 4;
  const size = w / tiles;
  for (let i = 0; i < tiles; i++) {
    for (let j = 0; j < tiles; j++) {
      const l = 74 + rand() * 6;
      context.fillStyle = `hsl(36, ${24 + rand() * 8}%, ${l}%)`;
      context.fillRect(i * size, j * size, size, size);
      context.save();
      context.beginPath();
      context.rect(i * size, j * size, size, size);
      context.clip();
      for (let v = 0; v < 6; v++) {
        context.strokeStyle = `hsla(${24 + rand() * 20}, 25%, ${55 + rand() * 30}%, ${0.14 + rand() * 0.2})`;
        context.lineWidth = 0.6 + rand() * 2.4;
        context.beginPath();
        let x = i * size + rand() * size;
        let y = j * size + rand() * size;
        context.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (rand() - 0.5) * size * 0.5;
          y += (rand() - 0.5) * size * 0.5;
          context.lineTo(x, y);
        }
        context.stroke();
      }
      context.restore();
      context.strokeStyle = 'rgba(120,104,82,0.55)';
      context.lineWidth = 1.5;
      context.strokeRect(i * size + 0.5, j * size + 0.5, size - 1, size - 1);
    }
  }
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

// The lounge's carpet: a deep red field with a lattice of small Berber diamonds.
const carpet: Draw = (context, w, h, rand) => {
  context.fillStyle = '#8c3b30';
  context.fillRect(0, 0, w, h);
  const step = w / 4;
  for (let i = 0; i <= 4; i++) {
    for (let j = 0; j <= 4; j++) {
      diamond(context, i * step, j * step, step * 0.3, step * 0.3, '#a5533c');
      diamond(context, i * step, j * step, step * 0.13, step * 0.13, '#d9b27c');
      diamond(context, (i + 0.5) * step, (j + 0.5) * step, step * 0.1, step * 0.1, '#27455c');
    }
  }
  for (let k = 0; k < 9000; k++) {
    context.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,220,180,0.09)';
    context.fillRect(rand() * w, rand() * h, 2, 2);
  }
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
  context.fillStyle = '#7a5537';
  context.fillRect(0, 0, w, h);
  for (let i = 0; i < slats; i++) {
    context.fillStyle = `hsl(${24 + rand() * 6}, ${42 + rand() * 10}%, ${48 + rand() * 9}%)`;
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

// The big zellige rosette in the middle of the hall: rings of stars round an eight-pointed one; clear outside the circle.
const medallion: Draw = (context, w) => {
  const c = w / 2;
  const disc = (r: number, colour: string) => {
    context.fillStyle = colour;
    context.beginPath();
    context.arc(c, c, r, 0, Math.PI * 2);
    context.fill();
  };
  disc(c - 2, '#1d3a5f');
  disc(c * 0.95, '#efe3c6');
  disc(c * 0.92, '#1f7a78');
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    star(context, c + Math.cos(a) * c * 0.83, c + Math.sin(a) * c * 0.83, c * 0.075, c * 0.036, 8, i % 2 ? '#efe3c6' : '#d9a23c', a);
  }
  disc(c * 0.73, '#efe3c6');
  star(context, c, c, c * 0.72, c * 0.55, 16, '#b85c3c');
  disc(c * 0.56, '#efe3c6');
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    star(context, c + Math.cos(a) * c * 0.47, c + Math.sin(a) * c * 0.47, c * 0.085, c * 0.04, 8, i % 2 ? '#1d3a5f' : '#1f7a78', a);
  }
  disc(c * 0.37, '#1d3a5f');
  star(context, c, c, c * 0.36, c * 0.26, 8, '#d9a23c');
  star(context, c, c, c * 0.27, c * 0.2, 8, '#efe3c6', Math.PI / 8);
  star(context, c, c, c * 0.19, c * 0.1, 8, '#1f7a78');
  disc(c * 0.08, '#b85c3c');
};

// A soft round shadow.
const blob: Draw = (context, w, h) => {
  context.clearRect(0, 0, w, h);
  const round = context.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  round.addColorStop(0, 'rgba(0,0,0,0.85)');
  round.addColorStop(0.55, 'rgba(0,0,0,0.55)');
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
  | 'plain' | 'plaster' | 'zellige' | 'stone' | 'carpet' | 'rubber' | 'wood' | 'medallion' | 'rug' | 'blob' | 'paint' | 'glass' | 'glow' | 'lit' | 'shell' | 'concrete';

export type Surfaces = Record<SurfaceName, Surface>;

export function createSurfaces(assets: TerminalAssets | null): Surfaces {
  return {
    plain: { key: 'plain', kind: 'baked', map: null },
    plaster: { key: 'plaster', kind: 'baked', map: assets?.textures.plaster ?? null, repeat: 1.1, fallback: 0xdccfb4 },
    zellige: { key: 'zellige', kind: 'baked', map: assets?.textures.zellige ?? null, repeat: 1.1, fallback: 0x2f7d7a, layer: 1 },
    stone: { key: 'stone', kind: 'baked', map: drawn(512, 512, 5, stone), repeat: 4.8, fallback: 0xd6c8ab },
    carpet: { key: 'carpet', kind: 'baked', map: drawn(512, 512, 6, carpet), repeat: 2.4, fallback: 0x8c3b30 },
    rubber: { key: 'rubber', kind: 'baked', map: drawn(256, 256, 7, rubber), repeat: 1.6, fallback: 0x3d3f41, layer: 1 },
    wood: { key: 'wood', kind: 'baked', map: drawn(512, 256, 8, wood), repeat: 1.6, fallback: 0x8a5a35 },
    medallion: { key: 'medallion', kind: 'baked', map: drawn(1024, 1024, 9, medallion), cutout: true, fallback: 0x1f7a78, layer: 2 },
    rug: { key: 'rug', kind: 'baked', map: drawn(256, 384, 10, rug), fallback: 0x8f2f26, layer: 2, doubleSide: true },
    blob: { key: 'blob', kind: 'decal', map: drawn(128, 128, 11, blob), fallback: 0x000000, layer: 3, opacity: 0.55 },
    paint: { key: 'paint', kind: 'lit', map: null, layer: 3 },
    glass: { key: 'glass', kind: 'glass', map: null },
    glow: { key: 'glow', kind: 'glow', map: null, doubleSide: true },
    lit: { key: 'lit', kind: 'lit', map: null },
    shell: { key: 'shell', kind: 'lit', map: null, doubleSide: true },
    concrete: { key: 'concrete', kind: 'lit', map: drawn(512, 512, 12, apron), repeat: 9, fallback: 0xa7a49c, layer: 1 },
  };
}
