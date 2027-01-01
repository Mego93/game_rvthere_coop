import { describe, expect, test } from 'vitest';
import type { CharacterId } from '../characters';
import { vec3 } from '../math';
import { TICK_DT } from '../constants';
import { DRESS_LOAD_SECONDS, DRESS_SECONDS } from './constants';
import { CLOTHES, dressingView, dropThing, leaveDressing, missingAfter, newDressing, returnDressing, stepDressing, useThing, type Dressing, type Thing } from './dressing';

// A row of places 3 m apart, so that one press reaches one thing.
const places = Array.from({ length: 40 }, (_, i) => ({ x: i * 3, y: 0, z: 0 }));
const dressed = (present: CharacterId[] = ['huu', 'luiz']) => newDressing(present, places.length, () => 0.3);
const thing = (d: Dressing, owner: CharacterId, kind: Thing['kind']) => d.things.find((entry) => entry.owner === owner && entry.kind === kind)!;
const at = (d: Dressing, owner: CharacterId, kind: Thing['kind'], yaw = 0) => {
  const where = thing(d, owner, kind).at;
  return { pos: 'place' in where ? vec3(places[where.place]!.x + 0.5, 0, 0) : vec3(999, 0, 0), yaw };
};
const run = (d: Dressing, seconds: number, ready: 'none' | 'some' | 'all' = 'all') => {
  const out = [];
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) out.push(stepDressing(d, TICK_DT, ready));
  return { horns: out.filter((entry) => entry.horn).length, over: out.some((entry) => entry.over) };
};

describe('the alarm', () => {
  test.each([1, 2, 6])('five things each for %i, every one in its own place', (count) => {
    const present = (['huu', 'luiz', 'rafael', 'sounile', 'nandan', 'alexander'] as const).slice(0, count);
    const d = dressed([...present]);
    expect(d.things).toHaveLength(count * 5);
    expect(new Set(d.things.map((entry) => JSON.stringify(entry.at))).size).toBe(count * 5);
    for (const id of present) expect(d.things.filter((entry) => entry.owner === id).map((entry) => entry.kind)).toEqual([...CLOTHES]);
  });
  test('the minute waits for everyone to have loaded', () => {
    const d = dressed();
    run(d, 5, 'none');
    run(d, 10, 'some');
    expect(dressingView(d)).toMatchObject({ waiting: true, left: DRESS_SECONDS });
    run(d, 1);
    expect(dressingView(d)).toMatchObject({ waiting: false, left: DRESS_SECONDS - 1 });
  });
  test('or 20 s after the first one has', () => {
    const d = dressed();
    run(d, DRESS_LOAD_SECONDS + 2, 'some');
    expect(dressingView(d)).toMatchObject({ waiting: false, left: DRESS_SECONDS - 2 });
  });
  test('the horn sounds at 30 and at 10 s, and the time runs out', () => {
    const d = dressed();
    expect(run(d, 29)).toEqual({ horns: 0, over: false });
    expect(run(d, 2)).toEqual({ horns: 1, over: false });
    expect(run(d, 20)).toEqual({ horns: 1, over: false });
    expect(run(d, 10)).toMatchObject({ over: true });
  });
});

describe('use', () => {
  test('one’s own is worn, another’s is held', () => {
    const d = dressed();
    expect(useThing(d, 'huu', at(d, 'huu', 'top'), places)).toBe('wore');
    expect(thing(d, 'huu', 'top').at).toEqual({ worn: 'huu' });
    expect(useThing(d, 'huu', at(d, 'luiz', 'jacket'), places)).toBe('held');
    expect(thing(d, 'luiz', 'jacket').at).toEqual({ held: 'huu' });
  });
  test('out of reach nothing happens', () => {
    const d = dressed();
    const near = at(d, 'huu', 'top');
    expect(useThing(d, 'huu', { pos: vec3(near.pos.x, 0, 1.3), yaw: 0 }, places)).toBeNull();
    expect(useThing(d, 'huu', { pos: vec3(near.pos.x, 3, 0), yaw: 0 }, places)).toBeNull();
  });
  test('a held thing is first put down for the next one', () => {
    const d = dressed();
    useThing(d, 'huu', at(d, 'luiz', 'jacket'), places);
    const spot = at(d, 'luiz', 'top');
    expect(useThing(d, 'huu', spot, places)).toBe('held');
    expect(thing(d, 'luiz', 'jacket').at).toEqual({ floor: spot.pos });
    expect(thing(d, 'luiz', 'top').at).toEqual({ held: 'huu' });
  });
  test('with a thing in hand and nothing else near, he wears it over his own look', () => {
    const d = dressed();
    useThing(d, 'huu', at(d, 'luiz', 'jacket'), places);
    expect(useThing(d, 'huu', { pos: vec3(999, 0, 0), yaw: 0 }, places)).toBe('wore');
    expect(thing(d, 'luiz', 'jacket').at).toEqual({ worn: 'huu' });
  });
  test('what another wears or holds is not to be taken', () => {
    const d = dressed();
    const spot = at(d, 'huu', 'top');
    useThing(d, 'huu', spot, places);
    expect(useThing(d, 'luiz', spot, places)).toBeNull();
  });
});

