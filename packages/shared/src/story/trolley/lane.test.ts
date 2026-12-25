import { describe, expect, test } from 'vitest';
import { PLAYER_CROUCH_HEIGHT, PLAYER_HEIGHT } from '../../constants';
import { CONTROL_REACH, LANE_END, TROLLEY_END, TROLLEY_START } from './constants';
import { LANE_AREAS, LANE_BOTTLES, LANE_BUMPS, LANE_OBSTACLES, LANE_PLATFORMS, LANE_TOILETS, areaAt, floorAt, slopeAt, type LanePlatform } from './lane';

describe('the lane', () => {
  test('the five areas join and fill it from the lounge to the plane', () => {
    expect(LANE_AREAS.map((a) => a.id)).toEqual(['lounge', 'duty-free', 'belts', 'walkways', 'jet-bridge']);
    expect(LANE_AREAS[0]!.x0).toBe(0);
    expect(LANE_AREAS.at(-1)!.x1).toBe(LANE_END);
    LANE_AREAS.slice(1).forEach((a, i) => expect(a.x0).toBe(LANE_AREAS[i]!.x1));
    expect(areaAt(60).id).toBe('duty-free');
    expect(areaAt(-5).id).toBe('lounge');
    expect(areaAt(999).id).toBe('jet-bridge');
  });

  test('the floor falls over the ramp, rises over the jet bridge and has no step', () => {
    expect([floorAt(0), floorAt(36), floorAt(40), floorAt(44), floorAt(200), floorAt(270), floorAt(290), floorAt(300)]).toEqual([2, 2, 1, 0, 0, 1.2, 2.4, 2.4]);
    for (let x = 0; x < LANE_END; x += 0.1) expect(Math.abs(floorAt(x + 0.1) - floorAt(x))).toBeLessThan(0.03);
    expect(slopeAt(40)).toBeLessThan(0);
    expect(slopeAt(100)).toBe(0);
    expect(slopeAt(270)).toBeGreaterThan(0);
  });

  test('the trolley starts before the first obstacle and ends after the last', () => {
    const xs = LANE_OBSTACLES.map((o) => o.x0);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(TROLLEY_START).toBeLessThan(xs[0]!);
    expect(TROLLEY_END).toBeGreaterThan(xs.at(-1)!);
    expect(TROLLEY_END).toBeLessThan(LANE_END);
  });

  test('each area holds the obstacles of the design', () => {
    const kinds = Object.fromEntries(LANE_AREAS.map((a) => [a.id, LANE_OBSTACLES.filter((o) => areaAt(o.x0).id === a.id).map((o) => o.kind)]));
    expect(kinds).toEqual({ lounge: ['ramp'], 'duty-free': ['tower', 'tower'], belts: ['belts'], walkways: ['shutter', 'shutter', 'shutter'], 'jet-bridge': ['case', 'case', 'case', 'case'] });
  });

  test('the control of a tower or a shutter is out of reach from the trolley\'s side', () => {
    for (const o of LANE_OBSTACLES.filter((v) => v.kind === 'tower' || v.kind === 'shutter')) expect(o.control - CONTROL_REACH).toBeGreaterThan(o.x0);
  });

  test('a shutter lets a crouched friend through and no standing one', () => {
    for (const o of LANE_OBSTACLES.filter((v) => v.kind === 'shutter')) {
      expect(o.solids[0]!.y0).toBeGreaterThan(PLAYER_CROUCH_HEIGHT + 0.05);
      expect(o.solids[0]!.y0).toBeLessThan(PLAYER_HEIGHT);
    }
  });

  // At most 1 m up from the floor or from another platform, over at most 3 m.
  const reachable = (): Set<LanePlatform> => {
    const found = new Set<LanePlatform>(LANE_PLATFORMS.filter((p) => p.top - Math.min(floorAt(p.x0), floorAt(p.x1)) <= 1 + 1e-9));
    for (let grew = true; grew; ) {
      grew = false;
      for (const p of LANE_PLATFORMS) {
        if (found.has(p)) continue;
        if ([...found].some((q) => p.top - q.top <= 1 + 1e-9 && Math.max(p.x0 - q.x1, q.x0 - p.x1) <= 3)) {
          found.add(p);
          grew = true;
        }
      }
    }
    return found;
  };

  test('every higher way can be climbed with jumps of 1 m up and 3 m across', () => {
    expect(LANE_PLATFORMS.filter((p) => !reachable().has(p))).toEqual([]);
  });

  test('platforms of one level never share a place, so that a friend knows which one he is over', () => {
    for (const a of LANE_PLATFORMS) for (const b of LANE_PLATFORMS) if (a !== b && a.level === b.level) expect(a.x1 < b.x0 || b.x1 < a.x0).toBe(true);
  });

  test('every bottle stands on a higher way, and each area has one that Luiz can take in passing', () => {
    for (const b of LANE_BOTTLES) expect(LANE_PLATFORMS.some((p) => b.x > p.x0 && b.x < p.x1 && b.y === p.top), b.id).toBe(true);
    expect(new Set(LANE_BOTTLES.map((b) => b.id)).size).toBe(LANE_BOTTLES.length);
    for (const a of LANE_AREAS) expect(LANE_BOTTLES.some((b) => areaAt(b.x) === a && b.y - floorAt(b.x) <= 1.05), a.id).toBe(true);
  });

  test('there is one toilet in each area, and bumps along the whole way', () => {
    expect(LANE_TOILETS.map((t) => areaAt(t.x).id)).toEqual(LANE_AREAS.map((a) => a.id));
    for (const a of LANE_AREAS) expect(LANE_BUMPS.some((x) => areaAt(x) === a), a.id).toBe(true);
  });
});
