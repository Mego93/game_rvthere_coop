import { describe, expect, it } from 'vitest';
import { getCourse, jamView, newJam, vec3, type JamView } from '@lodgy/shared';
import { connectedCount, jamHud, jamModel, riadMap, timeLine, vibeLine, type JamModelInput } from './jamModel';

const place = getCourse('jam').jam!;
const view = (over: Partial<JamView> = {}): JamView => ({ ...jamView(newJam(4)), ...over });
const far = vec3(40, 0, 280);
const input = (over: Partial<Omit<JamModelInput, 'me'>> & { seat?: string | null; pos?: typeof far; downed?: number | null } = {}): JamModelInput => {
  const { seat = 'seat1', pos = far, downed = null, ...rest } = over;
  return { jam: view(), place, me: { id: 'huu', pos, seat, downed }, present: 4, ...rest };
};
const man = place.blockages[2]!.men![0];
const beside = vec3(man.x + 1, man.y, man.z);

describe('the time to the appointment', () => {
  it('counts down in minutes, turns urgent under 30 s and then says late', () => {
    expect(timeLine(view({ left: 151 }))).toEqual({ text: 'Appointment in 2:31', urgent: false });
    expect(timeLine(view({ left: 30 }))).toEqual({ text: 'Appointment in 0:30', urgent: false });
    expect(timeLine(view({ left: 29 }))).toEqual({ text: 'Appointment in 0:29', urgent: true });
    expect(timeLine(view({ left: 0, late: true }))).toEqual({ text: 'Late, but they are waiting', urgent: true });
  });
});

describe('the next thing to do', () => {
  it('has the driver squeeze past and the others clear the next blockage', () => {
    expect(jamModel(input({ seat: 'driver' })).line).toBe('Squeeze past the queue');
    expect(jamModel(input()).line).toBe('Clear the way: the scooter');
    expect(jamModel(input({ seat: null })).line).toBe('Clear the way: the scooter');
    expect(jamModel(input({ jam: view({ open: [true, false, false] }) })).line).toBe('Clear the way: the fruit cart');
    expect(jamModel(input({ jam: view({ open: [true, true, false] }) })).line).toBe('Clear the way: calm the two drivers');
  });

  it('tells a driver at a blockage to wait, and one alone to get out and clear it', () => {
    const jam = view({ reached: [4, null, null] });
    expect(jamModel(input({ jam, seat: 'driver' })).line).toBe('Wait while they clear the scooter');
    expect(jamModel(input({ jam, seat: 'driver', present: 1 })).line).toBe('Get out and clear the way: the scooter');
  });

  it('sends everyone on to the riad once the way is open', () => {
    const jam = view({ open: [true, true, true] });
    expect(jamModel(input({ jam, seat: 'driver' })).line).toBe('Stop in the marked place at the riad');
    expect(jamModel(input({ jam })).line).toBe('On to the riad');
    expect(jamModel(input({ jam, seat: null })).line).toBe('Go to the riad’s door');
  });

  it('ends with getting out at the riad and who is at the door', () => {
    const jam = view({ open: [true, true, true], stopped: true, atDoor: ['luiz', 'rafael'] });
    expect(jamModel(input({ jam, seat: 'driver' }))).toMatchObject({ line: 'Out of the car, the riad is on the right', atDoor: 'At the door: 2 of 4' });
    expect(jamModel(input({ jam, seat: null })).line).toBe('Go to the riad’s door');
    expect(jamModel(input({ jam: { ...jam, atDoor: ['huu'] }, seat: null })).line).toBe('Wait at the door for the others');
    expect(jamModel(input()).atDoor).toBeNull();
  });

  it('says nothing to a friend who is down, or once the group has arrived', () => {
    expect(jamModel(input({ downed: 3, seat: null })).line).toBeNull();
    expect(jamModel(input({ jam: view({ ending: true, stopped: true }) }))).toMatchObject({ line: null, drivers: null, calm: null, atDoor: null, ending: true });
  });
});

describe('the drivers’ 45 s', () => {
  it('show as a part of the bar once the blockage is reached, until it is open', () => {
    expect(jamModel(input()).drivers).toBeNull();
    expect(jamModel(input({ jam: view({ reached: [9, null, null] }) })).drivers).toBeCloseTo(0.2);
    expect(jamModel(input({ jam: view({ reached: [45, null, null], open: [true, false, false] }) })).drivers).toBeNull();
  });
});

it('drops the drivers’ bar once the car stands at the riad', () => {
  expect(jamModel(input({ jam: view({ reached: [9, null, null], stopped: true }) })).drivers).toBeNull();
});

describe('calming a man', () => {
  const jam = view({ open: [true, true, false], calm: [2, 0] });
  it('is offered beside him on foot, with what has been done', () => {
    expect(jamModel(input({ jam, seat: null, pos: beside })).calm).toEqual({ who: 0, done: 2, of: 3 });
  });
  it('is not offered from the car, when down, further off or once he is calm', () => {
    expect(jamModel(input({ jam, pos: beside })).calm).toBeNull();
    expect(jamModel(input({ jam, seat: null, pos: beside, downed: 2 })).calm).toBeNull();
    expect(jamModel(input({ jam, seat: null, pos: vec3(man.x + 4, man.y, man.z) })).calm).toBeNull();
    expect(jamModel(input({ jam: { ...jam, calm: [3, 3] }, seat: null, pos: beside })).calm).toBeNull();
    expect(jamModel(input({ jam: { ...jam, open: [true, true, true] }, seat: null, pos: beside })).calm).toBeNull();
  });
});

describe('the way on the radar and the map', () => {
  const model = { goal: null as { bearing: number; distance: number } | null, mapEntities: [{ id: 'c1', kind: 'checkpoint' as const, x: 0, z: 0 }, { id: 'p2', kind: 'player' as const, x: 1, z: 1 }] };
  it('points everyone to the riad from the start, shows the traffic and no checkpoint', () => {
    const out = jamHud(model, { marker: place.marker, from: far, traffic: [{ id: 'q', kind: 'car', x: 3, y: 0, z: 4, yaw: 0, speed: 0 }] });
    expect(out.goal!.distance).toBeCloseTo(Math.hypot(place.marker.x - far.x, place.marker.z - far.z));
    expect(out.mapEntities.map((entity) => entity.kind)).toEqual(['player', 'traffic', 'restaurant']);
    expect(jamHud(model, { marker: place.marker, from: null, traffic: [] }).goal).toBeNull();
  });
  it('draws a tourist map with the riad as its goal', () => {
    const paper = riadMap();
    expect(paper.labels.find((label) => label.kind === 'goal')!.lines.join(' ')).toBe('Riad Aïe Aïe');
    expect(paper.restaurant.x).toBeLessThan(paper.width / 2);
  });
});

describe('at the villa', () => {
  it('counts the friends at a laptop', () => {
    expect(vibeLine(['luiz', 'huu', 'rafael', 'nandan'], 6)).toBe('4 of 6 are vibecoding');
    expect(vibeLine(['luiz'], 1)).toBe('1 of 1 is vibecoding');
    expect(vibeLine([], 3)).toBeNull();
    expect(vibeLine(undefined, 3)).toBeNull();
  });
});

describe('who is counted', () => {
  it('leaves out a friend who is disconnected, as the server does', () => {
    expect(connectedCount([{ connected: true }, { connected: false }, { connected: true }])).toBe(2);
  });
});
