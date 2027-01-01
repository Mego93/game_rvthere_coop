import { ARRIVAL_OPENINGS, ARRIVAL_WALL_BOXES, TERMINAL } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { TerminalBatch } from './terminalBatch';
import { LATTICE_BAR, LATTICE_CELL, LATTICE_DEPTH, lattice, latticeBars, type LatticeBar, type LatticeHole, type LatticeRect } from './terminalLattice';
import { glassLattices } from './terminalShell';
import { SIGNS } from './terminalSigns';
import { createSurfaces } from './terminalSurfaces';

const rect: LatticeRect = { x: 0, y: 4, z: -24, w: 19.2, h: 6.4, yaw: 0 };
const hole: LatticeHole = { u0: -3, u1: 3, y0: 0, y1: 3.6 };

const toSegment = (u: number, v: number, b: LatticeBar) => {
  const du = b.u1 - b.u0;
  const dv = b.v1 - b.v0;
  const t = Math.max(0, Math.min(1, ((u - b.u0) * du + (v - b.v0) * dv) / (du * du + dv * dv)));
  return Math.hypot(u - b.u0 - t * du, v - b.v0 - t * dv);
};

const intoHole = (bars: readonly LatticeBar[], holes: readonly LatticeHole[]) =>
  bars.flatMap((b) =>
    Array.from({ length: 101 }, (_, i) => [b.u0 + ((b.u1 - b.u0) * i) / 100, b.v0 + ((b.v1 - b.v0) * i) / 100] as const).filter(([u, v]) =>
      holes.some((h) => Math.hypot(Math.max(0, h.u0 - u, u - h.u1), Math.max(0, h.y0 - v, v - h.y1)) < LATTICE_BAR / 2 - 1e-6),
    ),
  );

describe('the diamond lattice', () => {
  it('1. covers a wall of glass: nowhere in it is far from a bar', () => {
    const bars = latticeBars(rect, []);
    const reach = (LATTICE_CELL / 2) * (rect.h / 2) / Math.hypot(LATTICE_CELL / 2, rect.h / 2) + 0.05;
    for (let u = -rect.w / 2; u <= rect.w / 2; u += 0.2) {
      for (let v = rect.y - rect.h / 2; v <= rect.y + rect.h / 2; v += 0.2) expect(Math.min(...bars.map((b) => toSegment(u, v, b))), `${u},${v}`).toBeLessThanOrEqual(reach);
    }
  });

  it('2. leaves every hole clear', () => {
    expect(intoHole(latticeBars(rect, [hole]), [hole])).toEqual([]);
  });

  it('3. stays within its rectangle and its depth, whichever way the wall faces', () => {
    for (const yaw of [0, Math.PI / 2]) {
      const batch = new TerminalBatch();
      lattice({ batch, group: 'shell', zone: 'hall' }, { key: 'plain', kind: 'baked', map: null }, { ...rect, yaw }, [hole], 0.28);
      const mesh = batch.build({ shadows: false }).get('shell')!.children[0] as import('three').Mesh;
      const p = mesh.geometry.getAttribute('position');
      expect(p.count).toBeGreaterThan(0);
      for (let i = 0; i < p.count; i++) {
        const along = yaw === 0 ? p.getX(i) - rect.x : p.getZ(i) - rect.z;
        const across = yaw === 0 ? p.getZ(i) - rect.z : p.getX(i) - rect.x;
        expect(Math.abs(across)).toBeLessThanOrEqual(0.14 + 1e-4);
        expect(Math.abs(along)).toBeLessThanOrEqual(rect.w / 2 + 1e-4);
        expect(Math.abs(p.getY(i) - rect.y)).toBeLessThanOrEqual(rect.h / 2 + 1e-4);
      }
    }
  });

  it('4. on the terminal keeps inside the wall it glazes and off every exit and door', () => {
    const walls = Object.values(ARRIVAL_WALL_BOXES).flat().filter((b) => Math.abs(b.center.z - TERMINAL.z1) < 0.05 || Math.abs(b.center.z - TERMINAL.z0) < 0.05);
    expect(LATTICE_DEPTH).toBeLessThanOrEqual(Math.min(...walls.map((b) => b.halfExtents.z * 2)) + 1e-9);
    const all = glassLattices();
    expect(all.length).toBe(2);
    for (const { rect: r, holes } of all) {
      const doors = ARRIVAL_OPENINGS.filter((o) => o.axis === 'x' && Math.abs(o.at - r.z) < 0.05 && o.y1 > r.y - r.h / 2);
      expect(doors.length).toBeGreaterThan(0);
      // A wall that faces the other way counts its u the other way.
      const side = Math.cos(r.yaw);
      const open = doors.map((o) => ({ u0: Math.min((o.from - r.x) * side, (o.to - r.x) * side), u1: Math.max((o.from - r.x) * side, (o.to - r.x) * side), y0: o.y0, y1: o.y1 }));
      expect(intoHole(latticeBars(r, holes), open)).toEqual([]);
    }
  });

  it('5. names no real airport or operator on a sign indoors', () => {
    for (const s of SIGNS) expect(`${s.fr} ${s.en} ${s.ar}`, s.id).not.toMatch(/menara|onda|المنارة/i);
  });

  it('6. lays sun patches that show from above and from both sides of the hall', () => {
    expect(createSurfaces(null).sun.doubleSide).toBe(true);
  });
});
