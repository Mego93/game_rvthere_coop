import type { CharacterId } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { clockText, countedLikes, hintText, likesLabel, roleOf, titleText } from './loungeOverlay';
import { loungeBotInputs, loungeView, newLounge, stepLounge, type LoungeView } from './shared';

const ALL: CharacterId[] = ['huu', 'nandan', 'rafael', 'alexander', 'sounile', 'luiz'];
const at = (phase: LoungeView['phase']): LoungeView => {
  const lounge = newLounge({ seed: 3, present: ALL, suits: [] });
  for (let i = 0; i < 6000 && lounge.phase !== phase; i++) stepLounge(lounge, 0.05, loungeBotInputs(lounge, ALL), ALL);
  return loungeView(lounge);
};

describe('the words over the lounge', () => {
  it('counts the time down in seconds and never below zero', () => {
    expect([clockText(24.2), clockText(5), clockText(-1)]).toEqual(['0:25', '0:05', '0:00']);
  });

  it('names one like and many likes', () => {
    expect([likesLabel(1), likesLabel(0), likesLabel(12500)]).toEqual(['1 like', '0 likes', '12,500 likes']);
  });

  it('counts the likes up from nothing to all of them', () => {
    expect([countedLikes(800, 0), countedLikes(800, 1.5), countedLikes(800, 9)]).toEqual([0, 800, 800]);
    expect(countedLikes(800, 0.5)).toBeGreaterThan(0);
    expect(countedLikes(800, 0.5)).toBeLessThan(800);
  });

  it('has a title in every phase', () => {
    expect(titleText(at('intro'))).toBe('The lounge');
    expect(titleText(at('video'))).not.toBe('The lounge');
    expect(titleText(at('slide'))).toBe('Boarding');
  });

  it('tells each friend what they can do', () => {
    const view = at('video');
    const star = view.video!.star;
    expect(roleOf(view, star)).toBe('star');
    expect(hintText(view, star)).toBe('Strike the pose that lights up');
    expect(hintText(view, 'luiz')).toBe('Use to lean in and complain');
    expect(hintText(at('slide'), 'huu')).toBe('Time to board');
    expect(hintText(at('likes'), 'huu')).toBe('');
  });
});
