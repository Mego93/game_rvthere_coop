import { QUARTER_BLOCKS, QUARTER_BOUNDS, QUARTER_LANDMARKS, QUARTER_PARK, QUARTER_ROADS, QUARTER_ROUNDABOUTS } from '@lodgy/shared';
import type { ParkingCard } from './driveView';
import { clampView, isMapKey, mapMarkup, mapModel, mapView, zoomAt, type MapView } from './touristMap';

// Tuesday's drive: the tourist map, the parking card, the view button, the attendant's fade and the end of the day.
export interface QuarterUi {
  update(view: { map: boolean; card: ParkingCard | null; wheels: boolean[] | null; viewButton: 'top' | 'car' | null; ending: boolean }): void;
  // True when the key was the map's.
  key(event: KeyboardEvent): boolean;
  // Whether the map's key is this screen's at the moment (it is the mute key elsewhere).
  mapKeyTaken(): boolean;
  mapOpen(): boolean;
  fade(): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

const FADE_MS = 1500;

const STYLE = `
#quarter-ui { position: fixed; inset: 0; z-index: 8; pointer-events: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 13px/1.3 var(--font-text); }
#quarter-ui[hidden], #quarter-ui [hidden] { display: none !important; }
#quarter-ui button { pointer-events: auto; touch-action: none; cursor: pointer; border: 2px solid var(--hud); border-radius: 22px; background: var(--hud-box); color: var(--on-glass); font: 700 13px/1 var(--font-display); min-height: 40px; padding: 0 14px; text-shadow: var(--glass-text-shadow); }
#quarter-buttons { position: absolute; right: calc(16px + var(--safe-right)); top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
#quarter-ui.touch #quarter-buttons { right: calc(12px + var(--safe-right)); top: 60px; transform: none; }
#quarter-ui.mapped { z-index: 11; }
/* The courtyard view is only looked at. */
body.day-over #touch-actions, body.day-over #touch-slots, body.day-over #touch-view { display: none !important; }
#quarter-park { position: absolute; left: 50%; top: calc(var(--v) * 15 + var(--safe-top)); transform: translateX(-50%); padding: 6px 16px; text-align: center; white-space: nowrap; background: var(--hud-box); border: solid var(--hud); border-width: 0 2px; }
#quarter-park b { display: block; font: 700 18px/1.2 var(--font-display); color: var(--hud); }
#quarter-park span:not(#quarter-wheels) { display: block; }
#quarter-park button { margin-top: 6px; }
#quarter-wheels { display: inline-grid; grid-template-columns: repeat(2, 9px); gap: 3px 8px; margin-top: 4px; vertical-align: top; }
#quarter-wheels i { width: 9px; height: 14px; border-radius: 2px; border: 1px solid var(--on-glass); box-sizing: border-box; }
#quarter-wheels i.in { background: #4ade80; border-color: #4ade80; }
#quarter-ui.touch #quarter-park { top: calc(96px + var(--safe-top)); padding: 3px 10px; font-size: 11px; }
#quarter-ui.touch #quarter-park b { font-size: 14px; }
#quarter-ui.touch #quarter-wheels { margin-top: 2px; }
#quarter-ui.touch #quarter-wheels i { height: 9px; }
#quarter-map { position: absolute; inset: 0; overflow: hidden; pointer-events: auto; touch-action: none; cursor: grab; background: rgba(10, 8, 6, 0.72); }
#quarter-map svg { position: absolute; left: 0; top: 0; transform-origin: 0 0; display: block; text-shadow: none; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.6); }
#quarter-ui #quarter-map button { position: absolute; right: calc(8px + var(--safe-right)); top: calc(8px + var(--safe-top)); min-height: 36px; background: #3b2f22; color: #fff; }
#quarter-map .ground { fill: #efe0bd; }
#quarter-map .house { stroke: #b98a63; stroke-width: 0.8; }
#quarter-map .h0 { fill: #e6b08a; }
#quarter-map .h1 { fill: #e9bd93; }
#quarter-map .h2 { fill: #dfa181; }
#quarter-map .court { fill: #f3d9b5; }
#quarter-map .wall { fill: #dcc291; }
#quarter-map .garden { fill: #bfd093; stroke: #8fa567; stroke-width: 0.8; }
#quarter-map .bush, #quarter-map .leaf { fill: #6f9349; }
#quarter-map .leaf2 { fill: #55793a; }
#quarter-map .park { fill: #b3ca84; stroke: #6f8b4b; stroke-width: 1.5; }
#quarter-map .water { fill: #7fc4cc; stroke: #f4ead5; stroke-width: 1.5; }
#quarter-map .rampart { fill: #a5533a; }
#quarter-map .casino { fill: #b98ab0; stroke: #7c4f74; }
#quarter-map .restaurant { fill: #e58b6b; }
#quarter-map .edge { stroke: #a9855f; stroke-linecap: round; }
#quarter-map .road { stroke: #fffaf0; stroke-linecap: round; }
#quarter-map .round { fill: #fffaf0; stroke: #a9855f; stroke-width: 1.5; }
#quarter-map .island { fill: #8fae5f; stroke: #5d7a3c; }
#quarter-map .rose { fill: #c8415a; }
#quarter-map .marigold { fill: #eea22b; }
#quarter-map .icon { stroke: #4a2e1c; stroke-width: 1; stroke-linejoin: round; }
#quarter-map .stone { fill: #d9a066; }
#quarter-map .clay { fill: #b4532a; }
#quarter-map .wallface { fill: #fff3dd; }
#quarter-map .card { fill: #fffaf0; stroke: #4a2e1c; stroke-width: 0.8; }
#quarter-map .red { fill: #c0262d; }
#quarter-map .dark { fill: #4a2e1c; }
#quarter-map .trunk { stroke: #6b4a2b; stroke-width: 3; }
#quarter-map .plate, #quarter-map .dial { fill: #fff6e0; stroke: #8a745a; stroke-width: 1; }
#quarter-map .goal { fill: none; stroke: #c0262d; stroke-width: 3.5; stroke-dasharray: 9 4; }
#quarter-map .ribbon { fill: #b4532a; stroke: #7a3319; stroke-width: 2; }
#quarter-map .frame { fill: none; stroke: #8a5a36; stroke-width: 3; }
#quarter-map text { text-anchor: middle; dominant-baseline: central; fill: #3b2a1c; font-family: var(--font-text); }
#quarter-map text.street { font-weight: 600; stroke: #fffaf0; stroke-width: 3; paint-order: stroke; }
#quarter-map text.place { font-weight: 700; stroke: #fff6e0; stroke-width: 3; paint-order: stroke; }
#quarter-map text.goal { fill: #a91d24; stroke: #fff6e0; stroke-width: 3.5; stroke-dasharray: none; paint-order: stroke; font-weight: 800; }
#quarter-map text.title { font-family: var(--font-display); font-weight: 700; fill: #fff6e0; }
#quarter-map text.subtitle { font-weight: 600; fill: #ffe2b8; }
#quarter-map text.note { font-weight: 700; }
#quarter-fade { position: absolute; inset: 0; background: #000; opacity: 0; transition: opacity 0.5s; }
#quarter-fade.dark { opacity: 1; }
#quarter-end { position: absolute; left: 50%; bottom: calc(10% + var(--safe-bottom)); transform: translateX(-50%); padding: 12px 28px; text-align: center; white-space: nowrap; background: var(--hud-box); border: solid var(--hud); border-width: 2px 0; }
#quarter-end b { display: block; font: 700 24px/1.3 var(--font-display); color: var(--hud); }
#quarter-ui.touch #quarter-end b { font-size: 17px; }
`;

export function createQuarterUi(doc: Document, opts: { touch: boolean; onView(): void; onAccept(): void }): QuarterUi {
  const root = doc.createElement('div');
  root.id = 'quarter-ui';
  root.classList.toggle('touch', opts.touch);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, id = '', parent: HTMLElement = root) => {
    const node = doc.createElement(tag);
    if (id) node.id = id;
    parent.append(node);
    return node;
  };
  const button = (id: string, label: string, parent: HTMLElement, press: () => void) => {
    const node = el('button', id, parent);
    node.type = 'button';
    node.textContent = label;
    // A touch press answers at once and leaves no click behind it.
    node.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      press();
    });
    return node;
  };
  el('style').textContent = STYLE;
  const park = el('div', 'quarter-park');
  const clock = el('b', '', park);
  const knocks = el('span', '', park);
  const note = el('span', '', park);
  const wheels = el('span', 'quarter-wheels', park);
  const dots = [0, 1, 2, 3].map(() => el('i', '', wheels));
  const accept = button('quarter-accept', opts.touch ? 'Let them park it' : 'F · Let them park it', el('div', '', park), () => opts.onAccept());
  const buttons = el('div', 'quarter-buttons');
  const mapButton = button('quarter-map-button', opts.touch ? 'Map' : 'M · Map', buttons, () => setMap(true));
  const viewButton = button('quarter-view-button', '', buttons, () => opts.onView());
  const map = el('div', 'quarter-map');
  const picture = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const paper = mapModel({ roads: QUARTER_ROADS, blocks: QUARTER_BLOCKS, park: QUARTER_PARK, bounds: QUARTER_BOUNDS, landmarks: QUARTER_LANDMARKS, rounds: QUARTER_ROUNDABOUTS }, 'Palais Jade Mahalle');
  picture.setAttribute('viewBox', `0 0 ${paper.width} ${paper.height}`);
  picture.setAttribute('width', String(paper.width));
  picture.setAttribute('height', String(paper.height));
  picture.innerHTML = mapMarkup(paper);
  map.append(picture);
  button('quarter-map-close', 'Close', map, () => setMap(false));
  // Dragged with one finger or the mouse, pinched with two.
  let view: MapView = { zoom: 1, x: 0, y: 0 };
  const fingers = new Map<number, { x: number; y: number }>();
  const size = () => [map.clientWidth, map.clientHeight] as const;
  const show = (next: MapView) => {
    view = next;
    picture.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`;
  };
  map.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    map.setPointerCapture(event.pointerId);
  });
  map.addEventListener('pointermove', (event) => {
    const was = fingers.get(event.pointerId);
    if (!was) return;
    const now = { x: event.clientX, y: event.clientY };
    fingers.set(event.pointerId, now);
    const [w, h] = size();
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
    if (!other) return show(clampView(paper, w, h, { ...view, x: view.x + now.x - was.x, y: view.y + now.y - was.y }));
    const spread = Math.hypot(was.x - other.x, was.y - other.y);
    if (spread > 0) show(zoomAt(paper, w, h, view, Math.hypot(now.x - other.x, now.y - other.y) / spread, (now.x + other.x) / 2, (now.y + other.y) / 2));
  });
  for (const end of ['pointerup', 'pointercancel'] as const) map.addEventListener(end, (event) => void fingers.delete(event.pointerId));
  map.addEventListener('wheel', (event) => {
    event.preventDefault();
    const [w, h] = size();
    show(zoomAt(paper, w, h, view, Math.exp(-event.deltaY * 0.0015), event.clientX, event.clientY));
  });
  const fade = el('div', 'quarter-fade');
  const end = el('div', 'quarter-end');
  el('b', '', end).textContent = 'The dinner is coming soon';
  el('span', '', end).textContent = 'Tuesday is over. Well driven.';
  park.hidden = map.hidden = end.hidden = buttons.hidden = true;
  doc.body.append(root);

  let allowed = false;
  let open = false;
  let shown = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  const setMap = (on: boolean) => {
    const was = open;
    open = on && allowed;
    map.hidden = !open;
    fingers.clear();
    if (open && !was) show(mapView(paper, ...size()));
    root.classList.toggle('mapped', open);
  };

  return {
    update(view) {
      allowed = view.map;
      if (open && !allowed) setMap(false);
      const key = JSON.stringify(view);
      if (key === shown) return;
      shown = key;
      buttons.hidden = view.ending || (!view.map && view.viewButton === null);
      mapButton.hidden = !view.map;
      viewButton.hidden = view.viewButton === null;
      viewButton.textContent = view.viewButton === 'top' ? 'View from above' : 'View from the car';
      park.hidden = view.ending || view.card === null;
      clock.textContent = view.card?.clock ?? '';
      knocks.textContent = view.card?.knocks ?? '';
      note.textContent = view.card?.note ?? '';
      knocks.hidden = !view.card?.knocks;
      note.hidden = !view.card?.note;
      accept.hidden = !view.card?.offer;
      wheels.hidden = view.wheels === null;
      view.wheels?.forEach((inside, i) => dots[i]!.classList.toggle('in', inside));
      end.hidden = !view.ending;
      doc.body.classList.toggle('day-over', view.ending);
    },
    key(event) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return false;
      if (event.code === 'Escape' && open) {
        setMap(false);
        return true;
      }
      if (!allowed || !isMapKey(event, event.target instanceof Element ? event.target.tagName : null)) return false;
      setMap(!open);
      return true;
    },
    mapKeyTaken: () => allowed,
    mapOpen: () => open,
    fade() {
      fade.classList.add('dark');
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => fade.classList.remove('dark'), FADE_MS);
    },
    setVisible: (visible) => void (root.hidden = !visible),
    dispose() {
      if (timer !== null) clearTimeout(timer);
      root.remove();
      doc.body.classList.remove('day-over');
    },
  };
}
