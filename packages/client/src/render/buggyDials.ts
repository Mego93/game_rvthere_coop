// What is painted on the buggy's instruments: two dials, the trail screen, the name plate and the warning lights, on one sheet of our own drawing.

export const DIAL_SHEET = { width: 512, height: 512 };
export type DialPart = 'speed' | 'revs' | 'screen' | 'plate' | 'lights';
// Each part's place on the sheet, in pixels from the top left.
export const DIAL_CELLS: Record<DialPart, { x: number; y: number; w: number; h: number }> = {
  speed: { x: 0, y: 0, w: 256, h: 256 },
  revs: { x: 256, y: 0, w: 256, h: 256 },
  screen: { x: 0, y: 256, w: 320, h: 200 },
  plate: { x: 320, y: 256, w: 192, h: 48 },
  lights: { x: 320, y: 312, w: 192, h: 48 },
};

// km/h at the end of the speed dial: past the buggy's top speed.
export const DIAL_KMH = 160;
// The needles sweep three quarters of a turn, clockwise from the lower left; 0 points up.
const SWEEP = Math.PI * 1.5;
export const needleAngle = (share: number): number => SWEEP / 2 - SWEEP * Math.min(1, Math.max(0, share));
// The fuel hand's share of its own short arc under the revs.
export const FUEL_SWEEP = Math.PI * 0.34;
export const fuelAngle = (share: number): number => Math.PI + FUEL_SWEEP / 2 - FUEL_SWEEP * (1 - Math.min(1, Math.max(0, share)));

const LIME = '#c9e31c';
const CYAN = '#2cc3e6';
const PALE = '#f1f3ee';
const RED = '#ff4b33';

type Pen = CanvasRenderingContext2D;

// A point on a dial for a needle's angle (counter-clockwise from up).
const on = (angle: number, r: number): [number, number] => [128 - Math.sin(angle) * r, 128 - Math.cos(angle) * r];

function dial(g: Pen, marks: number, minor: number, label: (i: number) => string, unit: string, redFrom: number): void {
  const back = g.createRadialGradient(128, 110, 10, 128, 128, 128);
  back.addColorStop(0, '#23272c');
  back.addColorStop(1, '#0b0c0e');
  g.fillStyle = back;
  g.fillRect(0, 0, 256, 256);
  g.lineCap = 'butt';
  for (let i = 0; i <= marks * minor; i++) {
    const share = i / (marks * minor);
    const major = i % minor === 0;
    g.strokeStyle = share >= redFrom ? RED : major ? PALE : '#9aa39a';
    g.lineWidth = major ? 6 : 3;
    g.beginPath();
    g.moveTo(...on(needleAngle(share), 118));
    g.lineTo(...on(needleAngle(share), major ? 98 : 107));
    g.stroke();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 25px sans-serif';
  for (let i = 0; i <= marks; i++) {
    g.fillStyle = i / marks >= redFrom ? RED : PALE;
    g.fillText(label(i), ...on(needleAngle(i / marks), 78));
  }
  g.fillStyle = LIME;
  g.font = 'bold 18px sans-serif';
  g.fillText(unit, 128, 90);
}

function fuelArc(g: Pen): void {
  g.lineWidth = 7;
  for (let i = 0; i < 8; i++) {
    g.strokeStyle = i < 2 ? RED : CYAN;
    g.beginPath();
    g.moveTo(...on(fuelAngle((i + 0.1) / 8), 100));
    g.lineTo(...on(fuelAngle((i + 0.9) / 8), 100));
    g.stroke();
  }
  g.fillStyle = PALE;
  g.font = 'bold 17px sans-serif';
  g.fillText('E', ...on(fuelAngle(0) + 0.17, 100));
  g.fillText('F', ...on(fuelAngle(1) - 0.17, 100));
}

function screen(g: Pen): void {
  g.fillStyle = '#0d1a1f';
  g.fillRect(0, 0, 320, 200);
  // The land's height lines, then the trail through its gates.
  g.lineWidth = 2;
  g.strokeStyle = '#1d3a40';
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    for (let x = 0; x <= 320; x += 8) g.lineTo(x, 20 + k * 30 + 16 * Math.sin(x / 47 + k * 1.3) + 8 * Math.sin(x / 19 + k));
    g.stroke();
  }
  const trail = new Path2D('M150 190C150 160 118 150 122 122S190 100 196 74S168 44 184 14');
  g.lineCap = 'round';
  g.strokeStyle = '#0a0f10';
  g.lineWidth = 13;
  g.stroke(trail);
  g.strokeStyle = LIME;
  g.lineWidth = 7;
  g.stroke(trail);
  g.fillStyle = PALE;
  for (const [x, y] of [[122, 122], [196, 74]] as const) {
    g.beginPath();
    g.arc(x, y, 6, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = CYAN;
  g.fill(new Path2D('M150 142L164 180L150 171L136 180Z'));
  g.fillStyle = 'rgba(5,9,11,0.8)';
  g.fillRect(0, 0, 320, 30);
  g.fillStyle = PALE;
  g.textBaseline = 'middle';
  g.font = 'bold 18px sans-serif';
  g.textAlign = 'left';
  g.fillText('AGAFAY', 12, 16);
  g.textAlign = 'right';
  g.fillStyle = LIME;
  g.fillText('4x4', 308, 16);
}

function plate(g: Pen): void {
  g.fillStyle = '#0e0f11';
  g.fillRect(0, 0, 192, 48);
  g.fillStyle = '#e8ebe4';
  g.font = 'italic bold 24px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('MAHARIK', 80, 25);
  g.fillStyle = LIME;
  g.fillText('RR', 164, 25);
}

function lights(g: Pen): void {
  g.fillStyle = '#0a0b0c';
  g.fillRect(0, 0, 192, 48);
  for (const [i, colour] of ['#35d06a', '#2f8dff', '#e8a11c', '#5a1512'].entries()) {
    g.fillStyle = colour;
    g.beginPath();
    g.arc(30 + i * 44, 24, 11, 0, Math.PI * 2);
    g.fill();
  }
}

export function drawDials(g: Pen): void {
  g.scale(g.canvas.width / DIAL_SHEET.width, g.canvas.height / DIAL_SHEET.height);
  const draw: Record<DialPart, (pen: Pen) => void> = {
    speed: (pen) => dial(pen, 8, 4, (i) => String((i * DIAL_KMH) / 8), 'km/h', 2),
    revs: (pen) => {
      dial(pen, 9, 2, (i) => String(i), 'x1000', 7.9 / 9);
      fuelArc(pen);
    },
    screen,
    plate,
    lights,
  };
  for (const [part, paint] of Object.entries(draw) as [DialPart, (pen: Pen) => void][]) {
    const cell = DIAL_CELLS[part];
    g.save();
    g.translate(cell.x, cell.y);
    g.beginPath();
    g.rect(0, 0, cell.w, cell.h);
    g.clip();
    paint(g);
    g.restore();
  }
}
