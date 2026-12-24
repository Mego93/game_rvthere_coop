export interface MapRoads {
  nodes: Record<string, [number, number]>;
  edges: readonly { id: string; from: string; to: string; width: number; name: string; closed?: true }[];
}

export interface MapLandmark {
  label: string;
  kind: string;
  x: number;
  z: number;
}

export interface MapRound {
  x: number;
  z: number;
  half: number;
  island: number;
}

export interface TouristMapModel {
  lines: { x1: number; y1: number; x2: number; y2: number; width: number }[];
  rounds: { x: number; y: number; outer: number; inner: number }[];
  streets: { name: string; x: number; y: number; angle: number }[];
  landmarks: { name: string; kind: string; x: number; y: number }[];
  restaurant: { x: number; y: number };
}

// The share of the square left round the outermost junction.
const MARGIN = 0.07;

export function mapModel(roads: MapRoads, bay: { x: number; z: number }, landmarks: readonly MapLandmark[], rounds: readonly MapRound[], size: number): TouristMapModel {
  // The map knows nothing of roadworks, and the restaurant has its circle.
  const marked = landmarks.filter((l) => l.kind !== 'roadworks' && l.kind !== 'restaurant');
  const points = [...Object.values(roads.nodes), [bay.x, bay.z] as [number, number], ...marked.map((l) => [l.x, l.z] as [number, number])];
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
    rounds: rounds.map((r) => ({ ...place(r.x, r.z), outer: r.half * scale, inner: r.island * scale })),
    streets: [...longest].map(([name, { x, y, angle }]) => ({ name, x, y, angle })),
    landmarks: marked.map((l) => ({ name: l.label, kind: l.kind, ...place(l.x, l.z) })),
    restaurant: place(bay.x, bay.z),
  };
}

// The map as SVG markup, in the pixels of its model.
export function mapMarkup(model: TouristMapModel, size: number, restaurantName: string): string {
  const n = (v: number) => v.toFixed(1);
  const text = (x: number, y: number, label: string, kind: string, angle = 0) => `<text class="${kind}" x="${n(x)}" y="${n(y)}"${angle ? ` transform="rotate(${n(angle)} ${n(x)} ${n(y)})"` : ''}>${label.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</text>`;
  const road = (kind: string, extra: number) => model.lines.map((l) => `<line class="${kind}" x1="${n(l.x1)}" y1="${n(l.y1)}" x2="${n(l.x2)}" y2="${n(l.y2)}" stroke-width="${n(Math.max(5, l.width * 1.6) + extra)}"/>`).join('');
  // A name near the right or the left edge is set inward, so that it is not cut off.
  const anchor = (x: number) => (x > size * 0.75 ? ' end' : x < size * 0.25 ? ' start' : '');
  return [
    road('edge', 3),
    road('road', 0),
    model.rounds.map((r) => `<circle class="round" cx="${n(r.x)}" cy="${n(r.y)}" r="${n(r.outer)}"/><circle class="island" cx="${n(r.x)}" cy="${n(r.y)}" r="${n(r.inner)}"/>`).join(''),
    model.streets.map((s) => text(s.x, s.y + 3, s.name, 'street', s.angle)).join(''),
    model.landmarks.map((l) => `<circle class="mark ${l.kind}" cx="${n(l.x)}" cy="${n(l.y)}" r="5"/>${text(l.x, l.y - 9, l.name, `place${anchor(l.x)}`)}`).join(''),
    `<circle class="goal" cx="${n(model.restaurant.x)}" cy="${n(model.restaurant.y)}" r="18"/>${text(model.restaurant.x, model.restaurant.y + 33, restaurantName, 'goal-name')}`,
  ].join('');
}

export const mapAllowed = (inQuarter: boolean, seat: string | null): boolean => inQuarter && seat !== 'driver';

export const isMapKey = (event: { code: string; repeat: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }, targetTag: string | null): boolean =>
  event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT', 'SELECT', 'TEXTAREA'].includes(targetTag?.toUpperCase() ?? '');
