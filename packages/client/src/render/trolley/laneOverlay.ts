import { CHARACTER_NAMES, defaultAppearance, type Appearance, type CharacterId } from '@lodgy/shared';
import { facePortrait } from '../facePortraits';
import type { EdgeArrow } from './laneArrows';
import type { RunView } from './shared';

// What is written over the side view: the plane's clock, Luiz's stomach, the loudspeaker's lines and the arrows at the edges. It takes no input.

export interface LaneOverlay {
  update(view: RunView, arrows: readonly EdgeArrow[], me: CharacterId): void;
  // A line of the loudspeaker, shown for a few seconds.
  say(text: string): void;
  // Takes the line down at once.
  hush(): void;
  dispose(): void;
}

const pad = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function clockText(left: number): { time: string; label: string; late: boolean } {
  if (left > 0) return { time: pad(Math.ceil(left)), label: 'until the plane leaves', late: false };
  const late = Math.floor(-left);
  return { time: late === 0 ? '0:00' : `+${pad(late)}`, label: 'the plane is waiting', late: true };
}

export const stomachText = (nausea: number): string => (nausea >= 100 ? 'Toilet, now!' : nausea >= 75 ? 'Very green' : nausea >= 45 ? 'Queasy' : 'Fine, for now');

const SAY_SECONDS = 7;
const CSS = `
.lane-overlay{position:absolute;inset:0;pointer-events:none;overflow:hidden;font-family:"Inter Variable",system-ui,sans-serif;color:#fff;--edge-l:max(12px,env(safe-area-inset-left));--edge-r:max(12px,env(safe-area-inset-right))}
.lane-top{position:absolute;top:calc(max(10px,env(safe-area-inset-top)) + var(--lane-below,0px));left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:stretch}
.lane-chip{background:rgba(22,18,16,.78);border-radius:14px;padding:7px 14px;display:flex;flex-direction:column;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,.25)}
.lane-chip small{font-size:12px;line-height:1.25;color:#f3e3cc;white-space:nowrap}
.lane-time{font:700 26px/1.05 "Rubik Variable",system-ui,sans-serif;font-variant-numeric:tabular-nums}
.lane-chip.late .lane-time{color:#ffb35c}
.lane-stomach{min-width:148px;gap:5px}
.lane-stomach b{font:600 14px/1.1 "Rubik Variable",system-ui,sans-serif;display:flex;justify-content:space-between;gap:10px;white-space:nowrap}
.lane-stomach b span{font-weight:500;color:#f3e3cc}
.lane-bar{height:9px;border-radius:5px;background:rgba(255,255,255,.2);overflow:hidden}
.lane-bar i{display:block;height:100%;width:100%;transform-origin:left;border-radius:5px;background:#a9d65a}
.lane-tilt{position:absolute;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(300px,44vw);height:14px;border-radius:7px;background:linear-gradient(90deg,#d9503f 0 16%,#e0a53a 16% 32%,#5fbf83 32% 68%,#e0a53a 68% 84%,#d9503f 84%);box-shadow:0 2px 10px rgba(0,0,0,.35)}
.lane-tilt i{position:absolute;top:-6px;left:50%;width:8px;height:26px;margin-left:-4px;border-radius:4px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.5)}
.lane-say{position:absolute;top:calc(max(10px,env(safe-area-inset-top)) + var(--lane-below,0px) + 66px);left:50%;transform:translateX(-50%);max-width:min(560px,70vw);background:rgba(255,246,228,.95);color:#2a1d14;border-radius:12px;padding:8px 14px;font-size:15px;line-height:1.35;text-align:center;opacity:0;transition:opacity .25s}
.lane-say.on{opacity:1}
.lane-arrow{position:absolute;display:flex;align-items:center;gap:4px;transform:translateY(-50%);font:600 12px/1 "Rubik Variable",system-ui,sans-serif;text-shadow:0 1px 3px #000}
.lane-arrow.left{left:var(--edge-l)}.lane-arrow.right{right:var(--edge-r);flex-direction:row-reverse}
.lane-arrow .tip{width:0;height:0;border-block:8px solid transparent}
.lane-arrow.left .tip{border-right:11px solid #ffc93c}.lane-arrow.right .tip{border-left:11px solid #ffc93c}
.lane-arrow .face{width:38px;height:38px;border-radius:50%;background:#efdcc0 center/cover;border:2px solid #ffc93c;box-sizing:border-box;display:grid;place-items:center;color:#2a1d14;font-size:13px;text-shadow:none}
@media (max-height:480px){.lane-time{font-size:21px}.lane-chip{padding:5px 11px}.lane-say{top:calc(max(8px,env(safe-area-inset-top)) + var(--lane-below,0px) + 54px);font-size:14px}.lane-arrow .face{width:32px;height:32px}}
@media (prefers-reduced-motion:reduce){.lane-say{transition:none}}
`;

