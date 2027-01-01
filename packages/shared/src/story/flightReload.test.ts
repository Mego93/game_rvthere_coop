import { describe, expect, test } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../characters';
import { BASKET_SPOTS, placeOf, placePos, FLIGHT_STOPS } from '../courses/balloonLayout';
import { vec3, type Vec3 } from '../math';
import { basketY, flightPose, grab, newFlight, restoreFriend, stashFriend, stepFlight, type Flight, type FlightFriend } from './flight';

const DT = 1 / 60;
const missing = (['rafael', 'huu'] as CharacterId[]).flatMap((owner) => ['sock', 'scarf', 'glove', 'top'].map((garment) => ({ id: `${owner}-${garment}`, owner, garment: garment as 'sock' })));

function start() {
  const f = newFlight({ missing, rand: () => 0.3 });
  let here: FlightFriend[] = (['rafael', 'huu'] as CharacterId[]).map((id) => ({ id, pos: vec3(BASKET_SPOTS[0]!.x, 0, 0), grounded: true, health: 100 }));
  const get = (id: CharacterId) => here.find((x) => x.id === id)!;
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      for (const x of here) x.pos = flightPose(f, x.id)?.pos ?? x.pos;
      stepFlight(f, DT, here);
    }
  };
  const move = (id: CharacterId, pos: Vec3) => (get(id).pos = { ...pos });
  const leave = (id: CharacterId) => {
    const stash = stashFriend(f, id)!;
    here = here.filter((x) => x.id !== id);
    run(0.1);
    return stash;
  };
  const back = (id: CharacterId, stash: ReturnType<typeof leave>) => {
    const pos = restoreFriend(f, stash);
    here.push({ id, pos: pos ?? vec3(0, basketY(f), 0), grounded: true, health: 100 });
    run(DT);
    return pos;
  };
  run(31);
  expect(f.part).toBe('stop1');
  return { f, run, move, leave, back };
}
const things = (f: Flight, owner: CharacterId) => f.items.filter((i) => i.owner === owner).map((i) => `${i.id} ${i.stop} ${i.state}`).sort();

describe('leaving the flight and coming back', () => {
  test('who reloads under the parachute is under it again, as far down, with his things and his fall', () => {
    const p = start();
    p.move('huu', vec3(8, -18, 8));
    p.run(2);
    const before = p.f.friends.huu!;
    expect(before.state).toBe('chute');
    const { t, health } = before;
    const lost = things(p.f, 'huu');
    const stash = p.leave('huu');
    expect(things(p.f, 'huu')).toEqual([]);
    p.back('huu', stash);
    const after = p.f.friends.huu!;
    expect(after).toMatchObject({ state: 'chute', health, falls: 1 });
    expect(after.t).toBeCloseTo(t + DT, 6);
    expect(things(p.f, 'huu')).toEqual(lost);
    expect(p.f.present).toContain('huu');
  });
  test('who reloads stands where he stood, and what he carried is back on its deck', () => {
    const p = start();
    const item = p.f.items.find((i) => i.owner === 'rafael' && i.stop === 0)!;
    const at = placePos(placeOf(FLIGHT_STOPS[0]!, item.place));
    p.move('huu', vec3(at.x + 0.9, at.y, at.z));
    p.run(DT);
    expect(grab(p.f, 'huu', item.id)).toBe(true);
    const stash = p.leave('huu');
    expect(item.state).toBe('lying');
    expect(p.back('huu', stash)).toMatchObject({ x: at.x + 0.9, z: at.z });
    expect(p.f.friends.huu!.bag).toEqual([]);
  });
  test('the floor is no way to stand up again', () => {
    const p = start();
    Object.assign(p.f.friends.huu!, { state: 'down', health: 0 });
    const stash = p.leave('huu');
    p.back('huu', stash);
    expect(p.f.friends.huu).toMatchObject({ state: 'down', health: 0 });
  });
  test('what the balloon left behind while he was away is lost, and he is put in the basket', () => {
    const p = start();
    const stash = p.leave('huu');
    p.run(95);
    expect(p.f.part).not.toBe('stop1');
    const spot = BASKET_SPOTS[CHARACTER_IDS.indexOf('huu')]!;
    expect(p.back('huu', stash)).toMatchObject({ x: spot.x, z: spot.z });
    expect(p.f.items.filter((i) => i.owner === 'huu' && i.stop === 0).every((i) => i.state === 'lost')).toBe(true);
    expect(p.f.items.filter((i) => i.owner === 'huu')).toHaveLength(4);
  });
  test('a friend the flight still has is placed again and left as he is', () => {
    const p = start();
    const stash = stashFriend(p.f, 'huu')!;
    p.f.friends.huu!.health = 12;
    expect(restoreFriend(p.f, stash)).toMatchObject({ y: basketY(p.f) });
    expect(p.f.friends.huu!.health).toBe(12);
    expect(stashFriend(p.f, 'mehdi' as CharacterId)).toBeNull();
  });
});
