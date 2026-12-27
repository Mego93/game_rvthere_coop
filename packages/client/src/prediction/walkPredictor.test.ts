import { NEUTRAL_INPUT, TICK_DT, joinStreet, newWalkHome, stepWalkHome, walkView, type StreetSideView } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createWalkPredictor } from './walkPredictor';

const home = () => {
  const made = newWalkHome({ riding: ['luiz'], seed: 3 });
  joinStreet(made, 'huu');
  return made;
};
const viewOf = (from: ReturnType<typeof home>): StreetSideView => ({ kind: 'street', walk: walkView(from, 'huu')!, idle: from.walkers.huu!.idle });
const right = { ...NEUTRAL_INPUT, moveX: 1 };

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
    for (let seq = 1; seq <= 40; seq++) stepWalkHome(server, TICK_DT, { huu: 1 });
    predictor.correct(viewOf(server), 40);
    for (let seq = 41; seq <= 60; seq++) stepWalkHome(server, TICK_DT, { huu: 1 });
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

  test('once the phone has buzzed, and after a pause, the answer is drawn as it is', () => {
    const server = home();
    const predictor = createWalkPredictor('huu');
    const view = viewOf(server);
    predictor.correct(view, 0);
    predictor.pause();
    expect(predictor.view(1)).toBeNull();
    predictor.correct({ ...view, walk: { ...view.walk, phase: 'buzz', left: 0, door: 3 } }, 0);
    expect(predictor.view(1)).toBeNull();
  });
});
