import type { LobbyMessage, CourseStageMessage } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { worldLobby } from './worldLobby';

const lobby = { type: 'lobby', courseId: 'villa', timeOfDay: 'midday', weather: 'rain', mode: 'story' } as LobbyMessage;
const stage = { type: 'stage', courseId: 'quarter', index: 0, of: 1 } as CourseStageMessage;

describe('worldLobby', () => {
  it("takes the stage's course, time and weather", () => {
    expect(worldLobby(lobby, { ...stage, timeOfDay: 'night', weather: 'clear' })).toMatchObject({ courseId: 'quarter', timeOfDay: 'night', weather: 'clear' });
  });

  it("keeps the lobby's where the stage says nothing, and changes neither message", () => {
    expect(worldLobby(lobby, stage)).toMatchObject({ courseId: 'quarter', timeOfDay: 'midday', weather: 'rain' });
    expect(lobby.courseId).toBe('villa');
  });
});
