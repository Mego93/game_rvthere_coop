import { describe, expect, it } from 'vitest';
import { GOAL_SECONDS, createGoalNotice, pickMessage } from './messageBar';

describe('step 46: the message bar', () => {
  it('shows the prompt, else the toast, else the new goal', () => {
    expect(pickMessage('E to board', 'Goat!', 'Eat')).toEqual({ prompt: 'E to board', toast: null });
    expect(pickMessage(null, 'Goat!', 'Eat')).toEqual({ prompt: null, toast: 'Goat!' });
    expect(pickMessage(null, null, 'Eat')).toEqual({ prompt: null, toast: 'Eat' });
    expect(pickMessage(null, null, null)).toEqual({ prompt: null, toast: null });
  });
  it('lets a toast or goal replace the standing leave-the-seat hint, which alone would hide every one while seated', () => {
    expect(pickMessage('E to leave the seat', 'You are the Driver', null)).toEqual({ prompt: null, toast: 'You are the Driver' });
    expect(pickMessage('Act to leave the seat', null, null)).toEqual({ prompt: 'Act to leave the seat', toast: null });
    expect(pickMessage('E to leave the seat   Hold X to reset (10 s penalty)', 'Goat!', null).toast).toBeNull();
  });
  it('announces a goal for 5 s when it becomes the next one', () => {
    const notice = createGoalNotice();
    expect(notice.update(null, 0)).toBeNull();
    expect(notice.update('Eat', 1)).toBe('Eat');
    expect(notice.update('Eat', 1 + GOAL_SECONDS - 0.1)).toBe('Eat');
    expect(notice.update('Eat', 1 + GOAL_SECONDS)).toBeNull();
    expect(notice.update('Play', 20)).toBe('Play');
  });
});