describe('drop', () => {
  const huu = { pos: vec3(500, 0, 500), yaw: 0 };
  const holding = (owner: CharacterId = 'luiz') => {
    const d = dressed(['huu', 'luiz', 'rafael']);
    useThing(d, 'huu', at(d, owner, 'jacket'), places);
    return d;
  };
  // Forward at yaw 0 is -z.
  test('to the owner in front, who wears it at once', () => {
    const d = holding();
    expect(dropThing(d, 'huu', huu, [{ id: 'luiz', pos: vec3(500, 0, 495) }])).toBe('given');
    expect(thing(d, 'luiz', 'jacket').at).toEqual({ worn: 'luiz' });
  });
  test('to another friend in front, who holds it; the nearest of two', () => {
    const d = holding();
    dropThing(d, 'huu', huu, [{ id: 'luiz', pos: vec3(500, 0, 494.5) }, { id: 'rafael', pos: vec3(500, 0, 497) }]);
    expect(thing(d, 'luiz', 'jacket').at).toEqual({ held: 'rafael' });
  });
  test.each([['behind', vec3(500, 0, 503)], ['to the side', vec3(503, 0, 498)], ['too far', vec3(500, 0, 493.9)]])('a friend %s does not count: it lies on the floor', (_, pos) => {
    const d = holding();
    expect(dropThing(d, 'huu', huu, [{ id: 'luiz', pos }])).toBe('dropped');
    expect(thing(d, 'luiz', 'jacket').at).toEqual({ floor: huu.pos });
  });
  test('a friend whose hands are full does not count, unless it is his own', () => {
    const d = holding();
    useThing(d, 'rafael', at(d, 'huu', 'top'), places);
    useThing(d, 'luiz', at(d, 'huu', 'trousers'), places);
    const front = [{ id: 'rafael' as const, pos: vec3(500, 0, 497) }];
    expect(dropThing(d, 'huu', huu, front)).toBe('dropped');
    useThing(d, 'huu', { pos: huu.pos, yaw: 0 }, places);
    expect(dropThing(d, 'huu', huu, [{ id: 'luiz', pos: vec3(500, 0, 497) }])).toBe('given');
    expect(thing(d, 'luiz', 'jacket').at).toEqual({ worn: 'luiz' });
  });
  test('with empty hands nothing', () => {
    expect(dropThing(dressed(), 'huu', huu, [])).toBeNull();
  });
});

describe('when the morning is over', () => {
  test('ends once nothing lies in the villa', () => {
    const d = dressed(['huu']);
    for (const kind of CLOTHES) useThing(d, 'huu', at(d, 'huu', kind), places);
    expect(stepDressing(d, TICK_DT, 'all').over).toBe(true);
    expect(missingAfter(d.things, ['huu'])).toEqual({ huu: ['sock', 'scarf', 'glove', 'sock2'] });
  });
  test('two clothes at most are lost, the first two in order, and two small things each', () => {
    const d = dressed();
    expect(missingAfter(d.things, ['huu', 'luiz'])).toEqual({ huu: ['top', 'trousers', 'sock', 'scarf'], luiz: ['top', 'trousers', 'sock', 'scarf'] });
  });
  test('what anybody holds or wears is safe', () => {
    const d = dressed();
    useThing(d, 'huu', at(d, 'huu', 'top'), places);
    useThing(d, 'huu', at(d, 'huu', 'trousers'), places);
    useThing(d, 'huu', at(d, 'huu', 'jacket'), places);
    useThing(d, 'luiz', at(d, 'huu', 'shoeLeft'), places);
    expect(missingAfter(d.things, ['huu', 'luiz']).huu).toEqual(['shoeRight', 'sock', 'scarf']);
  });
});

describe('leaving and coming back', () => {
  test('what he held or had borrowed goes back to its place, and his own clothes stay on him', () => {
    const d = dressed();
    const jacket = { ...thing(d, 'luiz', 'jacket').at };
    const top = { ...thing(d, 'luiz', 'top').at };
    useThing(d, 'huu', at(d, 'huu', 'top'), places);
    useThing(d, 'huu', at(d, 'luiz', 'jacket'), places);
    useThing(d, 'huu', { pos: vec3(999, 0, 0), yaw: 0 }, places);
    useThing(d, 'huu', at(d, 'luiz', 'top'), places);
    leaveDressing(d, 'huu');
    expect(thing(d, 'luiz', 'jacket').at).toEqual(jacket);
    expect(thing(d, 'luiz', 'top').at).toEqual(top);
    expect(thing(d, 'huu', 'top').at).toEqual({ worn: 'huu' });
  });
  test('a friend who reloads has them again, unless another took one meanwhile', () => {
    const d = dressed();
    const jacketAt = at(d, 'luiz', 'jacket');
    useThing(d, 'huu', jacketAt, places);
    useThing(d, 'huu', { pos: vec3(999, 0, 0), yaw: 0 }, places);
    const topAt = at(d, 'luiz', 'top');
    useThing(d, 'huu', topAt, places);
    leaveDressing(d, 'huu');
    useThing(d, 'luiz', topAt, places);
    returnDressing(d, 'huu');
    expect(thing(d, 'luiz', 'jacket').at).toEqual({ worn: 'huu' });
    expect(thing(d, 'luiz', 'top').at).toEqual({ worn: 'luiz' });
  });
  test('the view says where everything is, in whole seconds', () => {
    const d = dressed();
    run(d, 0.5);
    const view = dressingView(d);
    expect(view.left).toBe(DRESS_SECONDS);
    expect(view.things).toHaveLength(10);
    expect(Object.keys(view.things[0]!).sort()).toEqual(['at', 'kind', 'owner']);
  });
});
