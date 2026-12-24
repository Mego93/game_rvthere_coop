import { SOUK_AREAS, SOUK_BOUNDS, SOUK_DOORS, SOUK_OPEN, SOUK_ROOF, SOUK_SHOP, soukFloor, soukInside } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { NEAR_AREA, OVERHEAD_CLEARANCE, awnings, bays, decals, lamps, nearestArea, recessDepth, strings, walkHeight, wallRuns, type WallRun } from './soukDressing';

const open = (x: number, z: number) => soukInside(SOUK_BOUNDS, x, z) && SOUK_OPEN.some((r) => soukInside(r, x, z));
const at = (run: WallRun, u: number, out = 0) => ({ x: run.x0 + run.tx * u + run.nx * out, z: run.z0 + run.tz * u + run.nz * out });
const runs = wallRuns();

describe('wall runs', () => {
  it('1: every run lies on the line between an open place and a building', () => {
    expect(runs.length).toBeGreaterThan(100);
    for (const run of runs) {
      for (const u of [0.05, run.length / 2, run.length - 0.05]) {
        const front = at(run, u, 0.05);
        const back = at(run, u, -0.05);
        expect(open(front.x, front.z), `${run.id} front`).toBe(true);
        expect(open(back.x, back.z), `${run.id} back`).toBe(false);
      }
    }
  });

  it('2: the runs cover every metre of the boundary once', () => {
    for (const r of SOUK_OPEN) {
      for (let x = r.x0 + 0.1; x < r.x1; x += 0.45) {
        for (const [z, nz] of [[r.z0, 1], [r.z1, -1]] as const) {
          if (open(x, z - nz * 0.05)) continue;
          const found = runs.filter((run) => run.nz === nz && Math.abs(run.z0 - z) < 1e-6 && x >= Math.min(run.x0, run.x0 + run.tx * run.length) && x <= Math.max(run.x0, run.x0 + run.tx * run.length));
          expect(found.length, `${r.id} ${x.toFixed(2)},${z}`).toBe(1);
        }
      }
    }
  });

  it('3: a run takes its theme from the nearest area', () => {
    for (const area of SOUK_AREAS) expect(runs.some((run) => run.theme === area.id), area.id).toBe(true);
    expect(runs.some((run) => run.theme === 'shop')).toBe(true);
    expect(runs.some((run) => run.theme === 'entrance')).toBe(true);
    expect(nearestArea(-51, 0).id).toBe('leather');
    expect(nearestArea(-22, 8).distance).toBeGreaterThan(NEAR_AREA);
  });
});

describe('bays', () => {
  const all = bays();

  it('4: they are the same each time and vary along a wall', () => {
    expect(bays()).toEqual(all);
    expect(all.length).toBeGreaterThan(200);
    let repeats = 0;
    for (let i = 1; i < all.length; i++) if (all[i]!.run === all[i - 1]!.run && all[i]!.kind === all[i - 1]!.kind && all[i]!.variant === all[i - 1]!.variant) repeats++;
    expect(repeats).toBe(0);
    for (const kind of ['niche', 'shutter', 'door', 'arch', 'carpet'] as const) expect(all.filter((bay) => bay.kind === kind).length, kind).toBeGreaterThan(8);
  });

  it('5: each fits its wall, apart from its neighbours, and goes no deeper than half the building behind', () => {
    const last = new Map<WallRun, number>();
    for (const bay of all) {
      expect(bay.u - bay.width / 2).toBeGreaterThanOrEqual((last.get(bay.run) ?? 0) - 1e-6);
      expect(bay.u + bay.width / 2).toBeLessThanOrEqual(bay.run.length + 1e-6);
      last.set(bay.run, bay.u + bay.width / 2);
      for (const du of [-bay.width / 2 + 0.05, 0, bay.width / 2 - 0.05]) {
        if (recessDepth(bay) === 0) continue;
        const back = at(bay.run, bay.u + du, -recessDepth(bay));
        expect(open(back.x, back.z), `${bay.run.id} ${bay.u}`).toBe(false);
        const further = at(bay.run, bay.u + du, -recessDepth(bay) * 2);
        expect(open(further.x, further.z), `${bay.run.id} ${bay.u} far`).toBe(false);
      }
    }
  });

  it('6: none cuts the shop doors or the roof stairs', () => {
    for (const bay of all) {
      const p = at(bay.run, bay.u, 0.05);
      expect(soukInside(SOUK_ROOF.passage, p.x, p.z)).toBe(false);
      expect(SOUK_DOORS.some((door) => soukInside(door, p.x, p.z))).toBe(false);
    }
  });

  it('7: the parked bicycle and the juice cart have a bay deep enough to stand in', () => {
    const bike = all.find((bay) => bay.kind === 'bike')!;
    expect(recessDepth(bike)).toBeGreaterThanOrEqual(0.6);
    const cart = all.find((bay) => bay.kind === 'cart')!;
    expect(recessDepth(cart)).toBeGreaterThanOrEqual(1.35);
    expect(cart.width).toBeGreaterThanOrEqual(2.3);
    const front = at(cart.run, cart.u, 0.5);
    expect(front.z).toBeGreaterThan(24);
  });
});

