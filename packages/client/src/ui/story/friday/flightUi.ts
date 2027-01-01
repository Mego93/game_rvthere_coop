import type { EdgeMark } from './flightAid';
import type { FlightModel } from './flightModel';

export interface FlightUi {
  update(model: FlightModel | null): void;
  // One's missing things that are out of view.
  marks(marks: EdgeMark[]): void;
  // What was just heard, in words, for a few seconds.
  caption(text: string): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

const CAPTION_MS = 2500;

// The time and what is said keep to the top; on a phone the buttons stand left of the thumbs' own, above nothing that is needed.
const STYLE = `
#flight-ui { position: fixed; inset: 0; z-index: 9; pointer-events: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 14px/1.3 var(--font-text); font-variant-numeric: tabular-nums; }
#flight-ui[hidden], #flight-ui [hidden] { display: none !important; }
#flight-ui b, #flight-ui h2 { font-family: var(--font-display); }
.flight-box { box-sizing: border-box; background: var(--glass-strong); border: solid var(--hud); border-width: 2px 0; border-radius: 8px; }
#flight-top { position: absolute; left: 50%; top: calc(80px + var(--safe-top)); transform: translateX(-50%); width: max-content; max-width: min(420px, calc(100vw - 260px)); display: grid; gap: 4px; justify-items: center; text-align: center; }
#flight-head { padding: 4px 16px; }
#flight-head b { display: block; font-size: 17px; color: var(--hud); }
#flight-head.urgent b { color: var(--glass-bad); }
#flight-note, #flight-bag, #flight-caption { padding: 2px 10px; font-size: 13px; }
#flight-buttons { position: absolute; left: 50%; bottom: calc(92px + var(--safe-bottom)); transform: translateX(-50%); display: flex; gap: 8px; width: max-content; max-width: calc(100vw - 24px); }
#flight-ui button { pointer-events: auto; touch-action: none; -webkit-tap-highlight-color: transparent; cursor: pointer; min-width: 96px; min-height: 48px; padding: 4px 12px; color: var(--on-glass); background: var(--glass-strong); border: 2px solid var(--hud); border-radius: 10px; font: 700 14px/1.2 var(--font-display); text-shadow: var(--glass-text-shadow); }
#flight-ui button:active { background: var(--glass-press); }
#flight-ui button:disabled { opacity: 0.4; }
#flight-ui kbd { display: block; font: 700 11px/1 var(--font-mono); opacity: 0.75; }
#flight-marks-left, #flight-marks-right { position: absolute; top: 38%; display: grid; gap: 4px; }
#flight-marks-left { left: calc(8px + var(--safe-left)); justify-items: start; }
#flight-marks-right { right: calc(8px + var(--safe-right)); justify-items: end; }
.flight-mark { padding: 2px 10px; font-size: 13px; }
#flight-arrows { position: absolute; right: calc(172px + var(--safe-right)); bottom: calc(12px + var(--safe-bottom)); display: grid; gap: 8px; }
#flight-arrows button { min-height: 64px !important; font-size: 18px !important; }
#flight-ui:not(.touch) #flight-arrows { right: calc(24px + var(--safe-right)); bottom: 45%; }
#flight-ui.touch kbd { display: none; }
#flight-ui.touch #flight-top { top: calc(64px + var(--safe-top)); font-size: 12px; max-width: min(330px, calc(100vw - 300px)); }
#flight-ui.touch #flight-head b { font-size: 14px; }
#flight-ui.touch #flight-buttons { left: calc(50% - 40px); bottom: calc(12px + var(--safe-bottom)); }
#flight-board { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(520px, calc(100vw - 32px)); max-height: calc(100vh - 16px); overflow: auto; padding: 8px 16px; text-align: center; }
#flight-board h2 { margin: 0 0 4px; font-size: 20px; color: var(--hud); }
#flight-board table { width: 100%; border-collapse: collapse; }
#flight-board th { font-size: 11px; font-weight: 600; text-transform: uppercase; opacity: 0.75; }
#flight-board th, #flight-board td { padding: 1px 6px; text-align: right; }
#flight-board th:first-child, #flight-board td:first-child { text-align: left; }
#flight-board p { margin: 6px 0 0; }
#flight-photo { position: absolute; inset: 0; box-sizing: border-box; border: 18px solid #f7f4ea; border-bottom-width: 56px; text-align: center; animation: flight-flash 0.6s ease-out; }
#flight-photo span { position: absolute; left: 0; right: 0; bottom: -42px; color: #2a2320; text-shadow: none; font: 700 18px/1 var(--font-display); }
@keyframes flight-flash { from { background: #fff; } to { background: transparent; } }
@media (prefers-reduced-motion: reduce) { #flight-photo { animation: none; } }

/* Nothing to shoot, buy, ring, eat or drive up here. */
body.friday-flight #hud-clock, body.friday-flight #story-needs, body.friday-flight #hud-goal, body.friday-flight #hud-goal-notch, body.friday-flight #hud-vehicle, body.friday-flight #hud-dashboard, body.friday-flight #hud-cash, body.friday-flight #hud-emblem, body.friday-flight #hud-slots, body.friday-flight #touch-slots, body.friday-flight #hud-ammo, body.friday-flight #hud-crosshair, body.friday-flight #hud-minimap, body.friday-flight #hud-place, body.friday-flight #story-phone-btn, body.friday-flight #story-goals-btn, body.friday-flight #touch-use, body.friday-flight #touch-interact { display: none !important; }
/* The photo and the board are looked at. */
body.friday-flight-still #hud-health, body.friday-flight-still #hud-team, body.friday-flight-still #touch-actions, body.friday-flight-still #touch-joystick, body.friday-flight-still #touch-view { display: none !important; }
`;

export function createFlightUi(doc: Document, opts: { touch: boolean }, press: { act(down: boolean): void; burn(way: 1 | -1): void }): FlightUi {
  const root = doc.createElement('div');
  root.id = 'flight-ui';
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
  const top = el('div', root, 'flight-top');
  const head = el('div', top, 'flight-head', 'flight-box');
  const title = el('b', head);
  const line = el('span', head);
  const note = el('div', top, 'flight-note', 'flight-box');
  const bag = el('div', top, 'flight-bag', 'flight-box');
  const caption = el('div', top, 'flight-caption', 'flight-box');
  const buttons = el('div', root, 'flight-buttons');
  const arrows = el('div', root, 'flight-arrows');
  const sides = { left: el('div', root, 'flight-marks-left'), right: el('div', root, 'flight-marks-right') };
  const board = el('div', root, 'flight-board', 'flight-box');
  const photo = el('div', root, 'flight-photo');
  el('span', photo, '', '', 'Friday, sunrise');
  const button = (parent: Element, id: string, text: string, key: string, down: () => void, up?: () => void) => {
    const node = el('button', parent, id);
    node.type = 'button';
    const label = el('span', node, '', '', text);
    el('kbd', node, '', '', key);
    node.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      // A thumb that drifts off a held button still holds it.
      node.setPointerCapture?.(event.pointerId);
      down();
    });
    if (up) for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(type, up);
    return { node, label };
  };
  const act = button(buttons, 'flight-act', '', 'F', () => press.act(true), () => press.act(false));
  const up = button(arrows, 'flight-up', '▲ Up', '↑', () => press.burn(1));
  const down = button(arrows, 'flight-down', '▼ Down', '↓', () => press.burn(-1));
  for (const node of [top, buttons, arrows, board, photo]) node.hidden = true;
  note.hidden = bag.hidden = caption.hidden = true;
  doc.body.append(root);

  let shown = '';
  let marked = '';
  let captioned: ReturnType<typeof setTimeout> | null = null;
  return {
    update(model) {
      const key = JSON.stringify(model);
      if (key === shown) return;
      shown = key;
      doc.body.classList.toggle('friday-flight', model !== null);
      doc.body.classList.toggle('friday-flight-still', model !== null && (model.photo || model.board !== null));
      top.hidden = !model || model.photo || model.board !== null;
      photo.hidden = !model?.photo;
      board.hidden = !model?.board;
      buttons.hidden = !model?.act || model.photo;
      arrows.hidden = !model?.burner;
      if (!model) return;
      title.textContent = model.head.title;
      line.textContent = model.head.line;
      head.classList.toggle('urgent', model.head.urgent);
      note.textContent = model.note;
      note.hidden = !model.note;
      bag.textContent = model.bag;
      bag.hidden = !model.bag;
      // The same button throughout, so that a finger held on it is not lost as the count runs.
      if (model.act) act.label.textContent = model.act.label;
      up.node.disabled = !model.burner?.up;
      down.node.disabled = !model.burner?.down;
      if (!model.board) return;
      board.replaceChildren();
      el('h2', board, '', '', 'The flight');
      const table = el('table', board);
      const tr = (cells: string[], tag: 'td' | 'th' = 'td') => {
        const made = el('tr', table);
        for (const text of cells) el(tag, made, '', '', text);
      };
      tr(['', 'Fetched', 'Falls', 'Still missing'], 'th');
      for (const r of model.board.rows) tr([r.name, r.fetched, r.falls, r.missing]);
      for (const text of model.board.titles) el('p', board, '', '', text);
    },
    marks(list) {
      const key = JSON.stringify(list);
      if (key === marked) return;
      marked = key;
      for (const [side, box] of Object.entries(sides)) {
        box.replaceChildren();
        for (const mark of list.filter((entry) => entry.side === side)) el('div', box, '', 'flight-box flight-mark', side === 'left' ? `◀ ${mark.label}` : `${mark.label} ▶`);
      }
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
    dispose() {
      if (captioned) clearTimeout(captioned);
      doc.body.classList.remove('friday-flight', 'friday-flight-still');
      root.remove();
    },
  };
}
