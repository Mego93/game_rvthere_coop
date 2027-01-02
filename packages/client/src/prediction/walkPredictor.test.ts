import { NEUTRAL_INPUT, TICK_DT, closeMetro, enterStreet, newWalkHome, stepWalkHome, walkView, type StreetSideView } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createWalkPredictor } from './walkPredictor';

const home = () => {
  const made = newWalkHome();
  enterStreet(made, 'huu');
  return made;
};
const viewOf = (from: ReturnType<typeof home>): StreetSideView => ({ kind: 'street', walk: walkView(from, 'huu')!, idle: from.friends.huu!.idle, seed: 3 });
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
    for (let seq = 1; seq <= 40; seq++) stepWalkHome(server, TICK_DT, { huu: { move: 1, use: false, played: false } });
    predictor.correct(viewOf(server), 40);
    for (let seq = 41; seq <= 60; seq++) stepWalkHome(server, TICK_DT, { huu: { move: 1, use: false, played: false } });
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
    predictor.correct({ ...view, walk: { ...view.walk, stage: 'buzz', left: 0, doorX: 3 } }, 0);
    expect(predictor.view(1)).toBeNull();
  });

  test('sitting down and everything while seated is drawn as the server says', () => {
    const server = home();
    server.friends.huu!.x = 14;
    const predictor = createWalkPredictor('huu');
    predictor.correct(viewOf(server), 0);
    predictor.record(1, { ...NEUTRAL_INPUT, use: true });
    expect(predictor.view(1)!.seated).toBe(false);
    stepWalkHome(server, TICK_DT, { huu: { move: 0, use: true, played: false } });
    predictor.correct(viewOf(server), 1);
    expect(predictor.view(1)).toBeNull();
  });

  test('after the lamp his feet go to the door by themselves, as on the server', () => {
    const server = home();
    closeMetro(server);
    for (let i = 0; i < 80 * 60; i++) stepWalkHome(server, TICK_DT, {});
    const predictor = createWalkPredictor('huu');
    predictor.correct(viewOf(server), 0);
    for (let seq = 1; seq <= 30; seq++) {
      predictor.record(seq, NEUTRAL_INPUT);
      stepWalkHome(server, TICK_DT, {});
    }
    expect(server.friends.huu!.doorX).not.toBeNull();
    expect(predictor.view(1)!.x).toBeCloseTo(walkView(server, 'huu')!.x, 5);
  });

  test('a friend still sees that Huu is at his piano while his own walk is moved ahead', () => {
    const server = newWalkHome();
    enterStreet(server, 'huu');
    enterStreet(server, 'luiz');
    server.friends.huu!.x = 14;
    stepWalkHome(server, TICK_DT, { huu: { move: 0, use: true, played: false } });
    const predictor = createWalkPredictor('luiz');
    predictor.correct({ kind: 'street', walk: walkView(server, 'luiz')!, idle: 0, seed: 3 }, 0);
    predictor.record(1, right);
    expect(predictor.view(1)).toMatchObject({ pianist: 'huu', speed: 1.4 });
  });
});
