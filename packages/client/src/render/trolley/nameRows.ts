// Which line each name stands on, so that friends close together can all be read. Metres along the lane.

export interface NameTag {
  id: string;
  x: number;
  // The friend's feet.
  y: number;
  // What the name takes up.
  width: number;
}

// The first given stays low; each further one takes the lowest line where it meets nobody.
export function nameRows(tags: readonly NameTag[], step: number): Record<string, number> {
  const placed: { x: number; y: number; width: number }[] = [];
  const rows: Record<string, number> = {};
  for (const tag of tags) {
    let row = 0;
    const meets = () => placed.some((other) => Math.abs(other.x - tag.x) < (other.width + tag.width) / 2 && Math.abs(other.y - (tag.y + row * step)) < step * 0.95);
    while (meets()) row += 1;
    rows[tag.id] = row;
    placed.push({ x: tag.x, y: tag.y + row * step, width: tag.width });
  }
  return rows;
}
