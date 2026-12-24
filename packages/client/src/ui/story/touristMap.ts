export interface MapData {
  roads: {
    nodes: Record<string, [number, number]>;
    edges: readonly { from: string; to: string; width: number; name: string }[];
  };
  blocks: readonly { x0: number; x1: number; z0: number; z1: number; kind: string }[];
  park: { x0: number; x1: number; z0: number; z1: number };
  bounds: { x0: number; x1: number; z0: number; z1: number };
  landmarks: readonly { label: string; kind: string; x: number; z: number }[];
  rounds: readonly { x: number; z: number; half: number; island: number }[];
}

export interface MapBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapLabel {
  lines: string[];
  kind: 'street' | 'place' | 'goal' | 'title' | 'subtitle' | 'note';
  // The middle of the text.
  x: number;
  y: number;
  angle: 0 | -90;
  size: number;
  // The width each line is set to, so that the box is the same in every browser.
  length: number[];
  box: MapBox;
}

export interface TouristMapModel {
  width: number;
  height: number;
  blocks: (MapBox & { kind: string })[];
  park: MapBox;
  lines: { x1: number; y1: number; x2: number; y2: number; width: number; name: string }[];
  rounds: { x: number; y: number; outer: number; inner: number }[];
  icons: { kind: string; x: number; y: number }[];
  restaurant: { x: number; y: number; r: number; box: MapBox };
  compass: MapBox;
  scaleBar: { box: MapBox; length: number; metres: number };
  labels: MapLabel[];
}

// The paper's height in its own pixels: a 720 px high desktop shows it one to one.
const PAPER_HEIGHT = 690;
const SIZES = { street: 12, place: 12, goal: 14, title: 21, subtitle: 12, note: 12 } as const;
const ADVANCE = { street: 0.55, place: 0.57, goal: 0.58, title: 0.6, subtitle: 0.55, note: 0.55 } as const;
// The narrowest a street name is set, of its natural width.
const SQUEEZE = 0.74;
const ICON = 24;
const SCALE_METRES = 100;
// px from the middle of a street to a name written beside it.
const BESIDE = 23;

const meets = (a: MapBox, b: MapBox): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const around = (x: number, y: number, w: number, h: number): MapBox => ({ x: x - w / 2, y: y - h / 2, w, h });

function label(kind: MapLabel['kind'], lines: string[], x: number, y: number, angle: 0 | -90 = 0, length = lines.map((line) => line.length * SIZES[kind] * ADVANCE[kind])): MapLabel {
  const size = SIZES[kind];
  const [along, across] = [Math.max(...length) + 2, lines.length * size * 1.15];
  return { lines, kind, x, y, angle, size, length, box: angle === 0 ? around(x, y, along, across) : around(x, y, across, along) };
}

// A long name goes on two lines, split at the space nearest the middle.
function wrap(name: string): string[] {
  const spaces = [...name.matchAll(/ /g)].map((m) => m.index);
  if (name.length <= 12 || spaces.length === 0) return [name];
  const at = spaces.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
  return [name.slice(0, at), name.slice(at + 1)];
}

// The straight runs of one street: its edges that follow on in one line, joined.
function stretches(lines: TouristMapModel['lines']): { across: boolean; at: number; from: number; to: number }[] {
  const runs = lines.map((l) => {
    const across = l.y1 === l.y2;
    const ends = across ? [l.x1, l.x2] : [l.y1, l.y2];
    return { across, at: across ? l.y1 : l.x1, from: Math.min(...ends), to: Math.max(...ends) };
  });
  runs.sort((a, b) => a.from - b.from);
  const out: typeof runs = [];
  for (const run of runs) {
    const before = out.find((o) => o.across === run.across && Math.abs(o.at - run.at) < 1e-6 && run.from <= o.to + 1e-6);
    if (before) before.to = Math.max(before.to, run.to);
    else out.push({ ...run });
  }
  return out.sort((a, b) => b.to - b.from - (a.to - a.from));
}

