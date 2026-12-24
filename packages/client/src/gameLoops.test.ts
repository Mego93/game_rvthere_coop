import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./game.ts', import.meta.url), 'utf8');

describe('the sounds that loop', () => {
  it('are all stopped with the game and in a hidden tab', () => {
    const stopped = /const LOOPS = \[(.*?)\]/.exec(source)![1]!;
    const started = [...source.matchAll(/setLoop\('(\w+)'/g)].map((m) => m[1]!);
    expect(started.length).toBeGreaterThan(0);
    for (const name of started) expect(stopped).toContain(`'${name}'`);
  });
});
