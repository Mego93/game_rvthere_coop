import { describe, expect, test } from 'vitest';
import { parseClientMessage, parseServerMessage } from './protocol';
import { inspectionView, newInspection, stepInspection } from './story/carReturn';
import { loungeBotInputs, loungeView, newLounge, stepLounge } from './story/lounge';
import { CHARACTER_IDS } from './characters';

const snapshot = (side: unknown, effects?: unknown) => JSON.stringify({ type: 'sideSnapshot', tick: 1, ackSeq: 0, side, effects });
const accepted = (side: unknown) => parseServerMessage(snapshot(side)) !== null;
// The value with one field, given by its path, replaced.
const broken = (of: object, path: string, value: unknown) => {
  const copy = JSON.parse(JSON.stringify(of)) as Record<string, unknown>;
  const keys = path.split('.');
  let at = copy;
  for (const key of keys.slice(0, -1)) at = at[key] as Record<string, unknown>;
  at[keys.at(-1)!] = value;
  return copy;
};

describe('side views on arrival', () => {
  const friends = CHARACTER_IDS.map((id, place) => ({ id, place }));

  test('the car return, through the whole inspection', () => {
    const inspection = newInspection({ fuel: 0.1, health: 0.1, seed: 2 });
    for (let t = 0; t <= 46; t += 0.5) {
      const side = { kind: 'carReturn', inspection: inspectionView(inspection), friends };
      expect(accepted(side), `at ${t}`).toBe(true);
      stepInspection(inspection, 0.5, CHARACTER_IDS);
    }
  });

  test('a bad car return is refused', () => {
    const inspection = newInspection({ fuel: 0.1, health: 0.1, seed: 2 });
    stepInspection(inspection, 44, CHARACTER_IDS);
    const side = { kind: 'carReturn', inspection: inspectionView(inspection), friends };
    const bad: [string, unknown][] = [
      ['inspection', null], ['inspection.t', 'a'], ['inspection.inspector.x', null], ['inspection.inspector.act', 'fly'], ['inspection.inspector.stop', 'roof'], ['inspection.line', 3],
      ['inspection.notes', ['roof']], ['inspection.bill.fuel', 'x'], ['inspection.bill.scratch', false], ['inspection.bill.shares', { nobody: 1 }], ['inspection.fade', null], ['inspection.done', 1],
      ['friends', null], ['friends', [{ id: 'huu', place: 6 }]], ['friends', [{ id: 'nobody', place: 0 }]], ['friends', [{ id: 'huu', place: 0.5 }]],
    ];
    for (const [path, value] of bad) expect(accepted(broken(side, path, value)), `${path} = ${JSON.stringify(value)}`).toBe(false);
  });

  test('the lounge, through every phase', () => {
    const lounge = newLounge({ seed: 3, present: CHARACTER_IDS, suits: ['nandan'] });
    const seen = new Set<string>();
    for (let i = 0; i < 20000 && lounge.phase !== 'done'; i++) {
      stepLounge(lounge, 1 / 60, loungeBotInputs(lounge, CHARACTER_IDS), CHARACTER_IDS);
      if (i % 20 !== 0 && (lounge.phase as string) !== 'done') continue;
      seen.add(lounge.phase);
      expect(accepted({ kind: 'lounge', lounge: loungeView(lounge) }), `${lounge.phase} ${i}`).toBe(true);
    }
    expect([...seen]).toEqual(['intro', 'video', 'likes', 'slide', 'done']);
  });

  test('a bad lounge is refused', () => {
    const lounge = newLounge({ seed: 3, present: CHARACTER_IDS, suits: [] });
    for (let i = 0; i < 60 * 5; i++) stepLounge(lounge, 1 / 60, loungeBotInputs(lounge, CHARACTER_IDS), CHARACTER_IDS);
    const side = { kind: 'lounge', lounge: loungeView(lounge) };
    expect(accepted(side)).toBe(true);
    const passer = { id: 1, x: 0, dir: 1, turnedBack: false, counted: false };
    const result = { kind: 'guide', star: 'huu', score: 1, likes: 2, comment: 'x' };
    const bad: [string, unknown][] = [
      ['lounge', null], ['lounge.phase', 'nap'], ['lounge.left', null], ['lounge.video.kind', 'x'], ['lounge.video.star', 'nobody'], ['lounge.video.caption', 1], ['lounge.star.vx', 'a'],
      ['lounge.asked', { choice: 3, left: 1, n: 0 }], ['lounge.posed', { choice: 0 }], ['lounge.good', -1], ['lounge.picture.by', 'nobody'], ['lounge.picture.standX', null], ['lounge.light.lit', 1],
      ['lounge.passers', [{ ...passer, dir: 2 }]], ['lounge.luiz.says', 1], ['lounge.luiz.leaning', null], ['lounge.props.eaten', null], ['lounge.score.leaned', 0], ['lounge.score.framed', null],
      ['lounge.results', [{ ...result, score: 'a' }]], ['lounge.friends', [{ id: 'huu', x: 0, vx: 0, facing: 1, role: 'boss' }]], ['lounge.friends', [{ id: 'huu', x: 0, vx: 0, facing: 0, role: 'free' }]],
      ['lounge.trolley', { x: 1, by: 'nobody' }], ['lounge.loudspeaker', 2],
    ];
    for (const [path, value] of bad) expect(accepted(broken(side, path, value)), `${path} = ${JSON.stringify(value)}`).toBe(false);
  });

  test('a kind nobody knows is refused', () => {
    expect(accepted({ kind: 'roof' })).toBe(false);
    for (const side of ['trolley', 'carReturn', 'lounge']) expect(parseServerMessage(JSON.stringify({ type: 'stage', side }))).not.toBeNull();
  });
});

test('the pose message', () => {
  const parse = (fields: object) => parseClientMessage(JSON.stringify({ type: 'pose', ...fields }));
  expect(parse({ choice: 2, took: 0.4 })).toEqual({ type: 'pose', choice: 2, took: 0.4 });
  expect(parse({ choice: 0, took: 0 })).toEqual({ type: 'pose', choice: 0, took: 0 });
  for (const bad of [{ choice: 3, took: 1 }, { choice: '1', took: 1 }, { choice: 1.5, took: 1 }, { choice: 1, took: -0.1 }, { choice: 1, took: null }, { choice: 1 }, { took: 1 }]) expect(parse(bad)).toBeNull();
});
