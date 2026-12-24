import { OUTFIT_BUYERS, type Appearance, type ClientMessage, type HaggleResultMessage, type OfferMessage, type Vec3 } from '@lodgy/shared';
import type { SoundName } from '../../audio/soundMap';
import { cashText } from '../story/needsView';
import { checklist, createAreaEntries } from './areas';
import { itemPicture } from './itemPictures';
import { createOfferBook, priceLines, type OfferNews } from './offerBook';
import { OUTFIT_ROWS, createOutfitChoice } from './outfitChoice';
import { createOutfitPreview, type OutfitPreview } from './outfitPreview';
import { SOUK_STYLE } from './soukStyle';

const STEPS = [-50, -10, 10, 50] as const;
const BANNER_MS = 3000;
const NOTE_MS = 4000;

export interface SoukUiDeps {
  touch: boolean;
  send(message: ClientMessage): void;
  // The outfit picker opened or closed: the game stands still while it is open.
  onOpenChange(): void;
  // An offer appeared: the mouse is given back so that the card can be clicked.
  onCard(): void;
  toast(text: string): void;
  play(sound: SoundName): void;
  friend(): { cash: number; bank: number } | null;
  appearance(): Appearance | null;
}

export interface SoukFrame {
  feet: Vec3 | null;
  people: readonly { id: string; x: number; z: number }[];
  // False under a menu, outside a run, and away from the souk.
  visible: boolean;
  // Areas the group has stood in; undefined away from the souk.
  areas: readonly string[] | undefined;
}

export interface SoukUi {
  onOffer(message: OfferMessage): void;
  onResult(message: HaggleResultMessage): void;
  onSellerGone(sellerId: string): void;
  onSpot(kind: string): void;
  // A refused action; false when nothing of the souk's is open to say it on.
  showError(): boolean;
  update(frame: SoukFrame): void;
  isOpen(): boolean;
  // Paused: the card stays in view with nothing to press, and the tailor is left.
  setPaused(paused: boolean): void;
  reset(): void;
}

