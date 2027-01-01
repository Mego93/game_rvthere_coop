import { CHAT_BURST, CHAT_MAX_LENGTH, CHAT_PHRASES, cleanChat, type ChatMessage } from '@lodgy/shared';
import { CHAT_BLOCKS, chatBottom } from './chatPlace';

export const CHAT_LIMIT = 50;
export const TOAST_SECONDS = 6;
export const TOAST_COUNT = 3;
// A little slower than the server's refill, so latency never makes the server drop a line the client sent.
export const CLIENT_REFILL_SECONDS = 1.6;

export interface ChatLine {
  id: number;
  playerId: string;
  name: string;
  text: string;
  // The server's clock, opaque to the client.
  at: number;
  own: boolean;
  // The client's clock, in seconds, when the line arrived; toasts and unread use it.
  receivedAt: number;
}

export interface ChatLog {
  // False when the line was already seen (a history replay after a reconnect).
  // A replayed line (the history sent to a joiner) is stored as seen: no toast, no unread.
  add(message: Pick<ChatMessage, 'id' | 'playerId' | 'name' | 'text' | 'at' | 'replay'>, localId: string, now: number): boolean;
  lines(): readonly ChatLine[];
  unread(): number;
  markRead(): void;
  recent(now: number): ChatLine[];
  // Counts every change to the lines, so a view can redraw only when it must.
  version(): number;
  clear(): void;
}

export function createChatLog(limit = CHAT_LIMIT): ChatLog {
  let held: ChatLine[] = [];
  let lastId = 0;
  let unread = 0;
  let version = 0;
  return {
    add(message, localId, now) {
      if (message.id <= lastId) return false;
      lastId = message.id;
      version += 1;
      const own = message.playerId === localId;
      held.push({ id: message.id, playerId: message.playerId, name: message.name, text: message.text, at: message.at, own, receivedAt: message.replay ? Number.NEGATIVE_INFINITY : now });
      if (held.length > limit) held = held.slice(held.length - limit);
      if (!own && !message.replay) unread = Math.min(unread + 1, limit);
      return true;
    },
    lines: () => held,
    unread: () => unread,
    markRead() {
      unread = 0;
    },
    version: () => version,
    recent: (now) => held.filter((line) => now - line.receivedAt < TOAST_SECONDS).slice(-TOAST_COUNT),
    clear() {
      version += 1;
      held = [];
      lastId = 0;
      unread = 0;
    },
  };
}

export interface ChatSender {
  // True and spends a token, or false when none is left.
  take(now: number): boolean;
  reset(): void;
}

// The server's token bucket, on the local clock, so a blocked line is not sent at all.
export function createChatSender(): ChatSender {
  let tokens = CHAT_BURST;
  let at = 0;
  return {
    take(now) {
      tokens = Math.min(CHAT_BURST, tokens + Math.max(0, now - at) / CLIENT_REFILL_SECONDS);
      at = now;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    },
    reset() {
      tokens = CHAT_BURST;
      at = 0;
    },
  };
}

// 'empty' is blank text; 'invalid' is text the server's rules refuse.
export type SubmitResult = 'sent' | 'slow' | 'empty' | 'invalid';

// Validates with the server's rules first, so a refused line never costs a token and never reaches the server.
export function submitChat(text: string, sender: ChatSender, now: number, send: (text: string) => void): SubmitResult {
  const cleaned = cleanChat(text);
  if (cleaned === null) return text.trim() === '' ? 'empty' : 'invalid';
  if (!sender.take(now)) return 'slow';
  send(cleaned);
  return 'sent';
}

type KeyFacts = { code: string; repeat: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean };

// T opens the chat, except while typing in a field or with a shortcut modifier held.
export const isChatKey = (event: KeyFacts, targetTag: string | null): boolean =>
  event.code === 'KeyT' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT', 'SELECT', 'TEXTAREA'].includes(targetTag?.toUpperCase() ?? '');

