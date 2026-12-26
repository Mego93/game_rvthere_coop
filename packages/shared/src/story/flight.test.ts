import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../characters';
import { BASKET_SPOTS, FLIGHT_STOPS, levelY, liftSpots, placeOf, placePos } from '../courses/balloonLayout';
import { liftOffset, parachuteAt, tipAt } from '../courses/balloonMotion';
import { vec3, type Vec3 } from '../math';
import {
  basketY, burn, flightBoard, flightPose, flightView, grab, help, leaveBurner, newFlight, stepFlight, takeBurner,
  type Flight, type FlightEffect, type FlightPart, type MissingThing,
} from './flight';
import { CHUTE_SECONDS, GARMENTS, LIFT_DELAY, RIDE_SECONDS, TIP_AT } from './flightConstants';

const DT = 1 / 60;
const rand = () => 0.3;
const TWO: CharacterId[] = ['rafael', 'huu'];

const things = (owners: readonly CharacterId[], each: number): MissingThing[] =>
  owners.flatMap((owner) => GARMENTS.slice(0, each).map((garment) => ({ id: `${owner}-${garment}`, owner, garment })));

function play(ids: CharacterId[] = [...TWO], opts: { missing?: MissingThing[]; late?: boolean; health?: number } = {}) {
  const f = newFlight({ missing: opts.missing ?? [], late: opts.late ?? false, rand });
  const spot = (id: CharacterId) => ({ ...BASKET_SPOTS[CHARACTER_IDS.indexOf(id)]! });
  const friend = (id: CharacterId) => ({ id, pos: vec3(spot(id).x, 0, spot(id).z), grounded: true, health: opts.health ?? 100 });
  let here = ids.map(friend);
  const effects: FlightEffect[] = [];
  const of = <K extends FlightEffect['kind']>(kind: K) => effects.filter((e) => e.kind === kind) as Extract<FlightEffect, { kind: K }>[];
  const get = (id: CharacterId) => here.find((x) => x.id === id)!;
  const aboard = (p: Vec3) => Math.abs(p.x) <= 1.5 && Math.abs(p.z) <= 2 && Math.abs(p.y - basketY(f)) < 0.1;
  const tick = () => {
    const riders = here.filter((x) => aboard(x.pos));
    const before = basketY(f);
    const out = stepFlight(f, DT, here);
    for (const rider of riders) rider.pos = { ...rider.pos, y: rider.pos.y + basketY(f) - before };
    for (const e of out) if (e.kind === 'place' && get(e.id)) get(e.id).pos = { ...e.pos };
    for (const x of here) x.pos = flightPose(f, x.id)?.pos ?? x.pos;
    effects.push(...out);
    return out;
  };
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) tick();
  };
  // Steps until the test holds; false after twenty minutes.
  const until = (test: () => boolean) => {
    for (let i = 0; i < 72000 && !test(); i++) tick();
    return test();
  };
  const toPart = (part: FlightPart) => expect(until(() => f.part === part)).toBe(true);
  const stop = () => FLIGHT_STOPS[f.stop]!;
  const move = (id: CharacterId, pos: Vec3, grounded = true) => {
    get(id).pos = { ...pos };
    get(id).grounded = grounded;
  };
  const put = (id: CharacterId, place: string, dx = 0) => {
    const p = placePos(placeOf(stop(), place));
    move(id, vec3(p.x + dx, p.y, p.z));
  };
  const home = (id: CharacterId, x = spot(id).x, z = spot(id).z) => move(id, vec3(x, basketY(f), z));
  const fall = (id: CharacterId) => {
    move(id, vec3(8, -18, 8), false);
    tick();
  };
  const viewOf = (id: CharacterId) => flightView(f, id);
  const state = (id: CharacterId) => viewOf(id).friends[id]!;
  const join = (id: CharacterId) => here.push(friend(id));
  const leave = (id: CharacterId) => (here = here.filter((x) => x.id !== id));
  return { f, effects, of, get, tick, run, until, toPart, stop, move, put, home, fall, viewOf, state, join, leave };
}
type Play = ReturnType<typeof play>;

