import type { GymView } from './dayView';

// Tuesday at the villa: the gym's score, the pool's line and the water on the screen after a splash.
export interface DayHud {
  update(gym: GymView | null, pool: string | null): void;
  splash(): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

const STYLE = `
#day-hud { position: fixed; inset: 0; z-index: 7; pointer-events: none; user-select: none; -webkit-user-select: none; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 13px/1.3 var(--font-text); }
#day-hud[hidden], #day-hud [hidden] { display: none !important; }
#day-card { position: absolute; left: 50%; top: calc(var(--v) * 15 + var(--safe-top)); transform: translateX(-50%); padding: 4px 16px; text-align: center; white-space: nowrap; background: var(--hud-box); border: solid var(--hud); border-width: 0 2px; }
#day-card b { display: block; font: 700 18px/1.2 var(--font-display); color: var(--hud); }
#day-hud.touch #day-card { top: calc(142px + var(--safe-top)); padding: 2px 10px; font-size: 11px; }
#day-hud.touch #day-card b { font-size: 14px; }
#day-wet { position: absolute; inset: 0; overflow: hidden; }
#day-wet i { position: absolute; border-radius: 50% 50% 50% 50% / 40% 40% 60% 60%; background: radial-gradient(circle at 35% 30%, rgba(255,255,255,0.85), rgba(180,225,245,0.25) 45%, rgba(120,180,220,0.4) 70%, rgba(255,255,255,0.15)); box-shadow: 0 2px 4px rgba(0,30,60,0.35); animation: day-drop 2.6s ease-in forwards; }
@keyframes day-drop { 0% { opacity: 0; transform: scale(0.6); } 8% { opacity: 1; transform: none; } 60% { opacity: 0.9; transform: translateY(14px) scaleY(1.15); } 100% { opacity: 0; transform: translateY(40px) scaleY(1.3); } }
@media (prefers-reduced-motion: reduce) { #day-wet i { animation-duration: 1s; } }
`;

const DROPS = 26;
const WET_MS = 2800;

export function createDayHud(doc: Document, opts: { touch: boolean }): DayHud {
  const root = doc.createElement('div');
  root.id = 'day-hud';
  root.classList.toggle('touch', opts.touch);
  const style = doc.createElement('style');
  style.textContent = STYLE;
  const card = doc.createElement('div');
  card.id = 'day-card';
  card.hidden = true;
  const total = doc.createElement('b');
  const line = doc.createElement('span');
  card.append(total, line);
  const wet = doc.createElement('div');
  wet.id = 'day-wet';
  root.append(style, wet, card);
  doc.body.append(root);
  let shown = '';
  let timer: ReturnType<typeof setTimeout> | null = null;

  return {
    update(gym, pool) {
      const key = JSON.stringify([gym?.total, gym?.own, pool]);
      if (key === shown) return;
      shown = key;
      card.hidden = !gym && !pool;
      total.textContent = gym?.total ?? '';
      total.hidden = !gym;
      line.textContent = gym?.own ?? pool ?? '';
    },
    splash() {
      wet.replaceChildren();
      for (let i = 0; i < DROPS; i++) {
        const drop = doc.createElement('i');
        const size = 8 + Math.random() ** 2 * 46;
        drop.style.cssText = `left:${Math.random() * 96}%;top:${Math.random() * 88}%;width:${size}px;height:${size * 1.2}px;animation-delay:${Math.random() * 0.15}s`;
        wet.append(drop);
      }
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => wet.replaceChildren(), WET_MS);
    },
    setVisible: (visible) => void (root.hidden = !visible),
    dispose() {
      if (timer !== null) clearTimeout(timer);
      root.remove();
    },
  };
}
