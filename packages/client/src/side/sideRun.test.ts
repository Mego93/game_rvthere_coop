import { describe, expect, it, vi } from 'vitest';
import { createSideRun, type SideRunDeps } from './sideRun';

const stage = { alone: false, off: [] as string[] };
vi.mock('./sideStage', () => ({
  createSideStage: () => ({ scene: {}, camera: {}, frame: () => {}, alone: () => stage.alone, off: () => stage.off, leave: () => true, dispose: () => {} }),
}));
vi.mock('./metroPlace', () => ({ createMetroPlace: () => ({}) }));

const players = (['huu', 'luiz'] as const).map((id) => ({ playerId: id, name: id, colour: '#fff', connected: true, appearance: { characterId: id } }));

function run() {
  const closed = vi.fn();
  const faces = vi.fn();
  const doc = { createElement: () => ({ remove: () => {} }), body: { append: () => {}, classList: { toggle: () => {}, remove: () => {} } } };
  const deps = {
    doc, win: { matchMedia: () => ({ matches: false }) }, renderer: { toneMappingExposure: 1, domElement: { clientWidth: 2, clientHeight: 1 }, render: () => {} },
    playerId: 'huu', lobby: () => ({ players }), input: {}, touchUi: null, faces, audio: { play: () => {}, setLoop: () => {} }, lite: true, send: () => {}, complain: () => {}, alone: closed,
  } as unknown as SideRunDeps;
  stage.alone = false;
  stage.off = [];
  return { side: createSideRun('metro', deps), closed, faces };
}

describe('a side stage that leaves the friend alone', () => {
  it('has the chat and the emotes closed', () => {
    const { side, closed } = run();
    side.frame(0.1, 0, 0);
    expect(closed).not.toHaveBeenCalled();
    stage.alone = true;
    side.frame(0.1, 0.1, 0);
    expect(closed).toHaveBeenCalled();
  });

  it('dims the faces of those who have got off', () => {
    const { side, faces } = run();
    stage.off = ['luiz'];
    side.frame(0.1, 0, 0);
    const shown = faces.mock.calls[0]![0];
    const members = [...shown.left, ...shown.right];
    expect(members.find((m: { id: string }) => m.id === 'luiz').away).toBe(true);
    expect(members.find((m: { id: string }) => m.id === 'huu').away).toBe(false);
  });
});
