// The pictures the game paints of the trip, for the walls and the end screen of anyone without the album: flat shapes and soft light, like screen prints.
// No real person, no brand, no lettering.

export interface MadePicture {
  name: string;
  aspect: number; // width over height
  draw(context: CanvasRenderingContext2D, w: number, h: number): void;
}

type Ctx = CanvasRenderingContext2D;
type Points = readonly (readonly [number, number])[];
const TAU = Math.PI * 2;

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function sky(c: Ctx, w: number, h: number, stops: readonly string[]) {
  const g = c.createLinearGradient(0, 0, 0, h);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

function glow(c: Ctx, x: number, y: number, r: number, colour: string, alpha = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${colour},${alpha})`);
  g.addColorStop(1, `rgba(${colour},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function disc(c: Ctx, x: number, y: number, rx: number, fill: string, ry = rx) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

function shape(c: Ctx, points: Points, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}

// A soft ridge through the points, filled down to the bottom.
function land(c: Ctx, points: Points, bottom: number, fill: string | CanvasGradient) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(points[0]![0], bottom);
  c.lineTo(points[0]![0], points[0]![1]);
  for (let i = 1; i < points.length; i++) {
    const [px, py] = points[i - 1]!;
    const [x, y] = points[i]!;
    c.bezierCurveTo((px + x) / 2, py, (px + x) / 2, y, x, y);
  }
  c.lineTo(points[points.length - 1]![0], bottom);
  c.closePath();
  c.fill();
}

function line(c: Ctx, points: Points, colour: string, width: number) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}

function box(c: Ctx, x: number, y: number, w: number, h: number, fill: string, r = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

// A pointed horseshoe arch standing on y.
function arch(c: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient) {
  const spring = y - h + w * 0.6;
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x - w * 0.44, y);
  c.lineTo(x - w * 0.44, spring + w * 0.16);
  c.bezierCurveTo(x - w * 0.62, spring - w * 0.2, x - w * 0.3, y - h + w * 0.16, x, y - h);
  c.bezierCurveTo(x + w * 0.3, y - h + w * 0.16, x + w * 0.62, spring - w * 0.2, x + w * 0.44, spring + w * 0.16);
  c.lineTo(x + w * 0.44, y);
  c.closePath();
  c.fill();
}

function palm(c: Ctx, x: number, y: number, tall: number, lean: number, colour: string, wind = 0) {
  const top: [number, number] = [x + lean, y - tall];
  c.strokeStyle = colour;
  c.lineCap = 'round';
  c.lineWidth = tall * 0.055;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x, y - tall * 0.55, ...top);
  c.stroke();
  const leaf = tall * 0.42;
  c.fillStyle = colour;
  for (const [dx, dy] of [[-1, 0.3], [-0.85, -0.25], [-0.35, -0.6], [0.3, -0.62], [0.85, -0.3], [1, 0.28]] as const) {
    const tx = top[0] + dx * leaf + wind * leaf * 0.7;
    const ty = top[1] + dy * leaf + Math.abs(wind) * leaf * 0.2;
    c.beginPath();
    c.moveTo(...top);
    c.quadraticCurveTo(top[0] + (tx - top[0]) * 0.5, ty - leaf * 0.45, tx, ty);
    c.quadraticCurveTo(top[0] + (tx - top[0]) * 0.5, ty - leaf * 0.12, ...top);
    c.fill();
  }
}

function stars(c: Ctx, w: number, h: number, count: number, seed: number) {
  const r = seeded(seed);
  for (let i = 0; i < count; i++) disc(c, r() * w, r() * h, 0.4 + r() * r() * 1.3, `rgba(255,244,214,${0.35 + r() * 0.6})`);
}

