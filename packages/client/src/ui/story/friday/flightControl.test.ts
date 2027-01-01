import { levelY, vec3, type ClientMessage, type FlightFriendView } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { createFlightControl } from './flightControl';
import type { FlightContext, FlightModel, FlightState } from './flightModel';

const friend = (extra: Partial<FlightFriendView> = {}): FlightFriendView => ({ state: 'up', left: 0, help: 0, health: 80, falls: 0, missing: [], bag: [], ...extra });
const view = (extra: Partial<FlightState> = {}): FlightState => ({
  part: 'stop2', left: 45, stop: 2, level: 1, basketY: levelY(1), burn: null, burner: null, friends: { luiz: friend(), huu: friend() }, things: [], gas: [], absent: [], drift: { part: 'stop2', t: 3 }, ...extra,
});
const ctx: FlightContext = { me: 'luiz', pos: vec3(0, levelY(1), 0), others: { huu: vec3(1, levelY(1), 0) } };

function make() {
  const sent: ClientMessage[] = [];
  let shown: FlightModel | null = null;
  const captions: string[] = [];
  const control = createFlightControl({ ui: { update: (m) => (shown = m), caption: (t) => captions.push(t), marks() {}, setVisible() {}, dispose() {} }, send: (m) => sent.push(m) });
  return { control, sent, shown: () => shown, captions };
}

describe('the flight’s keys', () => {
  it('takes and leaves the burner with F, and burns with the arrows', () => {
    const { control, sent } = make();
    control.frame(view(), ctx, true);
    expect(control.key('KeyF', true)).toBe(true);
    control.key('KeyF', false);
    control.frame(view({ burner: 'luiz' }), ctx, true);
    control.key('ArrowDown', true);
    control.key('ArrowUp', true);
    control.key('KeyF', true);
    expect(sent).toEqual([{ type: 'flightBurner', take: true }, { type: 'flightBurn', way: -1 }, { type: 'flightBurner', take: false }]);
  });

  it('helps for as long as F is held', () => {
    const { control, sent } = make();
    const down = view({ friends: { luiz: friend(), huu: friend({ state: 'down' }) } });
    control.frame(down, ctx, true);
    control.key('KeyF', true);
    control.frame(view({ friends: { luiz: friend(), huu: friend({ state: 'down', help: 0.4 }) } }), ctx, true);
    control.key('KeyF', false);
    expect(sent).toEqual([{ type: 'flightHelp', id: 'huu' }, { type: 'flightHelp', id: null }]);
  });

  it('lets go when the friend is up again, or when the game is left, without the key', () => {
    const { control, sent } = make();
    const down = view({ friends: { luiz: friend(), huu: friend({ state: 'down' }) } });
    control.frame(down, ctx, true);
    control.key('KeyF', true);
    control.frame(view(), ctx, true);
    control.frame(down, ctx, true);
    control.key('KeyF', true);
    control.frame(down, ctx, false);
    expect(sent).toEqual([{ type: 'flightHelp', id: 'huu' }, { type: 'flightHelp', id: null }, { type: 'flightHelp', id: 'huu' }, { type: 'flightHelp', id: null }]);
  });

  it('claims no key it has no use for, and none outside play', () => {
    const { control, sent } = make();
    control.frame(view(), { ...ctx, pos: vec3(1.4, levelY(1), 1.9) }, true);
    expect(control.key('KeyF', true)).toBe(false);
    expect(control.key('ArrowUp', true)).toBe(false);
    control.frame(view(), ctx, false);
    expect(control.key('KeyF', true)).toBe(false);
    expect(sent).toEqual([]);
  });

  it('shows in words what is heard', () => {
    const { control, captions } = make();
    for (const kind of ['burner', 'horn', 'cloth', 'flash', 'shot']) control.heard(kind);
    expect(captions).toEqual(['The burner roars', 'A horn: the wind is coming', 'Cloth snaps: a parachute opens', 'Click: the photo']);
  });
});
