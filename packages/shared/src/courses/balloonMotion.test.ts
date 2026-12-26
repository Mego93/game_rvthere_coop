import { describe, expect, test } from 'vitest';
import { vec3, type Vec3 } from '../math';
import { CHUTE_SECONDS, LIFT_DELAY, RIDE_SECONDS, SUNRISE_SECONDS, TAKEOFF_SECONDS, TOUCHDOWN_AT, type FlightPart } from '../story/flightConstants';
import { BASKET_SPOTS, FLIGHT_STOPS, GROUP_PROFILE, HIGH_PROFILE, LOW_PROFILE, levelY, placeOf, radiusAt, type FlightPlace } from './balloonLayout';
import { journeyAt, liftOffset, parachuteAt, strangersOffset, takeoffOffset, tipAt } from './balloonMotion';

const PARTS: FlightPart[] = ['takeoff', 'stop1', 'ride1', 'stop2', 'ride2', 'stop3', 'ride3', 'stop4', 'sunrise', 'board'];
const LENGTHS: Record<FlightPart, number> = { takeoff: TAKEOFF_SECONDS, stop1: 70, ride1: RIDE_SECONDS, stop2: 70, ride2: RIDE_SECONDS, stop3: 70, ride3: RIDE_SECONDS, stop4: 70, sunrise: SUNRISE_SECONDS, board: 12 };
const steps = (to: number, by = 0.1) => Array.from({ length: Math.round(to / by) + 1 }, (_, i) => i * by);

describe('journeyAt', () => {
  test('climbs to 85 in the take-off and is down from the touchdown on', () => {
    expect(journeyAt('takeoff', 0)).toEqual({ travel: 0, climb: 0 });
    expect(journeyAt('takeoff', TAKEOFF_SECONDS)).toEqual({ travel: 60, climb: 85 });
    expect(journeyAt('sunrise', 26).climb).toBe(85);
    expect(journeyAt('sunrise', TOUCHDOWN_AT).climb).toBe(0);
    expect(journeyAt('sunrise', SUNRISE_SECONDS).travel).toBe(770);
    expect(journeyAt('board', 3)).toEqual({ travel: 770, climb: 0 });
  });

  test('travel never goes back, joins from part to part and stands still at a stop', () => {
    let last = 0;
    for (const part of PARTS) {
      expect(journeyAt(part, 0).travel, part).toBeCloseTo(last);
      for (const t of steps(LENGTHS[part])) {
        const { travel } = journeyAt(part, t);
        expect(travel).toBeGreaterThanOrEqual(last - 1e-9);
        if (part.startsWith('stop')) expect(travel).toBe(journeyAt(part, 0).travel);
        last = travel;
      }
    }
    for (const part of ['ride1', 'ride2', 'ride3'] as const) expect(journeyAt(part, RIDE_SECONDS).travel - journeyAt(part, 0).travel).toBe(170);
  });
});

describe('the take-off', () => {
  test('stop 1’s balloons come from ahead under the basket and rise, clear of the group’s balloon and of the ground', () => {
    expect(takeoffOffset(0).z).toBe(-220);
    expect(takeoffOffset(25)).toEqual(vec3(0, -22, 0));
    expect(takeoffOffset(TAKEOFF_SECONDS)).toEqual(vec3(0, 0, 0));
    for (const t of steps(TAKEOFF_SECONDS)) {
      // One offset moves them all, so among themselves they keep the distances of their places.
      const off = takeoffOffset(t);
      const ground = -0.2 - journeyAt('takeoff', t).climb;
      for (const place of FLIGHT_STOPS[0]!.places) {
        const profile = place.kind === 'low' ? LOW_PROFILE : HIGH_PROFILE;
        const base = levelY(place.level) + off.y;
        expect(base + profile[0]![1], `${place.id} above the ground at ${t}`).toBeGreaterThan(ground - 0.05);
        const x = place.x + off.x;
        const z = place.z + off.z;
        for (let y = -0.3; y <= 22; y += 0.25) {
          const theirs = radiusAt(profile, y - base);
          if (theirs === 0) continue;
          // The group's: its basket as a rectangle, its envelope round above.
          const gap = y < 1 ? Math.hypot(Math.max(0, Math.abs(x) - 1.5), Math.max(0, Math.abs(z) - 2)) - theirs : Math.hypot(x, z) - theirs - radiusAt(GROUP_PROFILE, y);
          expect(gap, `${place.id} clear of the group at ${t}, y ${y}`).toBeGreaterThan(0.45);
        }
      }
    }
  });
});