// Paper grain, a little shade at the edges and a fine inner rule.
function finish(c: Ctx, w: number, h: number) {
  const r = seeded(w * 7 + h);
  for (let i = 0; i < 6500; i++) {
    c.fillStyle = i % 2 ? `rgba(255,248,230,${r() * 0.16})` : `rgba(48,26,20,${r() * 0.12})`;
    c.fillRect(r() * w, r() * h, 0.7 + r(), 0.7 + r());
  }
  const g = c.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  g.addColorStop(0, 'rgba(40,18,24,0)');
  g.addColorStop(1, 'rgba(40,18,24,0.3)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(255,240,212,0.55)';
  c.lineWidth = 1.2;
  c.strokeRect(8, 8, w - 16, h - 16);
}

// Each picture is drawn on a sheet 300 units on its short side.
function print(name: string, aspect: number, paint: (c: Ctx, w: number, h: number) => void): MadePicture {
  const [w, h] = aspect >= 1 ? [300 * aspect, 300] : [300, 300 / aspect];
  return {
    name,
    aspect,
    draw(c, width, height) {
      c.save();
      c.scale(width / w, height / h);
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      paint(c, w, h);
      finish(c, w, h);
      c.restore();
    },
  };
}

function villa(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#2e3566', '#8a5a86', '#f09a6a', '#ffd39a']);
  stars(c, w, 90, 40, 3);
  glow(c, 300, 165, 150, '255,226,160', 0.8);
  land(c, [[0, 160], [90, 128], [170, 155], [260, 134], [400, 162]], h, '#8b5273');
  // The house, its windows lit.
  box(c, 92, 106, 190, 92, '#d9805c', 3);
  box(c, 92, 100, 190, 9, '#b9604a');
  box(c, 222, 76, 56, 122, '#e8936a', 3);
  box(c, 222, 70, 56, 9, '#b9604a');
  for (let x = 98; x < 222; x += 16) box(c, x, 94, 8, 7, '#b9604a');
  for (const x of [122, 164, 206]) arch(c, x, 198, 30, 60, '#ffd27a');
  for (const x of [122, 164, 206]) line(c, [[x, 150], [x, 198]], '#a8563f', 1.6);
  arch(c, 250, 132, 20, 36, '#ffd27a');
  glow(c, 164, 190, 90, '255,200,110', 0.35);
  palm(c, 62, 205, 140, -8, '#1f3f43');
  palm(c, 330, 205, 112, 14, '#25494a');
  palm(c, 362, 208, 76, -6, '#1f3f43');
  box(c, 0, 196, w, h - 196, '#c9745a');
  // The pool holds the sky and the windows.
  const water = c.createLinearGradient(0, 215, 0, 285);
  water.addColorStop(0, '#2f8f98');
  water.addColorStop(1, '#155a72');
  shape(c, [[70, 215], [318, 215], [372, 282], [20, 282]], '#f3d9ab');
  shape(c, [[78, 220], [310, 220], [354, 276], [40, 276]], water as unknown as string);
  for (const x of [122, 164, 206]) for (let i = 0; i < 6; i++) box(c, x - 11 + (i % 2) * 4, 226 + i * 8, 20 - i, 2.6, `rgba(255,210,122,${0.7 - i * 0.1})`, 1.3);
  for (let i = 0; i < 26; i++) box(c, 60 + ((i * 83) % 250), 224 + ((i * 29) % 48), 14 + (i % 4) * 5, 1, 'rgba(220,250,250,.35)');
  for (const x of [26, 385]) {
    shape(c, [[x - 11, 244], [x + 11, 244], [x + 7, 268], [x - 7, 268]], '#8a3f35');
    disc(c, x, 236, 15, '#24514a', 11);
  }
}

// The six-seater from behind and a little to the side, roof rack loaded.
function car(c: Ctx, x: number, y: number) {
  disc(c, x + 6, y + 2, 66, 'rgba(70,25,30,.35)', 8);
  disc(c, x - 34, y - 10, 13, '#2a2026');
  disc(c, x + 40, y - 10, 13, '#2a2026');
  c.fillStyle = '#f4efe4';
  c.beginPath();
  c.moveTo(x - 56, y - 14);
  c.lineTo(x - 56, y - 36);
  c.quadraticCurveTo(x - 40, y - 40, x - 28, y - 58);
  c.quadraticCurveTo(x - 22, y - 64, x - 8, y - 64);
  c.lineTo(x + 44, y - 64);
  c.quadraticCurveTo(x + 56, y - 62, x + 58, y - 40);
  c.lineTo(x + 58, y - 14);
  c.closePath();
  c.fill();
  box(c, x - 56, y - 24, 114, 10, '#cfc4b8', 3);
  shape(c, [[x - 35, y - 41], [x - 22, y - 57], [x - 4, y - 58], [x - 4, y - 41]], '#54708a');
  box(c, x + 1, y - 58, 24, 17, '#54708a', 2);
  box(c, x + 30, y - 58, 21, 17, '#54708a', 3);
  box(c, x - 56, y - 34, 8, 6, '#ffd98a', 2);
  box(c, x + 53, y - 34, 5, 12, '#d9553c', 2);
  line(c, [[x - 18, y - 68], [x + 48, y - 68]], '#3b2a2e', 2.5);
  box(c, x - 12, y - 84, 26, 15, '#d9553c', 4);
  box(c, x + 16, y - 80, 30, 11, '#2f7f7a', 3);
  for (const wx of [x - 34, x + 36]) {
    disc(c, wx, y - 13, 13, '#2a2026');
    disc(c, wx, y - 13, 6, '#c9bfb4');
  }
}

function road(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#5aa3b4', '#a8cfc2', '#f7d9a0', '#f6b77a']);
  disc(c, 298, 72, 26, '#fff1c4');
  glow(c, 298, 72, 110, '255,240,190', 0.7);
  land(c, [[0, 150], [60, 104], [120, 138], [200, 92], [290, 145], [360, 116], [400, 130]], h, '#9a7590');
  land(c, [[0, 165], [90, 134], [180, 164], [270, 146], [400, 160]], h, '#c67d68');
  land(c, [[0, 176], [130, 162], [260, 178], [400, 168]], h, '#e09a62');
  land(c, [[0, 212], [110, 196], [240, 224], [400, 205]], h, '#eeb06c');
  // The road winds to the hills.
  c.fillStyle = '#6d5a63';
  c.beginPath();
  c.moveTo(20, h);
  c.bezierCurveTo(150, 250, 345, 232, 262, 200);
  c.bezierCurveTo(225, 185, 205, 178, 214, 168);
  c.lineTo(218, 168);
  c.bezierCurveTo(220, 178, 280, 186, 332, 204);
  c.bezierCurveTo(440, 240, 330, 275, 280, h);
  c.fill();
  c.setLineDash([12, 10]);
  c.strokeStyle = '#f6e3b8';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(150, h);
  c.bezierCurveTo(230, 254, 380, 235, 290, 201);
  c.bezierCurveTo(250, 186, 212, 178, 216, 169);
  c.stroke();
  c.setLineDash([]);
  car(c, 188, 262);
  for (let i = 0; i < 6; i++) disc(c, 262 + i * 15, 258 - (i % 3) * 5, 8 + i * 2, `rgba(255,226,180,${0.4 - i * 0.05})`);
  palm(c, 46, 214, 90, 10, '#2f4f46');
  for (const [x, y] of [[356, 236], [110, 190], [330, 180], [30, 260]] as const) for (let i = -1; i <= 1; i++) disc(c, x + i * 8, y - Math.abs(i) * -3, 7, '#5d6b45', 5);
}

function camel(c: Ctx, x: number, y: number, s: number, colour: string, rider: string | null) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  for (const [a, b] of [[-19, -24], [-11, -9], [11, 13], [19, 23]] as const) line(c, [[a, -26], [(a + b) / 2 + 1, -13], [b, 0]], colour, 4);
  disc(c, 0, -32, 26, colour, 12);
  disc(c, -3, -43, 13, colour, 11);
  c.strokeStyle = colour;
  c.lineWidth = 8;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(21, -33);
  c.quadraticCurveTo(38, -28, 37, -56);
  c.stroke();
  disc(c, 42, -58, 8, colour, 5);
  line(c, [[37, -60], [35, -66]], colour, 3);
  line(c, [[-25, -34], [-29, -20]], colour, 2.4);
  if (rider) {
    shape(c, [[-13, -50], [6, -50], [9, -40], [-16, -40]], '#b23f3a');
    shape(c, [[-11, -51], [-6, -69], [4, -69], [6, -51]], rider);
    disc(c, -1, -74, 5.5, '#3a1f35');
    line(c, [[0, -63], [16, -54]], rider, 3.4);
  }
  c.restore();
}