export function createSoukUi(doc: Document, deps: SoukUiDeps): SoukUi {
  const win = doc.defaultView!;
  const style = doc.createElement('style');
  style.textContent = SOUK_STYLE;
  doc.head.append(style);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement | null, className = '', text = '') => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    parent?.append(node);
    return node;
  };
  // Keys shown on a button mean nothing on a touch screen.
  const key = (name: string) => (deps.touch ? '' : `<kbd>${name}</kbd>`);
  const button = (parent: HTMLElement, className: string, html: string, onClick: () => void) => {
    const node = el('button', parent, className);
    node.type = 'button';
    node.innerHTML = html;
    // A focused button would take the Space that jumps.
    node.addEventListener('pointerdown', (event) => event.preventDefault());
    node.addEventListener('click', onClick);
    return node;
  };

  const root = el('div', null, deps.touch ? 'touch' : '');
  root.id = 'souk-ui';
  const send = (message: ClientMessage | null) => {
    if (!message) return;
    deps.send(message);
    render();
  };
  const now = () => performance.now() / 1000;
  const book = createOfferBook();
  const entries = createAreaEntries();
  let people: SoukFrame['people'] = [];
  let feet: Vec3 | null = null;
  let visible = false;
  const distanceTo = (sellerId: string) => {
    const seller = people.find((entry) => entry.id === sellerId);
    return seller && feet ? Math.hypot(seller.x - feet.x, seller.z - feet.z) : Infinity;
  };

  // The offer card.
  const card = el('div', root, 'souk-card');
  card.id = 'souk-offer';
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', 'Offer');
  const head = el('div', card, 'souk-head');
  const art = el('span', head, 'souk-art');
  const title = el('div', head, 'souk-title');
  const nameLine = el('b', title);
  const priceLine = el('span', title, 'souk-price');
  const cashLine = el('span', title, 'souk-cash');
  const close = button(head, 'souk-close', '×', () => refuse());
  close.title = 'No thanks';
  const noteLine = el('p', card, 'souk-note');
  noteLine.setAttribute('role', 'status');
  const amountRow = el('div', card, 'souk-amount');
  const amountLine = el('b', amountRow);
  const slider = el('input', amountRow);
  slider.type = 'range';
  slider.step = '5';
  slider.min = '5';
  slider.setAttribute('aria-label', 'Your counter-offer');
  slider.addEventListener('input', () => change(() => book.setAmount(Number(slider.value))));
  // Arrows on a focused slider are the card's own.
  slider.addEventListener('change', () => slider.blur());
  const steps = el('div', card, 'souk-steps');
  for (const by of STEPS) button(steps, 'souk-step', `${by > 0 ? '+' : '−'}${Math.abs(by)}`, () => change(() => book.step(by)));
  const actions = el('div', card, 'souk-actions');
  const noButton = button(actions, 'souk-no', `${key('N')}No`, () => refuse());
  const counterButton = button(actions, 'souk-counter', `${key('O')}Offer`, () => send(book.counter()));
  const acceptButton = button(actions, 'souk-yes', `${key('Y')}Buy`, () => send(book.accept()));

  const chip = button(root, 'souk-chip', `${key('N')}Refuse him again, rudely`, () => send(book.refuseAgain(now(), distanceTo)));

  const banner = el('div', root, 'souk-banner');
  const list = el('div', root, 'souk-list');
  const count = el('b', list);
  const boxes = el('ul', list);

  // The outfit picker.
  const picker = el('div', root, 'souk-picker ui-panel');
  picker.id = 'souk-tailor';
  picker.setAttribute('role', 'dialog');
  picker.setAttribute('aria-label', 'The tailor');
  picker.hidden = true;
  const choice = createOutfitChoice();
  let preview: OutfitPreview | null = null;
  let pickerError = '';
  let buying = false;
  let paused = false;

  for (const node of [card, chip, banner, list]) node.hidden = true;
  doc.body.append(root);

  let drawn = '';
  const render = () => {
    const offer = book.card();
    card.hidden = !visible || !offer;
    chip.hidden = !visible || book.chip(now(), distanceTo) === null;
    doc.body.classList.toggle('souk-offer', !card.hidden);
    if (!offer) return;
    const cash = deps.friend()?.cash ?? 0;
    const signature = JSON.stringify([offer, cash]);
    if (signature === drawn) return;
    drawn = signature;
    art.innerHTML = itemPicture(offer.kind);
    nameLine.textContent = offer.name;
    [priceLine.textContent, cashLine.textContent] = priceLines(offer.price, cash);
    noteLine.textContent = offer.note || (offer.rounds > 0 ? `${offer.rounds} ${offer.rounds === 1 ? 'counter-offer' : 'counter-offers'} left` : 'His last word');
    amountLine.textContent = cashText(offer.amount);
    slider.max = String(offer.price);
    slider.value = String(offer.amount);
    close.disabled = noButton.disabled = paused || offer.waiting;
    counterButton.disabled = paused || offer.waiting || offer.rounds <= 0;
    acceptButton.disabled = paused || offer.waiting || cash < offer.price;
  };
  const change = (act: () => void) => {
    act();
    render();
  };
  // Closing the card is a polite refusal.
  const refuse = () => send(book.refuse());

  const tell = (news: OfferNews) => {
    if (news.toast) deps.toast(news.toast);
    if (news.sound) deps.play(news.sound);
  };

  const closePicker = () => {
    if (picker.hidden) return;
    picker.hidden = true;
    doc.body.classList.remove('souk-picking');
    preview?.dispose();
    preview = null;
    buying = false;
    deps.onOpenChange();
  };

  const dress = () => {
    const appearance = deps.appearance();
    if (appearance) preview?.show({ ...appearance, outfit: choice.outfit() });
  };

  const renderPicker = () => {
    const bank = deps.friend()?.bank ?? 0;
    const view = choice.view(bank);
    const body = picker.querySelector('.souk-choices')!;
    body.replaceChildren();
    for (const row of OUTFIT_ROWS) {
      el('h3', body as HTMLElement, '', row.label);
      const line = el('div', body as HTMLElement, `souk-row ${row.key}`);
      for (const entry of row.choices) {
        const hex = (entry as { hex?: string }).hex;
        const extra = entry.extra > 0 ? `<small>+${entry.extra}</small>` : '';
        const node = button(line, 'ui-btn', hex ? `<i style="background:${hex}"></i>${extra}` : `${entry.label}${extra}`, () => {
          choice.pick(row.key, entry.id);
          pickerError = '';
          renderPicker();
          dress();
        });
        node.title = entry.label;
        node.setAttribute('aria-label', entry.label);
        node.setAttribute('aria-pressed', String(view.outfit[row.key] === entry.id));
      }
    }
    picker.querySelector('.souk-money')!.textContent = `${cashText(view.price)} from your bank of ${cashText(bank)}`;
    picker.querySelector('.souk-error')!.textContent = pickerError || (view.affordable ? '' : 'Your bank does not stretch to this.');
    picker.querySelector<HTMLButtonElement>('.souk-buy')!.disabled = !view.affordable || buying;
  };

  const openPicker = () => {
    picker.replaceChildren();
    el('h2', picker, '', 'The tailor');
    const columns = el('div', picker, 'souk-columns');
    const canvas = el('canvas', columns);
    el('div', columns, 'souk-choices');
    el('p', picker, 'souk-money');
    el('p', picker, 'souk-error').setAttribute('role', 'alert');
    const foot = el('div', picker, 'souk-foot');
    button(foot, 'ui-btn', 'Not today', () => {
      send({ type: 'outfit', decline: true });
      closePicker();
    });
    button(foot, 'ui-btn', 'Close', closePicker);
    button(foot, 'ui-btn ui-btn-primary souk-buy', 'Have it made', () => {
      buying = true;
      pickerError = '';
      send({ type: 'outfit', pick: choice.outfit() });
      renderPicker();
    });
    pickerError = '';
    picker.hidden = false;
    doc.body.classList.add('souk-picking');
    preview = createOutfitPreview(canvas);
    renderPicker();
    dress();
    deps.onOpenChange();
  };

  win.addEventListener(
    'keydown',
    (event) => {
      const target = event.target instanceof Element ? event.target.tagName : '';
      if (event.ctrlKey || event.metaKey || event.altKey || target === 'TEXTAREA' || (target === 'INPUT' && (event.target as HTMLInputElement).type !== 'range')) return;
      if (!picker.hidden) {
        if (event.code !== 'Escape') return;
        event.stopImmediatePropagation();
        closePicker();
        return;
      }
      if (paused) return;
      if (!card.hidden) {
        const act = event.code === 'KeyY' ? () => send(book.accept())
          : event.code === 'KeyN' || event.code === 'Escape' ? refuse
          : event.code === 'KeyO' ? () => send(book.counter())
          : event.code === 'ArrowLeft' ? () => change(() => book.step(-10))
          : event.code === 'ArrowRight' ? () => change(() => book.step(10))
          : null;
        if (!act) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        if (!event.repeat || event.code.startsWith('Arrow')) act();
      } else if (!chip.hidden && event.code === 'KeyN' && !event.repeat) send(book.refuseAgain(now(), distanceTo));
    },
    { capture: true },
  );

  let bannerTimer: number | null = null;
  let listed = '';

  return {
    onOffer(message) {
      book.offer(message);
      drawn = '';
      deps.play('pickup');
      deps.onCard();
      render();
    },
    onResult(message) {
      tell(book.result(message, now()));
      render();
    },
    onSellerGone(sellerId) {
      book.gone(sellerId);
      render();
    },
    onSpot(kind) {
      if (kind !== 'tailor' || !picker.hidden) return;
      const appearance = deps.appearance();
      if (!appearance) return;
      if (!OUTFIT_BUYERS.includes(appearance.characterId)) deps.toast('The tailor is measuring Ishan and Sacha. Have some tea.');
      else if (appearance.outfit) deps.toast('“It suits you!” You are already wearing it.');
      else openPicker();
    },
    showError() {
      if (!picker.hidden) {
        buying = false;
        pickerError = 'The tailor cannot do that.';
        renderPicker();
        return true;
      }
      const shown = book.error();
      render();
      return shown;
    },
    update(frame) {
      people = frame.people;
      feet = frame.feet;
      visible = frame.visible;
      render();
      // Bought: the lobby now says so.
      if (buying && deps.appearance()?.outfit) {
        deps.play('purchase');
        closePicker();
      }
      list.hidden = !visible || frame.areas === undefined;
      const signature = JSON.stringify(frame.areas ?? null);
      if (signature !== listed) {
        listed = signature;
        const view = checklist(frame.areas);
        count.textContent = `Souk ${view.count}`;
        boxes.replaceChildren(...view.rows.map((row) => {
          const item = el('li', null, row.done ? 'done' : '', row.label);
          item.setAttribute('aria-label', `${row.label}: ${row.done ? 'visited' : 'not yet'}`);
          return item;
        }));
      }
      const entered = visible && frame.areas !== undefined ? entries.enter(feet) : null;
      if (entered) {
        banner.textContent = entered;
        banner.hidden = false;
        if (bannerTimer !== null) win.clearTimeout(bannerTimer);
        bannerTimer = win.setTimeout(() => (banner.hidden = true), BANNER_MS);
      }
      if (!visible) banner.hidden = true;
    },
    isOpen: () => !picker.hidden,
    setPaused(on) {
      if (on === paused) return;
      paused = on;
      if (on && !picker.hidden) closePicker();
      chip.disabled = on;
      for (const node of card.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')) node.disabled = on;
      drawn = '';
      render();
    },
    reset() {
      book.reset();
      entries.reset();
      closePicker();
      drawn = '';
      listed = '';
      visible = false;
      for (const node of [card, chip, banner, list]) node.hidden = true;
      doc.body.classList.remove('souk-offer', 'souk-picking');
    },
  };
}
