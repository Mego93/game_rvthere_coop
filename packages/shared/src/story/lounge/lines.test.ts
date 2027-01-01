import { describe, expect, test } from 'vitest';
import { LOUNGE_APP, LOUNGE_CALL, LOUNGE_CARD, LOUNGE_POSE_NAMES, LOUNGE_TITLES, loungeCaptions, loungeComments } from './lines';

describe('words', () => {
  test('names and titles', () => {
    expect([LOUNGE_APP, LOUNGE_CARD]).toEqual(['Instaglam', 'Américain Excès']);
    expect(LOUNGE_TITLES.review).toBe('One star out of five');
    expect(LOUNGE_POSE_NAMES.sartorial).toEqual(['The cuff', 'The lapel', 'The long look']);
    expect(LOUNGE_CALL).toBe('Lodgy Air calls Luiz and his friends to the plane. Luiz, please stand up. Luiz.');
  });
  test('captions depend on the suit only for sartorial', () => {
    expect(loungeCaptions('sartorial', true)[0]).toBe('A sleeve ends where respect begins.');
    expect(loungeCaptions('sartorial', false)[0]).toBe('This is a T-shirt sleeve. Observe it anyway.');
    expect(loungeCaptions('card', true)).toEqual(loungeCaptions('card', false));
  });
  test('comments by score', () => {
    expect(loungeComments(29)).toContain('my cousin liked it by accident');
    expect(loungeComments(30)).toContain('who is the green one');
    expect(loungeComments(60)).toContain('I bought the sleeve');
    expect(loungeComments(85)).toContain('crying in the buffet');
  });
});