function camels(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#3d2a5c', '#a6456b', '#ec7357', '#ffc368']);
  stars(c, w, 60, 25, 9);
  glow(c, 232, 168, 170, '255,214,130', 0.9);
  disc(c, 232, 170, 56, '#ffe6a3');
  for (const [y, x, l] of [[150, 150, 110], [166, 230, 130], [180, 120, 90]] as const) box(c, x, y, l, 3.5, 'rgba(214,92,86,.65)', 2);
  land(c, [[0, 186], [80, 160], [170, 196], [290, 184], [400, 164]], h, '#b9525a');
  land(c, [[0, 204], [100, 214], [230, 190], [330, 214], [400, 206]], h, '#8a3656');
  const front = c.createLinearGradient(0, 215, 0, h);
  front.addColorStop(0, '#63274c');
  front.addColorStop(1, '#35193c');
  land(c, [[0, 262], [110, 228], [250, 252], [400, 236]], h, front);
  camel(c, 92, 236, 1.05, '#3a1f35', '#2f7f7a');
  camel(c, 188, 242, 1.2, '#35193c', '#e0a53a');
  camel(c, 292, 244, 0.95, '#3a1f35', null);
  line(c, [[136, 175], [152, 196], [166, 186]], '#35193c', 1.2);
  line(c, [[238, 172], [262, 198], [282, 190]], '#35193c', 1.2);
  for (const x of [70, 176, 304]) line(c, [[x, 264 + (x % 7)], [x + 26, 268]], 'rgba(255,170,110,.18)', 2);
}

function lantern(c: Ctx, x: number, y: number, s: number) {
  line(c, [[x, 0], [x, y - 20 * s]], '#3a2024', 1.4);
  glow(c, x, y, 46 * s, '255,196,92', 0.75);
  shape(c, [[x, y - 24 * s], [x + 12 * s, y - 10 * s], [x - 12 * s, y - 10 * s]], '#4a2a26');
  shape(c, [[x - 11 * s, y - 10 * s], [x + 11 * s, y - 10 * s], [x + 7 * s, y + 14 * s], [x - 7 * s, y + 14 * s]], '#ffcf6a');
  for (const dx of [-11, 0, 11]) line(c, [[x + dx * s, y - 10 * s], [x + dx * 0.64 * s, y + 14 * s]], '#4a2a26', 1.8 * s);
  shape(c, [[x - 8 * s, y + 14 * s], [x + 8 * s, y + 14 * s], [x, y + 23 * s]], '#4a2a26');
}

