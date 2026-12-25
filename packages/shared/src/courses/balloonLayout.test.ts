import { describe, expect, test } from 'vitest';
import { PLAYER_RADIUS } from '../constants';
import { vec3 } from '../math';
import { BASKET, CLEARANCE, GAP_MAX, LEVEL_HEIGHT, TOP_RADIUS } from '../story/flightConstants';
import {
  BASKET_SPOTS,
  FLIGHT_STOPS,
  GROUP_PROFILE,
  HIGH_PROFILE,
  LOW_PROFILE,
  PILOT,
  gapBetween,
  landingSpot,
  levelY,
  liftSpots,
  placeAt,
  placeOf,
  placePos,
  radiusAt,
  touristSpots,
  type FlightPlace,
  type FlightStop,
} from './balloonLayout';

const end = (stop: FlightStop, id: string): FlightPlace | '@' => (id === '@' ? '@' : placeOf(stop, id));
const profileOf = (place: FlightPlace) => (place.kind === 'low' ? LOW_PROFILE : HIGH_PROFILE);

// Points up a profile, shifted to its height, fine enough that the nearest pair is found to a few cm.
function samples(profile: readonly (readonly [number, number])[], base: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!;
    const [r1, y1] = profile[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(r1 - r0, y1 - y0) / 0.1));
    for (let k = 0; k <= n; k++) out.push([r0 + ((r1 - r0) * k) / n, base + y0 + ((y1 - y0) * k) / n]);
  }
  return out;
}
const solidGap = (apart: number, a: [number, number][], b: [number, number][]) => {
  let best = Infinity;
  for (const [ra, ya] of a) for (const [rb, yb] of b) if (Math.abs(ya - yb) < best) best = Math.min(best, Math.hypot(Math.max(0, apart - ra - rb), ya - yb));
  return best;
};

