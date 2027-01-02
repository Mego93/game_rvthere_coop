import { LOUNGE_INTRO_SECONDS, TICK_DT, loungeView, newLounge, rounded, stepLounge, type CharacterId, type LoungeEffect, type LoungeSideView, type LoungeView } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { blendLounge, createLoungeMover, createLoungeSounds, loungeAhead, loungeControls } from './loungeModel';

const ALL: CharacterId[] = ['alexander', 'rafael', 'nandan', 'luiz', 'sounile', 'huu'];
const server = (present: CharacterId[] = ALL) => newLounge({ seed: 1, present, suits: [] });
const inVideo = (present: CharacterId[] = ALL) => {
  const lounge = server(present);
  for (let i = 0; i < 400 && lounge.phase !== 'video'; i++) stepLounge(lounge, TICK_DT, {}, present);
  return lounge;
};
const own = (view: LoungeView, id: CharacterId) => view.friends.find((f) => f.id === id)!;

describe('moving ahead in the lounge', () => {
  it('replays the inputs at the walking speed and stays in the room', () => {
    const view = loungeView(inVideo());
    const x = own(view, 'huu').x;
    expect(loungeAhead(view, 'huu', [1, 1, 1])!.x).toBeCloseTo(x + 3 * 2.6 * TICK_DT, 5);
    expect(loungeAhead(view, 'huu', Array(600).fill(-1))!.x).toBe(-8);
    expect(loungeAhead(view, 'huu', [NaN, 5])!.x).toBeCloseTo(x + 2.6 * TICK_DT, 5);
  });

  it('moves the picture, not the friend, for the one filming', () => {
    const view = loungeView(inVideo());
    view.picture = { x: 0, by: 'huu', standX: 0 };
    const moved = loungeAhead(view, 'huu', [1, 1])!;
    expect(moved.picture).toBeCloseTo(2 * 3 * TICK_DT, 5);
    expect(moved.x).toBe(own(view, 'huu').x);
  });

  it('is not for the star, Luiz, the slide, the end, or before the start', () => {
    const view = loungeView(inVideo());
    expect(loungeAhead(view, 'alexander', [1])).toBeNull();
    expect(loungeAhead(view, 'luiz', [1])).toBeNull();
    expect(loungeAhead({ ...view, phase: 'slide' }, 'huu', [1])).toBeNull();
    expect(loungeAhead({ ...view, phase: 'done' }, 'huu', [1])).toBeNull();
    const waiting = loungeView(server());
    expect(waiting.left).toBe(LOUNGE_INTRO_SECONDS);
    expect(loungeAhead(waiting, 'huu', [1])).toBeNull();
    expect(loungeAhead({ ...waiting, left: 2 }, 'huu', [1])).not.toBeNull();
    expect(loungeAhead({ ...view, friends: [] }, 'huu', [1])).toBeNull();
  });

  it.each([3, 6])('stays within 5 cm of the server with %i ticks of delay each way', (delay) => {
    const lounge = inVideo();
    const mover = createLoungeMover('huu');
    const sent: { at: number; seq: number; move: number }[] = [];
    const answers: { at: number; view: LoungeView; ack: number }[] = [];
    const queue: { seq: number; move: number }[] = [];
    const predicted = new Map<number, number>();
    const truth = new Map<number, number>();
    let ack = 0;
    let move = 0;
    for (let tick = 1; tick <= 360; tick++) {
      // One direction for a while, then the other, then standing.
      move = tick < 120 ? 1 : tick < 240 ? -1 : 0;
      sent.push({ at: tick + delay, seq: tick, move });
      mover.record(tick, { moveX: move } as never);
      while (sent[0] && sent[0].at <= tick) queue.push(sent.shift()!);
      const input = queue.shift();
      stepLounge(lounge, TICK_DT, input ? { huu: { move: input.move, use: false } } : {}, ALL);
      if (input) {
        ack = input.seq;
        truth.set(ack, lounge.friends.huu!.x);
      }
      if (tick % 3 === 0) answers.push({ at: tick + delay, view: rounded<LoungeSideView>({ kind: 'lounge', lounge: loungeView(lounge) }).lounge, ack });
      while (answers[0] && answers[0].at <= tick) {
        const answer = answers.shift()!;
        mover.correct(answer.view, answer.ack);
      }
      if (answers.length || tick > delay * 2 + 3) predicted.set(tick, own(mover.ahead(loungeView(lounge), 1), 'huu').x);
    }
    let compared = 0;
    for (const [seq, x] of predicted) {
      // Until the first answer there is nothing to move on from.
      if (seq <= delay * 2 + 3 || !truth.has(seq)) continue;
      compared++;
      expect(Math.abs(x - truth.get(seq)!)).toBeLessThanOrEqual(0.05);
    }
    expect(compared).toBeGreaterThan(300);
  });

  it('forgets what was sent when the world stands still', () => {
    const view = loungeView(inVideo());
    const mover = createLoungeMover('huu');
    mover.correct(view, 0);
    mover.record(1, { moveX: 1 } as never);
    mover.pause();
    expect(own(mover.ahead(view, 1), 'huu').x).toBeCloseTo(own(view, 'huu').x, 5);
  });
});