export const CHAT_FORM_STYLE = `
.chat-lines { display: grid; gap: 2px; align-content: start; overflow-y: auto; overflow-wrap: anywhere; font: 14px/1.35 var(--font-text); }
.chat-line .chat-name { font-weight: 600; margin-right: 6px; }
.chat-line.own .chat-name { color: var(--info); }
.chat-form { display: grid; gap: 8px; }
.chat-row { display: flex; gap: 8px; }
.chat-form input { flex: 1; min-width: 0; min-height: 44px; box-sizing: border-box; padding: 8px 12px; font: inherit; font-size: 16px; color: var(--ink); background: var(--paper); border: 2px solid var(--ink-soft); border-radius: var(--radius-ctl); }
.chat-form input:focus { border-color: var(--majorelle); }
.chat-form button { min-height: 44px; padding: 8px 14px; font: inherit; font-size: 14px; font-weight: 600; color: var(--white); background: var(--terracotta-strong); border: 2px solid var(--ink); border-radius: var(--radius-ctl); box-shadow: 0 2px 0 var(--ink); cursor: pointer; transition: transform var(--dur) var(--ease), background-color var(--dur) var(--ease); }
.chat-form button:active { transform: translateY(1px); }
.chat-phrases { display: flex; flex-wrap: wrap; gap: 6px; }
.chat-phrases button { color: var(--ink); background: var(--sand-deep); border-color: var(--ink-soft); box-shadow: none; }
.chat-note { min-height: 1.3em; margin: 0; font-size: 13px; font-weight: 500; color: var(--danger); }
@media (max-height: 500px) {
  .chat-phrases { flex-wrap: nowrap; overflow-x: auto; }
  .chat-phrases button { flex: none; }
}
@media (prefers-reduced-motion: reduce) { .chat-form button { transition: none; } }
`;

export interface ChatForm {
  element: HTMLElement;
  input: HTMLInputElement;
  clear(): void;
}

// The input, the send button and the phrase buttons, shared by the lobby and the in-game panel.
// `onSubmit` returns what happened; `onResult` hears it with whether the line came from the input.
export function createChatForm(doc: Document, onSubmit: (text: string) => SubmitResult, onResult: (result: SubmitResult, fromInput: boolean) => void = () => {}): ChatForm {
  const element = doc.createElement('div');
  element.className = 'chat-form';
  const row = doc.createElement('div');
  row.className = 'chat-row';
  const input = doc.createElement('input');
  input.type = 'text';
  input.maxLength = CHAT_MAX_LENGTH;
  input.autocomplete = 'off';
  input.setAttribute('autocapitalize', 'sentences');
  input.setAttribute('enterkeyhint', 'send');
  input.setAttribute('aria-label', 'Chat message');
  input.placeholder = 'Message';
  const send = doc.createElement('button');
  send.type = 'button';
  send.textContent = 'Send';
  row.append(input, send);
  const note = doc.createElement('p');
  note.className = 'chat-note';
  note.setAttribute('role', 'status');
  const phrases = doc.createElement('div');
  phrases.className = 'chat-phrases';
  element.append(row, phrases, note);

  const finish = (result: SubmitResult, fromInput: boolean) => {
    note.textContent = result === 'slow' ? 'Wait a moment' : result === 'invalid' ? 'Cannot send that' : '';
    if (result === 'sent' && fromInput) input.value = '';
    onResult(result, fromInput);
  };
  input.addEventListener('input', () => (note.textContent = ''));
  const submitInput = () => finish(onSubmit(input.value), true);
  send.addEventListener('click', submitInput);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    submitInput();
  });
  for (const phrase of CHAT_PHRASES) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = phrase;
    button.addEventListener('click', () => finish(onSubmit(phrase), false));
    phrases.append(button);
  }
  return {
    element,
    input,
    clear() {
      input.value = '';
      note.textContent = '';
    },
  };
}

// Names and texts go in with textContent, never as HTML.
export function renderChatLines(doc: Document, container: HTMLElement, lines: readonly ChatLine[], colours: ReadonlyMap<string, string> = new Map()): void {
  const pinned = container.scrollTop + container.clientHeight >= container.scrollHeight - 4;
  container.replaceChildren(
    ...lines.map((line) => {
      const item = doc.createElement('div');
      item.className = line.own ? 'chat-line own' : 'chat-line';
      const name = doc.createElement('span');
      name.className = 'chat-name';
      name.textContent = line.name;
      name.style.color = colours.get(line.playerId) ?? '';
      const text = doc.createElement('span');
      text.textContent = line.text;
      item.append(name, text);
      return item;
    }),
  );
  if (pinned) container.scrollTop = container.scrollHeight;
}

