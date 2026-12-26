import type { FridayAction, FridayModel } from './fridayModel';

export interface FridayUi {
  update(model: FridayModel | null): void;
  // What was just heard, in words, for a few seconds.
  caption(text: string): void;
  setVisible(visible: boolean): void;
  // Whether the drop button was tapped since the last call.
  takeDrop(): boolean;
  dispose(): void;
}

const CAPTION_MS = 2500;

// The head and the lines under it keep to the top, the buttons to the bottom, and the middle is left to the room. The right 160 px under the eye belong to the phone's buttons.
const STYLE = `
#friday-ui { position: fixed; inset: 0; z-index: 9; pointer-events: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 14px/1.3 var(--font-text); font-variant-numeric: tabular-nums; }
#friday-ui[hidden], #friday-ui [hidden] { display: none !important; }
#friday-ui b, #friday-ui h2 { font-family: var(--font-display); }
.friday-box { box-sizing: border-box; background: var(--glass-strong); border: solid var(--hud); border-width: 2px 0; border-radius: 8px; }
#friday-top { position: absolute; left: 50%; top: calc(80px + var(--safe-top)); transform: translateX(-50%); width: max-content; max-width: min(420px, calc(100vw - 260px)); display: grid; gap: 4px; justify-items: center; text-align: center; }
#friday-head { padding: 4px 16px; }
#friday-head b { display: block; font-size: 17px; color: var(--hud); }
#friday-head.urgent b { color: var(--glass-bad); }
#friday-note, #friday-caption { padding: 2px 10px; font-size: 13px; }
#friday-note.crash { border-color: var(--glass-bad); color: var(--glass-bad); font-family: var(--font-mono); }
#friday-buttons { position: absolute; left: 50%; bottom: calc(12px + var(--safe-bottom)); transform: translateX(-50%); display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; width: max-content; max-width: calc(100vw - 24px); }
#friday-ui button { pointer-events: auto; touch-action: none; -webkit-tap-highlight-color: transparent; cursor: pointer; min-width: 96px; min-height: 56px; padding: 4px 12px; color: var(--on-glass); background: var(--glass-strong); border: 2px solid var(--hud); border-radius: 10px; font: 700 14px/1.2 var(--font-display); text-shadow: var(--glass-text-shadow); }
#friday-ui button:active, #friday-ui button.mine { background: var(--glass-press); }
#friday-ui button.lit { background: var(--hud); color: var(--hud-ink); text-shadow: none; }
#friday-ui kbd { display: block; font: 700 11px/1 var(--font-mono); opacity: 0.75; }
#friday-ui #friday-drop { position: absolute; right: calc(172px + var(--safe-right)); bottom: calc(12px + var(--safe-bottom)); min-width: 96px; min-height: 76px; font-size: 18px; }
/* At the bottom, so that the title on the screen behind stays in sight. */
#friday-board { position: absolute; left: 50%; bottom: calc(12px + var(--safe-bottom)); transform: translateX(-50%); width: min(560px, calc(100vw - 32px)); max-height: calc(100vh - 16px); overflow: auto; padding: 8px 16px; text-align: center; }
#friday-board h2 { margin: 0 0 4px; font-size: 20px; color: var(--hud); }
#friday-board table { width: 100%; border-collapse: collapse; }
#friday-board th { font-size: 11px; font-weight: 600; text-transform: uppercase; opacity: 0.75; }
#friday-board th, #friday-board td { padding: 1px 6px; text-align: right; white-space: nowrap; }
#friday-board th:first-child, #friday-board td:first-child { text-align: left; }
#friday-ui.touch kbd { display: none; }
/* The eye stands right of the middle at the top. */
#friday-ui.touch:not(.day):not(.demo) #friday-top { max-width: calc(100vw - 420px); }
#friday-ui.touch #friday-head b { font-size: 14px; }
#friday-ui.touch #friday-top { font-size: 12px; }
#friday-ui.day #friday-top { top: calc(62px + var(--safe-top)); }
#friday-ui.day.touch #friday-top { top: calc(142px + var(--safe-top)); }
#friday-ui.day #friday-head b { font-size: 14px; }
#friday-ui.day #friday-head { font-size: 12px; }

/* The morning has its own time, and there is nothing to buy, ring or eat. */
body.friday-morning #hud-clock, body.friday-morning #story-buttons, body.friday-morning #story-needs, body.friday-morning #hud-goal, body.friday-morning #hud-vehicle, body.friday-morning #hud-dashboard, body.friday-morning #hud-cash, body.friday-morning #hud-emblem, body.friday-morning #hud-team .centre > *, body.friday-morning #hud-slots, body.friday-morning #touch-slots, body.friday-morning #hud-ammo, body.friday-morning #hud-crosshair { display: none !important; }
/* The ride is watched, not played. */
body.friday-ride #hud-minimap, body.friday-ride #hud-place, body.friday-ride #hud-health, body.friday-ride #touch-actions, body.friday-ride #touch-view, body.friday-ride #touch-joystick { display: none !important; }
/* Sat on the sofa: nothing to walk with and nowhere to go. */
/* On a phone the show's card keeps to one line at the very top, clear of the screen on the wall. */
body.friday-demo #hud.touch #hud-team { display: none !important; }
#friday-ui.demo.touch #friday-top { top: calc(2px + var(--safe-top)); gap: 2px; }
#friday-ui.demo.touch #friday-head { display: flex; gap: 8px; align-items: baseline; padding: 1px 10px; white-space: nowrap; }
#friday-ui.demo.touch #friday-head b { display: inline; font-size: 12px; }
#friday-ui.demo.touch #friday-note, #friday-ui.demo.touch #friday-caption { font-size: 11px; padding: 0 8px; }
body.friday-demo #hud-clock, body.friday-demo #hud-minimap, body.friday-demo #hud-goal, body.friday-demo #hud-goal-notch, body.friday-demo #hud-vehicle, body.friday-demo #hud-dashboard, body.friday-demo #hud-place, body.friday-demo #hud-emblem, body.friday-demo #story-buttons, body.friday-demo #story-needs, body.friday-demo #hud-health, body.friday-demo #hud-cash, body.friday-demo #hud-slots, body.friday-demo #hud-ammo, body.friday-demo #hud-crosshair, body.friday-demo #touch-actions, body.friday-demo #touch-slots, body.friday-demo #touch-view, body.friday-demo #touch-joystick { display: none !important; }
`;