describe('the lounge’s button', () => {
  const view = () => loungeView(inVideo());
  const at = (v: LoungeView, id: CharacterId, x: number) => {
    own(v, id).x = x;
    return v;
  };

  it('is named for what it does', () => {
    expect(loungeControls(at(view(), 'huu', 0.5), 'huu').use).toBe('Film');
    expect(loungeControls(at(view(), 'huu', -3), 'huu').use).toBe('Light');
    expect(loungeControls(at(view(), 'huu', 7), 'huu').use).toBeNull();
    const carrying = view();
    own(carrying, 'huu').role = 'light';
    expect(loungeControls(carrying, 'huu').use).toBe('Put down');
    expect(loungeControls(view(), 'luiz').use).toBe('Complain');
  });

  it('is hidden from the star, the one filming, Luiz once he has, and outside a video', () => {
    expect(loungeControls(view(), 'alexander').use).toBeNull();
    const filming = at(view(), 'huu', 0);
    own(filming, 'huu').role = 'film';
    expect(loungeControls(filming, 'huu').use).toBeNull();
    const done = view();
    done.score.leaned = true;
    expect(loungeControls(done, 'luiz').use).toBeNull();
    expect(loungeControls(loungeView(server()), 'huu').use).toBeNull();
    expect(loungeControls({ ...view(), friends: [] }, 'huu')).toEqual({ jump: false, crouch: false, use: null });
  });
});

describe('the lounge between two views and in the ear', () => {
  it('moves the friends and the picture, and jumps when carried far', () => {
    const a = loungeView(inVideo());
    const b = structuredClone(a);
    own(b, 'huu').x += 1;
    own(b, 'nandan').x = own(a, 'nandan').x - 9;
    b.picture.x += 0.5;
    const mid = blendLounge({ kind: 'lounge', lounge: a }, { kind: 'lounge', lounge: b }, 0.5).lounge;
    expect(own(mid, 'huu').x).toBeCloseTo(own(a, 'huu').x + 0.5, 5);
    expect(own(mid, 'nandan').x).toBe(own(b, 'nandan').x);
    expect(mid.picture.x).toBeCloseTo(a.picture.x + 0.25, 5);
  });

  it('plays its sounds, at most one of a kind in 0.15 s', () => {
    const sounds = createLoungeSounds();
    const effects: LoungeEffect[] = [
      { kind: 'video', video: 'card', star: 'huu' }, { kind: 'pose', good: true, choice: 0 }, { kind: 'pose', good: false, choice: null }, { kind: 'phone', id: 'huu' },
      { kind: 'light', id: 'huu', held: true }, { kind: 'likes', score: 1, likes: 1, comment: '' }, { kind: 'slide' }, { kind: 'call', text: '' },
    ];
    expect(sounds(effects, 1)).toEqual(['shutter', 'pickup', 'boo', 'click', 'clap', 'aie', 'chime']);
    expect(sounds([{ kind: 'light', id: 'huu', held: false }, { kind: 'ask', choice: 0, n: 0 }], 2)).toEqual([]);
  });
});
