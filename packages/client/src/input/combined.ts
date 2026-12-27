import type { GameInput, InputSource } from './source';

export function createInputSource(
  keyboard: InputSource,
  mouse: { yaw(): number; pitch(): number; fire?(): boolean; turn?(yaw: number, pitch: number): void; dispose(): void },
): GameInput {
  return {
    // Absent when not firing, so the neutral sample stays as it was.
    sample: () => ({ ...keyboard.sample(), yaw: mouse.yaw(), pitch: mouse.pitch(), ...(mouse.fire?.() ? { fire: true } : {}) }),
    aim: () => ({ yaw: mouse.yaw(), pitch: mouse.pitch() }),
    turn: (yaw, pitch) => mouse.turn?.(yaw, pitch),
    dispose() {
      keyboard.dispose();
      mouse.dispose();
    },
  };
}