function medina(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#c9603f', '#d9764a', '#b9553f']);
  // Zigzags of tile along the top of the gate.
  box(c, 0, 34, w, 26, '#1f6f72');
  for (let x = 0; x < w; x += 20) shape(c, [[x, 56], [x + 10, 38], [x + 20, 56]], '#e8c36a');
  for (let x = 4; x < w; x += 30) shape(c, [[x, 22], [x + 11, 8], [x + 22, 22]], '#d9764a');
  box(c, 36, 74, 228, 306, '#e8a06a', 4);
  arch(c, 150, 372, 214, 280, '#1f6f72');
  arch(c, 150, 372, 188, 258, '#f0d29a');
  const beyond = c.createLinearGradient(0, 140, 0, 372);
  beyond.addColorStop(0, '#34315f');
  beyond.addColorStop(0.6, '#c9696a');
  beyond.addColorStop(1, '#f7b469');
  arch(c, 150, 372, 164, 234, beyond);
  stars(c, 110, 60, 0, 1);
  for (const [x, y] of [[120, 188], [170, 176], [186, 206], [132, 214]] as const) disc(c, x, y, 1.2, '#fff1cf');
  // The street behind: houses and a tower.
  box(c, 138, 208, 24, 112, '#7a3f5a');
  box(c, 134, 204, 32, 6, '#7a3f5a');
  box(c, 144, 190, 12, 16, '#7a3f5a');
  disc(c, 150, 186, 3.2, '#e8c36a');
  arch(c, 150, 244, 10, 20, '#ffcf6a');
  box(c, 82, 268, 46, 104, '#8d4560');
  box(c, 176, 252, 46, 120, '#80405c');
  for (const [x, y] of [[92, 290], [110, 312], [188, 278], [198, 310]] as const) arch(c, x, y, 9, 16, '#ffcf6a');
  shape(c, [[68, 372], [128, 318], [172, 318], [232, 372]], '#d98a5e');
  shape(c, [[137, 318], [141, 296], [147, 296], [149, 318]], '#2f2038');
  disc(c, 144, 291, 4.5, '#2f2038');
  box(c, 0, 372, w, h - 372, '#8a3f35');
  for (let x = 6; x < w; x += 26) box(c, x, 380 + (x % 3) * 3, 20, 7, '#a9533f', 3);
  // Pots by the gate.
  for (const x of [22, 278]) {
    shape(c, [[x - 15, 342], [x + 15, 342], [x + 9, 374], [x - 9, 374]], '#1f5f6a');
    for (let i = -2; i <= 2; i++) disc(c, x + i * 6, 332 - (2 - Math.abs(i)) * 6, 9, '#2e5a44');
  }
  lantern(c, 62, 130, 1.1);
  lantern(c, 238, 130, 1.1);
  lantern(c, 150, 116, 0.85);
}

function tea(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#1f5f66', '#247078', '#1b4f5c']);
  for (let y = 24; y < 230; y += 46)
    for (let x = 20; x < w + 20; x += 46) {
      for (const turn of [0, Math.PI / 4]) {
        c.save();
        c.translate(x, y);
        c.rotate(turn);
        box(c, -9, -9, 18, 18, 'rgba(238,214,160,.2)');
        c.restore();
      }
      disc(c, x, y, 4, 'rgba(230,140,90,.55)');
    }
  glow(c, 90, 120, 220, '255,220,160', 0.4);
  box(c, 0, 250, w, h - 250, '#b9604a');
  for (let y = 262; y < h; y += 18) line(c, [[0, y], [w, y]], 'rgba(255,214,170,.18)', 3);
  disc(c, 150, 312, 140, 'rgba(60,20,20,.3)', 46);
  disc(c, 150, 304, 136, '#c99b45', 46);
  disc(c, 150, 301, 122, '#e8c36a', 39);
  // The tajine: a glazed cone on its dish.
  disc(c, 108, 290, 70, '#7a2f28', 17);
  disc(c, 108, 284, 66, '#d9764a', 15);
  c.fillStyle = '#b8483a';
  c.beginPath();
  c.moveTo(48, 283);
  c.bezierCurveTo(56, 250, 88, 236, 96, 186);
  c.lineTo(120, 186);
  c.bezierCurveTo(128, 236, 160, 250, 168, 283);
  c.bezierCurveTo(140, 296, 76, 296, 48, 283);
  c.fill();
  disc(c, 108, 184, 15, '#8a2f28', 7);
  disc(c, 108, 181, 9, '#d9764a', 5);
  line(c, [[76, 268], [92, 240], [98, 210]], 'rgba(255,220,190,.5)', 6);
  for (let x = 62; x < 160; x += 16) shape(c, [[x, 282], [x + 8, 270], [x + 16, 282], [x + 8, 290]], '#f0d29a');
  // The silver pot, pouring nothing, waiting.
  shape(c, [[196, 290], [236, 290], [226, 278], [206, 278]], '#8f9aa0');
  disc(c, 216, 252, 30, '#c7d0d2', 29);
  shape(c, [[190, 236], [242, 236], [228, 214], [204, 214]], '#dfe6e4');
  disc(c, 216, 213, 13, '#aab5b9', 8);
  disc(c, 216, 201, 5, '#aab5b9');
  line(c, [[192, 250], [172, 240], [162, 216]], '#aab5b9', 7);
  c.strokeStyle = '#8f9aa0';
  c.lineWidth = 6;
  c.beginPath();
  c.arc(243, 248, 18, -1.3, 1.5);
  c.stroke();
  disc(c, 205, 243, 6, 'rgba(255,255,255,.75)', 14);
  // Two glasses of mint tea.
  for (const [x, y] of [[160, 318], [238, 320]] as const) {
    shape(c, [[x - 15, y - 38], [x + 15, y - 38], [x + 11, y], [x - 11, y]], 'rgba(226,246,236,.55)');
    shape(c, [[x - 13, y - 26], [x + 13, y - 26], [x + 10, y - 2], [x - 10, y - 2]], '#cf8f34');
    line(c, [[x - 14, y - 31], [x + 14, y - 31]], '#e8c36a', 2.5);
    for (const [dx, dy, r] of [[-4, -38, 8], [6, -41, 7], [0, -47, 6]] as const) disc(c, x + dx, y + dy, r, '#4f8a4a', r * 0.6);
  }
  c.strokeStyle = 'rgba(255,248,232,.5)';
  c.lineWidth = 3.5;
  c.lineCap = 'round';
  for (const [x, y] of [[104, 165], [164, 270], [234, 268]] as const) {
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x - 16, y - 20, x + 16, y - 34, x, y - 58);
    c.stroke();
  }
  for (const [x, y] of [[96, 372], [130, 366], [190, 376]] as const) disc(c, x, y, 11, '#4f8a4a', 5);
}

