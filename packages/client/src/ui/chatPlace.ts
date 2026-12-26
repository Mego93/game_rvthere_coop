export const CHAT_GAP = 6;
// What the chat stands on, by screen: the money, health and chips, the story's needs, and the other screens' own controls in that corner.
export const CHAT_BLOCKS = ['hud-cash', 'hud-health', 'hud-combat', 'story-needs', 'massage-lanes', 'night-table', 'night-ask', 'night-luiz', 'golf-meter'] as const;

export interface Box { left: number; right: number; top: number; bottom: number }

// How far above the screen's bottom edge the chat stands.
export function chatBottom(blocks: readonly Box[], column: { left: number; right: number }, height: number, floor: number, keyboard: number): number {
  let bottom = keyboard > 0 ? Math.max(floor, keyboard + CHAT_GAP) : floor;
  for (const block of blocks) {
    // Only what is shown, under the chat, and in the lower half: the needs stand under the radar on a phone.
    if (block.bottom <= block.top || block.right <= column.left || block.left >= column.right || block.top + block.bottom < height) continue;
    bottom = Math.max(bottom, height - block.top + CHAT_GAP);
  }
  return bottom;
}
