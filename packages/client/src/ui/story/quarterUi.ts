import { QUARTER_LANDMARKS, QUARTER_ROADS, QUARTER_ROUNDABOUTS } from '@lodgy/shared';
import type { ParkingCard } from './driveView';
import { isMapKey, mapMarkup, mapModel } from './touristMap';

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

const MAP_SIZE = 600;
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
#quarter-map { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: auto; touch-action: none; background: rgba(10, 8, 6, 0.55); }
#quarter-map figure { margin: 0; position: relative; height: min(88vh, 88vw); aspect-ratio: 1; background: #f4ead5; border-radius: 6px; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.6); color: #3b2f22; text-shadow: none; }
#quarter-map svg { width: 100%; height: 100%; display: block; }
#quarter-map figcaption { position: absolute; left: 12px; top: 8px; font: 700 15px/1.2 var(--font-display); }
#quarter-map figcaption small { display: block; font: 600 10px/1.3 var(--font-text); }
#quarter-ui #quarter-map button { position: absolute; right: 8px; top: 8px; min-height: 36px; background: #3b2f22; color: #fff; }
#quarter-map .edge { stroke: #8a745a; stroke-linecap: round; }
#quarter-map .road { stroke: #fffaf0; stroke-linecap: round; }
#quarter-map .round { fill: #fffaf0; stroke: #8a745a; stroke-width: 1.5; }
#quarter-map .island { fill: #9dbb74; }
#quarter-map text { text-anchor: middle; fill: #3b2f22; stroke: #f4ead5; stroke-width: 3; paint-order: stroke; font-family: var(--font-text); }
#quarter-map text.end { text-anchor: end; }
#quarter-map text.start { text-anchor: start; }
#quarter-map .street { font-size: 11px; font-weight: 500; stroke: #fffaf0; }
#quarter-map .place { font-size: 12px; font-weight: 700; }
#quarter-map .mark { fill: #b4532a; stroke: #fff; stroke-width: 1.5; }
#quarter-map .mark.park { fill: #4d7c32; }
#quarter-map .goal { fill: none; stroke: #c0262d; stroke-width: 4; stroke-dasharray: 9 5; }
#quarter-map .goal-name { font-size: 15px; font-weight: 800; fill: #c0262d; }
#quarter-ui.touch #quarter-map .street { font-size: 13px; }
#quarter-ui.touch #quarter-map .place { font-size: 15px; }
#quarter-ui.touch #quarter-map .goal-name { font-size: 18px; }
#quarter-fade { position: absolute; inset: 0; background: #000; opacity: 0; transition: opacity 0.5s; }
#quarter-fade.dark { opacity: 1; }
#quarter-end { position: absolute; left: 50%; bottom: calc(10% + var(--safe-bottom)); transform: translateX(-50%); padding: 12px 28px; text-align: center; white-space: nowrap; background: var(--hud-box); border: solid var(--hud); border-width: 2px 0; }
#quarter-end b { display: block; font: 700 24px/1.3 var(--font-display); color: var(--hud); }
#quarter-ui.touch #quarter-end b { font-size: 17px; }
`;

export function createQuarterUi(doc: Document, opts: { touch: boolean; bay: { x: number; z: number }; onView(): void; onAccept(): void }): QuarterUi {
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
  const figure = el('figure', '', map);
  const picture = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  picture.setAttribute('viewBox', `0 0 ${MAP_SIZE} ${MAP_SIZE}`);
  picture.innerHTML = mapMarkup(mapModel(QUARTER_ROADS, opts.bay, QUARTER_LANDMARKS, QUARTER_ROUNDABOUTS, MAP_SIZE), MAP_SIZE, 'Palais Jade Mahalle');
  figure.append(picture);
  const caption = el('figcaption', '', figure);
  caption.textContent = 'Marrakech, the gardens';
  el('small', '', caption).textContent = 'Tourist map';
  button('quarter-map-close', 'Close', figure, () => setMap(false));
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
    open = on && allowed;
    map.hidden = !open;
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
