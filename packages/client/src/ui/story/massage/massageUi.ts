import type { Lane } from '@lodgy/shared';
import { LANE_COLOURS } from '../../../render/riadActing';
import type { LaneMove } from './lanes';
import type { MassageModel } from './massageModel';

export interface MassageUiHandlers {
  press(lane: Lane): void;
}

export interface MassageUi {
  update(model: MassageModel | null): void;
  // Every frame: the moves on their way down.
  moves(moves: readonly LaneMove[]): void;
  // The press is shown at once, whatever the server will say.
  flash(lane: Lane, good: boolean): void;
  missed(lane: Lane): void;
  // A neighbour's yell: the lanes shake, never the timing.
  shake(): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

const MOVES: readonly { name: string; arrow: string; key: string }[] = [
  { name: 'Knead', arrow: '←', key: 'D' },
  { name: 'Chop', arrow: '↓', key: 'F' },
  { name: 'Press', arrow: '↑', key: 'J' },
  { name: 'Stretch', arrow: '→', key: 'K' },
];
const hex = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

// The lanes keep to the lower half, under the masseur's hands; on a phone they are two under each thumb and the middle is left clear.
const STYLE = `
#massage-ui { position: fixed; inset: 0; z-index: 9; pointer-events: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 14px/1.3 var(--font-text); font-variant-numeric: tabular-nums; }
#massage-ui[hidden], #massage-ui [hidden] { display: none !important; }
#massage-ui b, #massage-ui h2 { font-family: var(--font-display); }
.massage-box { box-sizing: border-box; background: var(--glass-strong); border: solid var(--hud); border-width: 2px 0; border-radius: 8px; }
#massage-head { position: absolute; left: 50%; top: calc(12px + var(--safe-top)); transform: translateX(-50%); padding: 4px 18px; text-align: center; white-space: nowrap; }
#massage-head b { display: block; font-size: 17px; color: var(--hud); }
#massage-friends { position: absolute; left: calc(12px + var(--safe-left)); top: 22%; min-width: 150px; padding: 8px 10px; display: grid; gap: 4px; }
.massage-friend { display: grid; grid-template-columns: 1fr auto; column-gap: 10px; }
.massage-friend.me { color: var(--hud); }
.massage-friend.out { color: var(--glass-bad); }
.massage-bar { grid-column: 1 / -1; height: 4px; border-radius: 2px; overflow: hidden; background: var(--glass-track); }
.massage-bar i { display: block; height: 100%; background: currentColor; transform-origin: left; }
#massage-calm { font-size: 12px; opacity: 0.85; }
#massage-rescue { position: absolute; left: 50%; top: calc(66px + var(--safe-top)); transform: translateX(-50%); min-width: 240px; padding: 4px 14px; text-align: center; white-space: nowrap; }
#massage-rescue .massage-bar { height: 8px; margin-top: 3px; position: relative; color: var(--glass-bad); }
#massage-rescue.enough .massage-bar { color: var(--glass-good); }
#massage-rescue .massage-bar::after { content: ''; position: absolute; left: 75%; top: 0; bottom: 0; width: 2px; background: var(--on-glass); }

#massage-lanes { position: absolute; left: 50%; bottom: calc(8px + var(--safe-bottom)); transform: translateX(-50%); width: min(380px, 62vw); height: 46vh; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.massage-lane { position: relative; display: grid; grid-template-rows: 1fr auto; gap: 4px; min-height: 0; }
.massage-track { position: relative; overflow: hidden; border-radius: 8px; background: linear-gradient(transparent, rgba(12, 10, 18, 0.55)); }
.massage-track::after { content: ''; position: absolute; left: 4px; right: 4px; bottom: 14px; height: 4px; border-radius: 2px; background: var(--lane); box-shadow: 0 0 8px var(--lane); }
.massage-note { position: absolute; left: 14%; right: 14%; bottom: 8px; height: 16px; border-radius: 8px; background: var(--lane); border: 2px solid rgba(255, 255, 255, 0.85); box-sizing: border-box; }
.massage-track.good { box-shadow: inset 0 0 0 3px var(--lane), inset 0 -30px 24px -12px var(--lane); }
.massage-track.bad { box-shadow: inset 0 0 0 3px var(--glass-bad), inset 0 -30px 24px -12px var(--glass-bad); }
#massage-ui button { pointer-events: auto; touch-action: none; -webkit-tap-highlight-color: transparent; cursor: pointer; min-height: 52px; padding: 2px; color: var(--on-glass); background: var(--glass-strong); border: 2px solid var(--lane); border-radius: 10px; font: 700 13px/1.1 var(--font-display); text-shadow: var(--glass-text-shadow); }
#massage-ui button b { display: block; font-size: 20px; color: var(--lane); }
#massage-ui button:active { background: var(--lane); }
#massage-ui kbd { font: 700 11px/1 var(--font-mono); opacity: 0.75; }
#massage-lanes.dark { filter: grayscale(1) brightness(0.4); }
#massage-lanes.dark .massage-note { display: none; }
#massage-lanes.shake { animation: massage-shake 1s linear; }
@keyframes massage-shake { 0%, 100% { margin-left: 0; } 10%, 30%, 50%, 70% { margin-left: -9px; } 20%, 40%, 60%, 80% { margin-left: 9px; } }

#massage-ui.touch kbd { display: none; }
#massage-ui.touch #massage-lanes { left: 0; right: 0; width: auto; transform: none; height: min(62vh, 300px); grid-template-columns: 76px 76px 1fr 76px 76px; padding: 0 calc(10px + var(--safe-right)) 0 calc(10px + var(--safe-left)); }
#massage-ui.touch .massage-lane:nth-child(3) { grid-column: 4; }
#massage-ui.touch .massage-lane:nth-child(4) { grid-column: 5; }
#massage-ui.touch button { min-height: 68px; }
#massage-ui.touch #massage-friends { left: 50%; top: auto; bottom: calc(8px + var(--safe-bottom)); transform: translateX(-50%); grid-template-columns: repeat(3, auto); column-gap: 12px; padding: 3px 10px; min-width: 0; font-size: 11px; white-space: nowrap; }
#massage-ui.touch .massage-friend { column-gap: 5px; align-content: start; }
#massage-ui.touch #massage-calm { grid-column: 1 / -1; text-align: center; font-size: 11px; }
#massage-ui.touch #massage-head { top: calc(6px + var(--safe-top)); padding: 2px 12px; font-size: 11px; }
#massage-ui.touch #massage-head b { font-size: 13px; }
#massage-ui.touch #massage-rescue { top: calc(46px + var(--safe-top)); font-size: 12px; min-width: 200px; }

#massage-board { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(520px, calc(100vw - 32px)); max-height: calc(100vh - 16px); overflow: auto; padding: 10px 16px; display: grid; gap: 6px; justify-items: center; text-align: center; }
#massage-board h2 { margin: 0; font-size: 22px; color: var(--hud); }
#massage-board table { width: 100%; border-collapse: collapse; }
#massage-board th { font-size: 11px; font-weight: 600; text-transform: uppercase; opacity: 0.75; }
#massage-board th, #massage-board td { padding: 2px 6px; text-align: right; white-space: nowrap; }
#massage-board th:first-child, #massage-board td:first-child { text-align: left; }
#massage-ui.touch #massage-board { padding: 6px 14px; gap: 3px; font-size: 12px; }
#massage-ui.touch #massage-board h2 { font-size: 17px; }

/* Indoors, lying down: no road gauges and nothing to walk with. */
body.massage-room #hud-minimap, body.massage-room #hud-goal-notch, body.massage-room #hud-vehicle, body.massage-room #hud-dashboard, body.massage-room #hud-place, body.massage-room #hud-emblem, body.massage-room #story-buttons, body.massage-room #story-needs, body.massage-room #hud-health, body.massage-room #hud-cash, body.massage-room #hud-message, body.massage-room #hud-team, body.massage-room #hud-slots, body.massage-room #touch-actions, body.massage-room #touch-slots, body.massage-room #touch-view, body.massage-room #touch-joystick { display: none !important; }
body.massage-touch #hud-clock { display: none !important; }
@media (prefers-reduced-motion: reduce) {
  #massage-lanes.shake { animation: none; }
  #massage-lanes.shake .massage-track { box-shadow: inset 0 0 0 3px var(--glass-bad); }
}
`;

export function createMassageUi(doc: Document, opts: { touch: boolean }, handlers: MassageUiHandlers): MassageUi {
  const root = doc.createElement('div');
  root.id = 'massage-ui';
  root.classList.toggle('touch', opts.touch);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: Element, id = '', className = '', text = '') => {
    const node = doc.createElement(tag);
    if (id) node.id = id;
    if (className) node.className = className;
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  };
  el('style', root).textContent = STYLE;
  const box = (id: string) => {
    const node = el('div', root, id, 'massage-box');
    node.hidden = true;
    return node;
  };
  const head = box('massage-head');
  const title = el('b', head);
  const line = el('span', head);
  const friends = box('massage-friends');
  const rescue = box('massage-rescue');
  const rescueText = el('b', rescue);
  const rescueBar = el('i', el('div', rescue, '', 'massage-bar'));
  const lanes = el('div', root, 'massage-lanes');
  lanes.hidden = true;
  const tracks = MOVES.map((move, i) => {
    const lane = el('div', lanes, '', 'massage-lane');
    lane.style.setProperty('--lane', hex(LANE_COLOURS[i]!));
    const track = el('div', lane, '', 'massage-track');
    const button = el('button', lane);
    button.type = 'button';
    button.dataset.lane = String(i);
    button.innerHTML = `<b>${move.arrow}</b>${move.name} <kbd>${move.key}</kbd>`;
    // As the finger comes down; each finger has its own event, so two at once are two presses.
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      handlers.press(i as Lane);
    });
    return track;
  });
  const board = box('massage-board');
  doc.body.append(root);

  const notes = new Map<string, HTMLElement>();
  const timers: (ReturnType<typeof setTimeout> | null)[] = [null, null, null, null];
  let shown = '';
  let shaking: ReturnType<typeof setTimeout> | null = null;
  const light = (lane: Lane, good: boolean) => {
    const track = tracks[lane]!;
    track.classList.toggle('good', good);
    track.classList.toggle('bad', !good);
    if (timers[lane]) clearTimeout(timers[lane]!);
    timers[lane] = setTimeout(() => track.classList.remove('good', 'bad'), 180);
  };

  return {
    update(model) {
      const key = JSON.stringify(model);
      if (key === shown) return;
      shown = key;
      head.hidden = !model || model.board !== null;
      friends.hidden = !model || model.board !== null;
      rescue.hidden = !model?.rescue;
      lanes.hidden = !model || model.lanes === 'hidden';
      lanes.classList.toggle('dark', model?.lanes === 'dark');
      board.hidden = !model?.board;
      if (!model) return;
      title.textContent = model.title;
      line.textContent = model.line;
      friends.replaceChildren();
      for (const friend of model.friends) {
        const row = el('div', friends, '', `massage-friend${friend.me ? ' me' : ''}${friend.out ? ' out' : ''}`);
        el('span', row, '', '', friend.name);
        el('span', row, '', '', friend.out ? 'out' : String(friend.health));
        el('i', el('div', row, '', 'massage-bar')).style.transform = `scaleX(${friend.health / 100})`;
      }
      if (model.calm) el('div', friends, 'massage-calm', '', model.calm);
      if (model.rescue) {
        rescueText.textContent = `${model.rescue.text} · ${model.rescue.left}`;
        rescueBar.style.transform = `scaleX(${model.rescue.share})`;
        rescue.classList.toggle('enough', model.rescue.enough);
      }
      if (model.board) {
        board.replaceChildren();
        el('h2', board, '', '', 'Mint tea');
        el('b', board, '', '', `Together: ${model.board.score} of the moves`);
        for (const text of model.board.titles) el('span', board, '', '', text);
        const grid = el('table', board);
        const tr = (cells: string[], tag: 'td' | 'th' = 'td') => {
          const made = el('tr', grid);
          for (const text of cells) el(tag, made, '', '', text);
        };
        tr(['', 'Longest run', 'Yells', 'Faints'], 'th');
        for (const r of model.board.rows) tr([r.name, r.longest, r.yells, r.faints]);
      }
    },
    moves(next) {
      const seen = new Set<string>();
      for (const move of next) {
        const id = `${move.beat}:${move.lane}`;
        seen.add(id);
        let note = notes.get(id);
        if (!note) notes.set(id, (note = el('i', tracks[move.lane]!, '', 'massage-note')));
        // On the line at progress 1, at the top of the track at 0.
        note.style.bottom = `calc(8px + ${((1 - move.progress) * 100).toFixed(2)}%)`;
      }
      for (const [id, note] of notes) {
        if (seen.has(id)) continue;
        note.remove();
        notes.delete(id);
      }
    },
    flash: light,
    missed: (lane) => light(lane, false),
    shake() {
      lanes.classList.remove('shake');
      void lanes.offsetWidth;
      lanes.classList.add('shake');
      // Taken off after its second: with reduced motion it is a red edge, which would otherwise stay.
      if (shaking) clearTimeout(shaking);
      shaking = setTimeout(() => lanes.classList.remove('shake'), 1000);
    },
    setVisible: (visible) => void (root.hidden = !visible),
    dispose() {
      for (const timer of [...timers, shaking]) if (timer) clearTimeout(timer);
      root.remove();
    },
  };
}