describe('the ride', () => {
  test('the old go astern in the first 8 s, the new come from ahead below and rise to their places', () => {
    expect(strangersOffset('ride1', 0, false)).toEqual(vec3(0, 0, 0));
    expect(strangersOffset('ride1', 8, false).z).toBe(280);
    expect(strangersOffset('ride1', 0, true)).toEqual(vec3(0, -60, -220));
    expect(strangersOffset('ride1', 9, true)).toEqual(vec3(0, -60, 0));
    expect(strangersOffset('ride1', RIDE_SECONDS, true)).toEqual(vec3(0, 0, 0));
    expect(strangersOffset('stop2', 5, true)).toEqual(vec3(0, 0, 0));
    for (const coming of [true, false]) {
      for (const [t0, t1] of [[0, 0.01], [RIDE_SECONDS - 0.01, RIDE_SECONDS]] as const) {
        const a = strangersOffset('ride2', t0, coming);
        const b = strangersOffset('ride2', t1, coming);
        expect(Math.hypot(b.y - a.y, b.z - a.z)).toBeLessThan(0.05);
      }
    }
  });

  test('the lift goes the same way, slower, below and behind', () => {
    const span = RIDE_SECONDS + LIFT_DELAY;
    expect(liftOffset(0)).toEqual(strangersOffset('ride1', 0, true));
    expect(liftOffset(span)).toEqual(vec3(0, 0, 0));
    for (const t of steps(span)) {
      const lift = liftOffset(t);
      const others = strangersOffset('ride1', Math.min(t, RIDE_SECONDS), true);
      expect(lift.y).toBeLessThanOrEqual(others.y + 1e-9);
      expect(lift.z).toBeLessThanOrEqual(others.z + 1e-9);
    }
  });

  const profileOf = (p: FlightPlace) => (p.kind === 'low' ? LOW_PROFILE : HIGH_PROFILE);
  interface Body { name: string; profile: typeof LOW_PROFILE; at: Vec3 }
  const body = (name: string, p: FlightPlace, o: Vec3): Body => ({ name, profile: profileOf(p), at: vec3(p.x + o.x, levelY(p.level) + o.y, p.z + o.z) });
  const heights = (profile: typeof LOW_PROFILE) => [profile[0]![1], profile[profile.length - 1]![1]] as const;
  const touch = (a: Body, b: Body) => {
    const apart = Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z);
    const [a0, a1] = heights(a.profile);
    const [b0, b1] = heights(b.profile);
    for (let y = Math.max(a.at.y + a0, b.at.y + b0); y <= Math.min(a.at.y + a1, b.at.y + b1); y += 0.2) {
      if (apart < radiusAt(a.profile, y - a.at.y) + radiusAt(b.profile, y - b.at.y)) return true;
    }
    return false;
  };

  test.each([1, 2, 3])('2: in ride %i the old, the new, the lift and the group never touch', (n) => {
    const part = `ride${n}` as FlightPart;
    const from = FLIGHT_STOPS[n - 1]!;
    const to = FLIGHT_STOPS[n]!;
    const hits = new Set<string>();
    for (const t of steps(RIDE_SECONDS + LIFT_DELAY)) {
      const riding = t <= RIDE_SECONDS;
      const old = riding ? from.places.map((p) => body(`old ${p.id}`, p, strangersOffset(part, t, false))) : [];
      const coming = to.places.filter((p) => p.id !== to.arrival).map((p) => body(`new ${p.id}`, p, riding ? strangersOffset(part, t, true) : vec3(0, 0, 0)));
      const arrival = placeOf(to, to.arrival);
      // With somebody left behind the arrival balloon is the lift; else it comes with the rest.
      for (const last of [body('lift', arrival, liftOffset(t)), body('arrival', arrival, riding ? strangersOffset(part, t, true) : vec3(0, 0, 0))]) {
        const all = [...old, ...coming, last];
        all.forEach((a, i) => {
          for (const b of all.slice(i + 1)) if (touch(a, b)) hits.add(`${a.name} / ${b.name} at ${t.toFixed(1)}`);
          for (let basket = 0; basket <= levelY(2); basket += levelY(1)) {
            if (touch(a, { name: 'group', profile: GROUP_PROFILE, at: vec3(0, basket, 0) })) hits.add(`${a.name} / group ${basket} at ${t.toFixed(1)}`);
          }
        });
      }
    }
    expect([...hits].slice(0, 8)).toEqual([]);
  });
});

