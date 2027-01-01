import { describe, expect, it, vi } from 'vitest';
import { createAlbumField } from './albumField';
import { WORD, albumFixture } from './albumFixture';
import { createAlbumWord } from './albumWord';

class El {
  id = '';
  hidden = false;
  disabled = false;
  type = '';
  value = '';
  textContent = '';
  className = '';
  attributes: Record<string, string> = {};
  children: El[] = [];
  listeners = new Map<string, ((event: unknown) => void)[]>();
  constructor(public tag: string) {}
  append(...nodes: El[]) {
    this.children.push(...nodes);
  }
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  addEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  fire(type: string, event: Record<string, unknown> = {}) {
    let stopped = false;
    for (const fn of this.listeners.get(type) ?? []) fn({ stopPropagation: () => (stopped = true), preventDefault: () => {}, ...event });
    return stopped;
  }
  blur = vi.fn();
}

function make(remembered: string | null = null) {
  const all: El[] = [];
  const doc = { createElement: (tag: string) => (all.push(new El(tag)), all[all.length - 1]), defaultView: { setInterval: vi.fn(() => 1), clearInterval: vi.fn() } };
  const fixture = albumFixture(remembered);
  const field = createAlbumField(doc as unknown as Document, createAlbumWord(fixture.album));
  const input = all.find((el) => el.tag === 'input')!;
  const button = (text: string) => all.find((el) => el.tag === 'button' && el.textContent === text)!;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  const everything = () => JSON.stringify(all.map((el) => [el.attributes, el.textContent, el.id, el.className]));
  return { ...fixture, field, all, input, button, settle, everything, doc };
}

describe('the field', () => {
  it('is a password with a show button, which no keyboard completes, and stands in no form', () => {
    const { input, button, all } = make();
    expect(input.type).toBe('password');
    expect(input.attributes).toMatchObject({ autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
    expect(input.attributes.name).toBeUndefined();
    expect(all.some((el) => el.tag === 'form')).toBe(false);
    button('Show').fire('click');
    expect(input.type).toBe('text');
    button('Hide').fire('click');
    expect(input.type).toBe('password');
  });

  it('tries the word on Enter, clears it once the album opens and offers to forget it', async () => {
    const { input, button, settle, fetch, everything, field } = make();
    field.show(true);
    expect(button('Forget the word').hidden).toBe(true);
    input.value = WORD;
    input.fire('keydown', { key: 'Enter' });
    await settle();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('');
    expect(button('Forget the word').hidden).toBe(false);
    expect(everything()).not.toContain('teapot');
    button('Forget the word').fire('click');
    expect(button('Forget the word').hidden).toBe(true);
  });

  it('tries a wrong word once however long Enter is held', async () => {
    const { input, settle, fetch, field } = make();
    field.show(true);
    input.value = 'purple teapot nin';
    input.fire('keydown', { key: 'Enter' });
    await settle();
    for (let i = 0; i < 6; i++) {
      input.fire('keydown', { key: 'Enter', repeat: true });
      await settle();
    }
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps a wrong word for a second look, until the field goes', async () => {
    const { input, button, settle, everything, field } = make();
    field.show(true);
    input.value = 'purple teapot nin';
    button('Open').fire('click');
    await settle();
    expect(input.value).toBe('purple teapot nin');
    expect(everything()).not.toContain('teapot');
    button('Show').fire('click');
    field.leave();
    expect(input.value).toBe('');
    expect(input.type).toBe('password');
    expect(input.blur).toHaveBeenCalled();
  });

  it('lets no key of the word reach the game, but Escape and Tab', () => {
    const { input } = make();
    for (const key of ['w', 't', 'm', 'Enter', ' ', 'ArrowLeft']) expect(input.fire('keydown', { key })).toBe(true);
    for (const key of ['Escape', 'Tab']) expect(input.fire('keydown', { key })).toBe(false);
  });

  it('is there only when asked, and tries the remembered word the first time', async () => {
    const { field, settle, fetch } = make(WORD);
    field.show(false);
    expect((field.element as unknown as El).hidden).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
    field.show(true);
    field.show(true);
    await settle();
    expect((field.element as unknown as El).hidden).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('turns Open off while waiting', async () => {
    const { input, button, settle, server, field, doc } = make();
    field.show(true);
    server.status = 429;
    server.retry = 600;
    input.value = WORD;
    button('Open').fire('click');
    await settle();
    expect(button('Open').disabled).toBe(true);
    expect(doc.defaultView.setInterval).toHaveBeenCalledWith(expect.any(Function), 15000);
  });
});
