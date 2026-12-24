import { CASINO_WHEEL, PALAIS_DANCES, PALAIS_LUIZ, PALAIS_SEATS, PALAIS_TABLE, palaisFloorAt } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { LOOK_MOST, nightShot, turned } from './nightCamera';

describe('the evening’s camera', () => {
  test('sits on the curtains’ side of the table, looking at the friends’ faces', () => {
    const shot = nightShot({ kind: 'table' }, 0);
    expect(shot.position.z).toBeLessThan(PALAIS_TABLE.z - 3);
    expect(shot.target.z).toBeGreaterThan(shot.position.z + 3);
    expect(shot.position.y).toBeGreaterThan((palaisFloorAt(0, shot.position.z) ?? 0) + 2);
    expect(palaisFloorAt(shot.position.x, shot.position.z)).not.toBeNull();
    // Every chair and both dance places are within the picture's sides on a wide screen.
    const ahead = Math.atan2(shot.target.x - shot.position.x, shot.target.z - shot.position.z);
    for (const place of [...PALAIS_SEATS.map((s) => s.seat), ...PALAIS_DANCES.map((d) => d.friend)]) {
      const at = Math.atan2(place.x - shot.position.x, place.z - shot.position.z);
      expect(Math.abs(at - ahead)).toBeLessThan((44 * Math.PI) / 180);
    }
  });
  test('closes on the dancing couple and on Luiz', () => {
    for (const [i, dance] of PALAIS_DANCES.entries()) {
      const shot = nightShot({ kind: 'dance', place: i }, 0);
      expect(Math.hypot(shot.position.x - dance.friend.x, shot.position.z - dance.friend.z)).toBeLessThan(3.6);
      expect(Math.abs(shot.target.x - (dance.friend.x + dance.dancer.x) / 2)).toBeLessThan(0.1);
    }
    const finale = nightShot({ kind: 'finale' }, 0);
    expect(finale.position.z).toBeGreaterThan(PALAIS_TABLE.z);
    expect(finale.target.z).toBeCloseTo(PALAIS_LUIZ.finale.z, 0);
  });
  test('hangs over the wheel, with the cloth once the ball rests', () => {
    const wheel = nightShot({ kind: 'wheel' }, 0);
    expect(Math.hypot(wheel.position.x - CASINO_WHEEL.x, wheel.position.z - CASINO_WHEEL.z)).toBeLessThan(1);
    // Under the green lamps that hang over the cloth, from 1.87 m.
    for (const shot of [wheel, nightShot({ kind: 'cloth' }, 0)]) expect(shot.position.y).toBeLessThan(1.87);
    expect(wheel.position.y).toBeGreaterThan(1.5);
    expect(nightShot({ kind: 'cloth' }, 0).target.x).toBeGreaterThan(wheel.target.x);
  });
  test('turns about what it looks at with the player’s look, only so far', () => {
    const shot = nightShot({ kind: 'table' }, 0.4);
    const still = nightShot({ kind: 'table' }, 0);
    expect(shot.target).toEqual(still.target);
    expect(shot.position.x).not.toBeCloseTo(still.position.x);
    expect(nightShot({ kind: 'table' }, 9)).toEqual(nightShot({ kind: 'table' }, LOOK_MOST));
    expect(turned(0.1, 2 * Math.PI)).toBeCloseTo(-0.1);
    expect(turned(-3.1, 3.1)).toBeCloseTo(-0.083, 2);
  });
});
