import { NEUTRAL_INPUT, PIANO_X, TICK_DT, enterStreet, newWalkHome, stepWalkHome, walkView, type StreetSideView, type WalkHomeState } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createWalkPredictor } from './walkPredictor';

const home = () => {
  const made = newWalkHome();
  enterStreet(made, 'huu');
  return made;
};
const viewOf = (from: WalkHomeState): StreetSideView => ({ kind: 'street', seed: 3, walk: walkView(from, 'huu')!, idle: from.friends.huu!.idle });
const right = { ...NEUTRAL_INPUT, moveX: 1 };
const walked = (move: number, use = false) => ({ huu: { move, use, played: false } });

describe('the walk moved ahead', () => {
  test('nothing before the first answer', () => {
    const predictor = createWalkPredictor('huu');
    predictor.record(1, right);
    expect(predictor.view(1)).toBeNull();
  });

  test('inputs the server has not seen are replayed on its answer, and end where the server will', () => {
    const server = home();
    const predictor = createWalkPredictor('huu');
    predictor.correct(viewOf(server), 0);
    for (let seq = 1; seq <= 60; seq++) predictor.record(seq, right);
    for (let seq = 1; seq <= 40; seq++) stepWalkHome(server, TICK_DT, walked(1));
    predictor.correct(viewOf(server), 40);
    for (let seq = 41; seq <= 60; seq++) stepWalkHome(server, TICK_DT, walked(1));
    expect(predictor.view(1)!.x).toBeCloseTo(walkView(server, 'huu')!.x, 5);
    expect(predictor.view(1)!.x).toBeGreaterThan(0.9);
  });

  test('between two ticks he is drawn between them', () => {
    const predictor = createWalkPredictor('huu');
    predictor.correct(viewOf(home()), 0);
    for (let seq = 1; seq <= 30; seq++) predictor.record(seq, right);
    const [before, half, after] = [predictor.view(0)!.x, predictor.view(0.5)!.x, predictor.view(1)!.x];
    expect(half).toBeCloseTo((before + after) / 2, 6);
    expect(after).toBeGreaterThan(before);
  });

  test('E at the piano sits him at once', () => {
    const server = home();
    server.friends.huu!.x = PIANO_X;
    const predictor = createWalkPredictor('huu');
    predictor.correct(viewOf(server), 0);
    predictor.record(1, { ...NEUTRAL_INPUT, interact: true });
    expect(predictor.view(1)).toMatchObject({ seated: true, x: PIANO_X });
  });

  test('who plays the piano is what the server says, as a friend does not predict Huu', () => {
    const server = home();
    enterStreet(server, 'luiz');
    server.friends.huu!.x = PIANO_X;
    stepWalkHome(server, TICK_DT, { huu: { move: 0, use: true, played: false } });
    const walk = walkView(server, 'luiz')!;
    expect(walk.pianist).toBe('huu');
    const predictor = createWalkPredictor('luiz');
    predictor.correct({ kind: 'street', seed: 3, walk, idle: 0 }, 0);
    predictor.record(1, right);
    expect(predictor.view(1)!.pianist).toBe('huu');
  });

  test('after the lamp he is moved to the same door', () => {
    const server = home();
    server.left = 5;
    server.lit = true;
    server.friends.huu!.doorX = 5;
    const predictor = createWalkPredictor('huu');
    predictor.correct(viewOf(server), 0);
    predictor.record(1, NEUTRAL_INPUT);
    stepWalkHome(server, TICK_DT, walked(0));
    expect(predictor.view(1)!.x).toBeCloseTo(server.friends.huu!.x, 6);
    expect(predictor.view(1)!.x).toBeGreaterThan(0);
  });

  test('once the phone has buzzed, and after a pause, the answer is drawn as it is', () => {
    const predictor = createWalkPredictor('huu');
    const view = viewOf(home());
    predictor.correct(view, 0);
    predictor.pause();
    expect(predictor.view(1)).toBeNull();
    predictor.correct({ ...view, walk: { ...view.walk, stage: 'buzz', left: 0, doorX: 3 } }, 0);
    expect(predictor.view(1)).toBeNull();
  });
});