describe('tipAt', () => {
  test('two small bumps after touchdown, then over to 1.35', () => {
    expect(tipAt(0)).toBe(0);
    expect(tipAt(TOUCHDOWN_AT)).toBe(0);
    const bumps = steps(3, 0.05).map((t) => tipAt(TOUCHDOWN_AT + t));
    expect(Math.max(...bumps)).toBeLessThan(0.2);
    expect(bumps.filter((v, i) => i > 0 && i < bumps.length - 1 && v > bumps[i - 1]! && v >= bumps[i + 1]!)).toHaveLength(2);
    expect(tipAt(SUNRISE_SECONDS)).toBeCloseTo(1.35);
    let last = 0;
    for (const t of steps(SUNRISE_SECONDS)) {
      expect(Math.abs(tipAt(t) - last)).toBeLessThan(0.1);
      last = tipAt(t);
    }
  });
});

describe('parachuteAt', () => {
  const spot = vec3(0.85, 0, -0.3);

  test('starts 24 m up along the free corner and ends at the spot', () => {
    const start = parachuteAt(0, 2.5, spot, true);
    expect(start.y).toBeCloseTo(26.5);
    expect(start.x).toBeLessThan(0);
    expect(start.z).toBeLessThan(0);
    expect(Math.hypot(start.x, start.z)).toBeCloseTo(10.5);
    expect(parachuteAt(CHUTE_SECONDS, 2.5, spot, false)).toEqual(vec3(spot.x, 2.5, spot.z));
  });

  test('sways up to 0.5 m unless still', () => {
    let most = 0;
    for (const t of steps(CHUTE_SECONDS, 0.05)) {
      const a = parachuteAt(t, 0, spot, false);
      const b = parachuteAt(t, 0, spot, true);
      most = Math.max(most, Math.hypot(a.x - b.x, a.z - b.z));
    }
    expect(most).toBeGreaterThan(0.2);
    expect(most).toBeLessThanOrEqual(0.5);
  });

  // The canopy is let go when the friend turns in toward the basket.
  test('7: the way down touches no envelope and no deck, at any stop and level', () => {
    const hits = new Set<string>();
    FLIGHT_STOPS.forEach((stop, s) => {
      const solids = stop.places.map((p) => ({ name: p.id, x: p.x, z: p.z, y: levelY(p.level), profile: p.kind === 'low' ? LOW_PROFILE : HIGH_PROFILE, extra: p.kind === 'high' ? 1.25 * (Math.SQRT2 - 1) : 0 }));
      for (let level = 0; level < stop.levels; level++) {
        for (const seat of BASKET_SPOTS) {
          for (const still of [true, false]) {
            const basket = levelY(level);
            const end = vec3(seat.x, basket, seat.z);
            let turned = false;
            let last = parachuteAt(0, basket, end, true);
            for (const t of steps(CHUTE_SECONDS, 0.05)) {
              const plain = parachuteAt(t, basket, end, true);
              turned ||= Math.hypot(plain.x - last.x, plain.z - last.z) > 1e-6;
              last = plain;
              const at = parachuteAt(t, basket, end, still);
              const balls = [...solids, { name: 'group', x: 0, z: 0, y: basket, profile: GROUP_PROFILE.filter(([, y]) => y >= 5), extra: 0 }];
              for (const ball of balls) {
                const apart = Math.hypot(at.x - ball.x, at.z - ball.z);
                const near = (radius: number, h: number) => {
                  const r = radiusAt(ball.profile, h - ball.y);
                  return r > 0 && apart < r + (Math.abs(h - ball.y) < 0.3 ? ball.extra : 0) + radius;
                };
                for (let h = 0; h <= 1.45; h += 0.2) if (near(0.3, at.y + h)) hits.add(`stop ${s + 1} level ${level} man / ${ball.name} at ${t.toFixed(2)}`);
                if (!turned) for (let h = 4; h <= 6; h += 0.2) if (near(2, at.y + h)) hits.add(`stop ${s + 1} level ${level} canopy / ${ball.name} at ${t.toFixed(2)}`);
              }
              // Over the wall, not through it.
              if (Math.abs(Math.abs(at.x) - 1.45) < 0.1 && Math.abs(at.z) < 2) expect(at.y - basket).toBeGreaterThan(0.9);
              if (Math.abs(Math.abs(at.z) - 1.95) < 0.1 && Math.abs(at.x) < 1.5) expect(at.y - basket).toBeGreaterThan(0.9);
            }
          }
        }
      }
    });
    expect([...hits].slice(0, 8)).toEqual([]);
  });
});
