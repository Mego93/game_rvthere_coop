import { ARRIVAL_ROUTES, getCourse } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { DECK_TOP, buildingOf, terminalDoors, terminalFront } from './arrivalLayout';
import { AIRPORT_SIGN, FLAG_CELLS, LATTICE_TILE, airportSignView, arrivalFaces, drawAirportSign, latticeScreen } from './arrivalFaces';
import { groundYAt } from './dressMap';

const arrival = getCourse('arrival');
const faces = arrivalFaces(arrival);

const distToRoutes = (x: number, z: number) => {
  let best = Infinity;
  for (const route of ARRIVAL_ROUTES) {
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1]!;
      const b = route.points[i]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
    }
  }
  return best;
};

describe('the airport sign', () => {
  it('holds the Latin and the Arabic name, exactly, in the view it is drawn from', () => {
    const view = airportSignView();
    expect(view.lines.map((l) => l.text)).toEqual(['Aéroport Marrakech Menara', 'مطار مراكش المنارة']);
    expect(AIRPORT_SIGN.latin).toBe('Aéroport Marrakech Menara');
    expect(AIRPORT_SIGN.arabic).toBe('مطار مراكش المنارة');
    // The accent is one composed character, not an e and a loose accent.
    expect(AIRPORT_SIGN.latin).toBe(AIRPORT_SIGN.latin.normalize('NFC'));
    expect(view.lines.find((l) => l.text === AIRPORT_SIGN.arabic)!.rtl).toBe(true);
  });

  it('draws both strings, as they are, onto the canvas, and nothing that is a logo', () => {
    const drawn: { text: string; direction: string }[] = [];
    const context = new Proxy({ direction: 'ltr' } as Record<string, unknown>, {
      get: (target, key) => (key === 'fillText' ? (text: string) => drawn.push({ text, direction: String(target.direction) }) : key in target ? target[key as string] : () => undefined),
      set: (target, key, value) => {
        target[key as string] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    drawAirportSign(context, 2048, 396);
    expect(drawn.map((d) => d.text)).toEqual(['Aéroport Marrakech Menara', 'مطار مراكش المنارة']);
    expect(drawn[1]!.direction).toBe('rtl');
  });

  it('hangs over the centre exit, facing the forecourt, no wider than the canopy under it', () => {
    const [, centre] = terminalDoors(arrival);
    const [from, to] = centre!;
    expect(AIRPORT_SIGN.center.x).toBeCloseTo((from + to) / 2, 6);
    const front = terminalFront(arrival)[0]!.center.z;
    expect(AIRPORT_SIGN.center.z).toBeLessThan(front);
    expect(AIRPORT_SIGN.yaw).toBeCloseTo(Math.PI, 9);
    const canopy = faces.boxes.filter((b) => b.part === 'canopy' && b.x > from && b.x < to)[0]!;
    expect(AIRPORT_SIGN.width).toBeLessThanOrEqual(canopy.w);
    expect(AIRPORT_SIGN.center.y - AIRPORT_SIGN.height / 2).toBeGreaterThan(canopy.y);
  });
});

describe('terminal faces', () => {
  const doors = terminalDoors(arrival);
  const frontZ = terminalFront(arrival)[0]!.center.z;

  it('gives each of the three exits a canopy wider than the opening, over the head and outside the wall', () => {
    const canopies = faces.boxes.filter((b) => b.part === 'canopy');
    expect(canopies).toHaveLength(3);
    for (const [from, to] of doors) {
      const c = canopies.find((b) => b.x > from && b.x < to)!;
      expect(c.w).toBeGreaterThan(to - from);
      expect(c.y - c.h / 2).toBeGreaterThan(2.5);
      expect(c.z + c.d / 2).toBeLessThanOrEqual(frontZ);
    }
  });

  it('hangs a lattice of white diamonds along the whole front, over the exits and the flags, in front of the pillars and behind the sign', () => {
    const screen = latticeScreen(arrival);
    const { center, size } = buildingOf('terminal');
    expect(screen.x0).toBeLessThanOrEqual(center.x - size.x / 2 + 1);
    expect(screen.x1).toBeGreaterThanOrEqual(center.x + size.x / 2 - 1);
    const under = faces.boxes.filter((b) => ['fascia', 'pole'].includes(b.part) && b.z < frontZ && Math.abs(b.x) < size.x / 2).map((b) => b.y + b.h / 2);
    expect(screen.y0).toBeGreaterThanOrEqual(Math.max(...under));
    expect(screen.y1).toBeLessThanOrEqual(size.y + 0.1);
    for (const p of faces.boxes.filter((b) => b.part === 'pillar' && Math.abs(b.z - frontZ) < 1)) expect(screen.z).toBeLessThan(p.z - p.d / 2);
    expect(AIRPORT_SIGN.center.z).toBeLessThan(screen.z);
    // Whole diamonds only.
    expect((screen.x1 - screen.x0) / LATTICE_TILE.w % 1).toBeCloseTo(0, 6);
    expect((screen.y1 - screen.y0) / LATTICE_TILE.h % 1).toBeCloseTo(0, 6);
  });

  it('puts glass mullions and pillars on the walls, and never a pillar across an exit', () => {
    expect(faces.boxes.filter((b) => b.part === 'mullion').length).toBeGreaterThan(20);
    const pillars = faces.boxes.filter((b) => b.part === 'pillar');
    expect(pillars.length).toBeGreaterThanOrEqual(8);
    for (const p of pillars) {
      expect(p.h).toBeCloseTo(buildingOf('terminal').size.y, 6);
      if (Math.abs(p.z - frontZ) < 1) for (const [from, to] of doors) expect(p.x + p.w / 2 <= from + 1e-6 || p.x - p.w / 2 >= to - 1e-6).toBe(true);
    }
  });

  it('flies a row of at least six flags along the front, from poles on the pillars, each from the flag set', () => {
    const flags = faces.panels.filter((p) => p.atlas === 'signs' && (FLAG_CELLS as readonly string[]).includes(p.cell));
    expect(flags.length).toBeGreaterThanOrEqual(6);
    expect(faces.boxes.filter((b) => b.part === 'pole').length).toBe(flags.length);
    for (const f of flags) {
      expect(f.z).toBeLessThan(frontZ);
      for (const [from, to] of doors) expect(f.x < from - 2 || f.x > to + 2).toBe(true);
    }
  });

  it('hangs posters on the front and a wayfinding board on each canopy, every one a named cell', () => {
    expect(faces.panels.filter((p) => p.cell.startsWith('poster-')).length).toBeGreaterThanOrEqual(5);
    const ways = faces.panels.filter((p) => p.cell.startsWith('way-'));
    expect(ways).toHaveLength(3);
    for (const w of ways) expect(doors.some(([from, to]) => w.x > from && w.x < to)).toBe(true);
  });
});

describe('car park and rental faces', () => {
  it('rails and lights the deck edge from the parapet top, and signs the level', () => {
    const rails = faces.boxes.filter((b) => b.part === 'rail');
    const lamps = faces.boxes.filter((b) => b.part === 'lamp');
    expect(rails.length).toBeGreaterThan(10);
    expect(lamps.length).toBeGreaterThanOrEqual(8);
    for (const b of [...rails, ...lamps]) {
      expect(b.y - b.h / 2).toBeGreaterThanOrEqual(DECK_TOP + 1 - 1e-6);
      expect(b.x).toBeGreaterThanOrEqual(buildingOf('carPark').center.x - buildingOf('carPark').size.x / 2 - 1);
    }
    const level = faces.panels.filter((p) => p.cell === 'level');
    expect(level).toHaveLength(1);
    expect(level[0]!.y).toBeGreaterThan(DECK_TOP + 1);
  });

  it('gives the rental office an awning, a queue barrier of posts and belts and the stop its lamps, clear of every walk line', () => {
    const office = buildingOf('rentalOffice');
    const awning = faces.boxes.filter((b) => b.part === 'awning');
    expect(awning.length).toBeGreaterThanOrEqual(5);
    for (const a of awning) expect(a.z).toBeGreaterThan(office.center.z + office.size.z / 2);
    const posts = faces.boxes.filter((b) => b.part === 'stanchion');
    expect(posts.length).toBeGreaterThanOrEqual(8);
    expect(faces.boxes.filter((b) => b.part === 'belt').length).toBeGreaterThanOrEqual(6);
    for (const p of [...posts, ...awning]) expect(distToRoutes(p.x, p.z), `${p.part} at ${p.x},${p.z}`).toBeGreaterThan(1.5);
  });
});

describe('faces as a whole', () => {
  it('stand on the ground, the deck or a wall: no box starts below the ground it is over', () => {
    for (const b of faces.boxes) {
      if (b.y - b.h / 2 > 2) continue;
      const ground = groundYAt(arrival, b.x, b.z);
      expect(ground, `${b.part} at ${b.x},${b.z}`).not.toBeNull();
      expect(b.y - b.h / 2).toBeGreaterThanOrEqual(ground! - 0.05);
    }
  });

  it('leave lights for the desktop night: bulbs on the lamps, the canopies and the sign', () => {
    expect(faces.lights.filter((l) => l.kind === 'lamp').length).toBeGreaterThanOrEqual(8);
    expect(faces.lights.filter((l) => l.kind === 'canopy')).toHaveLength(3);
    expect(faces.lights.filter((l) => l.kind === 'sign').length).toBeGreaterThanOrEqual(3);
  });
});
