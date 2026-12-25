import { describe, expect, it } from 'vitest';
import { clockText, stomachText } from './laneOverlay';

describe('the words over the lane', () => {
  it('counts down to the plane, then says how late it is', () => {
    expect(clockText(240)).toEqual({ time: '4:00', label: 'until the plane leaves', late: false });
    expect(clockText(59.2).time).toBe('1:00');
    expect(clockText(0.4).time).toBe('0:01');
    expect(clockText(-0.2)).toEqual({ time: '0:00', label: 'the plane is waiting', late: true });
    expect(clockText(-75.9)).toEqual({ time: '+1:15', label: 'the plane is waiting', late: true });
  });

  it('says in words how Luiz is, not only by a colour', () => {
    expect([0, 45, 75, 100].map(stomachText)).toEqual(['Fine, for now', 'Queasy', 'Very green', 'Toilet, now!']);
  });
});