// In its street, clear of the roundabouts; else along it just outside; over a roundabout only when there is no other way.
function streetLabel(name: string, lines: TouristMapModel['lines'], taken: readonly MapBox[], rounds: readonly MapBox[]): MapLabel | null {
  const natural = name.length * SIZES.street * ADVANCE.street;
  const runs = stretches(lines.filter((l) => l.name === name));
  for (const [sides, avoid] of [[[0], [...taken, ...rounds]], [[-BESIDE, BESIDE], [...taken, ...rounds]], [[0], taken]] as const) {
    for (const run of runs) {
      const room = run.to - run.from - 4;
      for (const length of [natural, Math.min(natural, room), natural * SQUEEZE]) {
        if (length > room || length < natural * SQUEEZE) continue;
        const middle = (run.from + run.to) / 2;
        const reach = (room - length) / 2;
        for (let off = 0; off <= reach; off += 4) {
          for (const t of [middle - off, middle + off]) {
            for (const side of sides) {
              const made = run.across ? label('street', [name], t, run.at + side, 0, [length]) : label('street', [name], run.at + side, t, -90, [length]);
              if (!avoid.some((box) => meets(box, made.box))) return made;
            }
          }
        }
      }
    }
  }
  return null;
}

// Beside its drawing: below, above or to a side, clear of the streets where there is room for that.
function placeLabel(name: string, x: number, y: number, paper: { width: number; height: number }, taken: readonly MapBox[], roads: readonly MapBox[]): MapLabel | null {
  const lines = wrap(name);
  const { box } = label('place', lines, 0, 0);
  for (const avoid of [[...taken, ...roads], taken]) {
    for (let gap = 1; gap <= 49; gap += 8) {
      const down = ICON / 2 + gap + box.h / 2;
      const side = ICON / 2 + gap + box.w / 2;
      for (const [dx, dy] of [[0, down], [0, -down], [side, 0], [-side, 0], [side / 2, down], [-side / 2, down], [side / 2, -down], [-side / 2, -down]] as const) {
        const cx = Math.min(paper.width - box.w / 2 - 2, Math.max(box.w / 2 + 2, x + dx));
        const made = label('place', lines, cx, y + dy);
        if (made.box.y < 2 || made.box.y + made.box.h > paper.height - 2) continue;
        if (!avoid.some((other) => meets(other, made.box))) return made;
      }
    }
  }
  return null;
}

