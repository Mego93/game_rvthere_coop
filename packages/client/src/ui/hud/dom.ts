const SVG_NS = 'http://www.w3.org/2000/svg';

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, id?: string, className?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (id) node.id = id;
  if (className) node.className = className;
  parent.append(node);
  return node;
};

export const svg = <K extends keyof SVGElementTagNameMap>(tag: K, parent: Element | null, attrs: Record<string, string | number> = {}, className?: string): SVGElementTagNameMap[K] => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  if (className) node.setAttribute('class', className);
  parent?.append(node);
  return node;
};

// Markup from this game's own constants only, never from anything a player typed.
export const markup = (parent: Element, html: string): void => {
  parent.innerHTML = html;
};

// Each setter writes to the DOM only when the value differs from the last one written for that node and slot (H17).
export function createWriter() {
  const cache = new WeakMap<object, Map<string, unknown>>();
  const changed = (node: object, slot: string, value: unknown) => {
    let slots = cache.get(node);
    if (!slots) cache.set(node, (slots = new Map()));
    if (slots.has(slot) && slots.get(slot) === value) return false;
    slots.set(slot, value);
    return true;
  };
  return {
    changed,
    text: (node: Node, value: string) => { if (changed(node, 'text', value)) node.textContent = value; },
    toggle: (node: HTMLElement | SVGElement, hidden: boolean) => { if (changed(node, 'hidden', hidden)) node.toggleAttribute('hidden', hidden); },
    flag: (node: Element, cls: string, on: boolean) => { if (changed(node, `class:${cls}`, on)) node.classList.toggle(cls, on); },
    scale: (node: HTMLElement, value: number) => { if (changed(node, 'scale', value)) node.style.transform = `scaleX(${value})`; },
    attr: (node: Element, name: string, value: number | string) => { if (changed(node, name, value)) node.setAttribute(name, String(value)); },
  };
}

export type Writer = ReturnType<typeof createWriter>;