function balloon(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#4a5a8e', '#8f8fb4', '#f2b79a', '#ffdfae']);
  stars(c, w, 80, 18, 21);
  glow(c, 66, 292, 150, '255,226,170', 0.9);
  disc(c, 66, 296, 30, '#fff0c0');
  land(c, [[0, 300], [70, 280], [150, 306], [230, 276], [300, 292]], h, '#a5768a');
  land(c, [[0, 326], [90, 314], [180, 334], [300, 310]], h, '#b9725e');
  land(c, [[0, 356], [120, 342], [220, 366], [300, 350]], h, '#8d5049');
  const r = seeded(33);
  for (let i = 0; i < 46; i++) {
    const [x, y] = [r() * w, 342 + r() * 54];
    const s = 2 + r() * 8;
    disc(c, x, y, s, '#6d3c3f', s * 0.55);
    disc(c, x - s * 0.25, y - s * 0.2, s * 0.65, '#c98a68', s * 0.3);
  }
  // Envelope in gores.
  c.save();
  c.beginPath();
  c.moveTo(158, 250);
  c.bezierCurveTo(110, 215, 64, 180, 64, 126);
  c.bezierCurveTo(64, 72, 106, 36, 160, 36);
  c.bezierCurveTo(214, 36, 256, 72, 256, 126);
  c.bezierCurveTo(256, 180, 208, 215, 162, 250);
  c.closePath();
  c.fillStyle = '#d9503f';
  c.fill();
  c.clip();
  disc(c, 160, 140, 72, '#f0c65a', 122);
  disc(c, 160, 140, 45, '#2f8a86', 120);
  disc(c, 160, 140, 17, '#f6ead0', 118);
  box(c, 50, 150, 220, 14, 'rgba(120,40,50,.55)');
  glow(c, 90, 90, 130, '255,240,200', 0.55);
  glow(c, 260, 200, 120, '70,20,60', 0.45);
  c.restore();
  for (const x of [146, 174]) line(c, [[x === 146 ? 150 : 170, 250], [x, 272]], '#4a2a26', 1.3);
  glow(c, 160, 258, 20, '255,190,80', 0.95);
  box(c, 143, 272, 34, 24, '#8a5a34', 4);
  box(c, 141, 270, 38, 5, '#5f3a24', 2);
  for (const x of [151, 161, 170]) disc(c, x, 266, 4, '#3a2438');
  // A second one, far away.
  disc(c, 252, 252, 14, '#e8785a', 17);
  disc(c, 252, 252, 5, '#f6ead0', 17);
  box(c, 248, 274, 8, 6, '#5f3a24', 1);
}

function buggy(c: Ctx, x: number, y: number, s: number, body: string) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  disc(c, 0, 1, 52, 'rgba(70,25,20,.35)', 7);
  line(c, [[-28, -24], [-18, -50], [18, -50], [30, -26]], '#2a2026', 4.5);
  line(c, [[2, -50], [6, -24]], '#2a2026', 3.5);
  shape(c, [[-44, -14], [-36, -28], [24, -30], [46, -22], [44, -12]], body);
  disc(c, -5, -36, 7, '#2a2026');
  disc(c, -5, -41, 7.5, '#f6ead0', 6);
  line(c, [[-4, -30], [12, -30]], '#2a2026', 4);
  disc(c, 45, -22, 3.5, '#ffe8a8');
  for (const wx of [-30, 32]) {
    disc(c, wx, -12, 14, '#2a2026');
    disc(c, wx, -12, 6, '#d8c3a4');
  }
  c.restore();
}

