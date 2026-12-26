import { describe, expect, it, vi } from 'vitest';
import type { StoryStateMessage } from '@lodgy/shared';
import { createFridayControl } from './fridayControl';
import type { FridayUi } from './fridayUi';

const state = (more: Partial<StoryStateMessage>) => ({ day: 6, clock: 200, night: false, goals: [], friends: {}, ...more }) as unknown as StoryStateMessage;
const demo = (more: Record<string, unknown> = {}) => ({ phase: 'show' as const, presenter: 'rafael' as const, t: 3, order: ['rafael' as const, 'huu' as const], bug: null, frozen: false, scores: {}, claps: {}, boos: {}, votes: {}, winners: [], ...more });

function setup() {
  let time = 0;
  const ui = { update: vi.fn(), caption: vi.fn(), setVisible: vi.fn(), takeDrop: vi.fn(() => false), dispose: vi.fn() } satisfies FridayUi;
  const send = vi.fn();
  const play = vi.fn();
  const control = createFridayControl({ ui, send, play, now: () => time });
  const frame = (next: StoryStateMessage | null, more: Partial<{ me: 'rafael' | 'huu'; playing: boolean; halted: boolean }> = {}) =>
    control.frame(next, { me: 'rafael', present: ['rafael', 'huu'], touch: false, playing: true, ...more });
  return { ui, send, play, control, frame, at: (s: number) => void (time = s) };
}

describe('friday on the screen', () => {
  it('shows the model, and hides while paused', () => {
    const { ui, frame } = setup();
    frame(state({ search: { dawn: 0, vehicles: [], called: false, bread: [] } }));
    expect(ui.update).toHaveBeenLastCalledWith(expect.objectContaining({ part: 'search' }));
    expect(ui.setVisible).toHaveBeenLastCalledWith(true);
    frame(state({ search: { dawn: 0, vehicles: [], called: false, bread: [] } }), { playing: false });
    expect(ui.setVisible).toHaveBeenLastCalledWith(false);
    frame(state({}));
    expect(ui.update).toHaveBeenLastCalledWith(null);
  });

  it('sends the excuse with the time it took here', () => {
    const { send, control, frame, at } = setup();
    at(10);
    frame(state({ demo: demo({ bug: { id: 1, excuse: 'phone' } }) }));
    at(11.25);
    control.press({ type: 'excuse', choice: 'phone' });
    expect(send).toHaveBeenCalledWith({ type: 'excuse', choice: 'phone', took: 1.25 });
  });

  it('leaves a pause out of the time the excuse took', () => {
    const { send, control, frame, at } = setup();
    const up = state({ demo: demo({ bug: { id: 1, excuse: 'phone' } }) });
    at(10);
    frame(up);
    at(10.5);
    frame(up, { playing: false, halted: true });
    at(40);
    frame(up, { playing: false, halted: true });
    at(40.1);
    frame(up);
    at(40.5);
    control.press({ type: 'excuse', choice: 'phone' });
    expect(send).toHaveBeenCalledWith({ type: 'excuse', choice: 'phone', took: expect.closeTo(0.9, 5) });
  });

  it('takes its keys, and nothing while paused', () => {
    const { send, control, frame } = setup();
    frame(state({ demo: demo({ presenter: 'huu' }) }));
    expect(control.key('KeyJ')).toBe(true);
    expect(send).toHaveBeenCalledWith({ type: 'clap' });
    expect(control.key('KeyW')).toBe(false);
    frame(state({ demo: demo({ presenter: 'huu' }) }), { playing: false });
    expect(control.key('KeyJ')).toBe(false);
  });

  it('rings until the minute is under way, but not while paused', () => {
    const { play, frame, at } = setup();
    const dressing = (left: number, waiting = false) => state({ dressing: { left, waiting, things: [] } });
    frame(dressing(60, true));
    at(1);
    frame(dressing(60, true));
    expect(play).toHaveBeenCalledTimes(1);
    at(2.5);
    frame(dressing(58));
    expect(play).toHaveBeenCalledTimes(2);
    at(5);
    frame(dressing(55), { playing: false });
    at(8);
    frame(dressing(40));
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('says what was heard', () => {
    const { ui, control, frame } = setup();
    frame(state({ demo: demo() }));
    control.heard('clap', 'Huu');
    expect(ui.caption).toHaveBeenCalledWith('👏 Huu claps');
    control.heard('impact', 'Huu');
    expect(ui.caption).toHaveBeenCalledTimes(1);
  });
});
