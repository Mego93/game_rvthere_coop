import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOOPS } from './audio/soundMap';

const source = readFileSync(new URL('./game.ts', import.meta.url), 'utf8');

describe('the sounds that loop', () => {
  it('are all stopped with the game and in a hidden tab', () => {
    expect(source).toContain('for (const loop of LOOPS) audio.setLoop(loop, false)');
    const started = [...source.matchAll(/setLoop\('(\w+)'/g)].map((m) => m[1]!);
    expect(started.length).toBeGreaterThan(0);
    for (const name of started) expect(LOOPS).toContain(name);
  });
});
