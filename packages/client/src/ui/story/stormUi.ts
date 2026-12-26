import { CHARACTER_NAMES, createRouteIndex, type CharacterId, type WindscreenView } from '@lodgy/shared';
import type { TouchView } from '../touchView';

export interface StormModel {
  steam: string | null;
  // 0..1.
  share: number | null;
  lines: string[];
  hint: string | null;
}

export interface StormModelInput {
  view: WindscreenView;
  me: CharacterId;
  seat: string | null;
  // Friends in the car beside the driver.
  passengers: number;
  touch: boolean;
}

export function stormModel({ view, me, seat, passengers, touch }: StormModelInput): StormModel | null {
  if (seat === null || (seat === 'driver' && passengers > 0)) return null;
  const tired = view.tired.includes(me);
  const hint = tired ? 'Rest your arm' : view.wiping.includes(me) ? null : `Hold ${touch ? 'Use' : 'F'} to wipe`;
  // The driver sees his glass and nothing else; alone, he is told how to clear it.
  if (seat === 'driver') return { steam: null, share: null, lines: [], hint };
  return {
    steam: `Steam ${view.steam} %`,
    share: view.steam / 100,
    lines: [...view.wiping.map((id) => `${CHARACTER_NAMES[id]} is wiping`), ...view.tired.map((id) => `${CHARACTER_NAMES[id]}: arm tired`)],
    hint,
  };
}

// The steam rises slowly by itself: a jump is a puddle's water.
export const splashed = (before: number | null, steam: number): boolean => before !== null && steam - before >= 10;

// The phone's buttons on the way home: nobody gets out, only the driver brakes, and Use wipes.
export const stormTouch = (touch: TouchView, seat: string | null, alone: boolean): TouchView => ({
  ...touch,
  useVisible: seat !== null && (seat !== 'driver' || alone),
  slots: [null, null, null],
  noAct: true,
  noBrake: seat !== 'driver',
});

// The way left to the villa along the road, as words.
// Asked for on every frame, for one road at a time.
const roads = new WeakMap<object, ReturnType<typeof createRouteIndex>>();

export function wayHome(route: readonly (readonly [number, number])[], at: { x: number; z: number }): string {
  const road = roads.get(route) ?? createRouteIndex(route);
  roads.set(route, road);
  const left = Math.max(0, road.length - road.project(at.x, at.z).along);
  return left >= 1000 ? `${(left / 1000).toFixed(1)} km` : `${Math.round(left / 10) * 10} m`;
}

export interface StormUi {
  update(model: StormModel | null): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

const STYLE = `
#storm-ui { position: fixed; inset: 0; z-index: 9; pointer-events: none; user-select: none; -webkit-user-select: none; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 14px/1.3 var(--font-text); font-variant-numeric: tabular-nums; }
#storm-ui[hidden], #storm-ui [hidden] { display: none !important; }
#storm-card { position: absolute; left: 50%; top: calc(var(--v) * 15 + var(--safe-top)); transform: translateX(-50%); min-width: 200px; padding: 6px 16px; display: grid; gap: 4px; justify-items: center; text-align: center; white-space: nowrap; background: var(--glass-strong); border: solid var(--hud); border-width: 2px 0; border-radius: 8px; }
#storm-card b { font: 700 17px/1.2 var(--font-display); color: var(--hud); }
#storm-bar { width: 100%; height: 5px; border-radius: 3px; overflow: hidden; background: var(--glass-track); }
#storm-bar i { display: block; height: 100%; background: var(--hud); transform-origin: left; }
#storm-ui.touch { font-size: 12px; }
#storm-ui.touch #storm-card { top: calc(96px + var(--safe-top)); padding: 3px 10px; min-width: 150px; }
#storm-ui.touch #storm-card b { font-size: 14px; }
/* Friends side by side: in a column a full car would reach the gauges. */
#storm-ui.touch #storm-lines { display: flex; flex-wrap: wrap; justify-content: center; column-gap: 10px; max-width: 340px; }
/* The car carries nothing on the way home. */
body.storm-road #hud-slots, body.storm-road #touch-slots { display: none !important; }
`;

export function createStormUi(doc: Document, opts: { touch: boolean }): StormUi {
  const root = doc.createElement('div');
  root.id = 'storm-ui';
  root.classList.toggle('touch', opts.touch);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: Element, id = '') => {
    const node = doc.createElement(tag);
    if (id) node.id = id;
    parent.append(node);
    return node;
  };
  el('style', root).textContent = STYLE;
  const card = el('div', root, 'storm-card');
  const steam = el('span', card);
  const bar = el('div', card, 'storm-bar');
  const fill = el('i', bar);
  const lines = el('div', card, 'storm-lines');
  const hint = el('b', card);
  card.hidden = true;
  doc.body.append(root);
  doc.body.classList.add('storm-road');
  let shown = '';
  return {
    update(model) {
      const key = JSON.stringify(model);
      if (key === shown) return;
      shown = key;
      card.hidden = !model || (model.steam === null && model.hint === null);
      if (!model) return;
      steam.hidden = bar.hidden = model.steam === null;
      steam.textContent = model.steam ?? '';
      fill.style.transform = `scaleX(${model.share ?? 0})`;
      lines.replaceChildren(...model.lines.map((text) => Object.assign(doc.createElement('div'), { textContent: text })));
      hint.hidden = model.hint === null;
      hint.textContent = model.hint ?? '';
    },
    setVisible: (visible) => void (root.hidden = !visible),
    dispose() {
      doc.body.classList.remove('storm-road');
      root.remove();
    },
  };
}
