import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { STORY_TOAST_SECONDS } from '../ui/hud/eventToast';
import { createSideStage, type SidePlace } from './sideStage';

interface Fake {
  id: string;
  textContent: string;
  hidden: boolean;
  children: Fake[];
}

// Only what the stage asks of a page.
const element = (): Fake => {
  const made: Fake & Record<string, unknown> = {
    id: '',
    textContent: '',
    hidden: false,
    children: [],
    classList: { add: () => {}, toggle: () => {}, remove: () => {} },
    style: { setProperty: () => {} },
    append: (...more: Fake[]) => void made.children.push(...more),
    setAttribute: () => {},
    addEventListener: () => {},
    remove: () => {},
  };
  return made;
};
const find = (root: Fake, id: string): Fake | undefined => (root.id === id ? root : root.children.map((child) => find(child, id)).find(Boolean));

function stage(end: string | null = null) {
  const doc = { createElement: element, getElementById: () => null, body: element(), addEventListener: () => {}, removeEventListener: () => {}, visibilityState: 'visible' };
  const parent = element();
  const place: SidePlace<number> = {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    load: async () => {},
    blend: (a) => a,
    record: () => {},
    correct: () => {},
    pause: () => {},
    ahead: (view) => view,
    draw: () => ({ controls: { jump: true, crouch: true, use: null }, hint: '', end }),
    happened: () => {},
    say: () => {},
    emote: () => {},
    dispose: () => {},
  };
  const made = createSideStage({ doc: doc as unknown as Document, keys: new EventTarget(), parent: parent as unknown as HTMLElement, place, touch: true, ready: () => {}, complain: () => {} });
  return { made, parent };
}

describe('a stage seen from the side', () => {
  it('shows what the server tells everyone, for as long as on any other stage', () => {
    const { made, parent } = stage();
    const toast = () => find(parent, 'side-toast')!;
    made.frame(0.016, 10, 0, 1);
    expect(toast().hidden).toBe(true);
    made.toast('Huu is at the WC', 10);
    made.frame(0.016, 10.1, 0, 1);
    expect(toast().hidden).toBe(false);
    expect(toast().textContent).toBe('Huu is at the WC');
    made.frame(0.016, 10 + STORY_TOAST_SECONDS + 0.1, 0, 1);
    expect(toast().hidden).toBe(true);
  });

  it('does not say twice what its closing card says', () => {
    const { made, parent } = stage('The flight is coming soon');
    made.push(1, 0, [], 10);
    made.toast('The flight is coming soon', 10);
    made.frame(0.016, 10.3, 0, 1);
    expect(find(parent, 'side-toast')!.hidden).toBe(true);
    made.toast('Huu is at the WC', 10.3);
    made.frame(0.016, 10.4, 0, 1);
    expect(find(parent, 'side-toast')!.hidden).toBe(false);
  });

  it('hides what the road to the airport left on the screen', () => {
    const { parent } = stage();
    expect(find(parent, 'side-ui')!.children[0]!.textContent).toMatch(/body\.side-stage #saturday-ui[^{]*\{ display: none !important; \}/);
  });

  it('hides the button for moaning that the villa had', () => {
    const { parent } = stage();
    const style = find(parent, 'side-ui')!.children[0]!.textContent;
    expect(style).toMatch(/body\.side-stage #story-complain-btn[^{]*\{ display: none !important; \}/);
  });
});