export function createFridayUi(doc: Document, opts: { touch: boolean }, press: (action: FridayAction) => void): FridayUi {
  const root = doc.createElement('div');
  root.id = 'friday-ui';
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
  const top = el('div', root, 'friday-top');
  const head = el('div', top, 'friday-head', 'friday-box');
  const title = el('b', head);
  const line = el('span', head);
  const note = el('div', top, 'friday-note', 'friday-box');
  const caption = el('div', top, 'friday-caption', 'friday-box');
  const buttons = el('div', root, 'friday-buttons');
  const board = el('div', root, 'friday-board', 'friday-box');
  let dropped = false;
  // As the finger comes down, so that the time to an excuse is the finger's and not the click's.
  const tap = (node: HTMLElement, handler: () => void) =>
    node.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      handler();
    });
  const drop = el('button', root, 'friday-drop', '', 'Drop');
  drop.type = 'button';
  tap(drop, () => (dropped = true));
  for (const node of [top, buttons, board, drop]) node.hidden = true;
  note.hidden = caption.hidden = true;
  doc.body.append(root);

  let shown = '';
  let shownButtons = '';
  let captioned: ReturnType<typeof setTimeout> | null = null;
  const classes = (part: FridayModel['part'] | null) => {
    doc.body.classList.toggle('friday-morning', part === 'dress' || part === 'search' || part === 'ride');
    doc.body.classList.toggle('friday-ride', part === 'ride');
    doc.body.classList.toggle('friday-demo', part === 'demo');
    root.classList.toggle('day', part === 'day');
    root.classList.toggle('demo', part === 'demo');
  };
  const fill = (model: FridayModel) => {
    const made: { id: string; text: string; key: string; on: string; action: FridayAction }[] = [];
    model.excuses?.forEach((e, i) => made.push({ id: `friday-excuse-${e.choice}`, text: e.text, key: String(i + 1), on: e.lit ? 'lit' : '', action: { type: 'excuse', choice: e.choice } }));
    model.votes?.forEach((v, i) => made.push({ id: `friday-vote-${v.id}`, text: v.name, key: String(i + 1), on: v.mine ? 'mine' : '', action: { type: 'demoVote', for: v.id } }));
    if (model.noises) made.push({ id: 'friday-clap', text: '👏 Clap', key: 'J', on: '', action: { type: 'clap' } }, { id: 'friday-boo', text: '👎 Boo', key: 'K', on: '', action: { type: 'boo' } });
    // Rebuilt only when they change, so a finger on one is not lost with each count.
    const key = JSON.stringify(made);
    if (key === shownButtons) return;
    shownButtons = key;
    buttons.replaceChildren();
    for (const spec of made) {
      const button = el('button', buttons, spec.id, spec.on, spec.text);
      button.type = 'button';
      el('kbd', button, '', '', spec.key);
      tap(button, () => press(spec.action));
    }
  };

  return {
    update(model) {
      const key = JSON.stringify(model);
      if (key === shown) return;
      shown = key;
      classes(model?.part ?? null);
      top.hidden = !model;
      buttons.hidden = !model;
      board.hidden = !model?.board;
      head.hidden = !model || model.board !== null;
      drop.hidden = !(opts.touch && model?.drop);
      note.hidden = !model?.note;
      if (!model) return;
      title.textContent = model.head.title;
      line.textContent = model.head.line;
      line.hidden = model.head.line === '';
      head.classList.toggle('urgent', model.head.urgent);
      note.textContent = model.note;
      note.classList.toggle('crash', model.note?.startsWith('ERROR') === true);
      fill(model);
      if (!model.board) return;
      board.replaceChildren();
      el('h2', board, '', '', model.board.winner);
      const table = el('table', board);
      const tr = (cells: string[], tag: 'td' | 'th' = 'td') => {
        const made = el('tr', table);
        for (const text of cells) el(tag, made, '', '', text);
      };
      tr(['', 'Game', 'Score', '👏', '👎', 'Votes'], 'th');
      for (const r of model.board.rows) tr([r.name, r.game, r.score, r.claps, r.boos, r.votes]);
    },
    caption(text) {
      caption.textContent = text;
      caption.hidden = false;
      if (captioned) clearTimeout(captioned);
      captioned = setTimeout(() => (caption.hidden = true), CAPTION_MS);
    },
    setVisible(visible) {
      root.hidden = !visible;
    },
    takeDrop() {
      const taken = dropped;
      dropped = false;
      return taken;
    },
    dispose() {
      if (captioned) clearTimeout(captioned);
      classes(null);
      root.remove();
    },
  };
}
