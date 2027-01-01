import { mulberry32 } from '@lodgy/shared';
import * as THREE from 'three';
import { canvasTexture } from '../signTexture';

// What the street paints on canvases: the atlas of ironwork and shop names, the cobbles, the soft round light and the sky.

export const ATLAS = 1024;
// Cells of the atlas as [x, y, width, height] in pixels from the top left.
export const CELLS = {
  rail: [0, 0, 256, 256],
  Boulangerie: [256, 0, 768, 128],
  Fleurs: [256, 128, 768, 128],
  Librairie: [256, 256, 768, 128],
  'Café': [256, 384, 768, 128],
  plate: [0, 512, 512, 224],
  metro: [512, 512, 448, 144],
  fourteen: [512, 672, 160, 160],
  fan: [0, 768, 512, 256],
  white: [976, 976, 32, 32],
} as const;
export type Cell = keyof typeof CELLS;

export const SIGN_WORDS = ['Boulangerie', 'Fleurs', 'Librairie', 'Café', 'Rue du Retour', 'Métro', '14'] as const;

const SERIF = "Georgia, 'Times New Roman', serif";

function drawAtlas(c: CanvasRenderingContext2D): void {
  c.clearRect(0, 0, ATLAS, ATLAS);
  c.lineCap = 'round';
  // One bay of a wrought-iron rail: two bars, the uprights and a pair of scrolls facing each other.
  c.strokeStyle = '#1d222b';
  c.lineWidth = 12;
  c.beginPath();
  for (const y of [10, 246]) {
    c.moveTo(0, y);
    c.lineTo(256, y);
  }
  c.moveTo(0, 208);
  c.lineTo(256, 208);
  c.stroke();
  c.lineWidth = 9;
  c.beginPath();
  for (const x of [6, 128, 250]) {
    c.moveTo(x, 12);
    c.lineTo(x, 244);
  }
  c.stroke();
  c.lineWidth = 7;
  for (const [x, way] of [[68, 1], [188, -1]] as const) {
    c.beginPath();
    for (const [cy, turn] of [[68, 1], [142, -1]] as const) {
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 3.1;
        const r = 36 * (1 - i / 52);
        const px = x + way * turn * Math.sin(a) * r;
        const py = cy - turn * Math.cos(a) * r;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
    }
    c.stroke();
    c.beginPath();
    c.arc(x, 227, 13, 0, Math.PI * 2);
    c.stroke();
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const word of ['Boulangerie', 'Fleurs', 'Librairie', 'Café'] as const) {
    const [x, y, w, h] = CELLS[word];
    c.font = `italic 700 ${h * 0.74}px ${SERIF}`;
    c.fillStyle = 'rgba(20,10,4,0.55)';
    c.fillText(word, x + w / 2 + 4, y + h / 2 + 5, w - 30);
    c.fillStyle = '#efd9a0';
    c.fillText(word, x + w / 2, y + h / 2, w - 30);
    c.strokeStyle = '#efd9a0';
    c.lineWidth = 4;
    const wide = Math.min(w - 30, c.measureText(word).width);
    c.beginPath();
    for (const side of [-1, 1]) {
      c.moveTo(x + w / 2 + side * (wide / 2 + 24), y + h / 2);
      c.lineTo(x + w / 2 + side * Math.min(w / 2 - 12, wide / 2 + 130), y + h / 2);
    }
    c.stroke();
  }
  {
    const [x, y, w, h] = CELLS.plate;
    c.fillStyle = '#1f3f7a';
    c.fillRect(x, y, w, h);
    c.strokeStyle = '#2f7a54';
    c.lineWidth = 16;
    c.strokeRect(x + 10, y + 10, w - 20, h - 20);
    c.strokeStyle = '#e9eef6';
    c.lineWidth = 5;
    c.strokeRect(x + 24, y + 24, w - 48, h - 48);
    c.fillStyle = '#f2f5fa';
    c.font = `700 56px ${SERIF}`;
    c.fillText('RUE', x + w / 2, y + 70);
    c.font = `700 58px ${SERIF}`;
    c.fillText('DU RETOUR', x + w / 2, y + 146, w - 70);
  }
  {
    const [x, y, w, h] = CELLS.metro;
    c.fillStyle = '#f4ead0';
    c.font = `700 104px ${SERIF}`;
    c.fillText('Métro', x + w / 2, y + h / 2, w - 20);
  }
  {
    const [x, y, w] = CELLS.fourteen;
    c.fillStyle = '#5d2a86';
    c.beginPath();
    c.arc(x + w / 2, y + w / 2, w / 2 - 6, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#f4ead0';
    c.lineWidth = 8;
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = `800 80px system-ui, sans-serif`;
    c.fillText('14', x + w / 2, y + w / 2 + 4);
  }
  {
    // The iron fan in the arch over a door.
    const [x, y, w, h] = CELLS.fan;
    c.strokeStyle = '#1d222b';
    c.lineWidth = 11;
    c.beginPath();
    c.arc(x + w / 2, y + h, h - 8, Math.PI, 0);
    c.stroke();
    c.beginPath();
    c.arc(x + w / 2, y + h, h * 0.45, Math.PI, 0);
    c.stroke();
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI + (i * Math.PI) / 8;
      c.beginPath();
      c.moveTo(x + w / 2, y + h);
      c.lineTo(x + w / 2 + Math.cos(a) * (h - 8), y + h + Math.sin(a) * (h - 8));
      c.stroke();
      if (i < 8) {
        const b = a + Math.PI / 16;
        c.beginPath();
        c.arc(x + w / 2 + Math.cos(b) * h * 0.7, y + h + Math.sin(b) * h * 0.7, 24, 0, Math.PI * 2);
        c.stroke();
      }
    }
  }
  const [x, y, w, h] = CELLS.white;
  c.fillStyle = '#fff';
  c.fillRect(x, y, w, h);
}