describe('the flight stops', () => {
  test('1: every gap of every jump is from 2.5 to GAP_MAX, at stop 1 at most 3.1', () => {
    FLIGHT_STOPS.forEach((stop, i) => {
      for (const [from, to] of stop.jumps) {
        const gap = gapBetween(end(stop, from), end(stop, to));
        expect(gap, `stop ${i + 1} ${from}-${to}`).toBeGreaterThanOrEqual(2.5 - 1e-6);
        expect(gap, `stop ${i + 1} ${from}-${to}`).toBeLessThanOrEqual(i === 0 ? 3.1 : GAP_MAX);
      }
    });
  });

  test('gapBetween measures edge to edge, decks turned', () => {
    const deck = (x: number, z: number, yaw: number): FlightPlace => ({ id: 'd', kind: 'high', level: 0, x, z, yaw, tourists: 1 });
    expect(gapBetween('@', deck(0, 6, 0))).toBeCloseTo(6 - 1.25 - BASKET.halfZ);
    expect(gapBetween('@', deck(0, 6, Math.PI / 4))).toBeCloseTo(6 - 1.25 * Math.SQRT2 - BASKET.halfZ);
    expect(gapBetween(deck(0, 0, 0), deck(5, 0, 0))).toBeCloseTo(2.5);
    expect(gapBetween({ ...deck(0, 0, 0), kind: 'low' }, { ...deck(7, 0, 0), kind: 'low' })).toBeCloseTo(7 - 2 * TOP_RADIUS);
  });

  test('2: no two balloons of a stop, nor any and the group\'s, come nearer than CLEARANCE', () => {
    FLIGHT_STOPS.forEach((stop, s) => {
      const solids = stop.places.map((p) => ({ p, points: samples(profileOf(p), levelY(p.level)) }));
      solids.forEach((a, i) => {
        for (const b of solids.slice(i + 1)) expect(solidGap(Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z), a.points, b.points), `stop ${s + 1} ${a.p.id}-${b.p.id}`).toBeGreaterThanOrEqual(CLEARANCE);
      });
      for (let basket = 0; basket <= levelY(stop.levels - 1) + 1e-9; basket += 0.5) {
        const group = samples(GROUP_PROFILE, basket);
        for (const { p, points } of solids) {
          let nearest = Infinity;
          for (const [r, y] of group) {
            // Below the mouth it is the basket and the ropes from its corners: a rectangle, drawing in as they rise.
            const k = r / Math.hypot(BASKET.halfX, BASKET.halfZ);
            const apart = y - basket < 5 ? Math.hypot(Math.max(0, Math.abs(p.x) - BASKET.halfX * k), Math.max(0, Math.abs(p.z) - BASKET.halfZ * k)) : Math.hypot(p.x, p.z) - r;
            for (const [rb, yb] of points) if (Math.abs(y - yb) < nearest) nearest = Math.min(nearest, Math.hypot(Math.max(0, apart - rb), y - yb));
          }
          expect(nearest, `stop ${s + 1} ${p.id} at ${basket}`).toBeGreaterThanOrEqual(CLEARANCE);
        }
      }
    });
  });

  test('3: jumps never go up, a deck is reached on its own level, no drop passes a level but from the basket', () => {
    for (const stop of FLIGHT_STOPS) {
      for (const [from, to] of stop.jumps) {
        const a = end(stop, from);
        const b = end(stop, to);
        if (a === '@' || b === '@') continue;
        expect(a.level - b.level).toBeGreaterThanOrEqual(0);
        expect(a.level - b.level).toBeLessThanOrEqual(1);
        if (b.kind === 'high') expect(a.level).toBe(b.level);
      }
      for (const p of stop.places) expect(p.level).toBeLessThan(stop.levels);
    }
  });

  test('4: 5, 7, 9 and 10 places, and the gas on a top on no path to a deck', () => {
    expect(FLIGHT_STOPS.map((s) => s.places.length)).toEqual([5, 7, 9, 10]);
    for (const stop of FLIGHT_STOPS) {
      expect(placeOf(stop, stop.gas).kind).toBe('low');
      expect(placeOf(stop, stop.arrival).kind).toBe('low');
      const reach = [stop.gas];
      for (const id of reach) for (const [from, to] of stop.jumps) if (from === id && !reach.includes(to)) reach.push(to);
      expect(reach.filter((id) => id !== '@' && placeOf(stop, id).kind === 'high')).toEqual([]);
    }
  });

  test('every deck has tourists, two on b, and faces where it is reached from', () => {
    for (const stop of FLIGHT_STOPS) {
      for (const p of stop.places) {
        expect(p.tourists).toBe(p.kind === 'low' ? 0 : p.id === 'b' ? 2 : 1);
        if (p.kind === 'low') continue;
        const from = end(stop, stop.jumps.find(([, to]) => to === p.id)![0]);
        const [fx, fz] = from === '@' ? [0, 0] : [from.x, from.z];
        const d = Math.hypot(fx - p.x, fz - p.z);
        expect(-Math.sin(p.yaw)).toBeCloseTo((fx - p.x) / d);
        expect(-Math.cos(p.yaw)).toBeCloseTo((fz - p.z) / d);
      }
    }
  });

  const edges = (stop: FlightStop) => stop.jumps.map(([from, to]) => ({ from, to, a: from === '@' ? null : placeOf(stop, from).level, b: to === '@' ? null : placeOf(stop, to).level }));

  test('5: from every deck there is a way back to a top beside the basket', () => {
    for (const stop of FLIGHT_STOPS) {
      const beside = new Set(stop.jumps.flatMap(([a, b]) => (a === '@' ? [b] : b === '@' ? [a] : [])).filter((id) => placeOf(stop, id).kind === 'low'));
      for (const deck of stop.places.filter((p) => p.kind === 'high')) {
        const reach = [deck.id];
        for (const id of reach) {
          for (const e of edges(stop)) {
            if (e.a === null || e.b === null) continue;
            const next = e.from === id ? e.to : e.to === id && e.a === e.b ? e.from : null;
            if (next !== null && !reach.includes(next)) reach.push(next);
          }
        }
        expect(reach.some((id) => beside.has(id)), deck.id).toBe(true);
      }
    }
  });

  test('6: at stops 1 and 2 a deck needs at most one level change, there and back', () => {
    for (const stop of FLIGHT_STOPS.slice(0, 2)) {
      for (const deck of stop.places.filter((p) => p.kind === 'high')) {
        // Search over (where the friend is, the basket's level); a burn costs 1, a jump 0.
        const cost = new Map<string, number>([[`@,${stop.start},out`, 0]]);
        const queue = [['@', stop.start, 'out']] as [string, number, string][];
        const visit = (id: string, basket: number, leg: string, c: number) => {
          const key = `${id},${basket},${leg}`;
          if ((cost.get(key) ?? Infinity) <= c) return;
          cost.set(key, c);
          queue.push([id, basket, leg]);
        };
        for (let i = 0; i < queue.length; i++) {
          const [id, basket, leg] = queue[i]!;
          const c = cost.get(`${id},${basket},${leg}`)!;
          if (id === deck.id && leg === 'out') visit(id, basket, 'home', c);
          for (const level of [basket - 1, basket + 1]) if (level >= 0 && level < stop.levels) visit(id, level, leg, c + 1);
          for (const [from, to] of stop.jumps) {
            for (const [a, b] of [[from, to], [to, from]] as const) {
              if (a !== id) continue;
              const la = a === '@' ? basket : placeOf(stop, a).level;
              const lb = b === '@' ? basket : placeOf(stop, b).level;
              if (lb <= la) visit(b, basket, leg, c);
            }
          }
        }
        const best = Math.min(...[...cost].filter(([key]) => key.startsWith('@,') && key.endsWith('home')).map(([, c]) => c));
        expect(best, deck.id).toBeLessThanOrEqual(1);
      }
    }
  });

  test('is frozen', () => {
    expect(Object.isFrozen(FLIGHT_STOPS[0]!.places[0])).toBe(true);
  });
});