describe('over the alleys', () => {
  it('8: nothing hangs lower than a head can reach, and the squares stay open to the sky', () => {
    expect(OVERHEAD_CLEARANCE).toBeGreaterThanOrEqual(2.4);
    const high = [...awnings().map((a) => ({ x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2, y: a.y - 0.25 })), ...strings().map((s) => ({ x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2, y: s.y - s.sag - s.drop }))];
    expect(high.length).toBeGreaterThan(80);
    for (const p of high) expect(p.y - walkHeight(p.x, p.z), `${p.x},${p.z}`).toBeGreaterThanOrEqual(OVERHEAD_CLEARANCE);
    for (const a of awnings()) {
      for (const id of ['spice', 'shoe']) {
        const area = SOUK_AREAS.find((found) => found.id === id)!;
        expect(a.x1 <= area.x0 || a.x0 >= area.x1 || a.z1 <= area.z0 || a.z0 >= area.z1, `${id}`).toBe(true);
      }
      expect(a.x1 <= SOUK_SHOP.x0 || a.x0 >= SOUK_SHOP.x1 || a.z1 <= SOUK_SHOP.z0 || a.z0 >= SOUK_SHOP.z1).toBe(true);
    }
  });

  it('9: the lantern street is hung with hundreds of lanterns', () => {
    const lanterns = strings().filter((s) => s.kind === 'lanterns').reduce((sum, s) => sum + s.count, 0);
    expect(lanterns).toBeGreaterThan(200);
  });
});

describe('light and ground', () => {
  it('10: every open place has a lamp within 6 m', () => {
    const found = lamps();
    for (const r of SOUK_OPEN) {
      for (let x = r.x0 + 0.5; x < r.x1; x += 1.5) {
        for (let z = r.z0 + 0.5; z < r.z1; z += 1.5) {
          expect(Math.min(...found.map((lamp) => Math.hypot(lamp.x - x, lamp.z - z))), `${r.id} ${x},${z}`).toBeLessThan(6);
        }
      }
    }
  });

  it('11: drains, mats, stains and puddles lie on open paving', () => {
    const found = decals();
    for (const kind of ['drain', 'mat', 'stain', 'puddle'] as const) expect(found.filter((d) => d.kind === kind).length, kind).toBeGreaterThan(5);
    for (const d of found) expect(open(d.x, d.z)).toBe(true);
  });

  it('12: the walking height follows the paving and the stairs', () => {
    expect(walkHeight(-36, -21)).toBeCloseTo(soukFloor(-36, -21), 1);
    expect(walkHeight(-12, 3.5)).toBeCloseTo(SOUK_ROOF.height);
    expect(walkHeight(-18, 3.5)).toBeGreaterThan(1);
  });
});
