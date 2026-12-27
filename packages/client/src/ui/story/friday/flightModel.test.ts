import { FLIGHT_STOPS, levelY, placeOf, placePos, vec3, type FlightFriendView, type FlightView } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { flightModel, type FlightContext, type FlightState } from './flightModel';

const friend = (extra: Partial<FlightFriendView> = {}): FlightFriendView => ({ state: 'up', left: 0, help: 0, health: 80, falls: 0, missing: [], bag: [], ...extra });
const view = (extra: Partial<FlightView> = {}): FlightState => ({
  part: 'stop2', left: 45.4, stop: 2, level: 1, basketY: levelY(1), burn: null, burner: null, friends: { luiz: friend(), huu: friend() }, things: [], gas: [], absent: [], drift: { part: 'stop2', t: 3 }, ...extra,
});
const at = (x: number, z: number, y = levelY(1)): FlightContext => ({ me: 'luiz', pos: vec3(x, y, z), others: {} });
const deck = placePos(placeOf(FLIGHT_STOPS[1]!, 'b'));
const scarf = { id: 't1', owner: 'huu' as const, garment: 'scarf' as const, place: 'b', level: 1 };

describe('the head', () => {
  it('counts the stop down, urgent with the horn', () => {
    expect(flightModel(view(), at(0, 0)).head).toEqual({ title: 'Stop 2 of 4 · 0:46', line: 'Nothing of yours is missing', urgent: false });
    const late = flightModel(view({ left: 9.2 }), at(0, 0));
    expect(late.head.urgent).toBe(true);
    expect(late.note).toBe('The wind is coming back!');
  });

  it('says what one still misses', () => {
    const model = flightModel(view({ friends: { luiz: friend({ missing: ['scarf', 'leftShoe'] }) } }), at(0, 0));
    expect(model.head.line).toBe('Still missing: scarf, left shoe');
  });

  it('says what has happened to oneself, and who fires the burner', () => {
    const me = (extra: Partial<FlightFriendView>) => flightModel(view({ friends: { luiz: friend(extra) } }), at(0, 0)).note;
    expect(me({ state: 'down' })).toBe('You are down — a friend can help you up');
    expect(me({ state: 'down', left: 2.3 })).toBe('You are down — up again in 3 s');
    expect(me({ state: 'chute', left: 5 })).toBe('Parachute — back to the basket');
    expect(me({ state: 'lift', left: 4.1 })).toBe('Left behind — the strangers bring you in 5 s');
    expect(flightModel(view({ burn: { way: -1, by: 'huu', warn: true } }), at(0, 0)).note).toBe('Huu fires the burner: going down');
    expect(flightModel(view({ burn: { way: 1, by: 'pilot', warn: false } }), at(0, 0)).note).toBe('The pilot fires the burner: going up');
  });
});

describe('what one can do', () => {
  it('takes a free burner from the middle of the basket, and only there', () => {
    expect(flightModel(view(), at(0.2, 0.3)).act).toEqual({ kind: 'burner', label: 'Take the burner' });
    expect(flightModel(view(), at(1.4, 1.9)).act).toBeNull();
    expect(flightModel(view({ burner: 'huu' }), at(0, 0)).act).toBeNull();
  });

  it('offers no burner at a stop with one level, where it could go nowhere', () => {
    expect(flightModel(view({ part: 'stop1', stop: 1, level: 0, basketY: levelY(0) }), { ...at(0, 0), pos: vec3(0, levelY(0), 0) }).act).toBeNull();
  });

  it('offers up and down only to who holds it, and not beyond the stop’s levels or during a burn', () => {
    expect(flightModel(view(), at(0, 0)).burner).toBeNull();
    const mine = flightModel(view({ burner: 'luiz' }), at(0, 0));
    expect(mine.burner).toEqual({ up: false, down: true });
    expect(mine.act).toEqual({ kind: 'leave', label: 'Let go of the burner' });
    expect(flightModel(view({ burner: 'luiz', level: 0 }), at(0, 0)).burner).toEqual({ up: true, down: false });
    expect(flightModel(view({ burner: 'luiz', burn: { way: -1, by: 'luiz', warn: true } }), at(0, 0)).burner).toEqual({ up: false, down: false });
  });

  it('grabs what lies within reach while the bag has room', () => {
    const reach = at(deck.x, deck.z + 0.5);
    expect(flightModel(view({ things: [scarf] }), reach).act).toEqual({ kind: 'grab', what: 't1', label: 'Take Huu’s scarf' });
    const full = view({ things: [scarf], friends: { luiz: friend({ bag: ['gas', { id: 't2', owner: 'luiz', garment: 'top' }] }) } });
    expect(flightModel(full, reach).act).toBeNull();
    expect(flightModel(full, reach).bag).toBe('Bag full: spare gas, your top');
    expect(flightModel(view({ things: [scarf] }), at(0, 1.9)).act).toBeNull();
  });

  it('helps a friend who is down beside one, before anything else', () => {
    const state = view({ friends: { luiz: friend(), huu: friend({ state: 'down', help: 0.5 }) } });
    const ctx = { ...at(0, 0), others: { huu: vec3(0.9, levelY(1), 0) } };
    expect(flightModel(state, ctx).act).toEqual({ kind: 'help', who: 'huu', label: 'Hold to help Huu up · 50%' });
    expect(flightModel(state, { ...ctx, others: { huu: vec3(4, levelY(1), 0) } }).act?.kind).toBe('burner');
  });

  it('offers nothing to a friend who is down', () => {
    const state = view({ burner: null, friends: { luiz: friend({ state: 'down' }) } });
    expect(flightModel(state, at(0, 0)).act).toBeNull();
  });
});

describe('the end', () => {
  it('shows the photo for five seconds of the sunrise', () => {
    const sunrise = (t: number) => flightModel(view({ part: 'sunrise', drift: { part: 'sunrise', t } }), at(0, 0)).photo;
    expect([sunrise(19.9), sunrise(20), sunrise(24.9), sunrise(25)]).toEqual([false, true, true, false]);
  });

  it('puts up the board with the two titles', () => {
    const board = { friends: { luiz: { fetched: 2, falls: 0, missing: [] }, huu: { fetched: 1, falls: 3, missing: ['sock' as const] } }, bestDressed: ['luiz' as const], mostAir: ['huu' as const] };
    expect(flightModel({ ...view({ part: 'board' }), board }, at(0, 0)).board).toEqual({
      rows: [{ name: 'Luiz', fetched: '2', falls: '0', missing: '—' }, { name: 'Huu', fetched: '1', falls: '3', missing: 'sock' }],
      titles: ['Best dressed: Luiz', 'Most time in the air: Huu'],
    });
  });
});
