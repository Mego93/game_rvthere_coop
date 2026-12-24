import type { PauseView } from './pauseView';

export interface PauseOverlay {
  update(view: PauseView | null): void;
  dispose(): void;
}

// A card at the top of the screen, clear of the sticks and thumb buttons; the rest of the screen still takes the look.
const STYLE = `
#pause-card { position: fixed; top: calc(52px + var(--safe-top, 0px)); left: 50%; transform: translateX(-50%); width: max-content; max-width: min(360px, calc(100vw - 32px)); z-index: 19; display: grid; gap: 8px; justify-items: center; padding: 12px 20px; text-align: center; pointer-events: auto; touch-action: manipulation; }
#pause-card[hidden], #pause-card [hidden] { display: none; }
@media (min-height: 500px) { #pause-card { top: calc(84px + var(--safe-top, 0px)); } }
#pause-card h2 { margin: 0; font-size: 22px; color: var(--teal); }
#pause-card p { margin: 0; }
#pause-card .ui-btn { min-width: 160px; }
`;

export function createPauseOverlay(doc: Document, handlers: { onResume(): void; onPause(): void }): PauseOverlay {
  const root = doc.createElement('div');
  root.id = 'pause-card';
  root.className = 'ui-panel';
  root.setAttribute('role', 'status');
  root.hidden = true;
  const style = doc.createElement('style');
  style.textContent = STYLE;
  const title = doc.createElement('h2');
  const note = doc.createElement('p');
  const button = (id: string, label: string, className: string, onClick: () => void) => {
    const node = doc.createElement('button');
    node.id = id;
    node.type = 'button';
    node.textContent = label;
    node.className = className;
    node.addEventListener('click', onClick);
    return node;
  };
  const resume = button('pause-resume', 'Resume', 'ui-btn ui-btn-primary', handlers.onResume);
  const again = button('pause-again', 'Pause', 'ui-btn', handlers.onPause);
  root.append(title, note, resume, again);
  doc.head.append(style);
  doc.body.append(root);
  let drawn = 'null';
  return {
    update(view) {
      // Rebuilt only on change, so a click is not lost.
      const signature = JSON.stringify(view);
      if (signature === drawn) return;
      drawn = signature;
      root.hidden = view === null;
      if (!view) return;
      title.textContent = view.title;
      note.textContent = view.note ?? '';
      note.hidden = view.note === null;
      resume.hidden = !view.resume;
      again.hidden = !view.again;
    },
    dispose() {
      root.remove();
      style.remove();
    },
  };
}