const TROLLEY_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#2a1d14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2.5v13H20"/><rect x="8.5" y="7" width="9" height="7" rx="1.5"/><circle cx="8" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>';

export function createLaneOverlay(parent: HTMLElement, appearances: Partial<Record<CharacterId, Appearance>> = {}): LaneOverlay {
  const looks = new Map<CharacterId, Appearance>();
  const lookOf = (id: CharacterId) => {
    let look = appearances[id] ?? looks.get(id);
    if (!look) looks.set(id, (look = defaultAppearance(id)));
    return look;
  };
  const root = document.createElement('div');
  root.className = 'lane-overlay';
  root.innerHTML = `<style>${CSS}</style>
<div class="lane-top"><div class="lane-chip lane-clock" role="timer"><span class="lane-time"></span><small></small></div>
<div class="lane-chip lane-stomach"><b>Luiz <span></span></b><div class="lane-bar"><i></i></div></div></div>
<div class="lane-tilt" hidden><i></i></div><div class="lane-say" role="status"></div><div class="lane-arrows"></div>`;
  parent.append(root);
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const [clock, time, label] = [find('.lane-clock'), find('.lane-time'), find('.lane-clock small')];
  const [stomach, bar, tilt, needle, said, list] = [find('.lane-stomach b span'), find('.lane-bar i'), find('.lane-tilt'), find('.lane-tilt i'), find('.lane-say'), find('.lane-arrows')];
  const arrows = new Map<string, HTMLElement>();
  let quiet: ReturnType<typeof setTimeout> | undefined;
  const write = (element: HTMLElement, text: string) => {
    if (element.textContent !== text) element.textContent = text;
  };

  return {
    update(view, edge, me) {
      const c = clockText(view.left);
      write(time, c.time);
      write(label, c.label);
      clock.classList.toggle('late', c.late);
      write(stomach, view.inside ? 'Back in a moment' : view.tipped ? 'On the floor' : stomachText(view.nausea));
      bar.style.transform = `scaleX(${Math.min(1, view.nausea / 100)})`;
      bar.style.background = view.nausea >= 75 ? '#e2705a' : view.nausea >= 45 ? '#e6c04a' : '#a9d65a';
      // Only the one who balances needs the gauge.
      tilt.hidden = me !== 'luiz' || view.inside;
      needle.style.left = `${50 + Math.max(-1, Math.min(1, view.tilt)) * 48}%`;
      const shown = new Set(edge.map((a) => a.id));
      for (const [id, element] of arrows) {
        if (shown.has(id)) continue;
        element.remove();
        arrows.delete(id);
      }
      for (const a of edge) {
        let element = arrows.get(a.id);
        if (!element) {
          element = document.createElement('div');
          element.innerHTML = '<span class="tip"></span><span class="face"></span><span class="far"></span>';
          arrows.set(a.id, element);
          list.append(element);
        }
        element.className = `lane-arrow ${a.side}`;
        element.style.top = `${(a.top * 100).toFixed(1)}%`;
        write(element.querySelector<HTMLElement>('.far')!, `${a.metres} m`);
        const face = element.querySelector<HTMLElement>('.face')!;
        if (face.dataset.done) continue;
        if (a.id === 'trolley') face.innerHTML = TROLLEY_ICON;
        else {
          const picture = facePortrait(lookOf(a.id as CharacterId));
          if (!picture) {
            write(face, CHARACTER_NAMES[a.id as CharacterId]!.slice(0, 2));
            continue;
          }
          face.textContent = '';
          face.style.backgroundImage = `url(${picture})`;
        }
        face.dataset.done = '1';
      }
    },
    say(text) {
      write(said, text);
      said.classList.add('on');
      clearTimeout(quiet);
      quiet = setTimeout(() => said.classList.remove('on'), SAY_SECONDS * 1000);
    },
    hush() {
      clearTimeout(quiet);
      said.classList.remove('on');
    },
    dispose() {
      clearTimeout(quiet);
      root.remove();
      arrows.clear();
    },
  };
}
