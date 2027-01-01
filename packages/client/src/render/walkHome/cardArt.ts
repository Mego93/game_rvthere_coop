import type { CreditCard } from './creditCards';

export const CARD_SIZE = { w: 1024, h: 896 };

const INK = '#22304a';
const FONT = '"Rubik Variable",system-ui,sans-serif';

function noise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seedOf = (text: string) => [...text].reduce((seed, letter) => (Math.imul(seed, 31) + letter.codePointAt(0)!) | 0, 7);

// Letter by letter, because Safari's canvas has no letterSpacing.
function spaced(context: CanvasRenderingContext2D, text: string, middle: number, y: number, gap: number): void {
  const letters = [...text];
  const widths = letters.map((letter) => context.measureText(letter).width);
  let x = middle - (widths.reduce((sum, width) => sum + width, 0) + gap * (letters.length - 1)) / 2;
  letters.forEach((letter, i) => {
    context.fillText(letter, x + widths[i]! / 2, y);
    x += widths[i]! + gap;
  });
}

function split(context: CanvasRenderingContext2D, line: string, width: number): string[] {
  if (context.measureText(line).width <= width || !line.includes(' ')) return [line];
  const words = line.split(' ');
  const halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  const longest = (pair: string[]) => Math.max(...pair.map((part) => context.measureText(part).width));
  return halves.reduce((best, pair) => (longest(pair) < longest(best) ? pair : best));
}

export function drawCard(context: CanvasRenderingContext2D, w: number, h: number, card: CreditCard): void {
  const unit = Math.min(w / CARD_SIZE.w, h / CARD_SIZE.h);
  const wide = w - 80 * unit;
  context.save();
  context.clearRect(0, 0, w, h);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = INK;

  const title = card.title.toUpperCase();
  const gap = 10 * unit;
  let size = 60 * unit;
  context.font = `600 ${size}px ${FONT}`;
  const titleWidth = context.measureText(title).width + gap * title.length;
  if (titleWidth > wide) size *= wide / titleWidth;
  const titleFont = `600 ${size}px ${FONT}`;

  const big = 150 * unit;
  // A lone sentence may take two lines; names in a list stay whole.
  context.font = `700 ${96 * unit}px ${FONT}`;
  const lines = card.lines.length === 1 ? split(context, card.lines[0]!, wide) : card.lines;

  const head = 150 * unit;
  let each = Math.min(big, (h - head - 40 * unit) / (Math.max(1, lines.length) * 1.16));
  // One size for the whole card, the one its widest line allows.
  context.font = `700 ${each}px ${FONT}`;
  each *= Math.min(1, wide / Math.max(1, ...lines.map((line) => context.measureText(line).width)));
  const step = each * 1.16;
  const top = (h - head - step * lines.length) / 2;
  context.font = titleFont;
  spaced(context, title, w / 2, top + 48 * unit, gap);
  context.fillRect(w / 2 - 90 * unit, top + 100 * unit, 180 * unit, 7 * unit);
  context.font = `700 ${each}px ${FONT}`;
  lines.forEach((line, i) => {
    context.fillText(line, w / 2, top + head + step * (i + 0.5));
  });

  // Flaked paint and a few scratches, the same every time for the same card.
  const random = noise(seedOf(card.title + card.lines.join('|')));
  context.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2600; i++) {
    context.globalAlpha = 0.2 + random() * 0.5;
    context.beginPath();
    context.arc(random() * w, random() * h, (0.8 + random() ** 3 * 4) * unit, 0, Math.PI * 2);
    context.fill();
  }
  context.lineWidth = 1.5 * unit;
  context.strokeStyle = '#000';
  for (let i = 0; i < 60; i++) {
    const [x, y] = [random() * w, random() * h];
    context.globalAlpha = 0.25 + random() * 0.3;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + (random() - 0.5) * 90 * unit, y + (random() - 0.5) * 30 * unit);
    context.stroke();
  }
  context.restore();
}
