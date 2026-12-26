import { devices, type Browser, type BrowserContext, type CDPSession, type Page } from '@playwright/test';
import { tutorialDone } from '../tutorialDone';

export const ORIGIN = `http://localhost:${process.env.PHONE_PORT ?? 3101}`;

// Playwright's sizes leave out the strips beside the notch, but the page asks for viewport-fit=cover and gets them, with the insets: the width here is the whole screen's.
// The height is Safari's with its bar. A browser on a computer has no insets, so the page's own --safe-* tokens stand in for them.
export const PHONES = {
  se: { device: 'iPhone SE (3rd gen)', landscape: { width: 667, height: 375 }, insets: { left: 0, right: 0, bottom: 0 } },
  iphone14: { device: 'iPhone 14', landscape: { width: 844, height: 340 }, insets: { left: 47, right: 47, bottom: 21 } },
  proMax: { device: 'iPhone 15 Pro Max', landscape: { width: 932, height: 380 }, insets: { left: 59, right: 59, bottom: 21 } },
} as const;
export type PhoneName = keyof typeof PHONES;

export interface Phone {
  context: BrowserContext;
  page: Page;
  cdp: CDPSession;
  // The fingers on the glass, shared by every helper: a second one lands while the first stays down.
  fingers: Fingers;
  insets: { left: number; right: number; bottom: number };
  size: { width: number; height: number };
  errors: string[];
}

export async function openPhone(browser: Browser, name: PhoneName, options: { portrait?: boolean; tutorial?: boolean } = {}): Promise<Phone> {
  const spec = PHONES[name];
  const { defaultBrowserType: _engine, ...profile } = devices[spec.device]!;
  const context = await browser.newContext({ ...profile, ...(options.portrait ? {} : { viewport: { ...spec.landscape } }), ...(options.tutorial ? {} : { storageState: tutorialDone(ORIGIN) }) });
  const insets = options.portrait ? { left: 0, right: 0, bottom: spec.insets.bottom ? 34 : 0 } : { ...spec.insets };
  await context.addInitScript((inset) => {
    // Three tells this target about each renderer it makes, which gives the draw calls and triangles of a frame.
    const hook = new EventTarget();
    Object.assign(window, { __THREE_DEVTOOLS__: hook, __renderers: [] });
    hook.addEventListener('observe', (event) => {
      const thing = (event as CustomEvent).detail;
      if (thing?.info?.render) (window as never as { __renderers: unknown[] }).__renderers.push(thing);
    });
    const style = document.createElement('style');
    style.textContent = `:root { --safe-left: ${inset.left}px !important; --safe-right: ${inset.right}px !important; --safe-bottom: ${inset.bottom}px !important; }`;
    const add = () => document.documentElement.append(style);
    if (document.documentElement) add();
    else new MutationObserver((_, seen) => document.documentElement && (seen.disconnect(), add())).observe(document, { childList: true });
  }, insets);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  const cdp = await context.newCDPSession(page);
  return { context, page, cdp, fingers: touches(cdp), insets, size: page.viewportSize()!, errors };
}

const roomOf = (page: Page) => new URL(page.url()).pathname.slice(1);
// Call it before the lobby is set to Story: the room loads its week then.
export const seedWeek = (page: Page, day: number, clock = 0, done: string[] = []) => fetch(`${ORIGIN}/__phone/seed?room=${roomOf(page)}`, { method: 'POST', body: JSON.stringify({ day, clock, done }) });
// What the server's world holds; `order` also moves the player or the car, or hurts the player.
export async function world(page: Page, order?: { move?: { x: number; y: number; z: number }; car?: { x: number; y: number; z: number; yaw: number }; hurt?: number }) {
  const response = await fetch(`${ORIGIN}/__phone/${order ? 'act' : 'state'}?room=${roomOf(page)}`, order ? { method: 'POST', body: JSON.stringify(order) } : {});
  return response.json();
}

// ?hq keeps the look of a real phone: without it the page sees this machine's software GL and draws less.
export async function createRoom(page: Page, name = 'Amal', query = ''): Promise<void> {
  await page.goto(`${ORIGIN}/${query}`);
  await page.locator('#home-name').fill(name);
  await page.locator('#home-primary').tap();
  await page.locator('#home').waitFor({ state: 'hidden', timeout: 90_000 });
}

