import type { SaturdayModel } from './saturdayModel';

export interface SaturdayUi {
  update(model: SaturdayModel | null): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

// Under the day's goal and clock, which keep the top.
const STYLE = `
#saturday-ui { position: fixed; z-index: 9; pointer-events: none; user-select: none; left: 50%; top: calc(80px + var(--safe-top)); transform: translateX(-50%); width: max-content; max-width: min(420px, calc(100vw - 260px)); box-sizing: border-box; padding: 4px 16px; text-align: center; background: var(--glass-strong); border: solid var(--hud); border-width: 2px 0; border-radius: 8px; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 12px/1.3 var(--font-text); font-variant-numeric: tabular-nums; }
#saturday-ui[hidden] { display: none !important; }
#saturday-ui b { display: block; font: 700 14px/1.3 var(--font-display); color: var(--hud); }
#saturday-ui.urgent { border-color: var(--glass-bad); }
#saturday-ui.urgent b { color: var(--glass-bad); font-size: 18px; }
/* A phone keeps the line alone, and the title only for the warning: the middle of the screen is the view. */
#saturday-ui.touch { top: calc(142px + var(--safe-top)); }
#saturday-ui.touch b { display: none; }
#saturday-ui.touch.urgent b { display: block; }
/* On the road no buttons sit under the clock, and the middle shows the way. */
#saturday-ui.touch.road { top: calc(56px + var(--safe-top)); }
`;

export function createSaturdayUi(doc: Document, opts: { touch: boolean; road: boolean }): SaturdayUi {
  const root = doc.createElement('div');
  root.id = 'saturday-ui';
  root.classList.toggle('touch', opts.touch);
  root.classList.toggle('road', opts.road);
  root.hidden = true;
  const style = doc.createElement('style');
  style.textContent = STYLE;
  const title = doc.createElement('b');
  const line = doc.createElement('div');
  root.append(title, line);
  doc.head.append(style);
  doc.body.append(root);
  let model: SaturdayModel | null = null;
  let visible = true;
  const show = () => (root.hidden = !model || !visible);
  return {
    update(next) {
      model = next;
      if (next) {
        if (title.textContent !== next.title) title.textContent = next.title;
        if (line.textContent !== next.line) line.textContent = next.line;
        root.classList.toggle('urgent', next.urgent);
      }
      show();
    },
    setVisible(on) {
      visible = on;
      show();
    },
    dispose() {
      root.remove();
      style.remove();
    },
  };
}
