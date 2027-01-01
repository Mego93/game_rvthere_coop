import { ALBUM_MAX_WORD } from '@lodgy/shared';
import { albumLine, type AlbumWord } from './albumWord';

export interface AlbumField {
  element: HTMLElement;
  // Whether the field is offered here and now.
  show(on: boolean): void;
  // It goes from the screen: what was typed goes with it.
  leave(): void;
}

const WAIT_TICK = 15_000;

const STYLE = `
.album-field { grid-column: 1 / -1; display: grid; gap: 6px; text-align: left; }
.album-field[hidden] { display: none; }
.album-field label { font-weight: 600; }
.album-field-row { display: flex; gap: 6px; }
.album-field input { flex: 1; min-width: 0; font-size: 16px; -webkit-user-select: text; user-select: text; }
.album-field .album-field-row .ui-btn { width: auto; flex: none; }
.album-field [hidden] { display: none; }
.album-field p { margin: 0; }
`;

export function createAlbumField(doc: Document, word: AlbumWord): AlbumField {
  const element = doc.createElement('div');
  element.className = 'album-field';
  const style = doc.createElement('style');
  style.textContent = STYLE;
  const input = doc.createElement('input');
  input.type = 'password';
  input.className = 'ui-input';
  input.maxLength = ALBUM_MAX_WORD;
  // No keyboard is to learn, correct or send away the word.
  for (const [name, value] of [['autocomplete', 'off'], ['autocapitalize', 'off'], ['autocorrect', 'off'], ['spellcheck', 'false'], ['enterkeyhint', 'go'], ['aria-label', "The album's secret word"]] as const) input.setAttribute(name, value);
  const button = (label: string, onClick: () => void) => {
    const made = doc.createElement('button');
    made.type = 'button';
    made.className = 'ui-btn';
    made.textContent = label;
    made.addEventListener('click', onClick);
    return made;
  };
  const reveal = (on: boolean) => {
    input.type = on ? 'text' : 'password';
    show.textContent = on ? 'Hide' : 'Show';
  };
  const show = button('Show', () => reveal(input.type === 'password'));
  const submit = () => void word.submit(input.value).then(() => {
    const { state } = word.view();
    if (state !== 'open') return;
    input.value = '';
    reveal(false);
  });
  const open = button('Open', submit);
  const forget = button('Forget the word', () => {
    input.value = '';
    word.forget();
  });
  const title = doc.createElement('label');
  title.textContent = "The album's secret word";
  const row = doc.createElement('div');
  row.className = 'album-field-row';
  row.append(input, show, open);
  const line = doc.createElement('p');
  line.setAttribute('role', 'status');
  element.append(style, title, row, line, forget);

  input.addEventListener('keydown', (event) => {
    const { key, isComposing, repeat } = event as KeyboardEvent;
    // Escape still closes the menu and Tab still moves on.
    if (key === 'Escape' || key === 'Tab') return;
    event.stopPropagation();
    if (key === 'Enter' && !repeat && !isComposing && !open.disabled) submit();
  });

  let timer: number | null = null;
  const render = () => {
    const view = word.view();
    line.textContent = albumLine(view);
    forget.hidden = !view.open;
    open.disabled = view.state === 'wait';
    const page = doc.defaultView!;
    if (view.state === 'wait' && timer === null) timer = page.setInterval(render, WAIT_TICK);
    else if (view.state !== 'wait' && timer !== null) {
      page.clearInterval(timer);
      timer = null;
    }
  };
  word.subscribe(render);
  render();

  const leave = () => {
    input.value = '';
    reveal(false);
    input.blur();
  };
  return {
    element,
    show(on) {
      element.hidden = !on;
      if (!on) return leave();
      render();
      void word.first();
    },
    leave,
  };
}
