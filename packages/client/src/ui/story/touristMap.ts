import type { SeatId } from '@lodgy/shared';

export interface MapRoads {
  nodes: Record<string, [number, number]>;
  edges: readonly { id: string; from: string; to: string; width: number; name: string; closed?: true }[];
}

export interface MapLandmark {
  name: string;
  x: number;
  z: number;
}

export interface TouristMapModel {
  lines: { x1: number; y1: number; x2: number; y2: number; width: number }[];
  streets: { name: string; x: number; y: number; angle: number }[];
  landmarks: { name: string; x: number; y: number }[];
  restaurant: { x: number; y: number };
}

// Pixels left round the outermost junction.
const MARGIN = 0.07;

export function mapModel(roads: MapRoads, bay: { x: number; z: number }, landmarks: readonly MapLandmark[], size: number): TouristMapModel {
  const points = [...Object.values(roads.nodes), [bay.x, bay.z] as [number, number], ...landmarks.map((l) => [l.x, l.z] as [number, number])];
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const scale = (size * (1 - 2 * MARGIN)) / Math.max(maxX - minX, maxZ - minZ, 1);
  const place = (x: number, z: number) => ({ x: size / 2 + (x - (minX + maxX) / 2) * scale, y: size / 2 + (z - (minZ + maxZ) / 2) * scale });
  const longest = new Map<string, { length: number; x: number; y: number; angle: number }>();
  const lines = roads.edges.map((edge) => {
    const from = place(...roads.nodes[edge.from]!);
    const to = place(...roads.nodes[edge.to]!);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length > (longest.get(edge.name)?.length ?? 0)) {
      let angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
      if (angle > 90) angle -= 180;
      else if (angle < -90) angle += 180;
      longest.set(edge.name, { length, x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, angle });
    }
    return { x1: from.x, y1: from.y, x2: to.x, y2: to.y, width: edge.width * scale };
  });
  return {
    lines,
    streets: [...longest].map(([name, { x, y, angle }]) => ({ name, x, y, angle })),
    landmarks: landmarks.map((l) => ({ name: l.name, ...place(l.x, l.z) })),
    restaurant: place(bay.x, bay.z),
  };
}

export const mapAllowed = (inQuarter: boolean, seat: SeatId | null): boolean => inQuarter && seat !== 'driver';

export const isMapKey = (event: { code: string; repeat: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }, targetTag: string | null): boolean =>
  event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT', 'SELECT', 'TEXTAREA'].includes(targetTag?.toUpperCase() ?? '');