function buggies(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#6fb1bd', '#c7dcc0', '#fbdc98', '#f5ae6c']);
  glow(c, 320, 80, 120, '255,240,190', 0.9);
  disc(c, 320, 80, 24, '#fff3cc');
  land(c, [[0, 148], [80, 120], [180, 150], [280, 112], [400, 140]], h, '#b0778a');
  land(c, [[0, 170], [120, 150], [250, 178], [400, 156]], h, '#d98a5c');
  land(c, [[0, 200], [140, 214], [280, 194], [400, 216]], h, '#e9a868');
  land(c, [[0, 254], [170, 240], [400, 262]], h, '#c97a4e');
  const r = seeded(5);
  const dust = (x: number, y: number, s: number) => {
    for (let i = 0; i < 26; i++) {
      const far = r();
      disc(c, x - far * 120 * s, y - 8 * s - r() * 34 * s * (0.3 + far), (6 + far * 20) * s, `rgba(255,${214 + Math.round(r() * 24)},170,${0.5 - far * 0.32})`);
    }
  };
  dust(218, 190, 0.6);
  buggy(c, 232, 190, 0.6, '#2f7f7a');
  dust(330, 232, 0.85);
  buggy(c, 336, 232, 0.85, '#e0a53a');
  dust(170, 274, 1.3);
  buggy(c, 186, 272, 1.35, '#d9503f');
  for (let i = 0; i < 40; i++) disc(c, r() * w, 250 + r() * 48, 1 + r() * 2.4, '#8a4a3a');
  palm(c, 374, 182, 62, 6, '#3d5a48');
}

function birthday(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#141a3c', '#232250', '#3a2a58']);
  stars(c, w, 150, 60, 12);
  disc(c, 244, 54, 19, '#f6e8c0');
  disc(c, 253, 48, 17, '#1a1e44');
  palm(c, 26, 250, 180, 14, '#0f1330');
  palm(c, 284, 260, 150, -18, '#10142f');
  // A string of little lamps.
  for (const [y, sag] of [[86, 34], [128, 26]] as const) {
    c.strokeStyle = '#0e1028';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(0, y);
    c.quadraticCurveTo(150, y + sag * 2, 300, y - 6);
    c.stroke();
    for (let t = 0.06; t < 1; t += 0.105) {
      const x = 300 * t;
      const ly = y * (1 - t) ** 2 + (y + sag * 2) * 2 * t * (1 - t) + (y - 6) * t * t + 4;
      glow(c, x, ly, 14, '255,200,100', 0.8);
      disc(c, x, ly, 2.6, '#ffe6a3');
    }
  }
  glow(c, 150, 262, 190, '255,166,80', 0.55);
  const cloth = c.createLinearGradient(0, 282, 0, h);
  cloth.addColorStop(0, '#f1c99a');
  cloth.addColorStop(0.25, '#b9604a');
  cloth.addColorStop(1, '#3a1d34');
  shape(c, [[24, 282], [276, 282], [318, h], [-18, h]], cloth as unknown as string);
  // The cake, on its stand.
  shape(c, [[132, 306], [168, 306], [158, 288], [142, 288]], '#c99b45');
  disc(c, 150, 286, 62, '#e8c36a', 9);
  box(c, 100, 244, 100, 40, '#f7e7d2', 7);
  box(c, 118, 214, 64, 32, '#f7e7d2', 7);
  for (let x = 104; x < 200; x += 16) disc(c, x + 4, 250, 8, '#c9546a', 9);
  for (let x = 122; x < 178; x += 14) disc(c, x + 4, 219, 7, '#c9546a', 8);
  for (let x = 106; x < 200; x += 12) disc(c, x, 281, 4, '#e8a0a0');
  for (const [x, y] of [[126, 214], [138, 210], [150, 214], [162, 210], [174, 214], [108, 244], [192, 244]] as const) {
    box(c, x - 1.8, y - 22, 3.6, 22, x % 24 ? '#7fc3c0' : '#f0a0a8');
    glow(c, x, y - 28, 22, '255,200,90', 0.85);
    disc(c, x, y - 28, 3.2, '#fff1b8', 6.5);
  }
  // Plates, glasses and hands of friends stay out: the places are set.
  for (const [x, y] of [[54, 322], [246, 322], [72, 368], [228, 368]] as const) {
    disc(c, x, y, 30, '#f4e3cc', 10);
    disc(c, x, y, 18, '#e2c6a8', 5.5);
    shape(c, [[x + 27, y - 30], [x + 41, y - 30], [x + 37, y - 6], [x + 31, y - 6]], 'rgba(255,190,110,.75)');
  }
  for (const x of [34, 266]) {
    shape(c, [[x - 9, 294], [x + 9, 294], [x + 6, 272], [x - 6, 272]], '#c99b45');
    glow(c, x, 265, 28, '255,200,90', 0.8);
    disc(c, x, 266, 3.4, '#fff1b8', 7);
  }
}

