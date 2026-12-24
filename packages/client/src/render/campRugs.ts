import * as THREE from 'three';
import type { Rug, RugKind } from './campLayout';

// The terrace's rugs and block paving, drawn in code on one sheet: our own weaves, worn and frayed.

const CELLS: readonly RugKind[] = ['kilim', 'ochre', 'stars', 'runner', 'paving'];
const CELL = { w: 256, h: 512 };
export const RUG_SHEET = { width: CELL.w * CELLS.length, height: CELL.h };

const random = (seed: number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

function diamond(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string): void {
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(x, y - h / 2);
  g.lineTo(x + w / 2, y);
  g.lineTo(x, y + h / 2);
  g.lineTo(x - w / 2, y);
  g.fill();
}

// A flat-woven rug: broad worn stripes across it, some with rows of diamonds, and frayed ends.
function kilim(g: CanvasRenderingContext2D, colours: readonly string[], light: string, seed: number): void {
  const next = random(seed);
  let y = 18;
  let i = 0;
  while (y < CELL.h - 18) {
    const band = Math.min(CELL.h - 18 - y, 16 + next() * 44);
    g.fillStyle = colours[i % colours.length]!;
    g.fillRect(4, y, CELL.w - 8, band);
    if (band > 30) for (let x = 20; x < CELL.w - 10; x += 34) {
      diamond(g, x, y + band / 2, 26, band * 0.8, light);
      diamond(g, x, y + band / 2, 10, band * 0.35, colours[(i + 1) % colours.length]!);
    }
    else if (band > 20) for (let x = 8; x < CELL.w - 12; x += 16) diamond(g, x + 4, y + band / 2, 9, 9, light);
    y += band;
    i++;
  }
}

// A dark rug with pale green star rosettes in a lattice.
function stars(g: CanvasRenderingContext2D): void {
  g.fillStyle = '#23252a';
  g.fillRect(2, 14, CELL.w - 4, CELL.h - 28);
  g.strokeStyle = '#8fa89a';
  g.lineWidth = 3;
  g.strokeRect(20, 32, CELL.w - 40, CELL.h - 64);
  const step = 72;
  g.save();
  g.beginPath();
  g.rect(24, 36, CELL.w - 48, CELL.h - 72);
  g.clip();
  for (let row = 0; row * step < CELL.h; row++) {
    for (let col = 0; col * step <= CELL.w; col++) {
      const x = 20 + col * step;
      const y = 40 + row * step;
      for (const [radius, colour] of [[31, '#9db8a6'], [19, '#23252a'], [13, '#b8cdb9'], [5, '#23252a']] as const) {
        g.fillStyle = colour;
        g.beginPath();
        for (let k = 0; k < 16; k++) {
          const a = (k * Math.PI) / 8;
          const r = k % 2 ? radius * 0.55 : radius;
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        g.fill();
      }
      g.beginPath();
      for (const [dx, dy] of [[36, 36], [-36, 36]] as const) {
        g.moveTo(x, y);
        g.lineTo(x + dx, y + dy);
      }
      g.stroke();
    }
  }
  g.restore();
}

function paving(g: CanvasRenderingContext2D): void {
  g.fillStyle = '#8f8178';
  g.fillRect(0, 0, CELL.w, CELL.h);
  const next = random(91);
  const tones = ['#c3ab9c', '#b99f91', '#cdb8a6', '#ab978c'];
  for (let j = 0; j * 17 < CELL.h; j++) {
    for (let x = j % 2 ? -18 : 0; x < CELL.w; x += 37) {
      g.fillStyle = tones[Math.floor(next() * tones.length)]!;
      g.fillRect(x + 1, j * 17 + 1, 35, 15);
    }
  }
}

export function drawRugSheet(g: CanvasRenderingContext2D): void {
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  // Drawn at full size, scaled to the canvas it is given.
  g.scale(g.canvas.width / RUG_SHEET.width, g.canvas.height / RUG_SHEET.height);
  CELLS.forEach((kind, i) => {
    g.save();
    g.translate(i * CELL.w, 0);
    if (kind === 'kilim') kilim(g, ['#c4734a', '#7a5a3a', '#d8935c', '#a9542f', '#8d7445'], '#ecc588', 17);
    else if (kind === 'ochre') kilim(g, ['#c99a55', '#d8ab66', '#a9743c', '#cfa56b', '#b56a3f'], '#f0d8a4', 53);
    else if (kind === 'runner') kilim(g, ['#8e2f28', '#2f3b52', '#a8412f', '#d9c49a'], '#e8d5a8', 7);
    else if (kind === 'stars') stars(g);
    else paving(g);
    if (kind !== 'paving') {
      // Loose threads at both ends, uneven; then the wear of many feet.
      const next = random(5 + i);
      g.strokeStyle = kind === 'stars' ? '#8a8578' : '#d9bf92';
      g.lineWidth = 2;
      for (let x = 6; x < CELL.w - 4; x += 5) {
        for (const [from, to] of [[18, 18 - 6 - next() * 12], [CELL.h - 18, CELL.h - 12 + next() * 12]] as const) {
          g.beginPath();
          g.moveTo(x, from);
          g.lineTo(x + next() * 6 - 3, to);
          g.stroke();
        }
      }
      g.globalCompositeOperation = 'source-atop';
      for (let k = 0; k < 420; k++) {
        g.fillStyle = k % 3 ? 'rgba(190,160,120,0.16)' : 'rgba(60,45,30,0.12)';
        g.fillRect(next() * CELL.w, next() * CELL.h, 4 + next() * 26, 2 + next() * 6);
      }
    }
    g.restore();
  });
}

// One flat quad a piece, each a hair over the one before, on the ground below it; with `grid`, cut into squares of at most that many metres, for light in the vertices.
export function rugGeometry(pieces: readonly Rug[], grid = Infinity): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  pieces.forEach((piece, i) => {
    const cell = CELLS.indexOf(piece.kind);
    const c = Math.cos(piece.yaw);
    const s = Math.sin(piece.yaw);
    const cols = Math.max(1, Math.ceil(piece.w / grid));
    const rows = Math.max(1, Math.ceil(piece.d / grid));
    const a = positions.length / 3;
    for (let k = 0; k < (cols + 1) * (rows + 1); k++) {
      const u = (k % (cols + 1)) / cols;
      const v = Math.floor(k / (cols + 1)) / rows;
      const lx = (u - 0.5) * piece.w;
      const lz = (v - 0.5) * piece.d;
      positions.push(piece.x + lx * c + lz * s, 0.022 + i * 0.0025, piece.z - lx * s + lz * c);
      // The canvas's top is the picture's v = 1.
      uvs.push((cell + 0.004 + u * 0.992) / CELLS.length, v);
    }
    for (let j = 0; j < rows; j++) {
      for (let k = 0; k < cols; k++) {
        const b = a + j * (cols + 1) + k;
        const under = b + cols + 1;
        index.push(b, under, b + 1, b + 1, under, under + 1);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
