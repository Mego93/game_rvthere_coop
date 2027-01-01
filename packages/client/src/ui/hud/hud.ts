import { clamp } from '@lodgy/shared';
import { createWriter, el, markup, svg } from './dom';
import type { FeedLine } from './feed';
import { createFeedPanel } from './feedPanel';
import { gaugePercent, ownHealthFraction, ownHealthPoints, type HudModel } from './hudModel';
import { STYLE } from './hudStyle';
import { createItemsPanel } from './itemsPanel';
import { LOW_FRACTION } from './constants';
import { labelWithIcon } from '../touchIcons';
import { pickMessage } from './messageBar';
import { createRadar } from './radar';
import { createScoreboard, type ScoreboardData } from './scoreboard';
import { EMBLEM_RING, EMBLEM_STAR, SHIELD_SILHOUETTE, SILHOUETTES } from './silhouettes';
import { splitPrompt } from './splitPrompt';
import { createTeamPanel, type Portrait } from './teamPanel';
import type { TeamView } from './teamView';

export interface HudMarker { id: string; name: string; seconds: number; x: number; y: number; behind: boolean }

// What the run knows beyond the model.
export interface HudExtras {
  team: TeamView | null;
  feed: readonly FeedLine[];
  place: string;
  clock: string;
  sub: string;
  subWarn: boolean;
  cash: string;
  // The key that opens the shop in reach, or null.
  shopKey: string | null;
  // The goal just set, while it is news.
  goal: string | null;
  crosshair: { shown: boolean; open: boolean };
  board: ScoreboardData | null;
}

export const NO_EXTRAS: HudExtras = { team: null, feed: [], place: '', clock: '', sub: '', subWarn: false, cash: '', shopKey: null, goal: null, crosshair: { shown: false, open: false }, board: null };