export function mapModel(data: MapData, restaurantName: string): TouristMapModel {
  const { bounds } = data;
  const scale = PAPER_HEIGHT / (bounds.z1 - bounds.z0);
  const [width, height] = [(bounds.x1 - bounds.x0) * scale, PAPER_HEIGHT];
  const at = (x: number, z: number) => ({ x: (x - bounds.x0) * scale, y: (z - bounds.z0) * scale });
  const rect = (r: { x0: number; x1: number; z0: number; z1: number }): MapBox => ({ ...at(r.x0, r.z0), w: (r.x1 - r.x0) * scale, h: (r.z1 - r.z0) * scale });
  // The map knows nothing of roadworks: a closed road is drawn like any other.
  const lines = data.roads.edges.map((edge) => {
    const [from, to] = [at(...data.roads.nodes[edge.from]!), at(...data.roads.nodes[edge.to]!)];
    return { x1: from.x, y1: from.y, x2: to.x, y2: to.y, width: Math.max(16, edge.width * scale * 1.5), name: edge.name };
  });
  const rounds = data.rounds.map((r) => ({ ...at(r.x, r.z), outer: r.half * scale, inner: r.island * scale * 1.2 }));

  const house = data.blocks.find((b) => b.kind === 'restaurant')!;
  const door = at((house.x0 + house.x1) / 2, (house.z0 + house.z1) / 2);
  // Clear of its own street to the south.
  const centre = { x: door.x, y: door.y - 5 };
  const restaurant = { ...centre, r: 16, box: around(centre.x, centre.y, 34, 34) };

  const marked = data.landmarks.filter((l) => l.kind !== 'roadworks' && l.kind !== 'restaurant');
  const icons = marked.map((l) => ({ kind: l.kind, ...at(l.x, l.z) }));

  const compass = around(width - 70, height - 118, 56, 66);
  const metres = SCALE_METRES * scale;
  const scaleBar = { box: around(width - 90, height - 45, metres + 20, 34), length: metres, metres: SCALE_METRES };
  const labels: MapLabel[] = [
    label('title', ['Marrakech'], 118, height - 118),
    label('title', ['the gardens'], 118, height - 93),
    label('subtitle', ['Tourist map'], 118, height - 70),
    label('note', [`${SCALE_METRES} m`], scaleBar.box.x + scaleBar.box.w / 2, scaleBar.box.y + 9),
  ];
  const drawings = [restaurant.box, ...icons.map((i) => around(i.x, i.y, ICON, ICON))];
  const taken = () => [compass, scaleBar.box, ...drawings, ...labels.map((l) => l.box)];

  // The shortest streets first: they have the least choice.
  const names = [...new Set(lines.map((l) => l.name))];
  const spare = (name: string) => (stretches(lines.filter((l) => l.name === name))[0]!.to - stretches(lines.filter((l) => l.name === name))[0]!.from) - name.length * SIZES.street * ADVANCE.street;
  for (const name of names.sort((a, b) => spare(a) - spare(b))) {
    const made = streetLabel(name, lines, taken(), rounds.map((r) => around(r.x, r.y, r.outer * 2, r.outer * 2)));
    if (made) labels.push(made);
  }
  const goalLines = wrap(restaurantName);
  const roads = lines.map((l) => ({ x: Math.min(l.x1, l.x2) - l.width / 2, y: Math.min(l.y1, l.y2) - l.width / 2, w: Math.abs(l.x2 - l.x1) + l.width, h: Math.abs(l.y2 - l.y1) + l.width }));
  const goalBox = label('goal', goalLines, 0, 0).box;
  const free = [restaurant.y - 18 - goalBox.h / 2, restaurant.y + 30 + goalBox.h / 2].flatMap((y) => [0, -40, 40, -70, 70].map((dx) => label('goal', goalLines, restaurant.x + dx, y)));
  const goal = free.find((made) => !taken().some((box) => meets(box, made.box)));
  if (goal) labels.push(goal);
  for (const landmark of [...marked].sort((a, b) => b.label.length - a.label.length)) {
    const spot = at(landmark.x, landmark.z);
    const made = placeLabel(landmark.label, spot.x, spot.y, { width, height }, taken(), roads);
    if (made) labels.push(made);
  }

  return { width, height, blocks: data.blocks.map((b) => ({ ...rect(b), kind: b.kind })), park: rect(data.park), lines, rounds, icons, restaurant, compass, scaleBar, labels };
}

export interface MapView {
  zoom: number;
  // The paper's top left on the screen.
  x: number;
  y: number;
}

const ZOOM_MAX = 2.5;
const fitOf = (paper: { width: number; height: number }, w: number, h: number): number => Math.min(w / paper.width, h / paper.height);

// A paper smaller than the screen sits in the middle; a larger one never shows the table under its edge.
export function clampView(paper: { width: number; height: number }, w: number, h: number, view: MapView): MapView {
  const hold = (at: number, size: number, room: number) => (size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, at)));
  return { zoom: view.zoom, x: hold(view.x, paper.width * view.zoom, w), y: hold(view.y, paper.height * view.zoom, h) };
}

// As the map opens: whole when its names can then be read, else one to one with the restaurant in sight.
export function mapView(paper: { width: number; height: number; restaurant: { x: number; y: number } }, w: number, h: number): MapView {
  const fit = fitOf(paper, w * 0.98, h * 0.98);
  const zoom = fit * SIZES.street >= 11 ? fit : 1;
  return clampView(paper, w, h, { zoom, x: w / 2 - paper.restaurant.x * zoom, y: h / 2 - paper.restaurant.y * zoom });
}

// Zooms about the screen point (px, py).
export function zoomAt(paper: { width: number; height: number }, w: number, h: number, view: MapView, factor: number, px: number, py: number): MapView {
  const zoom = Math.min(ZOOM_MAX, Math.max(Math.min(1, fitOf(paper, w, h)), view.zoom * factor));
  const k = zoom / view.zoom;
  return clampView(paper, w, h, { zoom, x: px - (px - view.x) * k, y: py - (py - view.y) * k });
}

