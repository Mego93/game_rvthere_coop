import { CHARACTER_IDS, type DemoView } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { createDemoScreen } from './demoScreen';
import { SHOWS, SHOW_TITLES, paintDemo } from './demoShows';

// A canvas context that only notes what was written.
function notes() {
  const words: string[] = [];
  let fills = 0;
  const context = new Proxy({} as Record<string, unknown>, {
    get: (target, name: string) => {
      if (name === 'fillText') return (text: string) => words.push(text);
      if (name === 'fill' || name === 'fillRect') return () => fills++;
      if (name === 'createLinearGradient') return () => ({ addColorStop: () => {} });
      return name in target ? target[name] : () => {};
    },
  }) as unknown as CanvasRenderingContext2D;
  return { context, words, fills: () => fills };
}

const demo = (fields: Partial<DemoView>): DemoView => ({ phase: 'show', presenter: 'rafael', t: 3, order: ['rafael', 'huu'], bug: null, frozen: false, scores: {}, claps: {}, boos: {}, votes: {}, winners: [], ...fields });

describe('demo night on the screen', () => {
  test('plays a show of its own for each of the six', () => {
    expect(new Set(Object.values(SHOWS)).size).toBe(6);
    for (const id of CHARACTER_IDS) {
      const at = notes();
      paintDemo(at.context, 640, 360, demo({ presenter: id }), CHARACTER_IDS, 6);
      expect(at.fills()).toBeGreaterThan(8);
      expect(at.words.some((word) => word.includes(SHOW_TITLES[id]))).toBe(true);
    }
  });

  test('draws a bug as an error box, and a missed one stops everything', () => {
    const bug = notes();
    paintDemo(bug.context, 640, 360, demo({ bug: { id: 2, excuse: 'thumbsUp' as never } }), CHARACTER_IDS, 6);
    expect(bug.words).toContain('Error');
    const frozen = notes();
    paintDemo(frozen.context, 640, 360, demo({ frozen: true }), CHARACTER_IDS, 6);
    expect(frozen.words).toContain('The demo has stopped responding');
  });

  test('comes down for the show, keeps still while frozen, and rolls up after', () => {
    const at = notes();
    const screen = createDemoScreen(() => ({ getContext: () => at.context }) as unknown as HTMLCanvasElement);
    const roll = screen.group.children[0]!;
    const step = (view: DemoView | null, now: number) => screen.update({ demo: view, cup: [], present: CHARACTER_IDS, now });
    step(null, 0);
    expect(roll.visible).toBe(false);
    step(demo({}), 0.1);
    step(demo({}), 3);
    expect(roll.visible).toBe(true);
    step(demo({ frozen: true }), 3.2);
    const drawn = at.fills();
    step(demo({ frozen: true }), 4);
    expect(at.fills()).toBe(drawn);
    step(demo({}), 4.2);
    expect(at.fills()).toBeGreaterThan(drawn);
    step(null, 9);
    expect(roll.visible).toBe(false);
    screen.dispose();
  });

  test('stands the winner\'s cup on the desk, one each when it is shared', () => {
    const screen = createDemoScreen(() => null);
    const cups = () => screen.group.children.slice(1).filter((child) => child.visible) as THREE.Group[];
    screen.update({ demo: null, cup: ['huu', 'luiz'], present: CHARACTER_IDS, now: 0 });
    expect(cups()).toHaveLength(2);
    expect(cups()[0]!.position.x).not.toBe(cups()[1]!.position.x);
    screen.update({ demo: null, cup: [], present: CHARACTER_IDS, now: 1 });
    expect(cups()).toHaveLength(0);
    screen.dispose();
  });
});
