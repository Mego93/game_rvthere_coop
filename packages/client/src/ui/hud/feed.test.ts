import { describe, expect, it } from 'vitest';
import { FEED_LINES, FEED_SECONDS, createFeed, feedEntry } from './feed';

const names: Record<string, string> = { p1: 'Sounile', p2: 'Alexander' };
const nameOf = (id: string) => names[id];

describe('step 46: the feed', () => {
  it('names the shooter and the thug for a last hit, the thug and the friend for a stab, in friend and enemy tones', () => {
    expect(feedEntry({ kind: 'shot', playerId: 'p1', killed: true }, nameOf)).toEqual({ left: { name: 'Sounile', tone: 'friend' }, mark: '▸', right: { name: 'Thug', tone: 'enemy' } });
    expect(feedEntry({ kind: 'stab', playerId: 'p2' }, nameOf)).toEqual({ left: { name: 'Thug', tone: 'enemy' }, mark: '▸', right: { name: 'Alexander', tone: 'friend' } });
    expect(feedEntry({ kind: 'downed', playerId: 'p2' }, nameOf)).toEqual({ left: { name: 'Alexander', tone: 'friend' }, mark: 'down', right: null });
    expect(feedEntry({ kind: 'revive', playerId: 'p2', byId: 'p1' }, nameOf)).toEqual({ left: { name: 'Sounile', tone: 'friend' }, mark: '+', right: { name: 'Alexander', tone: 'friend' } });
    expect(feedEntry({ kind: 'revive', playerId: 'p2' }, nameOf)).toEqual({ left: null, mark: '+', right: { name: 'Alexander', tone: 'friend' } });
  });

  it('adds nothing for a shot that did not kill, another kind or an unknown player', () => {
    expect(feedEntry({ kind: 'shot', playerId: 'p1' }, nameOf)).toBeNull();
    expect(feedEntry({ kind: 'coin', playerId: 'p1' }, nameOf)).toBeNull();
    expect(feedEntry({ kind: 'downed', playerId: 'p9' }, nameOf)).toBeNull();
    const feed = createFeed();
    feed.add({ kind: 'shot', playerId: 'p1' }, nameOf, 0);
    expect(feed.lines(0)).toEqual([]);
  });

  it('keeps the newest five lines in order, each for five seconds', () => {
    const feed = createFeed();
    for (let i = 0; i < 7; i++) feed.add({ kind: 'downed', playerId: i % 2 ? 'p2' : 'p1' }, nameOf, i * 0.1);
    expect(FEED_LINES).toBe(5);
    expect(feed.lines(1).map((line) => line.id)).toEqual([3, 4, 5, 6, 7]);
    expect(feed.lines(0.2 + FEED_SECONDS).map((line) => line.id)).toEqual([4, 5, 6, 7]);
    expect(feed.lines(0.6 + FEED_SECONDS)).toEqual([]);
  });
});