const n = (v: number) => v.toFixed(1);
const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const box = (b: MapBox, kind: string, round = 0) => `<rect class="${kind}" x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}"${round ? ` rx="${round}"` : ''}/>`;
const circle = (x: number, y: number, r: number, kind: string) => `<circle class="${kind}" cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`;
const path = (d: string, kind: string) => `<path class="${kind}" d="${d}"/>`;

// Small drawings, each about ICON across, round (0, 0).
const DRAWINGS: Record<string, string> = {
  tower: path('M-6 12V-8H-4V-11H-2V-8H2V-11H4V-8H6V12Z', 'stone') + path('M-3 -11V-15H3V-11ZM0 -15V-19', 'stone') + path('M-2 -3Q0 -6 2 -3V1H-2ZM-2 5H2V9H-2Z', 'dark'),
  ramparts: path('M-13 8V-4H-10V-1H-7V-4H-4V8ZM4 8V-4H7V-1H10V-4H13V8Z', 'clay') + path('M-4 8V-7H4V8H2V1Q0 -3 -2 1V8Z', 'clay'),
  park: circle(-6, -3, 6, 'leaf') + circle(6, -4, 5, 'leaf') + circle(0, 3, 6, 'leaf') + path('M0 6V12', 'trunk'),
  casino: box({ x: -10, y: -9, w: 12, h: 17 }, 'card', 2) + box({ x: -1, y: -11, w: 12, h: 17 }, 'card', 2) + path('M5 -7L9 -2.5L5 2L1 -2.5Z', 'red'),
  hotel: path('M-10 11V-6H10V11Z', 'wallface') + path('M-12 -6L0 -13L12 -6Z', 'clay') + path('M-7 -3H-3V2H-7ZM3 -3H7V2H3ZM-2.5 11V5Q0 2 2.5 5V11Z', 'dark'),
};

function scatter(area: MapBox, step: number, draw: (x: number, y: number, i: number) => string): string {
  const out: string[] = [];
  let i = 0;
  for (let y = area.y + step / 2; y < area.y + area.h - 3; y += step) {
    for (let x = area.x + step / 2 + ((i % 2) * step) / 3; x < area.x + area.w - 3; x += step) out.push(draw(x + (((i * 7) % 5) - 2), y + (((i++ * 11) % 5) - 2), i));
  }
  return out.join('');
}

