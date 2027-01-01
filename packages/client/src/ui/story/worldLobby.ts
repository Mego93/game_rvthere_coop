import type { LobbyMessage, CourseStageMessage } from '@lodgy/shared';

// What a stage's game is built from: a world may set its own time of day and weather in place of the room's.
export const worldLobby = (lobby: LobbyMessage, stage: CourseStageMessage): LobbyMessage => ({
  ...lobby,
  courseId: stage.courseId,
  ...(stage.timeOfDay ? { timeOfDay: stage.timeOfDay } : {}),
  ...(stage.weather ? { weather: stage.weather } : {}),
});
