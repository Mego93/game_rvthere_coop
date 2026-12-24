import { BET_MIN, BET_STEP, CHARACTER_NAMES, FINALE_LEVEL_MAX, FINALE_RUN, type Bet, type CasinoView, type CharacterId, type DinnerView, type TipGesture } from '@lodgy/shared';
import { casinoBoard, cellKey, CLOTH_CELLS, betName, money, stepAmount, type ClothSpot } from './casinoModel';
import { dinnerBoard, type DinnerModel } from './dinnerModel';
import { NIGHT_STYLE } from './nightStyle';

export interface Seated {
  id: CharacterId;
  colour: string;
}

export interface TableView {
  casino: CasinoView;
  me: CharacterId;
  friends: readonly Seated[];
  // Chips, and his cash and bank.
  chips: number;
  own: number;
  left: number;
  note: { text: string; bad: boolean } | null;
}

export interface NightUiHandlers {
  answer(accept: boolean): void;
  gesture(choice: TipGesture): void;
  cell(cell: ClothSpot, amount: number): void;
  // The amount changed with a bet on the cloth.
  amount(amount: number): void;
  clear(): void;
  ready(): void;
  show(open: boolean): void;
}

export interface NightUi {
  dinner(model: DinnerModel | null, view: DinnerView | null, extra: { line: string | null; complaint: string | null; inviteOf: number }): void;
  result(result: { text: string; good: boolean } | null): void;
  flash(): void;
  // The betting cloth, open or as its button.
  table(view: TableView | null, open: boolean): void;
  spin(view: { casino: CasinoView; friends: readonly Seated[]; left: number; line: { text: string; good: boolean } | null; drawn: { number: number; colour: string } | null } | null): void;
  casinoBoard(casino: CasinoView | null): void;
  hint(text: string | null): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

export const GESTURES: readonly { choice: TipGesture; name: string; short: string; icon: string }[] = [
  { choice: 'menu', name: 'Hide behind the menu', short: 'Menu', icon: '<path d="M7 3h18v22H7z"/><path d="M11 9h10M11 14h10M11 19h6" stroke-width="2"/>' },
  { choice: 'phone', name: 'Answer the phone', short: 'Phone', icon: '<path d="M6 6c0-2 3-4 4-3l3 6-3 2c1 3 4 6 7 7l2-3 6 3c1 1-1 4-3 4C13 23 6 15 6 6z"/>' },
  { choice: 'ceiling', name: 'Study the ceiling', short: 'Ceiling', icon: '<path d="M3 5h26" stroke-width="2"/><path d="M16 24V11M11 16l5-6 5 6" stroke-width="2"/><circle cx="7" cy="21" r="3"/><circle cx="25" cy="21" r="3"/>' },
];
const HAND = '<path d="M4 34c6-1 10-5 16-7 5-2 10-2 15-1l13-6c4-2 8 3 3 6l-16 10c-5 3-11 3-17 2l-8 3z"/><circle cx="30" cy="13" r="7" fill="none" stroke-width="3"/><path d="M30 10v6" stroke-width="2"/>';
const svg = (box: string, body: string, className: string) => `<svg class="${className}" viewBox="${box}" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round" stroke-linecap="round" fill-opacity="0.35" aria-hidden="true">${body}</svg>`;

export function createNightUi(doc: Document, opts: { touch: boolean }, handlers: NightUiHandlers): NightUi {
  const root = doc.createElement('div');
  root.id = 'night-ui';
  root.classList.toggle('touch', opts.touch);
  const style = doc.createElement('style');
  style.textContent = NIGHT_STYLE;
  root.append(style);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, id = '', className = '', text = '') => {
    const node = doc.createElement(tag);
    if (id) node.id = id;
    if (className) node.className = className;
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  };
  const button = (parent: HTMLElement, id: string, className: string, html: string, press: () => void) => {
    const node = el('button', parent, id, className);
    node.type = 'button';
    node.innerHTML = html;
    // Pressed as it is touched; a focused button would also take the Space that jumps.
    node.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!node.disabled) press();
    });
    return node;
  };
  const key = (name: string) => ` <kbd>${name}</kbd>`;
  const bar = (parent: HTMLElement) => el('i', el('div', parent, '', 'night-bar'));
  // Draws again only when what it shows has changed.
  const keys = new Map<HTMLElement, string>();
  const changed = (node: HTMLElement, value: unknown) => {
    const next = JSON.stringify(value);
    if (keys.get(node) === next) return false;
    keys.set(node, next);
    return true;
  };
  const box = (id: string) => {
    const node = el('div', root, id, 'night-box');
    node.hidden = true;
    return node;
  };

  const head = box('night-head');
  const headTitle = el('b', head);
  const headLine = el('span', head);

  const ask = box('night-ask');
  let askBar: HTMLElement | null = null;
  let askFull = 1;

  const result = box('night-result');
  result.setAttribute('role', 'status');
  const luiz = box('night-luiz');
  el('b', luiz, '', '', `${FINALE_RUN} good beats in a row fire up Luiz`);
  const meter = el('div', luiz, '', 'night-level');
  const pips = Array.from({ length: FINALE_LEVEL_MAX }, () => el('i', meter));
  const complaint = el('span', luiz);

  const flash = el('div', root, 'night-flash');

  const board = box('night-board');

  const table = box('night-table');
  const top = el('div', table, '', 'night-row');
  const spinTitle = el('b', top, '', 'night-title');
  const funds = el('span', top, '', 'night-money grow');
  button(top, 'night-hide', 'night-small', 'Hide', () => handlers.show(false));
  const cloth = el('div', table, 'night-cloth');
  let amount = BET_MIN;
  const cells = new Map<string, { node: HTMLButtonElement; chips: HTMLElement }>();
  // Three rows of twelve, the zero before them, the dozens and the even chances under them.
  const place = (cell: ClothSpot): [string, string] => {
    if (cell.kind === 'number') return cell.number === 0 ? ['1', '1 / span 3'] : [String(Math.ceil(cell.number! / 3) + 1), String(3 - ((cell.number! - 1) % 3))];
    if (cell.kind.startsWith('dozen')) return [`${(Number(cell.kind.slice(-1)) - 1) * 4 + 2} / span 4`, '4'];
    return [`${['even', 'red', 'black', 'odd'].indexOf(cell.kind) * 3 + 2} / span 3`, '5'];
  };
  for (const cell of CLOTH_CELLS) {
    const node = button(cloth, '', cell.colour, '', () => handlers.cell(cell, amount));
    [node.style.gridColumn, node.style.gridRow] = place(cell);
    el('span', node, '', '', cell.label);
    node.dataset.cell = cellKey(cell);
    cells.set(cellKey(cell), { node, chips: el('span', node, '', 'night-chips') });
  }
  const row = el('div', table, '', 'night-row');
  const amounts = el('div', row, '', 'night-amount grow');
  const setAmount = (next: number) => {
    if (next === amount) return;
    amount = next;
    handlers.amount(amount);
  };
  button(amounts, 'night-less', '', '−', () => setAmount(stepAmount(amount, -BET_STEP)));
  const amountText = el('b', amounts);
  button(amounts, 'night-more', '', '+', () => setAmount(stepAmount(amount, BET_STEP)));
  const quick = [10, 20, 50, 100].map((value) => ({ value, node: button(amounts, '', '', String(value), () => setAmount(value)) }));
  const clear = button(row, 'night-clear', '', 'Clear', () => handlers.clear());
  const ready = button(row, 'night-ready', '', 'Ready', () => handlers.ready());
  const noteLine = el('div', table, '', 'night-note-line');
  const bets = el('div', table, '', 'night-bets');

  const opener = button(root, 'night-open', '', 'Place a bet', () => handlers.show(true));
  opener.hidden = true;

  const spin = box('night-spin');
  const hint = box('night-hint');

  const dot = (parent: HTMLElement, colour: string) => {
    el('i', parent, '', 'night-dot').style.background = colour;
  };
  const betList = (parent: HTMLElement, casino: CasinoView, friends: readonly Seated[], drawn: boolean) => {
    parent.replaceChildren();
    for (const friend of friends) {
      const bet: Bet | undefined = casino.bets[friend.id];
      const ready = casino.ready.includes(friend.id);
      const line = el('span', parent, '', ready && !drawn ? 'ready' : '');
      dot(line, friend.colour);
      line.append(`${CHARACTER_NAMES[friend.id]} ${bet ? `${betName(bet)} ${bet.amount}` : '—'}${ready && !drawn ? ' ✓' : ''}`);
    }
  };

  doc.body.append(root);
  let resultTimer: ReturnType<typeof setTimeout> | null = null;

  return {
    dinner(model, view, extra) {
      const scored = view?.part === 'board' ? dinnerBoard(view) : null;
      head.hidden = !model || scored !== null || model.tip !== null;
      if (model && !head.hidden && changed(head, [model.title, model.left, extra.line])) {
        headTitle.textContent = model.title;
        headLine.textContent = extra.line ?? `${model.left} s`;
      }

      const invite = model?.invite ?? null;
      const tip = model?.tip ?? null;
      ask.hidden = !invite && !tip;
      if (invite && changed(ask, ['invite', invite.partner])) {
        ask.replaceChildren();
        el('b', ask, '', '', 'A dancer in gold holds out her hand');
        el('span', ask, '', '', invite.partner ? `${CHARACTER_NAMES[invite.partner]} is invited too` : 'Just you this time');
        askBar = bar(ask);
        askFull = extra.inviteOf;
        const answers = el('div', ask, '', 'night-answers');
        button(answers, 'night-yes', 'yes', `Dance!${key('1')}`, () => handlers.answer(true));
        button(answers, 'night-no', '', `No, thank you${key('2')}`, () => handlers.answer(false));
      }
      if (tip && changed(ask, ['tip', tip.from, tip.gesture])) {
        ask.replaceChildren();
        const wanted = GESTURES.find((entry) => entry.choice === tip.gesture)!;
        const shown = el('div', ask, '', 'night-tip-top');
        shown.innerHTML = svg('0 0 56 44', HAND, 'night-hand') + svg('0 0 32 28', wanted.icon, 'night-copy');
        el('b', ask, '', '', `${tip.from} wants a tip: ${wanted.name.toLowerCase()}!`).dataset.gesture = tip.gesture;
        askBar = bar(ask);
        askFull = tip.left;
        const answers = el('div', ask, '', 'night-answers gestures');
        GESTURES.forEach((entry, i) => button(answers, `night-gesture-${entry.choice}`, '', `${svg('0 0 32 28', entry.icon, '')}<span>${entry.short}${key(String(i + 1))}</span>`, () => handlers.gesture(entry.choice)));
      }
      const left = invite?.left ?? tip?.left;
      if (left !== undefined && askBar) askBar.style.transform = `scaleX(${Math.min(1, left / askFull).toFixed(3)})`;

      // The level card stands where the invite and the tip would.
      luiz.hidden = !model || model.level === null || scored !== null;
      if (model && !luiz.hidden && changed(luiz, [model.level, extra.complaint])) {
        pips.forEach((pip, i) => pip.classList.toggle('on', i < model.level!));
        complaint.textContent = extra.complaint ? `“${extra.complaint}”` : '';
      }

      board.classList.toggle('dinner', scored !== null);
      if (scored) {
        board.hidden = false;
        if (changed(board, scored)) {
          board.replaceChildren();
          el('h2', board, '', '', 'Happy birthday, Luiz!');
          el('b', board, '', '', scored.bonus);
          el('span', board, '', '', `Party ${scored.party} · Purse ${scored.purse}`);
          const grid = el('table', board);
          const line = (cellsOf: string[], tag: 'td' | 'th' = 'td') => {
            const tr = el('tr', grid);
            for (const text of cellsOf) el(tag, tr, '', '', text);
          };
          line(['', 'Dances', 'Good beats', 'Tips paid', 'Dodged'], 'th');
          for (const r of scored.rows) line([r.name, String(r.dances), r.good, r.paid, String(r.dodged)]);
        }
      }
    },
    result(next) {
      if (resultTimer !== null) clearTimeout(resultTimer);
      result.hidden = next === null;
      if (!next) return;
      result.textContent = next.text;
      result.classList.toggle('bad', !next.good);
      resultTimer = setTimeout(() => (result.hidden = true), 1800);
    },
    flash() {
      flash.classList.remove('on');
      void flash.offsetWidth;
      flash.classList.add('on');
    },
    table(view, open) {
      table.hidden = !view || !open;
      opener.hidden = !view || open;
      if (!view || !open) return;
      const { casino, me, friends, chips, own, left, note } = view;
      const mine = casino.bets[me];
      const confirmed = casino.ready.includes(me);
      if (!changed(table, [casino.spin, casino.bets, casino.ready, chips, own, left, note, amount, friends])) return;
      spinTitle.textContent = `Spin ${casino.spin} of 8 · ${left} s`;
      funds.textContent = `Chips ${money(chips)} dh · Your money ${money(own)} dh`;
      for (const [id, { node, chips: stack }] of cells) {
        node.classList.toggle('mine', mine !== undefined && cellKey(mine) === id);
        stack.replaceChildren();
        for (const friend of friends) {
          const bet = casino.bets[friend.id];
          if (bet && cellKey(bet) === id) el('i', stack).style.background = friend.colour;
        }
      }
      amountText.textContent = `${amount} dh`;
      for (const entry of quick) entry.node.classList.toggle('on', entry.value === amount);
      clear.disabled = !mine;
      ready.textContent = confirmed ? 'Ready ✓' : 'Ready';
      ready.classList.toggle('on', confirmed);
      const capped = casino.results[me]?.capped;
      noteLine.textContent = note?.text ?? (capped ? 'The house keeps the rest: 1,000 dh is the most you can win.' : mine ? (mine.kind === 'number' && amount > mine.amount ? `A number takes ${mine.amount} dh at most.` : 'Tap your bet again to take it back.') : 'Tap the cloth to bet. A number takes 20 dh at most.');
      noteLine.classList.toggle('bad', note?.bad === true);
      betList(bets, casino, friends, false);
    },
    spin(view) {
      spin.hidden = !view;
      if (!view) return;
      const { casino, friends, line, drawn, left } = view;
      if (!changed(spin, [casino.spin, casino.phase, casino.bets, line, drawn, left, friends])) return;
      spin.replaceChildren();
      el('b', spin, '', 'night-title', drawn ? `Spin ${casino.spin} of 8` : `No more bets · spin ${casino.spin} of 8`);
      if (drawn) el('span', spin, '', `night-drawn ${drawn.colour}`, String(drawn.number));
      if (line) el('span', spin, '', `night-line${line.good ? '' : ' bad'}`, line.text);
      if (casino.results && Object.values(casino.results).some((entry) => entry?.capped) && drawn) el('span', spin, '', 'night-note-line', 'The house keeps the rest above +1,000 dh.');
      betList(el('div', spin, '', 'night-bets'), casino, friends.filter((friend) => casino.bets[friend.id]), true);
    },
    casinoBoard(casino) {
      if (!casino) {
        if (!board.classList.contains('dinner')) board.hidden = true;
        return;
      }
      board.classList.remove('dinner');
      board.hidden = false;
      const view = casinoBoard(casino);
      if (!changed(board, view)) return;
      board.replaceChildren();
      el('h2', board, '', '', 'The night’s takings');
      const grid = el('table', board);
      for (const r of view.rows) {
        const tr = el('tr', grid);
        const name = el('td', tr, '', '', r.name);
        if (r.note) el('span', name, '', 'night-note', r.note);
        el('td', tr, '', r.good ? 'good' : r.bad ? 'bad' : '', r.net);
      }
      el('b', board, '', '', view.table);
      el('span', board, '', '', view.bonus);
      el('span', board, '', '', 'Unused chips are worth nothing.');
    },
    hint(text) {
      hint.hidden = text === null;
      if (text !== null && changed(hint, text)) hint.textContent = text;
    },
    setVisible: (visible) => void (root.hidden = !visible),
    dispose() {
      if (resultTimer !== null) clearTimeout(resultTimer);
      root.remove();
    },
  };
}
