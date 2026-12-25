import { describe, expect, it } from 'vitest';
import { edgeArrows } from './laneArrows';
import { createLaneCamera } from './laneCamera';

const camera = () => {
  const lane = createLaneCamera();
  lane.snap({ x: 100, floor: 0, facing: 1 }, 16 / 9);
  return lane.camera;
};
const who = (id: string, x: number, y = 0) => ({ id, x, y });

describe('the arrows at the edges', () => {
  it('points at what is out of the picture and at nothing that is in it', () => {
    const arrows = edgeArrows(camera(), [who('trolley', 40), who('huu', 101), who('nandan', 140), who('rafael', 104)]);
    expect(arrows.map((a) => [a.id, a.side])).toEqual([['trolley', 'left'], ['nandan', 'right']]);
    expect(arrows[0]!.metres).toBe(61);
  });

  it('counts a friend cut by the edge as out only once he is gone', () => {
    expect(edgeArrows(camera(), [who('huu', 101 + 8)])).toEqual([]);
    expect(edgeArrows(camera(), [who('huu', 101 + 9.5)])).toHaveLength(1);
  });

  it('keeps arrows on one side apart, the nearest lowest', () => {
    const arrows = edgeArrows(camera(), [who('huu', 150), who('nandan', 130), who('rafael', 170), who('sounile', 131)]);
    const byTop = [...arrows].sort((a, b) => b.top - a.top);
    expect(byTop.map((a) => a.id)).toEqual(['nandan', 'sounile', 'huu', 'rafael']);
    for (let i = 1; i < byTop.length; i++) expect(byTop[i - 1]!.top - byTop[i]!.top).toBeGreaterThanOrEqual(0.12);
    for (const a of arrows) {
      expect(a.top).toBeGreaterThan(0.1);
      expect(a.top).toBeLessThan(0.9);
    }
  });

  it('has room for the trolley and five friends on the same side', () => {
    const arrows = edgeArrows(camera(), ['trolley', 'a', 'b', 'c', 'd', 'e'].map((id, i) => who(id, 150 + i)));
    expect(new Set(arrows.map((a) => a.top.toFixed(3))).size).toBe(6);
    expect(Math.min(...arrows.map((a) => a.top))).toBeGreaterThan(0.1);
  });
});
