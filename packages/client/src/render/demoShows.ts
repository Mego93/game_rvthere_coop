import { CHARACTER_IDS, CHARACTER_NAMES, type CharacterId, type DemoView } from '@lodgy/shared';
import { CHARACTER_LOOKS } from './characterLooks';

// The six games of demo night, painted as they play. `t` is the seconds into the show.

export const SHOW_TITLES: Readonly<Record<CharacterId, string>> = {
  sounile: 'villa zombie',
  rafael: 'slop villa',
  nandan: 'b roll',
  alexander: 'nestore',
  luiz: 'nsfw x technoguy',
  huu: 'this game',
};

type Context = CanvasRenderingContext2D;
type Show = (c: Context, w: number, h: number, t: number, present: readonly CharacterId[]) => void;

const rect = (c: Context, colour: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
};
const disc = (c: Context, colour: string, x: number, y: number, r: number, ry = r) => {
  c.fillStyle = colour;
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  c.fill();
};
const text = (c: Context, words: string, x: number, y: number, size: number, colour = '#ffffff') => {
  c.fillStyle = colour;
  c.font = `700 ${size}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(words, x, y);
};
const sky = (c: Context, w: number, h: number, top: string, bottom: string) => {
  const fade = c.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, top);
  fade.addColorStop(1, bottom);
  c.fillStyle = fade;
  c.fillRect(0, 0, w, h);
};

// The villa again, with one leg or one window too many.
const slopVilla: Show = (c, w, h, t) => {
  sky(c, w, h, '#7fc6f0', '#ffe2c0');
  rect(c, '#b9804f', 0, h * 0.72, w, h * 0.28);
  const wobble = (k: number) => Math.sin(t * 2.2 + k) * 4;
  rect(c, '#e08a55', w * 0.12, h * 0.34, w * 0.6, h * 0.4);
  rect(c, '#c96f42', w * 0.1, h * 0.3, w * 0.64, h * 0.05);
  // Seven windows, one hanging off the wall into the sky.
  for (let i = 0; i < 6; i++) rect(c, '#2b4f8c', w * (0.16 + i * 0.09), h * 0.42 + wobble(i), w * 0.055, h * 0.12);
  rect(c, '#2b4f8c', w * 0.69, h * 0.14 + wobble(7), w * 0.055, h * 0.12);
  // A palm with two trunks and a table with five legs.
  for (const [x, lean] of [[0.82, -14], [0.86, 18]] as const) {
    c.strokeStyle = '#8a5a32';
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(w * x, h * 0.74);
    c.quadraticCurveTo(w * x + lean, h * 0.5, w * 0.84 + wobble(1), h * 0.3);
    c.stroke();
  }
  for (let k = 0; k < 6; k++) disc(c, '#3f8c3a', w * 0.84 + Math.cos(k) * 30, h * 0.29 + Math.sin(k) * 14, 26, 8);
  rect(c, '#6b4a2f', w * 0.3, h * 0.8, w * 0.22, h * 0.03);
  for (let k = 0; k < 5; k++) rect(c, '#6b4a2f', w * (0.31 + k * 0.05), h * 0.83, w * 0.012, h * 0.1 + wobble(k));
  disc(c, '#21c4d8', w * 0.66 + wobble(3), h * 0.86, w * 0.11, h * 0.06);
};

// Zombies crawl out of the pool in bathrobes.
const zombies: Show = (c, w, h, t) => {
  sky(c, w, h, '#141433', '#4b2f5e');
  disc(c, '#f4f0d0', w * 0.82, h * 0.18, h * 0.09);
  rect(c, '#31452f', 0, h * 0.55, w, h * 0.45);
  disc(c, '#1fa9b8', w * 0.5, h * 0.78, w * 0.4, h * 0.14);
  for (let i = 0; i < 4; i++) {
    const rise = Math.min(1, Math.max(0, (t - i * 3) / 4));
    const x = w * (0.24 + i * 0.18) + Math.sin(t * 3 + i) * 6;
    const y = h * (0.9 - rise * 0.3);
    if (rise === 0) continue;
    rect(c, '#f2efe6', x - 17, y - 18, 34, 46);
    rect(c, '#cfc9bb', x - 2, y - 18, 4, 46);
    disc(c, '#8fbf7a', x, y - 33, 15);
    disc(c, '#16161a', x - 5, y - 36, 3);
    disc(c, '#16161a', x + 6, y - 35, 3);
    rect(c, '#f2efe6', x + 14, y - 12, 30, 9);
    disc(c, '#8fbf7a', x + 47, y - 8, 6);
    // Still half in the water.
    disc(c, 'rgba(31,169,184,0.9)', x, y + 28, 30, 9);
  }
};

// Slow, beautiful shots of a pizza.
const bRoll: Show = (c, w, h, t) => {
  const shot = Math.floor(t / 5) % 4;
  const p = (t % 5) / 5;
  rect(c, '#0d0a09', 0, 0, w, h);
  const zoom = [1 + p * 0.25, 1.9 - p * 0.3, 1.2, 2.6 + p * 0.2][shot]!;
  const x = w / 2 + [0, -60 + p * 90, 40 - p * 80, 110 - p * 60][shot]!;
  const y = h / 2 + [6, 20, 10, -40][shot]!;
  const r = h * 0.34 * zoom;
  const squash = shot === 2 ? 0.42 : 0.72;
  disc(c, '#3a2416', x, y + 10, r * 1.16, r * 1.16 * squash);
  disc(c, '#d99a4e', x, y, r, r * squash);
  disc(c, '#c3391f', x, y, r * 0.86, r * 0.86 * squash);
  for (let i = 0; i < 9; i++) disc(c, '#f3e2a8', x + Math.cos(i * 2.4) * r * 0.55 * ((i % 3) / 3 + 0.4), y + Math.sin(i * 2.4) * r * squash * 0.5, r * 0.17, r * 0.12 * squash);
  for (let i = 0; i < 6; i++) disc(c, '#2f7d32', x + Math.cos(i * 1.1 + 1) * r * 0.45, y + Math.sin(i * 1.1 + 1) * r * squash * 0.55, r * 0.07, r * 0.035);
  c.strokeStyle = 'rgba(255,255,255,0.22)';
  c.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    const sx = x - r * 0.5 + i * r * 0.33;
    c.moveTo(sx, y - r * 0.2);
    c.bezierCurveTo(sx + 22, y - r * 0.6 - p * 30, sx - 22, y - r * 0.8 - p * 40, sx + 8, y - r - p * 50);
    c.stroke();
  }
  rect(c, '#000000', 0, 0, w, h * 0.1);
  rect(c, '#000000', 0, h * 0.9, w, h * 0.1);
  text(c, ['la pâte', 'il formaggio', 'basil.', 'slower.'][shot]!, w / 2, h * 0.95, 18, '#e9dfcf');
};

// A shop where every button says buy.
const nestore: Show = (c, w, h, t) => {
  rect(c, '#f7f4ee', 0, 0, w, h);
  rect(c, '#1c7a5b', 0, 0, w, h * 0.15);
  text(c, 'nestore', w * 0.13, h * 0.078, 30);
  text(c, 'BUY', w * 0.9, h * 0.078, 22, '#ffe27a');
  const scroll = (t * 22) % (h * 0.42);
  c.save();
  c.beginPath();
  c.rect(0, h * 0.16, w, h * 0.84);
  c.clip();
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 3; col++) {
      const x = w * (0.04 + col * 0.32);
      const y = h * 0.18 + row * h * 0.42 - scroll;
      rect(c, '#ffffff', x, y, w * 0.28, h * 0.39);
      disc(c, ['#e8743b', '#3b7de8', '#a94fc4', '#2f9d63'][(row * 3 + col) % 4]!, x + w * 0.14, y + h * 0.13, h * 0.09);
      const flash = Math.floor(t * 3 + row + col) % 5 === 0;
      rect(c, flash ? '#ff3b30' : '#f5a623', x + 8, y + h * 0.27, w * 0.28 - 16, h * 0.09);
      text(c, 'BUY', x + w * 0.14, y + h * 0.317, 22);
    }
  c.restore();
};

// The title and a dancing robot.
const technoguy: Show = (c, w, h, t) => {
  const beat = Math.floor(t * 2.3);
  rect(c, ['#1a0636', '#06203a', '#2a0626', '#04241f'][beat % 4]!, 0, 0, w, h);
  for (let i = 0; i < 16; i++) rect(c, `hsla(${(i * 47 + beat * 60) % 360}, 90%, 60%, 0.75)`, (i * w) / 16 + 3, h - 14 - Math.abs(Math.sin(t * 7 + i)) * h * 0.14, w / 16 - 6, h * 0.2);
  text(c, 'NSFW × TECHNOGUY', w / 2, h * 0.14, 36, '#ff5fd2');
  const bounce = Math.abs(Math.sin(t * 7)) * 10;
  const swing = Math.sin(t * 3.6);
  const x = w / 2 + swing * 26;
  const y = h * 0.52 - bounce;
  c.strokeStyle = '#9fb3c8';
  c.lineWidth = 11;
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + side * 34, y - 6);
    c.lineTo(x + side * 72, y - 6 - side * swing * 44);
    c.moveTo(x + side * 18, y + 52);
    c.lineTo(x + side * (30 + swing * side * 16), h * 0.82);
    c.stroke();
  }
  rect(c, '#c9d6e6', x - 34, y - 20, 68, 74);
  rect(c, '#c9d6e6', x - 26, y - 70, 52, 40);
  disc(c, beat % 2 ? '#35f0c0' : '#ffd23f', x - 12, y - 50, 8);
  disc(c, beat % 2 ? '#35f0c0' : '#ffd23f', x + 12, y - 50, 8);
  rect(c, '#46506a', x - 2, y - 86, 4, 16);
  disc(c, '#ff5fd2', x, y - 90, 7);
  disc(c, '#ff5fd2', x, y + 14, 12 + bounce * 0.5);
};

// The sofa with all of them on it, at that moment.
const thisGame: Show = (c, w, h, t, present) => {
  rect(c, '#d9c3a5', 0, 0, w, h * 0.7);
  rect(c, '#8a5a3c', 0, h * 0.7, w, h * 0.3);
  rect(c, '#77787f', w * 0.06, h * 0.4, w * 0.88, h * 0.3);
  rect(c, '#8c8d95', w * 0.06, h * 0.62, w * 0.88, h * 0.16);
  CHARACTER_IDS.forEach((id, i) => {
    const look = CHARACTER_LOOKS[id];
    const x = w * (0.14 + i * 0.145);
    const bob = present.includes(id) ? Math.sin(t * 4 + i) * 3 : 0;
    rect(c, look.top, x - 22, h * 0.47 + bob, 44, h * 0.19);
    rect(c, look.trousers, x - 22, h * 0.65, 18, h * 0.19);
    rect(c, look.trousers, x + 4, h * 0.65, 18, h * 0.19);
    disc(c, look.skin, x, h * 0.41 + bob, 17);
    if (look.hair.style !== 'bald') disc(c, look.hair.colour, x, h * 0.37 + bob, 18, 11);
    if (look.facial === 'beard') disc(c, look.hair.colour, x, h * 0.455 + bob, 10, 6);
    text(c, CHARACTER_NAMES[id], x, h * 0.9, 16);
  });
  text(c, 'you are here', w / 2, h * 0.12, 26, '#4a3226');
};

export const SHOWS: Readonly<Record<CharacterId, Show>> = { sounile: zombies, rafael: slopVilla, nandan: bRoll, alexander: nestore, luiz: technoguy, huu: thisGame };

function errorBox(c: Context, w: number, h: number, seed: number, title: string, line: string) {
  const bw = w * 0.56;
  const bh = h * 0.34;
  const x = w * 0.08 + ((seed * 173) % Math.round(w * 0.3));
  const y = h * 0.2 + ((seed * 97) % Math.round(h * 0.34));
  rect(c, 'rgba(0,0,0,0.45)', x + 8, y + 8, bw, bh);
  rect(c, '#eceef2', x, y, bw, bh);
  rect(c, '#b3262e', x, y, bw, bh * 0.24);
  text(c, title, x + bw / 2, y + bh * 0.12, 20);
  disc(c, '#e23b3b', x + bh * 0.3, y + bh * 0.6, bh * 0.18);
  text(c, '✕', x + bh * 0.3, y + bh * 0.61, 22);
  text(c, line, x + bw * 0.6, y + bh * 0.6, 17, '#202127');
}

const ERRORS = ['undefined is not a pizza', 'zombie.exe stopped', 'cannot read "sofa"', 'NaN palm trees', 'Wi-Fi not found', 'it worked at lunch'];

// The whole picture for a moment of the evening.
export function paintDemo(c: Context, w: number, h: number, demo: DemoView, present: readonly CharacterId[], t: number): void {
  const id = demo.presenter;
  if (demo.phase === 'show' && id) {
    SHOWS[id](c, w, h, t, present);
    rect(c, 'rgba(0,0,0,0.55)', 0, h - 30, w * 0.5, 30);
    text(c, `${CHARACTER_NAMES[id]} · ${SHOW_TITLES[id]}`, w * 0.25, h - 15, 17);
    if (demo.bug) errorBox(c, w, h, demo.bug.id, 'Error', ERRORS[demo.bug.id % ERRORS.length]!);
    if (demo.frozen) {
      rect(c, 'rgba(20,40,120,0.82)', 0, 0, w, h);
      text(c, ':(', w / 2, h * 0.3, 70);
      text(c, 'The demo has stopped responding', w / 2, h * 0.58, 26);
      text(c, 'Please do not tell anyone', w / 2, h * 0.72, 18, '#c8d0ff');
    }
    return;
  }
  sky(c, w, h, '#1b1440', '#58204f');
  if (demo.phase === 'notice') {
    text(c, 'DEMO NIGHT', w / 2, h * 0.42, 62, '#ffd23f');
    text(c, `starting in ${demo.t}`, w / 2, h * 0.68, 28);
    return;
  }
  const scored = demo.order.length ? demo.order : [...present];
  text(c, demo.phase === 'vote' ? `GAME OF THE WEEK — vote! ${demo.t}` : 'THE RESULTS', w / 2, h * 0.13, 30, '#ffd23f');
  const votes = (who: CharacterId) => Object.values(demo.votes).filter((v) => v === who).length;
  scored.forEach((who, i) => {
    const y = h * (0.28 + i * (0.66 / Math.max(3, scored.length)));
    const win = demo.phase === 'board' && demo.winners.includes(who);
    if (win) rect(c, 'rgba(255,210,63,0.25)', w * 0.04, y - 15, w * 0.92, 30);
    text(c, `${CHARACTER_NAMES[who]} · ${SHOW_TITLES[who]}`, w * (demo.phase === 'vote' ? 0.5 : 0.33), y, 21, win ? '#ffd23f' : '#ffffff');
    if (demo.phase === 'board') text(c, `${demo.scores[who] ?? 0}/100  👏${demo.claps[who] ?? 0}  👎${demo.boos[who] ?? 0}  ★${votes(who)}`, w * 0.77, y, 18);
  });
}