export interface Fingers {
  start(id: number, x: number, y: number): Promise<void>;
  move(id: number, x: number, y: number): Promise<void>;
  end(id: number): Promise<void>;
}

// Real touches, which the browser hit-tests: a button under another one does not get them.
function touches(cdp: CDPSession): Fingers {
  const down = new Map<number, { x: number; y: number }>();
  const points = () => [...down].map(([id, p]) => ({ id, ...p }));
  return {
    async start(id: number, x: number, y: number) {
      down.set(id, { x, y });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points() });
    },
    async move(id: number, x: number, y: number) {
      down.set(id, { x, y });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points() });
    },
    async end(id: number) {
      const point = down.get(id);
      if (!point) return;
      down.delete(id);
      // An end names the finger that leaves; the others stay down.
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, ...point }] });
    },
  };
}

export async function press(phone: Phone, selector: string, ms = 120): Promise<boolean> {
  const box = await phone.page.locator(selector).boundingBox({ timeout: 3000 }).catch(() => null);
  if (!box) return false;
  await phone.fingers.start(5, box.x + box.width / 2, box.y + box.height / 2);
  await phone.page.waitForTimeout(ms);
  await phone.fingers.end(5);
  return true;
}

export interface Finding { kind: 'off-screen' | 'under-inset' | 'covered' | 'small-target' | 'small-text' | 'clipped-text' | 'text-overlap'; what: string; detail: string }

