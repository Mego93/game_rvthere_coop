// The great tent's lining, drawn in code: bands of zigzags and diamonds that repeat across and down.

const diamond = (context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string): void => {
  context.fillStyle = colour;
  context.beginPath();
  context.moveTo(x, y - h / 2);
  context.lineTo(x + w / 2, y);
  context.lineTo(x, y + h / 2);
  context.lineTo(x - w / 2, y);
  context.closePath();
  context.fill();
};

export function drawLining(context: CanvasRenderingContext2D): void {
  context.fillStyle = '#a8432f';
  context.fillRect(0, 0, 256, 256);
  const bands: [number, number, string][] = [[0, 40, '#7a2b22'], [56, 12, '#d9a441'], [128, 56, '#c2662d'], [200, 14, '#2f5d6e']];
  for (const [y, h, colour] of bands) {
    context.fillStyle = colour;
    context.fillRect(0, y, 256, h);
  }
  for (let x = 16; x < 256; x += 32) {
    diamond(context, x, 20, 24, 30, '#e8d3a2');
    diamond(context, x, 20, 10, 13, '#a8432f');
    diamond(context, x, 156, 28, 44, '#e8d3a2');
    diamond(context, x, 156, 14, 22, '#2f5d6e');
  }
  context.strokeStyle = '#e8d3a2';
  context.lineWidth = 4;
  for (const y of [96, 232]) {
    context.beginPath();
    for (let x = 0; x <= 256; x += 16) context.lineTo(x, y + ((x / 16) % 2 ? -10 : 10));
    context.stroke();
  }
}
