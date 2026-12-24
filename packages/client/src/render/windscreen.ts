// The steamed and streaming glass, drawn over the whole picture on a canvas of its own, small and stretched.

export const SHEET_SECONDS = 1.6;
const SIZE = { full: { width: 640, height: 360 }, lite: { width: 384, height: 216 } } as const;
// s for a wiped place to steam over again.
const REFOG_SECONDS = 3;
const SWEEP_SECONDS = 1.2;

export type GlassRole = 'driver' | 'passenger';

export interface Windscreen {
  element: HTMLCanvasElement;
  update(view: { steam: number; wiping: boolean; role: GlassRole; now: number }): void;
  // A puddle's water over the glass.
  splash(now: number): void;
  dispose(): void;
}

// How much the steam hides, 0..1. A passenger's glass is the side of it.
export const fogAt = (steam: number, role: GlassRole): number => (Math.min(100, Math.max(0, steam)) / 100) * (role === 'driver' ? 0.95 : 0.5);

// The patch the driver can always see through, the size of a hand, before the wheel.
export const clearPatch = (width: number, height: number) => ({ x: width * 0.38, y: height * 0.58, radius: height * 0.13 });

export const sheetAt = (since: number): number => (since < 0 || since > SHEET_SECONDS ? 0 : (1 - since / SHEET_SECONDS) ** 1.6);

export const wiperAngle = (now: number): number => Math.sin((now / SWEEP_SECONDS) * Math.PI * 2) * Math.PI * 0.42;

// Fixed places for the drops on the glass, as shares of its size.
const DROPS = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.618034) % 1, y: (i * 0.381966 * 1.7 + 0.13) % 1, r: 0.004 + ((i * 7) % 5) * 0.0016, fall: 0.02 + ((i * 11) % 7) * 0.012 }));

export function createWindscreen(doc: Document, opts: { lite: boolean }): Windscreen {
  const { width, height } = SIZE[opts.lite ? 'lite' : 'full'];
  const canvas = () => {
    const made = doc.createElement('canvas');
    made.width = width;
    made.height = height;
    return made;
  };
  const element = canvas();
  element.setAttribute('aria-hidden', 'true');
  Object.assign(element.style, { position: 'fixed', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', display: 'none' });
  // Where the arm has been: what is opaque here has no steam on it.
  const wiped = canvas();
  const out = element.getContext('2d');
  const marks = wiped.getContext('2d');
  let last: number | null = null;
  let wipedAt = -Infinity;
  let splashed = -Infinity;
  let angle = 0;

  const wipe = (now: number) => {
    if (!marks) return;
    const next = wiperAngle(now);
    const [px, py] = [width * 0.45, height * 1.12];
    marks.globalCompositeOperation = 'source-over';
    marks.strokeStyle = 'rgba(0,0,0,0.9)';
    marks.lineWidth = height * 0.2;
    marks.lineCap = 'round';
    // The strip the arm has crossed since the last picture, in three bands from near the hinge to the top.
    for (const reach of [0.4, 0.57, 0.74]) {
      marks.beginPath();
      marks.arc(px, py, height * reach, Math.min(angle, next) - Math.PI / 2 - 0.02, Math.max(angle, next) - Math.PI / 2 + 0.02);
      marks.stroke();
    }
    angle = next;
    wipedAt = now;
  };

  return {
    element,
    update({ steam, wiping, role, now }) {
      const passed = last === null ? 0 : Math.min(0.1, Math.max(0, now - last));
      last = now;
      const fog = fogAt(steam, role);
      const sheet = sheetAt(now - splashed);
      element.style.display = fog > 0.005 || sheet > 0 ? 'block' : 'none';
      if (element.style.display === 'none' || !out) {
        if (now - wipedAt > REFOG_SECONDS) marks?.clearRect(0, 0, width, height);
        return;
      }
      if (marks && passed > 0) {
        marks.globalCompositeOperation = 'destination-out';
        marks.fillStyle = `rgba(0,0,0,${Math.min(1, passed / REFOG_SECONDS)})`;
        marks.fillRect(0, 0, width, height);
      }
      if (wiping) wipe(now);
      else angle = wiperAngle(now);

      out.globalCompositeOperation = 'source-over';
      out.clearRect(0, 0, width, height);
      if (fog > 0) {
        // Thicker at the edges, as breath settles on cold glass.
        const mist = out.createRadialGradient(width / 2, height / 2, height * 0.2, width / 2, height / 2, width * 0.62);
        mist.addColorStop(0, `rgba(190,200,210,${fog * 0.93})`);
        mist.addColorStop(1, `rgba(214,222,230,${Math.min(0.97, fog * 1.06)})`);
        out.fillStyle = mist;
        out.fillRect(0, 0, width, height);
        out.globalCompositeOperation = 'destination-out';
        out.drawImage(wiped, 0, 0);
        if (role === 'driver') {
          const { x, y, radius } = clearPatch(width, height);
          const hand = out.createRadialGradient(x, y, radius * 0.6, x, y, radius * 1.25);
          hand.addColorStop(0, 'rgba(0,0,0,1)');
          hand.addColorStop(1, 'rgba(0,0,0,0)');
          out.fillStyle = hand;
          out.fillRect(x - radius * 1.3, y - radius * 1.3, radius * 2.6, radius * 2.6);
        }
        out.globalCompositeOperation = 'source-over';
      }
      // Drops crawl down the glass and gather again at the top.
      out.fillStyle = 'rgba(215,232,255,0.5)';
      for (const drop of DROPS) {
        const y = ((drop.y + now * drop.fall) % 1) * height;
        out.beginPath();
        out.ellipse(drop.x * width, y, drop.r * height, drop.r * height * 1.5, 0, 0, Math.PI * 2);
        out.fill();
      }
      if (sheet > 0) {
        out.fillStyle = `rgba(160,190,220,${sheet * 0.8})`;
        out.fillRect(0, 0, width, height);
        // Runs of water sliding off.
        out.strokeStyle = `rgba(232,244,255,${sheet * 0.45})`;
        out.lineCap = 'round';
        const slid = (now - splashed) / SHEET_SECONDS;
        for (let i = 0; i < 46; i++) {
          const x = ((i * 0.618034) % 1) * width;
          const end = (slid * (1.1 + (i % 4) * 0.35) + ((i * 7) % 11) * 0.1 - 0.25) * height;
          out.lineWidth = width * (0.003 + (i % 3) * 0.0035);
          out.beginPath();
          out.moveTo(x, end - height * (0.12 + (i % 5) * 0.06));
          out.quadraticCurveTo(x + Math.sin(i * 2.7) * width * 0.02, end - height * 0.08, x + Math.sin(i * 1.3) * width * 0.008, end);
          out.stroke();
        }
      }
      if (wiping) {
        // The arm and its cloth.
        out.save();
        out.translate(width * 0.45, height * 1.12);
        out.rotate(angle);
        out.fillStyle = 'rgba(30,28,34,0.92)';
        out.fillRect(-width * 0.012, -height * 0.72, width * 0.024, height * 0.72);
        out.fillStyle = 'rgba(232,200,90,0.95)';
        out.beginPath();
        out.ellipse(0, -height * 0.74, width * 0.045, height * 0.055, 0, 0, Math.PI * 2);
        out.fill();
        out.restore();
      }
    },
    splash(now) {
      splashed = now;
    },
    dispose() {
      element.remove();
    },
  };
}
