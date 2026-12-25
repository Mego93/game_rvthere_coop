import type { Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { DESK_TOP } from './villaLayout';

// What the six friends have open, in the order of the desks (and of CHARACTER_IDS).
export const SCREEN_NAMES = ['villa zombie', 'slop villa', 'b roll', 'nestore', 'nsfw x technoguy', 'Lodgy Co-op'] as const;

const WIDE = 256;
const HIGH = 160;
const FRAMES_A_SECOND = 4;
const SEEN_WITHIN = 12;
const DESKS = { x: -2.5, step: 1.8, z: -23.467 };

type Draw = (c: CanvasRenderingContext2D, f: number) => void;

const box = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
};
const disc = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number) => {
  c.fillStyle = colour;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};
const text = (c: CanvasRenderingContext2D, words: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = 'left') => {
  c.fillStyle = colour;
  c.font = `700 ${size}px system-ui, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(words, x, y);
};
const bar = (c: CanvasRenderingContext2D, title: string, ground: string, ink: string) => {
  box(c, ground, 0, 0, WIDE, 22);
  for (const [i, dot] of ['#e0655a', '#e7bb4c', '#6fbf6a'].entries()) disc(c, dot, 10 + i * 12, 11, 4);
  text(c, title, 52, 12, 14, ink);
};

// A zombie seen from the side, shambling.
function zombie(c: CanvasRenderingContext2D, x: number, y: number, step: number): void {
  const lean = step % 2 ? 2 : -1;
  box(c, '#3c4a63', x - 5 + lean, y - 14, 4, 14);
  box(c, '#3c4a63', x + 2 - lean, y - 14, 4, 14);
  box(c, '#7d5a78', x - 7, y - 31, 14, 18);
  disc(c, '#93c46a', x + 1, y - 39, 8);
  disc(c, '#202a18', x - 3, y - 40, 2);
  box(c, '#93c46a', x - 20, y - 29 + lean, 15, 4);
}

const DRAWINGS: readonly Draw[] = [
  (c, f) => {
    box(c, '#1b1838', 0, 0, WIDE, HIGH);
    disc(c, '#e9e3b8', 214, 40, 15);
    box(c, '#243a2c', 0, 124, WIDE, 36);
    box(c, '#c98a5c', 12, 82, 62, 44);
    box(c, '#8c4a34', 8, 72, 70, 12);
    box(c, f % 6 < 3 ? '#ffd98a' : '#6b5a3a', 24, 94, 16, 16);
    box(c, '#4a2f22', 50, 98, 14, 28);
    for (let i = 0; i < 4; i++) zombie(c, WIDE - ((f * (3 + (i % 2)) + i * 47) % 170), 136 + (i % 2) * 8, f + i);
    bar(c, 'villa zombie', '#2b2650', '#e9e3b8');
    text(c, `wave ${1 + (Math.floor(f / 40) % 9)}`, 244, 12, 12, '#93c46a', 'right');
  },
  (c, f) => {
    box(c, '#f4efe6', 0, 0, WIDE, HIGH);
    // Pictures being made, one after another, each a little wrong.
    for (let i = 0; i < 6; i++) {
      const x = 10 + (i % 3) * 80;
      const y = 30 + Math.floor(i / 3) * 56;
      const ready = (f + i * 5) % 34;
      box(c, '#d9d2c4', x, y, 74, 48);
      if (ready < 24) {
        box(c, ['#8fc4f2', '#f3b58b', '#b7d99a'][(i + Math.floor(f / 34)) % 3]!, x, y, 74, 30);
        box(c, '#d8c39a', x, y + 30, 74, 18);
        box(c, '#c98a5c', x + 14, y + 16, 34, 22);
        box(c, '#3fb4c8', x + 34, y + 36, 30, 8);
        for (let k = 0; k < 3; k++) box(c, '#5b8a3c', x + 52 + k * 5, y + 8 + ((i + k) % 3) * 4, 3, 28);
      } else box(c, '#7a62c8', x + 6, y + 22, (ready - 24) * 6.2, 6);
    }
    box(c, '#7a62c8', 10, 144, 190, 9);
    text(c, 'more', 228, 149, 13, '#7a62c8', 'center');
    bar(c, 'slop villa', '#7a62c8', '#ffffff');
  },
  (c, f) => {
    box(c, '#15171c', 0, 0, WIDE, HIGH);
    box(c, '#2c5f86', 48, 28, 160, 70);
    disc(c, '#f4d58d', 80 + ((f * 2) % 100), 50, 9);
    box(c, '#b5825a', 48, 76, 160, 22);
    box(c, '#e8e4da', 100 + ((f * 4) % 80), 66, 30, 18);
    for (let track = 0; track < 3; track++) {
      const colour = ['#4f8fbf', '#c8743f', '#5aa06a'][track]!;
      for (let x = 8 + track * 11; x < 240; x += 46 + track * 9) box(c, colour, x, 108 + track * 16, 40 + track * 6, 12);
    }
    box(c, '#ff5a4e', 8 + ((f * 3) % 236), 104, 2, 52);
    bar(c, 'b roll', '#23262e', '#f1f1f1');
  },
  (c, f) => {
    box(c, '#fbf7f0', 0, 0, WIDE, HIGH);
    for (let i = 0; i < 8; i++) {
      const x = 8 + (i % 4) * 62;
      const y = 30 + Math.floor(i / 4) * 64;
      box(c, '#ffffff', x, y, 54, 56);
      box(c, ['#e4b07a', '#9cc0b0', '#d99a9a', '#a8b4dc'][(i + Math.floor(f / 24)) % 4]!, x + 4, y + 4, 46, 30);
      box(c, '#4a463e', x + 4, y + 39, 34, 4);
      box(c, '#2f8f6a', x + 4, y + 47, 22, 5);
    }
    const [x, y] = [30 + ((f * 7) % 196), 60 + Math.round(Math.sin(f / 3) * 30)];
    c.fillStyle = '#111111';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 11, y + 11);
    c.lineTo(x + 3, y + 14);
    c.fill();
    bar(c, 'nestore', '#2f8f6a', '#ffffff');
  },
  (c, f) => {
    box(c, '#120c22', 0, 0, WIDE, HIGH);
    for (let i = 0; i < 9; i++) box(c, ['#ff4fa3', '#4fe0ff', '#ffe14f'][(i + f) % 3]!, i * 30, 144, 26, 16);
    // The dancing robot.
    const beat = f % 4;
    const sway = [-7, 0, 7, 0][beat]!;
    const x = 128 + sway;
    box(c, '#8e9bb3', x - 18, 72, 36, 36);
    box(c, '#c4cee0', x - 14, 44, 28, 24);
    disc(c, '#4fe0ff', x - 6, 55, 4);
    disc(c, '#4fe0ff', x + 7, 55, 4);
    box(c, '#c4cee0', x - 1, 34, 2, 10);
    disc(c, '#ff4fa3', x, 33, 4);
    box(c, '#c4cee0', x - 36, beat < 2 ? 56 : 92, 18, 7);
    box(c, '#c4cee0', x + 18, beat < 2 ? 92 : 56, 18, 7);
    box(c, '#8e9bb3', 128 - 16, 108, 8, beat === 1 ? 28 : 34);
    box(c, '#8e9bb3', 128 + 8, 108, 8, beat === 3 ? 28 : 34);
    text(c, 'nsfw x technoguy', 128, 16, 19, beat % 2 ? '#ff4fa3' : '#4fe0ff', 'center');
  },
  (c, f) => {
    box(c, '#1e2430', 0, 0, WIDE, HIGH);
    for (let i = 0; i < 11; i++) {
      const line = (i + Math.floor(f / 3)) % 17;
      box(c, ['#7fb2f0', '#e0a96d', '#9fd39a', '#c9c4d8'][line % 4]!, 8 + (line % 3) * 9, 30 + i * 11.5, 24 + ((line * 37) % 70), 5);
    }
    box(c, '#8fc4f2', 128, 28, 120, 62);
    box(c, '#c9925f', 128, 90, 120, 62);
    c.fillStyle = '#55565a';
    c.beginPath();
    c.moveTo(180, 90);
    c.lineTo(196, 90);
    c.lineTo(236, 152);
    c.lineTo(140, 152);
    c.fill();
    for (let k = 0; k < 4; k++) {
      const d = ((f + k * 3) % 12) / 12;
      box(c, '#f2efe6', 187 - d * 1.5, 92 + d * d * 56, 1 + d * 3, 3 + d * 8);
    }
    const bob = f % 2;
    box(c, '#e9e4da', 170, 114 + bob, 36, 24);
    box(c, '#4a6a86', 174, 117 + bob, 28, 9);
    box(c, '#222222', 172, 136 + bob, 8, 7);
    box(c, '#222222', 196, 136 + bob, 8, 7);
    bar(c, 'Lodgy Co-op', '#2c3446', '#ffd27f');
  },
];

export interface LaptopScreens {
  group: THREE.Group;
  update(now: number, feet: Vec3 | null): void;
  // How many times the screens have been drawn.
  frames(): number;
  dispose(): void;
}

export function createLaptopScreens(): LaptopScreens {
  const group = new THREE.Group();
  group.name = 'laptop-screens';
  const plane = new THREE.PlaneGeometry(0.54, 0.285);
  const screens = SCREEN_NAMES.map((name, i) => {
    const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
    if (canvas) [canvas.width, canvas.height] = [WIDE, HIGH];
    const context = canvas?.getContext('2d') ?? null;
    const texture = context ? new THREE.CanvasTexture(canvas!) : null;
    if (texture) texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: texture, color: texture ? 0xffffff : 0x202838, toneMapped: false }));
    mesh.name = name;
    mesh.position.set(DESKS.x + DESKS.step * i, DESK_TOP + 0.252, DESKS.z);
    group.add(mesh);
    const draw = () => {
      if (!context) return;
      DRAWINGS[i]!(context, drawn);
      texture!.needsUpdate = true;
    };
    return { mesh, texture, draw };
  });
  let drawn = 0;
  let last = -1;
  const middle = DESKS.x + DESKS.step * 2.5;
  return {
    group,
    update(now, feet) {
      // Farther off nobody can read them, so they are neither drawn nor painted.
      group.visible = feet !== null && Math.hypot(feet.x - middle, feet.z - DESKS.z) <= SEEN_WITHIN;
      if (!group.visible) return;
      const frame = Math.floor(now * FRAMES_A_SECOND);
      if (frame === last) return;
      last = frame;
      for (const screen of screens) screen.draw();
      drawn++;
    },
    frames: () => drawn,
    dispose() {
      plane.dispose();
      for (const { mesh, texture } of screens) {
        texture?.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    },
  };
}