function storm(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#232a44', '#3d4a66', '#6d7686', '#c49a74']);
  glow(c, 230, 300, 170, '255,206,130', 0.55);
  for (const [x, y, rx, colour] of [[60, 66, 90, '#333c58'], [170, 46, 110, '#2b3350'], [270, 92, 80, '#3a4460'], [110, 108, 84, '#465070'], [220, 120, 90, '#3f4968']] as const) {
    disc(c, x, y, rx, colour, rx * 0.42);
    disc(c, x + rx * 0.3, y - rx * 0.22, rx * 0.55, colour, rx * 0.36);
  }
  glow(c, 188, 180, 110, '226,224,255', 0.55);
  const bolt: Points = [[190, 126], [166, 196], [188, 196], [160, 268], [176, 268], [152, 330]];
  line(c, bolt, 'rgba(214,210,255,.45)', 9);
  line(c, bolt, '#fdf6dc', 3);
  line(c, [[166, 196], [140, 228], [146, 252]], '#e9e4ff', 1.6);
  const r = seeded(77);
  for (let i = 0; i < 170; i++) {
    const [x, y] = [r() * (w + 60), 110 + r() * 260];
    line(c, [[x, y], [x - 8, y + 20]], `rgba(214,228,246,${0.12 + r() * 0.3})`, 1);
  }
  land(c, [[0, 318], [90, 298], [190, 328], [300, 308]], h, '#4a3a52');
  box(c, 210, 284, 62, 40, '#6d4450');
  box(c, 206, 280, 70, 7, '#553544');
  arch(c, 228, 320, 14, 24, '#ffcf7a');
  arch(c, 254, 320, 14, 24, '#ffcf7a');
  land(c, [[0, 346], [130, 366], [230, 342], [300, 356]], h, '#2b2540');
  palm(c, 58, 366, 190, 44, '#161a30', 0.9);
  palm(c, 112, 362, 118, 24, '#1d2038', 0.8);
  palm(c, 282, 368, 96, 22, '#1a1d34', 0.8);
  for (let i = 0; i < 9; i++) box(c, 20 + i * 31 + r() * 12, 372 + r() * 18, 26, 2, 'rgba(255,214,150,.3)', 1);
}

function plane(c: Ctx, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  shape(c, [[-58, -2], [-76, -34], [-62, -34], [-38, -8]], '#d9503f');
  c.fillStyle = '#f7efe2';
  c.beginPath();
  c.moveTo(-64, -8);
  c.lineTo(44, -10);
  c.quadraticCurveTo(76, -6, 76, 3);
  c.quadraticCurveTo(70, 12, 48, 12);
  c.lineTo(-44, 10);
  c.closePath();
  c.fill();
  for (let i = -38; i < 46; i += 9) disc(c, i, -1, 2.2, '#4a6a88');
  shape(c, [[54, -8], [64, -5], [66, -2], [54, -2]], '#4a6a88');
  shape(c, [[-6, 4], [22, 3], [-24, 36], [-36, 36]], '#cfc0c4');
  shape(c, [[-48, 2], [-36, 2], [-62, 16], [-70, 16]], '#cfc0c4');
  disc(c, -1, 19, 12, '#b9a8b2', 6);
  c.restore();
}

function airport(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#34467a', '#8a78a8', '#ee9c8c', '#ffd6a0']);
  stars(c, w, 90, 22, 31);
  glow(c, 110, 206, 150, '255,224,160', 0.95);
  disc(c, 110, 210, 34, '#fff0c2');
  for (const [x, y, l] of [[190, 88, 110], [60, 122, 80], [250, 156, 130]] as const) box(c, x, y, l, 6, 'rgba(255,196,180,.5)', 3);
  land(c, [[0, 208], [90, 192], [190, 210], [300, 188], [400, 204]], h, '#8d6a8c');
  // Tower and hall.
  box(c, 326, 130, 14, 90, '#4a4468');
  shape(c, [[314, 132], [352, 132], [346, 112], [320, 112]], '#4a4468');
  box(c, 320, 117, 26, 10, '#ffd98a');
  line(c, [[333, 112], [333, 98]], '#4a4468', 2);
  disc(c, 333, 97, 2.4, '#ff8a70');
  box(c, 240, 190, 132, 32, '#5a5178', 4);
  for (let x = 248; x < 364; x += 14) box(c, x, 198, 9, 14, '#ffd98a', 2);
  box(c, 0, 220, w, h - 220, '#5d5472');
  box(c, 0, 236, w, 38, '#474060');
  for (let x = 6; x < w; x += 44) box(c, x, 254, 24, 3.5, '#f6e3c0', 2);
  for (let x = 14; x < w; x += 36) {
    glow(c, x, 280, 9, '255,206,110', 0.9);
    disc(c, x, 280, 2, '#ffe8a8');
  }
  c.save();
  c.translate(166, 140);
  c.rotate(-0.21);
  line(c, [[-80, 3], [-190, 8]], 'rgba(255,240,230,.45)', 6);
  plane(c, 0, 0, 1.25);
  c.restore();
}