// The map as SVG markup, in the paper's pixels.
export function mapMarkup(model: TouristMapModel): string {
  const whole = { x: 0, y: 0, w: model.width, h: model.height };
  const blocks = model.blocks.map((b, i) => {
    const kind = ['garden', 'rampart', 'casino', 'restaurant', 'wall'].includes(b.kind) ? b.kind : b.kind === 'hotel' ? `house h${i % 3}` : 'wall';
    const drawn = box(b, kind, 1.5);
    if (b.kind === 'garden') return drawn + scatter(b, 13, (x, y) => circle(x, y, 2.6, 'bush'));
    if (b.kind === 'rampart') return drawn + Array.from({ length: Math.floor(b.w / 8) }, (_, k) => box({ x: b.x + k * 8 + 1, y: b.y - 3, w: 4, h: 4 }, 'rampart')).join('');
    if (b.kind === 'hotel' && b.w > 14 && b.h > 14) return drawn + box({ x: b.x + 4, y: b.y + 4, w: b.w - 8, h: b.h - 8 }, 'court', 1);
    return drawn;
  });
  const road = (kind: string, extra: number) => model.lines.map((l) => `<line class="${kind}" x1="${n(l.x1)}" y1="${n(l.y1)}" x2="${n(l.x2)}" y2="${n(l.y2)}" stroke-width="${n(l.width + extra)}"/>`).join('');
  const petals = (x: number, y: number, r: number) => Array.from({ length: 8 }, (_, k) => circle(x + Math.cos((k * Math.PI) / 4) * r * 0.62, y + Math.sin((k * Math.PI) / 4) * r * 0.62, Math.max(1.6, r * 0.22), k % 2 ? 'rose' : 'marigold')).join('');
  const text = (l: MapLabel) =>
    l.lines
      .map((line, i) => {
        const y = l.y + (i - (l.lines.length - 1) / 2) * l.size * 1.15;
        return `<text class="${l.kind}" x="${n(l.x)}" y="${n(y)}" font-size="${l.size}" textLength="${n(l.length[i]!)}" lengthAdjust="spacingAndGlyphs"${l.angle ? ` transform="rotate(${l.angle} ${n(l.x)} ${n(l.y)})"` : ''}>${escape(line)}</text>`;
      })
      .join('');
  const { compass, scaleBar, restaurant } = model;
  const [cx, cy] = [compass.x + compass.w / 2, compass.y + compass.h / 2 + 7];
  const bar = scaleBar.box.x + 10;
  return [
    box(whole, 'ground'),
    ...blocks,
    box(model.park, 'park', 8),
    scatter(model.park, 19, (x, y, i) => circle(x, y, 4 + (i % 3), i % 4 ? 'leaf' : 'leaf2')),
    `<ellipse class="water" cx="${n(model.park.x + model.park.w * 0.7)}" cy="${n(model.park.y + model.park.h * 0.62)}" rx="17" ry="10"/>`,
    road('edge', 3),
    road('road', 0),
    ...model.rounds.map((r) => circle(r.x, r.y, r.outer, 'round') + circle(r.x, r.y, r.inner, 'island') + petals(r.x, r.y, r.inner) + circle(r.x, r.y, r.inner * 0.25, 'water')),
    ...model.icons.map((i) => `<g class="icon ${i.kind}" transform="translate(${n(i.x)} ${n(i.y)})">${DRAWINGS[i.kind] ?? ''}</g>`),
    circle(restaurant.x, restaurant.y, restaurant.r - 3, 'plate') + path(`M${n(restaurant.x - 9)} ${n(restaurant.y + 5)}H${n(restaurant.x + 9)}L${n(restaurant.x + 6)} ${n(restaurant.y + 9)}H${n(restaurant.x - 6)}ZM${n(restaurant.x - 8)} ${n(restaurant.y + 4)}Q${n(restaurant.x - 2)} ${n(restaurant.y - 3)} ${n(restaurant.x)} ${n(restaurant.y - 10)}Q${n(restaurant.x + 2)} ${n(restaurant.y - 3)} ${n(restaurant.x + 8)} ${n(restaurant.y + 4)}Z`, 'clay'),
    circle(restaurant.x, restaurant.y, restaurant.r, 'goal'),
    path(`M10 ${n(model.height - 136)}H226L214 ${n(model.height - 95)}L226 ${n(model.height - 56)}H10L22 ${n(model.height - 95)}Z`, 'ribbon'),
    circle(cx, cy, 24, 'dial'),
    path(`M${n(cx)} ${n(cy - 22)}L${n(cx + 6)} ${n(cy)}H${n(cx - 6)}Z`, 'red'),
    path(`M${n(cx)} ${n(cy + 22)}L${n(cx + 6)} ${n(cy)}H${n(cx - 6)}ZM${n(cx - 22)} ${n(cy)}L${n(cx)} ${n(cy - 4)}L${n(cx + 22)} ${n(cy)}L${n(cx)} ${n(cy + 4)}Z`, 'dark'),
    `<text class="note" x="${n(cx)}" y="${n(compass.y + 7)}" font-size="13">N</text>`,
    box(scaleBar.box, 'plate', 4),
    ...[0, 1, 2, 3].map((k) => box({ x: bar + (k * scaleBar.length) / 4, y: scaleBar.box.y + 22, w: scaleBar.length / 4, h: 5 }, k % 2 ? 'card' : 'dark')),
    box({ x: 2, y: 2, w: model.width - 4, h: model.height - 4 }, 'frame', 4),
    ...model.labels.map(text),
  ].join('');
}

export const mapAllowed = (inQuarter: boolean, seat: string | null): boolean => inQuarter && seat !== 'driver';

export const isMapKey = (event: { code: string; repeat: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }, targetTag: string | null): boolean =>
  event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT', 'SELECT', 'TEXTAREA'].includes(targetTag?.toUpperCase() ?? '');