export function paintAtlas(): THREE.CanvasTexture | null {
  const texture = canvasTexture(ATLAS, ATLAS, drawAtlas);
  if (texture) texture.anisotropy = 8;
  return texture;
}

// Granite setts laid in staggered rows, each its own shade, with a wet shine on some.
// Cut limestone: a fine grain, soft clouding and the thin joints of blocks 0.8 by 0.4 m, in a tile 1.6 m wide.
export function paintStone(): THREE.CanvasTexture | null {
  const texture = canvasTexture(512, 512, (c) => {
    const rand = mulberry32(3);
    c.fillStyle = '#f4f0e8';
    c.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 4; row++) {
      for (let i = -1; i < 2; i++) {
        const x = i * 256 + (row % 2) * 128;
        const shade = 232 + Math.floor(rand() * 20);
        const fill = `rgb(${shade + 4},${shade},${shade - 8})`;
        for (const ox of [0, 512]) {
          c.fillStyle = fill;
          c.fillRect(x + ox, row * 128, 256, 128);
          c.fillStyle = 'rgba(120,100,80,0.22)';
          c.fillRect(x + ox, row * 128, 2, 128);
        }
      }
      c.fillStyle = 'rgba(120,100,80,0.22)';
      c.fillRect(0, row * 128, 512, 2);
      c.fillStyle = 'rgba(255,255,255,0.5)';
      c.fillRect(0, row * 128 + 2, 512, 2);
    }
    for (let i = 0; i < 90; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 20 + rand() * 60;
      const cloud = c.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, rand() < 0.5 ? 'rgba(140,115,85,0.07)' : 'rgba(255,255,250,0.12)');
      cloud.addColorStop(1, 'rgba(200,190,170,0)');
      c.fillStyle = cloud;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = rand() < 0.55 ? 'rgba(110,90,70,0.16)' : 'rgba(255,255,255,0.3)';
      c.fillRect(rand() * 512, rand() * 512, 1.5, 1.5);
    }
  });
  if (texture) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
  }
  return texture;
}

export function paintCobbles(): THREE.CanvasTexture | null {
  const texture = canvasTexture(256, 256, (c) => {
    const rand = mulberry32(21);
    c.fillStyle = '#55555f';
    c.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      for (let i = -1; i < 7; i++) {
        const x = i * 256 / 6 + (row % 2) * 21 + (rand() - 0.5) * 4;
        const y = row * 32;
        const l = 41 + rand() * 13;
        const hue = 215 + rand() * 40;
        for (const ox of [0, 256]) {
          c.fillStyle = `hsl(${hue}, 8%, ${l}%)`;
          c.beginPath();
          c.roundRect(x + ox + 2, y + 2.5, 39, 28, 8);
          c.fill();
          c.fillStyle = 'rgba(215,215,255,0.1)';
          c.beginPath();
          c.roundRect(x + ox + 7, y + 5, 27, 9, 5);
          c.fill();
        }
      }
    }
    for (let i = 0; i < 2500; i++) {
      c.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.08)';
      c.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
  });
  if (texture) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
  }
  return texture;
}

export function paintGlow(): THREE.CanvasTexture | null {
  const texture = canvasTexture(128, 128, (c) => {
    const round = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    round.addColorStop(0, 'rgba(255,255,255,0.9)');
    round.addColorStop(0.3, 'rgba(255,255,255,0.45)');
    round.addColorStop(0.65, 'rgba(255,255,255,0.12)');
    round.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = round;
    c.fillRect(0, 0, 128, 128);
  });
  if (texture) texture.premultiplyAlpha = true;
  return texture;
}

// The dawn: deep blue above, rose and apricot low, long pink clouds and the far roofs of the city. It repeats across.
export function paintSky(): THREE.CanvasTexture | null {
  const texture = canvasTexture(1024, 512, (c) => {
    const rand = mulberry32(8);
    const sky = c.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#5a70a4');
    sky.addColorStop(0.16, '#8e95c2');
    sky.addColorStop(0.32, '#dfaab8');
    sky.addColorStop(0.55, '#f6c3a2');
    sky.addColorStop(1, '#fbe0b4');
    c.fillStyle = sky;
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 80; i++) {
      const x = rand() * 1024;
      const y = 30 + rand() * 260;
      const w = 40 + rand() * 120;
      const low = y / 290;
      for (const ox of [-1024, 0, 1024]) {
        const puff = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        puff.addColorStop(0, `rgba(${244 + low * 10},${160 + low * 70},${178 - low * 10},${0.3 + rand() * 0.35})`);
        puff.addColorStop(1, 'rgba(250,180,180,0)');
        c.save();
        c.translate(x + ox, y);
        c.scale(w, 5 + rand() * 13);
        c.fillStyle = puff;
        c.beginPath();
        c.arc(0, 0, 1, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }
    for (const [base, colour] of [[400, '#a895ae'], [435, '#8a7f9d']] as const) {
      c.fillStyle = colour;
      let x = 0;
      while (x < 1024) {
        const w = 30 + rand() * 60;
        const top = base - rand() * 34;
        c.beginPath();
        c.moveTo(x, 512);
        c.lineTo(x, top + 14);
        c.lineTo(x + 7, top);
        c.lineTo(x + w - 7, top);
        c.lineTo(x + w, top + 14);
        c.lineTo(x + w, 512);
        c.fill();
        for (let k = 0; k < 3; k++) if (rand() < 0.6) c.fillRect(x + 8 + rand() * (w - 20), top - 4 - rand() * 14, 3 + rand() * 4, 18);
        x += w;
      }
    }
  });
  if (texture) texture.wrapS = THREE.RepeatWrapping;
  return texture;
}