describe('places and spots', () => {
  test('radiusAt interpolates and is 0 outside', () => {
    expect(radiusAt(LOW_PROFILE, 0)).toBe(2);
    expect(radiusAt(LOW_PROFILE, -5.6)).toBe(5);
    expect(radiusAt(HIGH_PROFILE, 1.65)).toBeCloseTo(1.175);
    expect(radiusAt(LOW_PROFILE, 0.1)).toBe(0);
    expect(radiusAt(GROUP_PROFILE, 30)).toBe(0);
  });

  test('levelY, placeOf and placePos', () => {
    const stop = FLIGHT_STOPS[2]!;
    expect(levelY(2)).toBe(2 * LEVEL_HEIGHT);
    expect(placePos(placeOf(stop, 'm'))).toEqual(vec3(23.94, levelY(2), -10.95));
    expect(() => placeOf(stop, 'zz')).toThrow();
  });

  test('placeAt knows the basket, a top and a turned deck, at their height', () => {
    const stop = FLIGHT_STOPS[1]!;
    expect(placeAt(stop, 2.5, vec3(1.7, 2.5, 2.2))).toBe('@');
    expect(placeAt(stop, 2.5, vec3(1.9, 2.5, 0))).toBeNull();
    expect(placeAt(stop, 2.5, vec3(0, 3.2, 0))).toBeNull();
    expect(placeAt(null, 0, vec3(0, 0.02, 0))).toBe('@');
    expect(placeAt(stop, 2.5, vec3(6.8 + 2.5, 2.5, 0))).toBe('a');
    expect(placeAt(stop, 2.5, vec3(6.8 + 2.7, 2.5, 0))).toBeNull();
    const k = placeOf(stop, 'k');
    const along = (d: number) => vec3(k.x - Math.sin(k.yaw) * d, levelY(1), k.z - Math.cos(k.yaw) * d);
    expect(placeAt(stop, 0, along(1.55))).toBe('k');
    expect(placeAt(stop, 0, along(1.65))).toBeNull();
  });

  const apart = (spots: readonly { x: number; z: number }[]) => Math.min(...spots.flatMap((a, i) => spots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z))));

  test('six places to sit in the basket, clear of each other, the pilot and the walls', () => {
    expect(BASKET_SPOTS).toHaveLength(6);
    expect(apart(BASKET_SPOTS)).toBeGreaterThanOrEqual(0.6);
    for (const spot of BASKET_SPOTS) {
      expect(Math.abs(spot.x)).toBeLessThanOrEqual(BASKET.halfX - 0.1 - PLAYER_RADIUS);
      expect(Math.abs(spot.z)).toBeLessThanOrEqual(BASKET.halfZ - 0.1 - PLAYER_RADIUS);
      expect(Math.hypot(spot.x - PILOT.x, spot.z - PILOT.z)).toBeGreaterThanOrEqual(0.25 + PLAYER_RADIUS);
    }
    // The pilot looks into the basket.
    expect(-Math.sin(PILOT.yaw) * -PILOT.x - Math.cos(PILOT.yaw) * -PILOT.z).toBeCloseTo(Math.hypot(PILOT.x, PILOT.z));
  });

  test('six lift spots on a top and the tourists on a deck', () => {
    for (const stop of FLIGHT_STOPS) {
      const spots = liftSpots(placeOf(stop, stop.arrival));
      expect(spots).toHaveLength(6);
      expect(apart(spots)).toBeGreaterThanOrEqual(0.6);
      for (const s of spots) expect(placeAt(stop, -100, s)).toBe(stop.arrival);
      const b = placeOf(stop, 'b');
      const two = touristSpots(b);
      expect(apart(two)).toBeCloseTo(0.7);
      expect((two[0]!.x + two[1]!.x) / 2).toBeCloseTo(b.x);
      expect(touristSpots(placeOf(stop, 'd'))).toEqual([{ x: placeOf(stop, 'd').x, z: placeOf(stop, 'd').z, yaw: placeOf(stop, 'd').yaw }]);
      expect(touristSpots(placeOf(stop, stop.arrival))).toEqual([]);
    }
  });

  test('landingSpot finds the first standing place the fall meets, else null', () => {
    const stop = FLIGHT_STOPS[0]!;
    const hit = landingSpot(stop, 0, vec3(1, 0.02, 0), vec3(7, 5, 0))!;
    expect(hit.place).toBe('a');
    expect(hit.pos.y).toBe(0);
    expect(hit.pos.x).toBeGreaterThan(4.5);
    expect(landingSpot(stop, 0, vec3(1, 0.02, 0), vec3(0.5, 5, 0))!.place).toBe('@');
    expect(landingSpot(stop, 0, vec3(0, 0.02, 2), vec3(0, 5, 7))).toBeNull();
    expect(landingSpot(null, 0, vec3(1, 0.02, 0), vec3(7, 5, 0))).toBeNull();
    expect(landingSpot(null, 2.5, vec3(0, 4, 0), vec3(0, 0, 0))).toEqual({ pos: vec3(0, 2.5, 0), place: '@' });
    expect(landingSpot(stop, 0, vec3(6.5, -1, 0), vec3(0, -1, 0))).toBeNull();
  });
});