// Everything a finger or an eye needs on the screen now: targets inside the safe area, not covered and big enough; text big enough, whole and not over other text.
export async function audit(phone: Phone, minText = 11, minTarget = 44): Promise<Finding[]> {
  return phone.page.evaluate(({ insets, minText, minTarget }) => {
    const found: { kind: Finding['kind']; what: string; detail: string }[] = [];
    type Finding = { kind: 'off-screen' | 'under-inset' | 'covered' | 'small-target' | 'small-text' | 'clipped-text' | 'text-overlap' };
    const W = innerWidth;
    const H = innerHeight;
    const name = (node: Element) => {
      const own = node.id ? `#${node.id}` : `${node.tagName.toLowerCase()}${node.classList.length ? `.${[...node.classList].join('.')}` : ''}`;
      if (node.id) return own;
      const holder = node.parentElement?.closest('[id]');
      return holder ? `#${holder.id} ${own}` : own;
    };
    const shown = (node: Element) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    // The ancestors that clip, and whether a finger can scroll each of them.
    const clippers = (node: Element) => {
      const list: { box: DOMRect; scrolls: boolean }[] = [];
      for (let up = node.parentElement; up && up !== document.body; up = up.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(up);
        if (overflowX !== 'visible' || overflowY !== 'visible') list.push({ box: up.getBoundingClientRect(), scrolls: ['auto', 'scroll'].includes(overflowY) || ['auto', 'scroll'].includes(overflowX) });
      }
      return list;
    };
    // Reached by scrolling: not on the screen now, and not lost.
    const scrollsIn = (node: Element, r: DOMRect) => clippers(node).some(({ box, scrolls }) => scrolls && (r.bottom > Math.min(box.bottom, H) + 0.5 || r.top < Math.max(box.top, 0) - 0.5 || r.right > Math.min(box.right, W) + 0.5 || r.left < Math.max(box.left, 0) - 0.5));
    const underBar = (node: Element, top: Element) => {
      for (let up: Element | null = top; up; up = up.parentElement) {
        if (getComputedStyle(up).position !== 'sticky') continue;
        if (up.contains(node)) return false;
        for (let scroller = up.parentElement; scroller; scroller = scroller.parentElement) if (['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY)) return scroller.contains(node) && scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 0.5;
      }
      return false;
    };
    const round = (r: DOMRect) => `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`;
    for (const node of document.querySelectorAll('button, input, select, textarea, a[href], [role="button"], [role="radio"], [role="tab"]')) {
      if (!shown(node)) continue;
      const r = node.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (scrollsIn(node, r)) continue;
      const label = `${name(node)} "${(node.getAttribute('aria-label') ?? node.textContent ?? '').trim().slice(0, 24)}"`;
      if (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5) found.push({ kind: 'off-screen', what: label, detail: `${round(r)} on ${W}x${H}` });
      else if (r.left < insets.left - 0.5 || r.right > W - insets.right + 0.5 || r.bottom > H - insets.bottom + 0.5) found.push({ kind: 'under-inset', what: label, detail: round(r) });
      if (r.width < minTarget - 0.5 || r.height < minTarget - 0.5) found.push({ kind: 'small-target', what: label, detail: `${Math.round(r.width)}x${Math.round(r.height)}` });
      if ((node as HTMLButtonElement).disabled) continue;
      const over = new Set<string>();
      let hidden = 0;
      const spots = [[0.5, 0.5], [0.2, 0.5], [0.8, 0.5], [0.5, 0.2], [0.5, 0.8]];
      for (const [fx, fy] of spots) {
        const x = r.x + r.width * fx!;
        const y = r.y + r.height * fy!;
        const top = document.elementFromPoint(x, y);
        if (!top || node === top || node.contains(top) || top.contains(node) || top.closest('label')?.contains(node)) continue;
        // Under a bar stuck to the foot of its own scroller: a scroll brings it out.
        if (underBar(node, top)) continue;
        hidden += 1;
        over.add(name(top.closest('button, [id]') ?? top));
      }
      if (hidden > 0) found.push({ kind: 'covered', what: label, detail: `${hidden} of ${spots.length} points under ${[...over].join(', ')}` });
    }
    const texts: { node: Element; r: DOMRect; text: string }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent!.trim();
      const node = walker.currentNode.parentElement!;
      if (!text || ['STYLE', 'SCRIPT', 'TITLE', 'OPTION'].includes(node.tagName) || node.closest('#overlay') || !shown(node)) continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      const r = range.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (scrollsIn(node, r)) continue;
      const clip = clippers(node).find(({ scrolls }) => !scrolls);
      const scale = node instanceof HTMLElement && node.offsetHeight ? node.getBoundingClientRect().height / node.offsetHeight : node instanceof SVGGraphicsElement ? (node.getScreenCTM()?.a ?? 1) : 1;
      const size = parseFloat(getComputedStyle(node).fontSize) * scale;
      if (size < minText - 0.05) found.push({ kind: 'small-text', what: `${name(node)} "${text.slice(0, 40)}"`, detail: `${size.toFixed(1)}px` });
      if (r.left < -0.5 || r.right > W + 0.5 || r.top < -0.5 || r.bottom > H + 0.5) found.push({ kind: 'clipped-text', what: `${name(node)} "${text.slice(0, 40)}"`, detail: `${round(r)} leaves the screen` });
      else if (clip && (r.right > clip.box.right + 1.5 || r.left < clip.box.left - 1.5 || r.bottom > clip.box.bottom + 2)) found.push({ kind: 'clipped-text', what: `${name(node)} "${text.slice(0, 40)}"`, detail: `${round(r)} cut by ${round(clip.box)}` });
      if (!(node instanceof SVGElement)) texts.push({ node, r, text });
    }
    texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => {
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 3 && h > 4) found.push({ kind: 'text-overlap', what: `${name(a.node)} "${a.text.slice(0, 24)}" x ${name(b.node)} "${b.text.slice(0, 24)}"`, detail: `${Math.round(w)}x${Math.round(h)}` });
    }));
    const seen = new Set<string>();
    return found.filter((f) => !seen.has(JSON.stringify(f)) && seen.add(JSON.stringify(f)));
  }, { insets: phone.insets, minText, minTarget });
}

// Draw calls and triangles of the last frame, and what the page holds. The frame rate here is the machine's software GL, not a phone's.
export async function frame(page: Page) {
  return page.evaluate(() => {
    const renderers = (window as never as { __renderers: { info: { render: { calls: number; triangles: number }; memory: { textures: number; geometries: number }; programs: unknown[] | null } }[] }).__renderers;
    const info = renderers.map((r) => r.info).sort((a, b) => b.render.triangles - a.render.triangles)[0];
    const heap = (performance as never as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
    return { calls: info?.render.calls ?? 0, triangles: info?.render.triangles ?? 0, textures: info?.memory.textures ?? 0, geometries: info?.memory.geometries ?? 0, programs: info?.programs?.length ?? 0, heapMb: Math.round(heap / 1e6) };
  });
}
