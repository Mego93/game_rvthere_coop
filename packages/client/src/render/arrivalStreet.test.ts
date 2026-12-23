import { ARRIVAL_ROUTES, ARRIVAL_STREET, getCourse, type Box } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { arrivalGroupItems, groupPlacements, SPILLS } from './arrivalGroups';
import { placementsOf } from './arrivalScene';
import { STREET_BUILDERS, STREET_MODELS, createStreet, drawnKinds, streetPlacements } from './arrivalStreet';
import { groundYAt } from './dressMap';
import { MODEL_MANIFEST } from './modelManifest';

const arrival = getCourse('arrival');

const toBox = (box: Box, x: number, z: number) => {
  const yaw = 2 * Math.atan2(box.rot.y, box.rot.w);
  const dx = x - box.center.x;
  const dz = z - box.center.z;
  const lx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  const lz = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
  return Math.hypot(Math.max(Math.abs(lx) - box.halfExtents.x, 0), Math.max(Math.abs(lz) - box.halfExtents.z, 0));
};

describe('the street drawn', () => {
  it('draws every kind of solid thing of the list, with a model of the manifest or a shape of its own', () => {
    const drawn = new Set(drawnKinds());
    for (const s of ARRIVAL_STREET) expect(drawn.has(s.kind), s.kind).toBe(true);
    for (const m of Object.values(STREET_MODELS)) expect(MODEL_MANIFEST[m.key], m.key).toBeDefined();
  });

  it('places each model on its item and at its floor', () => {
    const placements = streetPlacements(arrival);
    for (const s of ARRIVAL_STREET) {
      if (!STREET_MODELS[s.kind]) continue;
      // A model whose middle is off its origin is set over to stand on its item.
      const at = placements.find((p) => p.key === STREET_MODELS[s.kind]!.key && Math.hypot(p.x - s.x, p.z - s.z) < 0.6);
      expect(at, `${s.kind} ${s.x},${s.z}`).toBeDefined();
      expect(at!.y).toBeCloseTo(s.y ?? groundYAt(arrival, s.x, s.z)!, 1);
    }
  });

  it('builds its own shapes within their boxes, so that nothing is walked through', () => {
    ARRIVAL_STREET.forEach((s, i) => {
      // The barrier's arm and a sign's board stand high over their posts.
      if (!STREET_BUILDERS[s.kind] || s.kind === 'ticket-post') return;
      for (const part of STREET_BUILDERS[s.kind]!(s, i)) {
        part.geometry.computeBoundingBox();
        const b = part.geometry.boundingBox!;
        expect(Math.max(-b.min.x, b.max.x), s.kind).toBeLessThanOrEqual(s.w / 2 + 0.2);
        expect(Math.max(-b.min.z, b.max.z), s.kind).toBeLessThanOrEqual(s.d / 2 + 0.2);
      }
    });
    expect(createStreet(arrival, { shadows: false }).children.length).toBeLessThanOrEqual(8);
  });

  it('scatters nothing and stands nobody about: only the listed things and the small goods are placed', () => {
    const placements = placementsOf(arrival);
    expect(placements.length).toBeLessThanOrEqual(streetPlacements(arrival).length + groupPlacements(arrival).length);
    expect(placements.some((p) => p.role === 'crowd' || p.key === 'airport.personSuit')).toBe(false);
  });
});

describe('the small goods of the street', () => {
  it('lie in spills by something that explains them: an exit, a shelter, a car or trolleys', () => {
    const reasons = arrival.walls.filter((w) => w.halfExtents.y > 0.4);
    for (const [x, z] of SPILLS) expect(Math.min(...reasons.map((w) => toBox(w, x, z))), `${x},${z}`).toBeLessThanOrEqual(3.5);
  });

  it('are on the ground, out of the solid things and off the middle of the walk lines', () => {
    for (const g of arrivalGroupItems()) {
      const floor = g.y ?? groundYAt(arrival, g.x, g.z);
      expect(floor, `${g.group} ${g.x},${g.z}`).not.toBeNull();
      if (g.group === 'drains') continue;
      for (const w of arrival.walls) {
        if (Math.abs(w.center.y - w.halfExtents.y - floor!) < 0.5) expect(toBox(w, g.x, g.z), `${g.key} ${g.x},${g.z} in ${w.center.x},${w.center.z}`).toBeGreaterThan(0.05);
      }
      for (const route of ARRIVAL_ROUTES) {
        for (let i = 1; i < route.points.length; i++) {
          const a = route.points[i - 1]!;
          const b = route.points[i]!;
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const t = Math.max(0, Math.min(1, ((g.x - a.x) * dx + (g.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
          if (Math.abs(a.y + (b.y - a.y) * t - floor!) < 1.5) expect(Math.hypot(g.x - a.x - t * dx, g.z - a.z - t * dz), `${g.key} ${g.x},${g.z} on ${route.id}`).toBeGreaterThan(0.8);
        }
      }
    }
  });
});