// No panel and no box: bottom left, over whatever the screen has there, which `place` measures.
const STYLE = `${CHAT_FORM_STYLE}
#chat-panel, #chat-toasts { position: fixed; z-index: 15; left: calc(var(--hud-margin) + var(--safe-left)); bottom: max(var(--chat-bottom, 0px), calc(8px + var(--safe-bottom))); width: min(420px, 28vw); display: flex; flex-direction: column; color: var(--on-glass); text-shadow: 0 0 3px var(--hud-ink), 1px 1px 0 var(--hud-ink), -1px -1px 0 var(--hud-ink), 1px -1px 0 var(--hud-ink), -1px 1px 0 var(--hud-ink); }
#chat-panel[hidden], #chat-toasts[hidden] { display: none; }
#chat-panel { box-sizing: border-box; max-height: min(33vh, calc(100vh - var(--chat-bottom, 0px) - 8px)); gap: 4px; padding: 8px 6px 0; border-radius: 10px; background: linear-gradient(transparent, var(--hud-box) 30%, var(--hud-box)); animation: chat-rise var(--dur) var(--ease) both; }
#chat-panel .chat-form { display: contents; }
#chat-panel .chat-phrases { order: 1; flex: none; flex-wrap: wrap; }
#chat-panel .chat-phrases button { flex: none; min-height: 30px; padding: 2px 10px; font-size: 12px; text-shadow: none; }
#chat-panel .chat-lines { order: 2; display: flex; flex-direction: column; flex: 0 1 auto; min-height: 0; }
#chat-panel .chat-line:first-child { margin-top: auto; }
#chat-panel .chat-row { order: 3; flex: none; }
#chat-panel .chat-row input { min-height: 34px; padding: 4px 10px; text-shadow: none; }
#chat-panel .chat-row button { min-height: 34px; padding: 2px 12px; text-shadow: none; }
#chat-panel .chat-note { order: 4; flex: none; min-height: 0; color: var(--glass-bad); }
#chat-toasts { gap: 2px; align-items: flex-start; pointer-events: none; }
.chat-toast { font: 600 14px/1.35 var(--font-text); overflow-wrap: anywhere; animation: chat-fade ${TOAST_SECONDS}s linear forwards; }
.chat-toast .chat-name { font-weight: 700; margin-right: 6px; }
/* Enter sends and Esc closes; a finger needs the buttons. */
@media (pointer: fine) { #chat-panel .chat-row button, #chat-close { display: none; } }
@media (pointer: coarse) {
  #chat-panel, #chat-toasts { left: calc(8px + var(--safe-left)); width: min(230px, calc(50% - 134px - var(--safe-left))); }
  /* A third of a phone's height would not hold the phrases, a line and a 44 px input. */
  #chat-panel { width: min(320px, 46vw); max-height: min(max(33vh, 150px), calc(100vh - var(--chat-bottom, 0px) - 8px)); }
  #chat-panel .chat-phrases { flex-wrap: nowrap; overflow-x: auto; }
  #chat-panel .chat-phrases button, #chat-panel .chat-row input, #chat-panel .chat-row button { min-height: 44px; }
  #chat-toasts { max-height: 64px; overflow: hidden; justify-content: flex-end; }
  .chat-toast { max-width: 100%; flex: none; font-size: 12px; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
}
@keyframes chat-fade { 0%, 75% { opacity: 1; } 100% { opacity: 0; } }
@keyframes chat-rise { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .chat-toast, #chat-panel { animation: none; } }
`;

export interface ChatPanelHandlers {
  onSubmit(text: string): SubmitResult;
  // Whether the panel is open now; the game stands still while it is.
  onOpenChange(open: boolean): void;
}

export interface ChatPanel {
  open(): void;
  close(): void;
  isOpen(): boolean;
  // The friends' colours by player id; one who has left keeps theirs.
  setColours(colours: ReadonlyMap<string, string>): void;
  // The history, shown above the input while the panel is open.
  setLines(lines: readonly ChatLine[]): void;
  // The lines to show as fading toasts; they show only while the panel is closed.
  setToasts(lines: readonly ChatLine[]): void;
  // Toasts also hide in the lobby, where the lobby has its own chat.
  setToastsAllowed(allowed: boolean): void;
}