const lying = (f: Flight) => f.items.filter((i) => i.owner !== null && i.stop === f.stop && i.state === 'lying');
// Takes a thing lying at this stop and returns it with its place.
function fetch(p: Play, id: CharacterId, index = 0) {
  const item = lying(p.f)[index]!;
  p.put(id, item.place, 0.9);
  p.tick();
  expect(grab(p.f, id, item.id)).toBe(true);
  return item;
}

describe('the rules', () => {
  it('F1: owns health from the first step, tea raising the low ones', () => {
    const p = play(TWO, { health: 20 });
    p.tick();
    expect(p.of('health').map((e) => [e.id, e.health])).toEqual([['rafael', 60], ['huu', 60]]);
    p.get('huu').health = 5;
    p.run(1);
    expect(p.state('huu').health).toBe(60);
    const well = play(TWO, { health: 80 });
    well.tick();
    expect(well.of('health')).toEqual([]);
  });

  it('F2: runs the parts in order with their lengths, by how many there are', () => {
    for (const [ids, seconds] of [[['huu'], 90], [TWO, 90], [[...CHARACTER_IDS], 70]] as const) {
      const p = play([...ids]);
      const lengths: [FlightPart, number][] = [];
      expect(p.until(() => {
        if (lengths.at(-1)?.[0] !== p.f.part) lengths.push([p.f.part, Math.round(p.viewOf(ids[0]!).left)]);
        return p.of('done').length > 0;
      })).toBe(true);
      expect(lengths).toEqual([['takeoff', 30], ['stop1', seconds], ['ride1', 15], ['stop2', seconds], ['ride2', 15], ['stop3', seconds], ['ride3', 15], ['stop4', seconds], ['sunrise', 45], ['board', 12]]);
      expect(p.of('part').map((e) => e.part)).toEqual(lengths.map(([part]) => part));
      expect(p.tick()).toEqual([]);
    }
  });

  it('F2: a late group has less time at the first stop only', () => {
    const p = play([...CHARACTER_IDS], { late: true });
    p.toPart('stop1');
    expect(p.viewOf('huu').left).toBeCloseTo(55, 1);
    p.toPart('stop2');
    expect(p.viewOf('huu').left).toBeCloseTo(70, 1);
  });

  it('F3: deals the things to the stops and their decks in turn', () => {
    const p = play([...CHARACTER_IDS], { missing: things(CHARACTER_IDS, 4) });
    const owned = p.f.items.filter((i) => i.owner);
    expect([0, 1, 2, 3].map((s) => owned.filter((i) => i.stop === s).length)).toEqual([6, 6, 6, 6]);
    FLIGHT_STOPS.forEach((stop, s) => {
      const decks = stop.places.filter((x) => x.kind === 'high').map((x) => x.id);
      const counts = decks.map((d) => owned.filter((i) => i.stop === s && i.place === d).length);
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
      expect(owned.filter((i) => i.stop === s).every((i) => decks.includes(i.place))).toBe(true);
    });
    const uneven = play(TWO, { missing: things(TWO, 3) });
    expect([0, 1, 2, 3].map((s) => uneven.f.items.filter((i) => i.owner && i.stop === s).length)).toEqual([2, 2, 1, 1]);
  });

  it('F4: hands over the bag of whoever is back in the basket, hopping or not only once grounded', () => {
    const p = play(TWO, { missing: things(TWO, 4) });
    p.toPart('stop1');
    const thing = fetch(p, 'rafael');
    p.home('rafael');
    p.get('rafael').grounded = false;
    p.run(0.5);
    expect(p.of('back')).toEqual([]);
    p.get('rafael').grounded = true;
    p.tick();
    expect(p.of('back')).toEqual([{ kind: 'back', thing: thing.id, owner: thing.owner, garment: thing.garment, by: 'rafael' }]);
    expect(p.of('happiness')).toEqual([{ kind: 'happiness', id: thing.owner, amount: 2 }]);
    expect(p.state(thing.owner!).missing).not.toContain(thing.garment);
    expect(p.state('rafael').bag).toEqual([]);
  });

  it('F4: gas brought aboard adds 20 s', () => {
    const p = play(TWO);
    p.toPart('stop1');
    p.put('huu', p.stop().gas, 0.5);
    p.tick();
    expect(grab(p.f, 'huu', 'gas')).toBe(true);
    const before = p.viewOf('huu').left;
    p.home('huu');
    p.tick();
    expect(p.of('gas')).toEqual([{ kind: 'gas', by: 'huu' }]);
    expect(p.viewOf('huu').left).toBeCloseTo(before + 20, 1);
  });

  it('F5: grabs within reach, at a stop, while the bag has room', () => {
    const p = play(TWO, { missing: things(TWO, 6) });
    p.tick();
    expect(grab(p.f, 'huu', p.f.items[0]!.id)).toBe(false);
    p.toPart('stop1');
    const [first, second, third] = lying(p.f);
    p.put('huu', first!.place, 2.5);
    p.tick();
    expect(grab(p.f, 'huu', first!.id)).toBe(false);
    p.put('huu', first!.place, 0.9);
    p.get('huu').grounded = false;
    p.tick();
    expect(grab(p.f, 'huu', first!.id)).toBe(true);
    expect(grab(p.f, 'huu', first!.id)).toBe(false);
    expect(p.tick()).toContainEqual({ kind: 'grabbed', id: 'huu', what: first!.id });
    p.put('huu', p.stop().gas, 0.5);
    p.tick();
    expect(grab(p.f, 'huu', 'gas')).toBe(true);
    p.put('huu', second!.place, 0.9);
    p.tick();
    expect(grab(p.f, 'huu', second!.id)).toBe(false);
    expect(p.state('huu').bag).toEqual([{ id: first!.id, owner: first!.owner, garment: first!.garment }, 'gas']);
    expect(third).toBeDefined();
    expect(grab(p.f, 'luiz', second!.id)).toBe(false);
  });

  it('F6: the burner is one friend’s, aboard and near the middle', () => {
    const p = play(TWO);
    p.toPart('stop1');
    p.put('huu', 'a');
    p.home('rafael', 1.45, 1.9);
    p.tick();
    expect(takeBurner(p.f, 'huu')).toBe(false);
    expect(takeBurner(p.f, 'rafael')).toBe(false);
    p.home('rafael', 0, 0.5);
    p.tick();
    expect(takeBurner(p.f, 'rafael')).toBe(true);
    p.home('huu', 0, -0.5);
    p.tick();
    expect(takeBurner(p.f, 'huu')).toBe(false);
    expect(p.viewOf('huu').burner).toBe('rafael');
    expect(leaveBurner(p.f, 'huu')).toBe(false);
    expect(leaveBurner(p.f, 'rafael')).toBe(true);
    expect(takeBurner(p.f, 'huu')).toBe(true);
    p.put('huu', 'a');
    p.tick();
    expect(p.viewOf('huu').burner).toBeNull();
  });

  it('F6: a burn warns for a second, then moves one level in three', () => {
    const p = play(TWO);
    p.toPart('stop2');
    p.home('rafael', 0, 0);
    p.tick();
    expect(basketY(p.f)).toBe(2.5);
    expect(burn(p.f, 'rafael', -1)).toBe(false);
    takeBurner(p.f, 'rafael');
    expect(burn(p.f, 'rafael', 1)).toBe(false);
    expect(burn(p.f, 'rafael', -1)).toBe(true);
    expect(burn(p.f, 'rafael', -1)).toBe(false);
    expect(p.tick()).toContainEqual({ kind: 'burner', way: -1, by: 'rafael' });
    p.run(0.9);
    expect(basketY(p.f)).toBe(2.5);
    expect(p.viewOf('huu').burn).toEqual({ way: -1, by: 'rafael', warn: true });
    p.run(1.5);
    expect(p.viewOf('huu').burn!.warn).toBe(false);
    expect(basketY(p.f)).toBeGreaterThan(0.3);
    expect(basketY(p.f)).toBeLessThan(2.2);
    p.run(1.7);
    expect(basketY(p.f)).toBe(0);
    expect(p.viewOf('huu')).toMatchObject({ level: 0, basketY: 0, burn: null });
    expect(burn(p.f, 'rafael', -1)).toBe(false);
  });

  it('F7: with nobody aboard the pilot comes to whoever waited longest, level after level', () => {
    const p = play(TWO);
    p.toPart('stop3');
    p.put('huu', 'f');
    p.run(1);
    p.put('rafael', 'a');
    p.run(2.9);
    expect(p.of('burner')).toEqual([]);
    p.run(0.2);
    expect(p.of('burner')).toEqual([{ kind: 'burner', way: -1, by: 'pilot' }]);
    p.run(8);
    expect(basketY(p.f)).toBe(0);
    expect(p.of('burner')).toHaveLength(2);
  });

  it('F7: somebody aboard, or held, keeps the pilot still', () => {
    const p = play(TWO);
    p.toPart('stop2');
    p.put('huu', 'c');
    p.home('rafael');
    p.run(5);
    expect(p.of('burner')).toEqual([]);
    p.fall('rafael');
    p.run(3.1);
    expect(p.of('burner')).toEqual([{ kind: 'burner', way: -1, by: 'pilot' }]);
  });

  it('F8: one horn at each stop, again if gas took the time back up', () => {
    const p = play(TWO);
    p.toPart('stop1');
    p.until(() => p.viewOf('huu').left < 8);
    expect(p.of('horn')).toHaveLength(1);
    p.put('huu', p.stop().gas, 0.5);
    p.tick();
    grab(p.f, 'huu', 'gas');
    p.home('huu');
    p.toPart('ride1');
    expect(p.of('horn')).toHaveLength(2);
    p.toPart('ride2');
    expect(p.of('horn')).toHaveLength(3);
  });

  it('F9: what nobody carries is lost, a burn breaks off and the basket glides on', () => {
    const p = play(TWO, { missing: things(TWO, 4) });
    p.toPart('stop2');
    p.until(() => p.viewOf('huu').left < 2);
    p.home('rafael', 0, 0);
    p.tick();
    takeBurner(p.f, 'rafael');
    burn(p.f, 'rafael', -1);
    p.toPart('ride2');
    const from = basketY(p.f);
    expect(from).toBeLessThan(2.5);
    expect(from).toBeGreaterThan(0);
    expect(p.viewOf('huu').burn).toBeNull();
    expect(p.f.items.filter((i) => i.stop === 1).every((i) => i.state === 'lost')).toBe(true);
    p.run(RIDE_SECONDS - 0.1);
    expect(basketY(p.f)).toBeCloseTo(5, 2);
    expect(p.of('left')).toEqual([]);
  });

  it('F9: a friend outside gets a lift and arrives 5 s later with what they carry', () => {
    const p = play(TWO, { missing: things(TWO, 4) });
    p.toPart('stop1');
    p.until(() => p.viewOf('huu').left < 1);
    const thing = fetch(p, 'huu');
    p.toPart('ride1');
    expect(p.of('left')).toEqual([{ kind: 'left', id: 'huu' }]);
    expect(p.state('huu').state).toBe('lift');
    expect(p.viewOf('rafael').absent).toEqual(['a']);
    const spot = liftSpots(placeOf(FLIGHT_STOPS[1]!, 'a'))[0]!;
    p.run(3);
    const offset = liftOffset(p.viewOf('huu').drift.t);
    expect(flightPose(p.f, 'huu')!.pos.z).toBeCloseTo(spot.z + offset.z, 4);
    p.toPart('stop2');
    p.run(LIFT_DELAY - 0.2);
    expect(p.of('arrived')).toEqual([]);
    expect(p.viewOf('huu').absent).toEqual(['a']);
    p.run(0.3);
    expect(p.of('arrived')).toEqual([{ kind: 'arrived', id: 'huu' }]);
    expect(p.of('place').at(-1)).toEqual({ kind: 'place', id: 'huu', pos: spot });
    expect(p.viewOf('huu').absent).toEqual([]);
    expect(thing).toMatchObject({ state: 'carried', stop: 1, place: 'a' });
    p.home('huu');
    p.tick();
    expect(p.of('back')).toHaveLength(1);
  });

  it('F9: a fall after the lift puts what was carried on the arrival place', () => {
    const p = play(TWO, { missing: things(TWO, 4) });
    p.toPart('stop1');
    p.until(() => p.viewOf('huu').left < 1);
    const thing = fetch(p, 'huu');
    p.toPart('stop2');
    p.run(LIFT_DELAY + 0.1);
    p.fall('huu');
    expect(thing).toMatchObject({ state: 'lying', stop: 1, place: 'a' });
  });

  it('F10: after the last stop a friend outside comes down by parachute, and it counts', () => {
    const p = play(TWO, { missing: things(TWO, 4) });
    p.toPart('stop4');
    p.until(() => p.viewOf('huu').left < 1);
    fetch(p, 'huu');
    p.toPart('sunrise');
    expect(p.state('huu').state).toBe('chute');
    expect(p.of('left')).toEqual([]);
    expect(p.of('back')).toEqual([]);
    p.run(CHUTE_SECONDS + 0.1);
    expect(p.of('back')).toHaveLength(1);
    expect(p.of('fall')).toEqual([]);
    expect(p.state('huu')).toMatchObject({ state: 'up', health: 100, falls: 0 });
  });

  it('F11: a fall costs health and the bag, and floats back on a parachute', () => {
    const p = play(TWO, { missing: things(TWO, 4) });
    p.toPart('stop1');
    const thing = fetch(p, 'huu');
    p.fall('huu');
    expect(p.of('fall')).toEqual([{ kind: 'fall', id: 'huu' }]);
    expect(p.of('phrase')).toEqual([{ kind: 'phrase', id: 'huu' }]);
    expect(p.of('health')).toEqual([{ kind: 'health', id: 'huu', health: 85 }]);
    expect(thing.state).toBe('lying');
    expect(p.state('huu')).toMatchObject({ state: 'chute', falls: 1, bag: [] });
    p.run(2);
    const spot = BASKET_SPOTS[CHARACTER_IDS.indexOf('huu')]!;
    expect(flightPose(p.f, 'huu')!.pos.y).toBeCloseTo(parachuteAt(CHUTE_SECONDS - p.state('huu').left, 0, spot, false).y, 6);
    p.run(CHUTE_SECONDS - 1.9);
    expect(p.of('place').at(-1)).toEqual({ kind: 'place', id: 'huu', pos: vec3(spot.x, 0, spot.z) });
    expect(p.state('huu').state).toBe('up');
    expect(flightPose(p.f, 'huu')).toBeNull();
    expect(p.of('fall')).toHaveLength(1);
    p.fall('rafael');
    expect(p.of('phrase')).toHaveLength(1);
  });

  const downed = (p: Play, id: CharacterId) => {
    while (p.state(id).health > 0) {
      p.fall(id);
      p.run(CHUTE_SECONDS + 0.1);
    }
  };
  const weak = (ids: CharacterId[] = TWO) => {
    const p = play(ids);
    for (const id of ids) p.get(id).health = 100;
    p.toPart('stop1');
    for (const friend of Object.values(p.f.friends)) friend.health = 15;
    return p;
  };

  it('F11: at zero health they go down as they land, ride or no ride', () => {
    const p = weak();
    p.until(() => p.viewOf('huu').left < 2);
    p.fall('huu');
    expect(p.state('huu')).toMatchObject({ state: 'chute', health: 0 });
    p.toPart('stop2');
    expect(p.of('down')).toEqual([{ kind: 'down', id: 'huu' }]);
    expect(p.state('huu')).toMatchObject({ state: 'down', health: 0 });
    expect(p.of('left')).toEqual([]);
  });

  it('F12: a friend beside them holds use for 4 s, two no faster', () => {
    const p = weak(['rafael', 'huu', 'luiz']);
    downed(p, 'huu');
    const at = flightPose(p.f, 'huu')!.pos;
    p.move('rafael', vec3(at.x, at.y, at.z - 1.8));
    p.tick();
    expect(help(p.f, 'rafael', 'huu')).toBe(false);
    p.move('rafael', vec3(at.x, at.y, at.z - 1.4));
    p.move('luiz', vec3(at.x + 1, at.y, at.z - 0.5));
    p.tick();
    expect(help(p.f, 'rafael', 'huu')).toBe(true);
    p.run(3);
    expect(p.state('huu').help).toBeCloseTo(0.75, 1);
    help(p.f, 'rafael', null);
    p.tick();
    expect(p.state('huu').help).toBe(0);
    help(p.f, 'rafael', 'huu');
    p.run(2);
    p.move('rafael', vec3(at.x, at.y, at.z - 1.8));
    p.tick();
    expect(p.state('huu').help).toBe(0);
    p.move('rafael', vec3(at.x, at.y, at.z - 1.4));
    help(p.f, 'rafael', 'huu');
    help(p.f, 'luiz', 'huu');
    p.run(3.9);
    expect(p.of('up')).toEqual([]);
    p.run(0.2);
    expect(p.of('up')).toEqual([{ kind: 'up', id: 'huu' }]);
    expect(p.state('huu')).toMatchObject({ state: 'up', health: 30 });
  });

  it('F12: a helper who falls starts it over', () => {
    const p = weak(['rafael', 'huu', 'luiz']);
    downed(p, 'huu');
    const at = flightPose(p.f, 'huu')!.pos;
    p.move('rafael', vec3(at.x, at.y, at.z - 1));
    p.tick();
    help(p.f, 'rafael', 'huu');
    p.run(3);
    p.fall('rafael');
    expect(p.state('huu').help).toBe(0);
  });

  it('F13: everyone down at once loses the day, once', () => {
    const p = weak();
    p.fall('huu');
    p.fall('rafael');
    p.run(CHUTE_SECONDS + 0.1);
    expect(p.of('lost')).toHaveLength(1);
    expect(p.tick()).toEqual([]);
  });

  it('F13: alone, up after 5 s the first time and lost the second', () => {
    const p = weak(['huu']);
    downed(p, 'huu');
    expect(p.state('huu').left).toBeCloseTo(5, 0);
    p.run(5);
    expect(p.of('up')).toHaveLength(1);
    expect(p.state('huu').health).toBe(30);
    downed(p, 'huu');
    expect(p.of('lost')).toHaveLength(1);
  });

  it('F13: at sunrise nobody goes down', () => {
    const p = weak(['huu']);
    p.toPart('stop4');
    p.until(() => p.viewOf('huu').left < 1);
    p.fall('huu');
    p.toPart('sunrise');
    p.run(CHUTE_SECONDS + 0.1);
    expect(p.of('down')).toEqual([]);
    expect(p.of('lost')).toEqual([]);
    expect(p.state('huu')).toMatchObject({ state: 'up', health: 30 });
  });

  it('F14: if a leaver leaves only downed friends, they all get up', () => {
    const p = weak();
    downed(p, 'huu');
    p.leave('rafael');
    p.tick();
    expect(p.of('up')).toEqual([{ kind: 'up', id: 'huu' }]);
    expect(p.of('lost')).toEqual([]);
    expect(p.state('huu').health).toBe(30);
    p.f.friends.huu!.health = 15;
    downed(p, 'huu');
    p.run(5.1);
    expect(p.of('lost')).toEqual([]);
    expect(p.of('up')).toHaveLength(2);
  });

  it('F14: nor is the day lost when the last one standing leaves while another falls to 0', () => {
    const p = weak(['rafael', 'huu', 'luiz']);
    downed(p, 'huu');
    p.fall('rafael');
    p.leave('luiz');
    p.run(CHUTE_SECONDS + 1);
    expect(p.of('lost')).toEqual([]);
    expect([p.state('huu').state, p.state('rafael').state]).toEqual(['up', 'up']);
    expect([p.state('huu').health, p.state('rafael').health]).toEqual([30, 30]);
  });

  it('F15: a ride gives 10 health back, but not to the downed', () => {
    const p = weak(['rafael', 'huu', 'luiz']);
    downed(p, 'huu');
    p.f.friends.rafael!.health = 95;
    p.toPart('stop2');
    expect([p.state('rafael').health, p.state('huu').health, p.state('luiz').health]).toEqual([100, 0, 25]);
  });

  it('F16: a leaver takes their things out of the count and drops what they carried', () => {
    const p = play(['rafael', 'huu', 'luiz'], { missing: things(TWO, 4) });
    p.toPart('stop1');
    const thing = fetch(p, 'luiz');
    p.leave('luiz');
    p.tick();
    expect(thing.state).toBe('lying');
    p.leave(thing.owner!);
    p.tick();
    expect(p.f.items.some((i) => i.owner === thing.owner)).toBe(false);
  });

  it('F16: the burner of a leaver is free; a joiner is placed in the basket with nothing to fetch', () => {
    const p = play(TWO);
    p.tick();
    expect(p.of('place').map((e) => e.id)).toEqual(TWO);
    p.toPart('stop2');
    p.home('rafael', 0, 0);
    p.tick();
    takeBurner(p.f, 'rafael');
    p.leave('rafael');
    p.tick();
    expect(p.viewOf('huu').burner).toBeNull();
    p.join('luiz');
    p.tick();
    const spot = BASKET_SPOTS[CHARACTER_IDS.indexOf('luiz')]!;
    expect(p.of('place').at(-1)).toEqual({ kind: 'place', id: 'luiz', pos: vec3(spot.x, 2.5, spot.z) });
    expect(p.state('luiz').missing).toEqual([]);
  });

  it('F17: the sunrise gets everyone up, takes the photo, lands and sets them on the sand', () => {
    const p = weak(['rafael', 'huu', 'luiz']);
    downed(p, 'huu');
    p.toPart('sunrise');
    expect(p.of('up')).toEqual([{ kind: 'up', id: 'huu' }]);
    p.home('rafael', 0, 0);
    p.tick();
    expect(takeBurner(p.f, 'rafael')).toBe(false);
    p.run(19.8);
    expect(p.of('photo')).toEqual([]);
    p.run(0.3);
    expect(p.of('photo')).toHaveLength(1);
    expect(basketY(p.f)).toBe(0);
    p.run(18);
    expect(p.of('touchdown')).toHaveLength(1);
    const placed = p.of('place').length;
    p.until(() => p.f.t > TIP_AT - 0.1);
    expect(p.of('place')).toHaveLength(placed);
    // Nobody stands in the basket once it starts to tip.
    expect(tipAt(TIP_AT)).toBe(0);
    p.until(() => p.f.t > TIP_AT);
    const sand = p.of('place').slice(placed);
    expect(sand).toHaveLength(3);
    for (const e of sand) {
      expect(Math.abs(e.pos.x)).toBeGreaterThan(2);
      expect(e.pos.y).toBeCloseTo(-0.2);
    }
    p.toPart('board');
    expect(p.of('place').slice(placed)).toHaveLength(3);
  });

  it.each(['sunrise', 'board'] as const)('F17: who joins after the basket has tipped (%s) stands on the sand, on nobody', (part) => {
    const p = play(['rafael', 'huu']);
    p.toPart('sunrise');
    p.run(TIP_AT + 1);
    if (part === 'board') p.toPart('board');
    p.join('luiz');
    p.tick();
    const at = p.of('place').at(-1)!;
    expect(at.id).toBe('luiz');
    expect(at.pos.x).toBeGreaterThan(2);
    expect(at.pos.y).toBeCloseTo(-0.2);
    for (const id of ['rafael', 'huu'] as const) {
      const other = p.of('place').filter((e) => e.id === id).at(-1)!;
      expect(Math.hypot(other.pos.x - at.pos.x, other.pos.z - at.pos.z)).toBeGreaterThan(0.6);
    }
  });

  it('F18: the board, its titles and the reward', () => {
    const p = play(TWO, { missing: things(TWO, 2) });
    p.toPart('stop1');
    const thing = fetch(p, 'huu');
    p.home('huu');
    p.tick();
    p.fall('rafael');
    p.toPart('stop2');
    fetch(p, 'huu');
    p.home('huu');
    p.tick();
    p.toPart('board');
    const board = flightBoard(p.f);
    expect(board.friends.huu!.fetched).toBe(2);
    expect(board.friends.rafael).toMatchObject({ fetched: 0, falls: 1 });
    expect(board.friends[thing.owner!]!.missing.length).toBeLessThan(2);
    const counts = TWO.map((id) => board.friends[id]!.missing.length);
    expect(board.bestDressed).toEqual(TWO.filter((_, i) => counts[i] === Math.min(...counts)));
    expect(board.mostAir).toEqual(['rafael']);
    expect(p.of('board')).toHaveLength(1);
    // Two of the four came back.
    expect(p.of('happiness').filter((e) => e.amount === 5).map((e) => e.id)).toEqual(TWO);
    p.run(11.8);
    expect(p.of('done')).toEqual([]);
    p.run(0.3);
    expect(p.of('done')).toHaveLength(1);
  });

  it('F18: 10 for a full set, nothing under half; no falls, no title', () => {
    const full = play(TWO);
    full.toPart('board');
    expect(full.of('happiness').map((e) => e.amount)).toEqual([10, 10]);
    expect(flightBoard(full.f).mostAir).toEqual([]);
    expect(flightBoard(full.f).bestDressed).toEqual(TWO);
    const none = play(TWO, { missing: things(TWO, 2) });
    none.toPart('board');
    expect(none.of('happiness')).toEqual([]);
  });

  it('F19: only the burner sees far, and no unseen place is in the view', () => {
    const p = play(TWO, { missing: things(TWO, 6) });
    p.toPart('stop1');
    p.home('huu', 0, 0);
    p.tick();
    expect(p.viewOf('huu').things).toEqual([]);
    expect(p.viewOf('huu').gas).toEqual([]);
    takeBurner(p.f, 'huu');
    expect(p.viewOf('huu').things).toHaveLength(lying(p.f).length);
    expect(p.viewOf('huu').gas).toEqual([{ place: 'g', level: 0 }]);
    expect(p.viewOf('rafael').things).toEqual([]);
    p.put('rafael', 'a');
    p.tick();
    const near = p.viewOf('rafael').things;
    expect(near.length).toBeGreaterThan(0);
    expect(near.every((t) => t.place === 'b' && t.level === 0)).toBe(true);
    const view = p.viewOf('rafael');
    expect(view).toMatchObject({ part: 'stop1', stop: 1, level: 0, basketY: 0, absent: [], drift: { part: 'stop1' } });
    expect(Object.keys(view).sort()).toEqual(['absent', 'basketY', 'burn', 'burner', 'drift', 'friends', 'gas', 'left', 'level', 'part', 'stop', 'things']);
    p.toPart('ride1');
    expect(p.viewOf('huu').things).toEqual([]);
  });

  it('F20: effects never name a friend who is not present', () => {
    const p = play(TWO);
    p.toPart('stop1');
    p.put('huu', p.stop().gas, 0.5);
    p.tick();
    grab(p.f, 'huu', 'gas');
    p.leave('huu');
    const out = p.tick();
    expect(out.filter((e) => 'id' in e && e.id === 'huu')).toEqual([]);
  });

  it('the levels are the layout’s', () => {
    const p = play(TWO);
    p.toPart('stop3');
    expect(basketY(p.f)).toBe(levelY(2));
  });
});