export interface Hud {
  // The friends' faces alone, while a side stage hides the rest.
  faces(view: TeamView): void;
  update(model: HudModel, markers: HudMarker[], toast?: string | null, extras?: Partial<HudExtras>): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

export interface HudOptions {
  touch: boolean;
  route: readonly [number, number][];
  finish?: { x: number; z: number };
  portrait?: Portrait;
  // A tap on the faces, on a phone.
  onFaces?: () => void;
}

const TOUCH_FEED_LINES = 2;

const lastPoint = (route: readonly [number, number][]) => {
  const [x, z] = route[route.length - 1] ?? [0, 0];
  return { x, z };
};

export function createHud(root: HTMLElement, opts: HudOptions): Hud {
  root.id = 'hud';
  root.classList.toggle('touch', opts.touch);
  el('style', root).textContent = STYLE;
  el('div', root, 'hud-shade-top');
  el('div', root, 'hud-shade-bottom');
  const write = createWriter();
  const { text, toggle, flag, scale } = write;

  const radar = createRadar(root, write, opts.route, opts.finish ?? lastPoint(opts.route));
  const place = el('div', root, 'hud-place');
  const team = createTeamPanel(root, write, opts.portrait ?? (() => null));
  if (opts.touch) {
    team.root.setAttribute('role', 'button');
    team.root.setAttribute('aria-label', 'Scoreboard');
    team.root.setAttribute('aria-expanded', 'false');
    // A finger's click is swallowed below; this is for assistive technology.
    team.root.addEventListener('click', () => opts.onFaces?.());
  }
  team.root.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
  team.root.addEventListener('touchend', (event) => {
    event.preventDefault();
    event.stopPropagation();
    opts.onFaces?.();
  }, { passive: false });
  const feed = createFeedPanel(root, write, opts.touch ? TOUCH_FEED_LINES : 5);

  const cash = el('div', root, 'hud-cash');
  const cashText = el('span', cash);
  const shopKey = el('span', cash, undefined, 'key');

  const health = el('div', root, 'hud-health');
  const hp = el('div', health, undefined, 'hp');
  const hpText = el('div', hp);
  const hpFill = el('i', el('div', hp, undefined, 'underline'));
  const shield = el('div', health, 'hud-shield');
  markup(el('span', shield), SHIELD_SILHOUETTE);
  const shieldText = el('span', shield);

  const combat = el('div', root, 'hud-combat');
  const timers = (['treedent', 'koke'] as const).map((kind) => {
    const chip = el('div', combat, undefined, `chip ${kind}`);
    chip.title = kind === 'treedent' ? 'Treedent' : 'Koke Zero';
    markup(el('span', chip), SILHOUETTES[kind === 'treedent' ? 'treedent' : 'kokeZero']);
    return { kind, chip, num: el('span', chip, undefined, 'num') };
  });

  const emblem = el('div', root, 'hud-emblem');
  const emblemSvg = svg('svg', null, { viewBox: '0 0 84 84' });
  emblem.append(emblemSvg);
  markup(emblemSvg, `${EMBLEM_RING}${EMBLEM_STAR}`);
  const gearText = svg('text', emblemSvg, { x: 42, y: 58, 'text-anchor': 'middle' });

  const ammo = el('div', root, 'hud-ammo');
  ammo.title = 'Rounds';
  const dash = el('div', root, 'hud-dashboard');
  const speed = el('span', dash, undefined, 'speed');
  el('span', dash, undefined, 'unit').textContent = 'km/h';
  const vehicle = el('div', root, 'hud-vehicle');
  const gauge = (label: string) => {
    const row = el('div', vehicle);
    el('span', row).textContent = `${label} `;
    return { row, value: el('b', row) };
  };
  const fuel = gauge('Fuel');
  const hull = gauge('Car');
  const seat = el('div', vehicle, 'hud-seat');

  const items = opts.touch ? null : createItemsPanel(root, write);

  const crosshair = el('div', root, 'hud-crosshair');
  for (let i = 0; i < 4; i++) el('i', crosshair);

  const message = el('div', root, 'hud-message');
  const prompt = el('div', message, 'hud-prompt');
  const promptText = el('div', prompt, 'hud-prompt-text');
  const hold = el('div', prompt, 'hud-prompt-hold');
  const holdFill = el('i', hold);
  const seatToast = el('div', message, 'hud-seat-toast');

  const downed = el('div', root, 'hud-downed');
  const board = createScoreboard(root, opts.touch);
  for (const node of [seatToast, hold, downed, ammo, dash, vehicle, shield, crosshair]) node.hidden = true;

  const markerNodes = new Map<string, HTMLElement>();

  const renderPrompt = (value: string) => {
    if (!write.changed(promptText, 'prompt', value)) return;
    promptText.replaceChildren();
    if (value.trim() === '') return;
    for (const part of splitPrompt(value)) {
      const wrap = el('span', promptText, undefined, 'part');
      if (part.key !== null) {
        const cap = el('span', wrap, undefined, `keycap${part.hold ? ' hold' : ''}`);
        // On a phone the cap carries the same sign as the button it names.
        if (opts.touch) labelWithIcon(cap, part.key);
        else cap.textContent = part.key;
      }
      el('span', wrap).textContent = part.text;
    }
  };

  return {
    faces: (view) => team.update(view, '', '', false),
    update(model, markers, toast = null, given = {}) {
      const extras = { ...NO_EXTRAS, ...given };
      radar.update(model.mapEntities, model.goal, model.heading);
      text(place, extras.place);
      team.update(extras.team, extras.clock, extras.sub, extras.subWarn);
      feed.update(extras.feed);

      // Two parts, so that a phone can stack them.
      if (write.changed(cashText, 'cash', extras.cash)) {
        const [first, coins] = extras.cash.split(' · ');
        if (coins === undefined) cashText.textContent = extras.cash;
        else {
          cashText.textContent = '';
          for (const [cls, value] of [['cash-first', first!], ['cash-gap', ' · '], ['cash-coins', coins]] as const) el('span', cashText, undefined, cls).textContent = value;
        }
      }
      toggle(shopKey, extras.shopKey === null);
      text(shopKey, extras.shopKey === null ? '' : `▾${extras.shopKey}`);

      const own = ownHealthFraction(model.ownHealth);
      text(hpText, String(ownHealthPoints(model.ownHealth)));
      scale(hpFill, own);
      flag(health, 'low', own < LOW_FRACTION);
      flag(health, 'full', own >= 1);
      const absorb = model.combat.timers.find((timer) => timer.kind === 'shield');
      toggle(shield, !absorb);
      text(shieldText, absorb?.text ?? '');
      for (const { kind, chip, num } of timers) {
        const running = model.combat.timers.find((timer) => timer.kind === kind);
        toggle(chip, !running);
        if (running) text(num, running.text);
      }

      const riding = model.ownSeat !== null;
      flag(emblem, 'riding', riding);
      const gear = model.dashboard?.gear ?? 0;
      text(gearText, gear === 0 ? 'N' : gear < 0 ? 'R' : String(gear));

      toggle(ammo, model.combat.ammo === null);
      if (model.combat.ammo !== null) {
        text(ammo, String(model.combat.ammo));
        flag(ammo, 'low', model.combat.ammo <= 3);
      }
      toggle(dash, model.dashboard === null);
      if (model.dashboard) text(speed, String(model.dashboard.kmh));
      const car = model.vehicleShown ? model.vehicle : null;
      toggle(vehicle, car === null);
      if (car) {
        // Whole percent, without the sign: the label says what it is.
        text(fuel.value, gaugePercent(car.fuel).slice(0, -1));
        text(hull.value, gaugePercent(car.health).slice(0, -1));
        flag(fuel.row, 'low', car.fuelLow);
        flag(hull.row, 'low', car.healthLow);
        text(seat, model.ownSeat?.label ?? '');
      }
      toggle(seat, !riding);

      items?.update(model.slots, model.gun);

      toggle(crosshair, !extras.crosshair.shown || model.downedSelf !== null);
      flag(crosshair, 'open', extras.crosshair.open);

      const shown = pickMessage(model.prompt, toast, extras.goal);
      renderPrompt(shown.prompt ?? '');
      toggle(seatToast, shown.toast === null);
      text(seatToast, shown.toast ?? '');
      toggle(hold, model.hold === null);
      if (model.hold !== null) scale(holdFill, clamp(model.hold, 0, 1));

      toggle(downed, model.downedSelf === null);
      if (model.downedSelf !== null) text(downed, `DOWNED ${model.downedSelf}s`);

      flag(root, 'board', extras.board !== null);
      if (opts.touch && write.changed(team.root, 'expanded', String(extras.board !== null))) team.root.setAttribute('aria-expanded', String(extras.board !== null));
      // Chat lines and the view button sit above the HUD; they make way for the scoreboard.
      flag(document.body, 'board-open', extras.board !== null);
      board.update(extras.board, (id) => {
        const member = extras.team?.left.find((entry) => entry.id === id) ?? extras.team?.right.find((entry) => entry.id === id);
        return member ? (opts.portrait?.(member.appearance) ?? null) : null;
      });

      const seen = new Set<string>();
      for (const marker of markers) {
        seen.add(marker.id);
        let node = markerNodes.get(marker.id);
        if (!node) markerNodes.set(marker.id, (node = el('div', root, undefined, 'marker')));
        toggle(node, marker.behind);
        text(node, `${marker.name} ${marker.seconds}s`);
        const position = `${marker.x.toFixed(0)}px,${marker.y.toFixed(0)}px`;
        if (write.changed(node, 'pos', position)) {
          node.style.left = `${marker.x.toFixed(0)}px`;
          node.style.top = `${marker.y.toFixed(0)}px`;
        }
      }
      for (const [id, node] of markerNodes) {
        if (seen.has(id)) continue;
        node.remove();
        markerNodes.delete(id);
      }
    },
    setVisible(visible) {
      toggle(root, !visible);
    },
    dispose() {
      document.body.classList.remove('board-open');
      root.remove();
      markerNodes.clear();
    },
  };
}