const SWEATERS = ['#e4572e', '#17bebb', '#ffc914', '#76b041', '#a05cdc', '#f28cb1'];
const HAIR = ['#2a1a20', '#4a2c22', '#1e1620', '#6d4428', '#33202a', '#16121c'];

// Six from behind, close together.
function friend(c: Ctx, x: number, y: number, s: number, i: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  disc(c, 8, 2, 26, 'rgba(40,14,30,.3)', 5);
  for (const dx of [-13, 3]) box(c, dx, -46, 10, 48, '#3a2c48', 4);
  c.fillStyle = SWEATERS[i]!;
  c.beginPath();
  c.moveTo(-20, -42);
  c.quadraticCurveTo(-24, -84, -12, -94);
  c.quadraticCurveTo(0, -101, 12, -94);
  c.quadraticCurveTo(24, -84, 20, -42);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(60,20,60,.22)';
  c.beginPath();
  c.moveTo(3, -98);
  c.quadraticCurveTo(24, -86, 20, -42);
  c.lineTo(5, -42);
  c.closePath();
  c.fill();
  line(c, [[-16, -86], [-22, -54]], SWEATERS[i]!, 9);
  line(c, [[16, -86], [22, -54]], SWEATERS[i]!, 9);
  disc(c, 0, -106, 12, HAIR[i]!);
  if (i === 1) disc(c, 0, -118, 7, HAIR[i]!);
  if (i === 3) shape(c, [[-12, -108], [12, -108], [15, -90], [-15, -90]], HAIR[i]!);
  if (i === 4) box(c, -10, -121, 20, 10, '#c9443a', 3);
  if (i === 5) for (let k = -2; k <= 2; k++) disc(c, k * 5.5, -114 + Math.abs(k) * 2, 5.5, HAIR[i]!);
  line(c, [[-11, -97], [11, -97]], 'rgba(255,214,150,.35)', 1.5);
  c.restore();
}

function atlas(c: Ctx, w: number, h: number) {
  sky(c, w, h, ['#35417a', '#8d6298', '#f08f72', '#ffd190']);
  stars(c, w, 70, 30, 41);
  glow(c, 200, 142, 190, '255,222,160', 0.85);
  disc(c, 200, 138, 30, '#fff0c0');
  // The Atlas, with its snow catching the light.
  shape(c, [[0, 172], [46, 112], [70, 132], [112, 84], [160, 150], [196, 132], [224, 156], [286, 80], [330, 130], [356, 114], [400, 150], [400, h], [0, h]], '#8a648e');
  for (const [x, y, s] of [[112, 84, 1], [286, 80, 1.15], [46, 112, 0.65], [356, 114, 0.6]] as const)
    shape(c, [[x, y], [x + 22 * s, y + 30 * s], [x + 10 * s, y + 24 * s], [x + 2 * s, y + 34 * s], [x - 8 * s, y + 22 * s], [x - 22 * s, y + 29 * s]], '#ffe9dc');
  land(c, [[0, 168], [70, 148], [150, 180], [250, 158], [330, 176], [400, 156]], h, '#a8607a');
  land(c, [[0, 190], [110, 176], [220, 200], [320, 182], [400, 194]], h, '#c97862');
  const r = seeded(8);
  for (let i = 0; i < 60; i++) {
    const [x, y] = [r() * w, 190 + r() * 34];
    disc(c, x, y, 2 + r() * 3.5, '#6d5a55', 2 + r() * 2);
  }
  for (const [x, tall] of [[34, 48], [62, 32], [362, 44]] as const) palm(c, x, 222, tall, 4, '#4a3a55');
  land(c, [[0, 238], [120, 222], [280, 232], [400, 220]], h, '#e09a68');
  land(c, [[0, 280], [140, 262], [300, 278], [400, 260]], h, '#a8584a');
  const places = [[92, 1.02], [134, 1.12], [178, 0.98], [221, 1.16], [265, 1.04], [307, 0.94]] as const;
  places.forEach(([x, s], i) => friend(c, x, 266 + (i % 2) * 5, s * 0.92, i));
  // Two arms around the neighbours.
  line(c, [[146, 192], [170, 188]], SWEATERS[1]!, 8);
  line(c, [[253, 196], [232, 184]], SWEATERS[4]!, 8);
}

export const MADE_PICTURES: readonly MadePicture[] = [
  print('villa', 4 / 3, villa),
  print('medina', 3 / 4, medina),
  print('road', 4 / 3, road),
  print('tea', 3 / 4, tea),
  print('camels', 4 / 3, camels),
  print('balloon', 3 / 4, balloon),
  print('buggies', 4 / 3, buggies),
  print('birthday', 3 / 4, birthday),
  print('airport', 4 / 3, airport),
  print('storm', 3 / 4, storm),
  print('atlas', 4 / 3, atlas),
];

export const drawGroup = (context: CanvasRenderingContext2D, w: number, h: number): void => MADE_PICTURES[MADE_PICTURES.length - 1]!.draw(context, w, h);
