import { QUARTER_BLOCKS, QUARTER_BOUNDS, QUARTER_LANDMARKS, QUARTER_PARK, QUARTER_ROADS, QUARTER_ROUNDABOUTS } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { clampView, isMapKey, mapAllowed, mapMarkup, mapModel, mapView, zoomAt, type MapBox } from './touristMap';

const data = { roads: QUARTER_ROADS, blocks: QUARTER_BLOCKS, park: QUARTER_PARK, bounds: QUARTER_BOUNDS, landmarks: QUARTER_LANDMARKS, rounds: QUARTER_ROUNDABOUTS };
const model = mapModel(data, 'Palais Jade Mahalle');
const screens = [[1280, 720], [844, 390], [667, 375]] as const;
const meet = (a: MapBox, b: MapBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const named = (name: string) => model.labels.filter((l) => l.lines.join(' ') === name);
const streetNames = [...new Set(QUARTER_ROADS.edges.map((e) => e.name))];

describe('the tourist map', () => {
  it('is the quarter edge to edge, north up, the same metres the same pixels both ways', () => {
    expect(model.width / model.height).toBeCloseTo((QUARTER_BOUNDS.x1 - QUARTER_BOUNDS.x0) / (QUARTER_BOUNDS.z1 - QUARTER_BOUNDS.z0), 6);
    expect(model.blocks.length).toBeGreaterThan(200);
    for (const b of model.blocks) for (const [v, max] of [[b.x, model.width], [b.y, model.height], [b.x + b.w, model.width], [b.y + b.h, model.height]] as const) expect(v >= -1e-6 && v <= max + 1e-6).toBe(true);
    expect(named('Rue des Roses')[0]!.box.y).toBeLessThan(named('Avenue des Remparts')[0]!.box.y);
  });

  it('writes every street and every place once', () => {
    for (const name of [...streetNames, ...QUARTER_LANDMARKS.filter((l) => l.kind !== 'roadworks').map((l) => l.label)]) expect(named(name), name).toHaveLength(1);
  });

  it('writes each street name along its street, in it or right beside, no longer than it and not squeezed', () => {
    for (const name of streetNames) {
      const label = named(name)[0]!;
      const on = model.lines.filter((line) => line.name === name);
      const across = label.angle === 0;
      const same = on.filter((l) => (across ? l.y1 === l.y2 && Math.abs(l.y1 - label.y) <= 23 : l.x1 === l.x2 && Math.abs(l.x1 - label.x) <= 23));
      expect(same.length, name).toBeGreaterThan(0);
      const ends = same.flatMap((l) => (across ? [l.x1, l.x2] : [l.y1, l.y2]));
      const [from, to] = across ? [label.box.x, label.box.x + label.box.w] : [label.box.y, label.box.y + label.box.h];
      expect(from, name).toBeGreaterThanOrEqual(Math.min(...ends) - 1e-6);
      expect(to, name).toBeLessThanOrEqual(Math.max(...ends) + 1e-6);
      expect(label.length[0]! / (name.length * label.size * 0.55), name).toBeGreaterThan(0.72);
    }
  });

  it('lets no label touch another, the circle, the compass or the scale, and keeps all on the paper', () => {
    const boxes = [...model.labels.map((l) => [l.lines.join(' '), l.box] as const), ['compass', model.compass] as const, ['scale', model.scaleBar.box] as const];
    for (const [i, [a, box]] of boxes.entries()) {
      expect(box.x >= 0 && box.y >= 0 && box.x + box.w <= model.width && box.y + box.h <= model.height, a).toBe(true);
      // The scale's figure is written on its own plate.
      for (const [b, other] of boxes.slice(i + 1)) if (!(a === '100 m' && b === 'scale')) expect(meet(box, other), `${a} x ${b}`).toBe(false);
    }
    for (const label of model.labels) expect(meet(label.box, model.restaurant.box), label.lines.join(' ')).toBe(false);
  });

  it.each(screens)('is read at %ix%i: every name at 11 px or more as it opens, none over another', (w, h) => {
    const view = mapView(model, w, h);
    for (const label of model.labels) expect(label.size * view.zoom).toBeGreaterThanOrEqual(11);
    const screen = model.labels.map((l) => ({ x: view.x + l.box.x * view.zoom, y: view.y + l.box.y * view.zoom, w: l.box.w * view.zoom, h: l.box.h * view.zoom }));
    screen.forEach((a, i) => screen.slice(i + 1).forEach((b) => expect(meet(a, b)).toBe(false)));
  });

  it('shows whole on a desktop; on a phone it fills the height and is dragged and pinched', () => {
    const desk = mapView(model, 1280, 720);
    expect(desk.y).toBeGreaterThanOrEqual(0);
    expect(model.height * desk.zoom).toBeLessThanOrEqual(720);
    const phone = mapView(model, 844, 390);
    expect(model.height * phone.zoom).toBeGreaterThan(390);
    // The restaurant is in sight.
    expect(phone.y + model.restaurant.y * phone.zoom).toBeGreaterThan(0);
    expect(phone.y + model.restaurant.y * phone.zoom).toBeLessThan(390);
    expect(clampView(model, 844, 390, { ...phone, y: 500 }).y).toBe(0);
    expect(clampView(model, 844, 390, { ...phone, y: -5000 }).y).toBeCloseTo(390 - model.height * phone.zoom, 6);
    const out = zoomAt(model, 844, 390, phone, 0.01, 422, 195);
    expect(model.height * out.zoom).toBeCloseTo(390, 6);
    const near = zoomAt(model, 844, 390, phone, 2, 422, 195);
    expect((422 - near.x) / near.zoom).toBeCloseTo((422 - phone.x) / phone.zoom, 6);
    expect(zoomAt(model, 844, 390, phone, 100, 0, 0).zoom).toBe(2.5);
  });

  it('circles the restaurant', () => {
    const block = QUARTER_BLOCKS.find((b) => b.kind === 'restaurant')!;
    const scale = model.width / (QUARTER_BOUNDS.x1 - QUARTER_BOUNDS.x0);
    expect(model.restaurant.x).toBeCloseTo(((block.x0 + block.x1) / 2 - QUARTER_BOUNDS.x0) * scale, 6);
  });

  it('knows nothing of roadworks or of the car', () => {
    expect(mapModel({ ...data, landmarks: data.landmarks.filter((l) => l.kind !== 'roadworks') }, 'Palais Jade Mahalle')).toEqual(model);
    expect(model.lines.every((l) => !('closed' in l))).toBe(true);
    expect(mapMarkup(model)).not.toMatch(/roadworks|car\b|lodgy/i);
  });
});

describe('who may look at it', () => {
  it('is anyone in the quarter but the seated driver', () => {
    expect(mapAllowed(true, null)).toBe(true);
    expect(mapAllowed(true, 'front')).toBe(true);
    expect(mapAllowed(true, 'driver')).toBe(false);
    expect(mapAllowed(false, null)).toBe(false);
  });

  it('opens with M, not while typing', () => {
    const key = { code: 'KeyM', repeat: false, ctrlKey: false, metaKey: false, altKey: false };
    expect(isMapKey(key, null)).toBe(true);
    expect(isMapKey(key, 'INPUT')).toBe(false);
    expect(isMapKey({ ...key, repeat: true }, null)).toBe(false);
    expect(isMapKey({ ...key, code: 'KeyN' }, null)).toBe(false);
  });
});