export function createChatPanel(doc: Document, handlers: ChatPanelHandlers): ChatPanel {
  const style = doc.createElement('style');
  style.textContent = STYLE;
  const root = doc.createElement('div');
  root.id = 'chat-panel';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Chat');
  const lines = doc.createElement('div');
  lines.className = 'chat-lines';
  const form = createChatForm(doc, handlers.onSubmit, (result, fromInput) => {
    // A line sent, or Enter on nothing, closes the panel; a blocked line keeps it open.
    if (result === 'sent' || (result === 'empty' && fromInput)) set(false);
  });
  const closeButton = doc.createElement('button');
  closeButton.id = 'chat-close';
  closeButton.type = 'button';
  closeButton.textContent = 'Close';
  closeButton.addEventListener('click', () => set(false));
  form.input.parentElement!.append(closeButton);
  root.append(lines, form.element);
  const toasts = doc.createElement('div');
  toasts.id = 'chat-toasts';
  toasts.setAttribute('aria-live', 'polite');
  doc.body.append(style, root, toasts);

  const shown = new Map<number, HTMLElement>();
  let allowed = true;
  let currentToasts: readonly ChatLine[] = [];
  const colours = new Map<string, string>();
  const view = doc.defaultView;
  // A panel that loses height fires no scroll event, so this still says where the reader was.
  let atEnd = true;
  lines.addEventListener('scroll', () => {
    atEnd = lines.scrollTop + lines.clientHeight >= lines.scrollHeight - 4;
  });
  // Stands the chat on whatever is in that corner now.
  function place(): void {
    const element = root.hidden ? toasts : root;
    if (!view || element.hidden || (root.hidden && toasts.childElementCount === 0)) return;
    const column = element.getBoundingClientRect();
    const blocks = CHAT_BLOCKS.flatMap((id) => doc.getElementById(id) ?? []);
    const visual = view.visualViewport;
    // What the on-screen keyboard covers at the bottom.
    const keyboard = !root.hidden && visual ? Math.max(0, view.innerHeight - visual.height - visual.offsetTop) : 0;
    const bottom = `${Math.round(chatBottom(blocks.map((block) => block.getBoundingClientRect()), column, view.innerHeight, 0, keyboard))}px`;
    if (element.style.getPropertyValue('--chat-bottom') !== bottom) element.style.setProperty('--chat-bottom', bottom);
    if (!root.hidden && atEnd) lines.scrollTop = lines.scrollHeight;
  }
  // The HUD's rows come and go without a word to the chat; with no lines up this reads nothing.
  view?.setInterval(place, 200);
  view?.addEventListener('resize', () => place());
  view?.visualViewport?.addEventListener('resize', () => place());
  view?.visualViewport?.addEventListener('scroll', () => place());
  const syncToasts = () => {
    const wanted = allowed && root.hidden ? currentToasts : [];
    const ids = new Set(wanted.map((line) => line.id));
    for (const [id, item] of shown) {
      if (ids.has(id)) continue;
      item.remove();
      shown.delete(id);
    }
    for (const line of wanted) {
      if (shown.has(line.id)) continue;
      const item = doc.createElement('div');
      item.className = line.own ? 'chat-toast own' : 'chat-toast';
      const name = doc.createElement('span');
      name.className = 'chat-name';
      name.textContent = line.name;
      name.style.color = colours.get(line.playerId) ?? '';
      const text = doc.createElement('span');
      text.textContent = line.text;
      item.append(name, text);
      toasts.append(item);
      shown.set(line.id, item);
    }
    place();
  };

  const set = (open: boolean) => {
    if (root.hidden === !open) return;
    root.hidden = !open;
    if (open) {
      // Synchronously, inside the user's gesture, so iOS shows the keyboard.
      form.input.focus();
      atEnd = true;
      lines.scrollTop = lines.scrollHeight;
    } else {
      form.input.blur();
      form.clear();
    }
    syncToasts();
    handlers.onOpenChange(open);
  };
  // Capture on window and registered after the help panel and the tutorial, so those close first and the game's Escape does not open the run menu.
  doc.defaultView?.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || root.hidden) return;
      event.stopImmediatePropagation();
      set(false);
    },
    { capture: true },
  );

  return {
    open: () => set(true),
    close: () => set(false),
    isOpen: () => !root.hidden,
    setColours(next) {
      for (const [id, colour] of next) colours.set(id, colour);
    },
    setLines(next) {
      renderChatLines(doc, lines, next, colours);
      place();
    },
    setToasts(next) {
      currentToasts = next;
      syncToasts();
    },
    setToastsAllowed(value) {
      allowed = value;
      syncToasts();
    },
  };
}
