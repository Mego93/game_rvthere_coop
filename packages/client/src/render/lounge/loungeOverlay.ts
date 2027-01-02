import { CHARACTER_NAMES, type CharacterId, LOUNGE_APP, LOUNGE_POSE_NAMES, LOUNGE_POSE_WITHIN, LOUNGE_TITLES, type LoungeChoice, type LoungeRole, type LoungeView } from '@lodgy/shared';

// What is written over the lounge: the video and its score, the likes, the caption, what I can do, the loudspeaker, and the star's three buttons.

export interface LoungeOverlayOptions {
  me: CharacterId;
  // Seconds, on a clock that stands still while the game does.
  now(): number;
  // Asked before a pose counts as answered.
  canPose(): boolean;
  // `took` is the time from seeing the pose asked to choosing it, measured here.
  onPose?: (choice: LoungeChoice, took: number) => void;
}

export interface LoungeOverlay {
  update(view: LoungeView): void;
  dispose(): void;
}

export const clockText = (seconds: number): string => `0:${String(Math.max(0, Math.ceil(seconds))).padStart(2, '0')}`;

export const titleText = (view: LoungeView): string => (view.video ? LOUNGE_TITLES[view.video.kind] : view.phase === 'slide' || view.phase === 'done' ? 'Boarding' : 'The lounge');

export const likesLabel = (likes: number): string => `${likes.toLocaleString('en-GB')} ${likes === 1 ? 'like' : 'likes'}`;

const COUNT_SECONDS = 1.5;
export function countedLikes(likes: number, elapsed: number): number {
  const t = Math.min(1, Math.max(0, elapsed / COUNT_SECONDS));
  return Math.round(likes * (1 - (1 - t) ** 3));
}

export function roleOf(view: LoungeView, me: CharacterId): LoungeRole {
  return view.friends.find((f) => f.id === me)?.role ?? 'free';
}

export function hintText(view: LoungeView, me: CharacterId): string {
  if (view.phase === 'intro') return 'The videos are about to start';
  if (view.phase === 'slide' || view.phase === 'done') return me === 'luiz' ? 'Sleep. It is allowed now.' : 'Time to board';
  if (view.phase === 'likes') return '';
  const star = view.video ? CHARACTER_NAMES[view.video.star] : '';
  const role = roleOf(view, me);
  if (role === 'star') return 'Strike the pose that lights up';
  if (role === 'film') return `Move to keep ${star} in the picture`;
  if (role === 'light') return `Stay near ${star}. Use puts the light down`;
  if (me === 'luiz') return view.score.leaned ? 'You have complained. Well done.' : 'Use to lean in and complain';
  return view.picture.by === 'stand' ? 'Use: the phone films, the lamp lights' : 'Carry the light, or stand before passers-by';
}

const CSS = `
.lounge-overlay{position:absolute;inset:0;pointer-events:none;overflow:hidden;font-family:"Inter Variable",system-ui,sans-serif;color:#fff;--top:max(10px,env(safe-area-inset-top),calc(var(--lane-below,0px) + 6px));--bottom:max(10px,env(safe-area-inset-bottom))}
.lounge-overlay [hidden]{display:none!important}
.lounge-top{position:absolute;top:var(--top);left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:stretch}
.lounge-chip{background:rgba(22,18,16,.8);border-radius:14px;padding:7px 14px;display:flex;flex-direction:column;justify-content:center;gap:5px;box-shadow:0 2px 10px rgba(0,0,0,.25)}
.lounge-chip small{font-size:12px;line-height:1.25;color:#f3e3cc;white-space:nowrap}
.lounge-title{font:700 19px/1.1 "Rubik Variable",system-ui,sans-serif;white-space:nowrap;font-variant-numeric:tabular-nums}
.lounge-score{min-width:170px}
.lounge-score b{font:600 14px/1.1 "Rubik Variable",system-ui,sans-serif;display:flex;justify-content:space-between;gap:10px;font-variant-numeric:tabular-nums}
.lounge-bar{height:9px;border-radius:5px;background:rgba(255,255,255,.2);overflow:hidden}
.lounge-bar i{display:block;height:100%;transform-origin:left;border-radius:5px;background:#ffc93c}
.lounge-line{position:absolute;left:50%;transform:translateX(-50%);width:max-content;max-width:min(620px,86vw);background:rgba(255,246,228,.95);color:#2a1d14;border-radius:12px;padding:6px 14px;font-size:15px;line-height:1.35;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.2)}
.lounge-caption{top:calc(var(--top) + 66px)}
.lounge-speaker{top:calc(var(--top) + 66px);background:#ffe2a8;font-weight:600}
.lounge-likes{position:absolute;top:calc(var(--top) + 66px);left:50%;transform:translateX(-50%);width:min(360px,80vw);box-sizing:border-box;background:rgba(255,251,242,.98);color:#2a1d14;border-radius:18px;padding:12px 18px 14px;box-shadow:0 8px 30px rgba(0,0,0,.35);text-align:center}
.lounge-likes .app{font:italic 800 18px/1 "Rubik Variable",system-ui,sans-serif;color:#b03a72}
.lounge-likes .count{font:800 34px/1.15 "Rubik Variable",system-ui,sans-serif;font-variant-numeric:tabular-nums;margin:4px 0}
.lounge-likes .count::before{content:"\\2665  ";color:#e2483d}
.lounge-likes p{margin:0;font-size:14px;line-height:1.35}
.lounge-likes small{display:block;font-size:12px;color:#7a6656}
.lounge-hint{position:absolute;bottom:var(--bottom);left:50%;transform:translateX(-50%);width:max-content;max-width:min(420px,56vw);background:rgba(22,18,16,.8);border-radius:12px;padding:6px 12px;font-size:13px;line-height:1.3;text-align:center}
.lounge-poses{position:absolute;bottom:var(--bottom);left:50%;transform:translateX(-50%);display:flex;gap:8px;pointer-events:auto}
.lounge-poses:not([hidden])~.lounge-hint{bottom:calc(var(--bottom) + 72px)}
.lounge-pose{min-width:142px;white-space:nowrap;height:62px;border:3px solid transparent;border-radius:16px;background:rgba(22,18,16,.82);color:#fff;font:600 16px/1.15 "Rubik Variable",system-ui,sans-serif;display:flex;align-items:center;gap:8px;padding:0 10px;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;text-align:left}
.lounge-pose span{flex:1}
.lounge-pose .key{position:relative;width:30px;height:30px;flex:none;display:grid;place-items:center;font-size:13px}
.lounge-pose .key svg{position:absolute;inset:0;transform:rotate(-90deg)}
.lounge-pose .key circle{fill:none;stroke-width:3.5}
.lounge-pose .key .track{stroke:rgba(255,255,255,.22)}
.lounge-pose .key .time{stroke:#2a1d14;opacity:0;stroke-dasharray:82;}
.lounge-pose.wanted{background:#ffc93c;color:#2a1d14;border-color:#fff;transform:translateY(-4px)}
.lounge-pose.wanted .time{opacity:1}
.lounge-pose.wanted .track{stroke:rgba(42,29,20,.2)}
.lounge-pose.good{background:#5fbf83;color:#12301f}
.lounge-pose.bad{background:#e2705a;color:#2a0f09}
.lounge-poses.waiting .lounge-pose:not(.wanted):not(.good):not(.bad){opacity:.78}
@media (max-height:480px){.lounge-overlay.moaning .lounge-caption{visibility:hidden}.lounge-title{font-size:16px}.lounge-chip{padding:5px 11px}.lounge-caption,.lounge-speaker,.lounge-likes{top:calc(var(--top) + 54px)}.lounge-line{font-size:14px}.lounge-pose{min-width:132px;height:52px;font-size:15px}.lounge-poses:not([hidden])~.lounge-hint{bottom:calc(var(--bottom) + 60px)}.lounge-likes .count{font-size:28px}}
@media (prefers-reduced-motion:reduce){.lounge-pose.wanted{transform:none}}
`;

export function createLoungeOverlay(parent: HTMLElement, options: LoungeOverlayOptions): LoungeOverlay {
  const root = document.createElement('div');
  root.className = 'lounge-overlay';
  const button = (i: number) => `<button type="button" class="lounge-pose" data-choice="${i}"><i class="key"><svg viewBox="0 0 30 30"><circle class="track" cx="15" cy="15" r="13"/><circle class="time" cx="15" cy="15" r="13"/></svg>${i + 1}</i><span></span></button>`;
  root.innerHTML = `<style>${CSS}</style>
<div class="lounge-top"><div class="lounge-chip lounge-clock" role="timer"><span class="lounge-title"></span><small></small></div>
<div class="lounge-chip lounge-score"><b>Score <span></span></b><div class="lounge-bar"><i></i></div></div></div>
<div class="lounge-line lounge-caption" hidden></div><div class="lounge-line lounge-speaker" role="status" hidden></div>
<div class="lounge-likes" role="status" hidden><div class="app">${LOUNGE_APP}</div><div class="count"></div><p></p><small></small></div>
<div class="lounge-poses" data-low hidden>${[0, 1, 2].map(button).join('')}</div>
<div class="lounge-hint" data-low hidden></div>`;
  parent.append(root);
  const find = <T extends Element = HTMLElement>(selector: string) => root.querySelector(selector) as unknown as T;
  const [title, sub, scoreChip, score, bar] = [find('.lounge-title'), find('.lounge-clock small'), find('.lounge-score'), find('.lounge-score b span'), find('.lounge-bar i')];
  const [caption, speaker, likes, count, comment, total] = [find('.lounge-caption'), find('.lounge-speaker'), find('.lounge-likes'), find('.lounge-likes .count'), find('.lounge-likes p'), find('.lounge-likes small')];
  const [poses, hint] = [find('.lounge-poses'), find('.lounge-hint')];
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('.lounge-pose')];
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const write = (element: Element, text: string) => {
    if (element.textContent !== text) element.textContent = text;
  };

  // The ask on screen: when it was first seen here, and whether it has been answered.
  let ask: { n: number; video: number; at: number; done: boolean } | null = null;
  let likedSince: { index: number; at: number } | null = null;

  const choose = (choice: LoungeChoice) => {
    if (!ask || ask.done || poses.hidden || !options.canPose()) return;
    ask.done = true;
    options.onPose?.(choice, options.now() - ask.at);
  };
  for (const b of buttons) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      choose(Number(b.dataset.choice) as LoungeChoice);
    });
    // Enter and space on a focused button.
    b.addEventListener('click', (e) => e.detail === 0 && choose(Number(b.dataset.choice) as LoungeChoice));
  }
  const keyed = (e: KeyboardEvent) => {
    const field = ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as Element | null)?.tagName ?? '');
    if (field || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    const n = i >= 0 ? i : ['Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code);
    if (n >= 0 && !e.repeat) choose(n as LoungeChoice);
  };
  addEventListener('keydown', keyed);

  return {
    update(view) {
      const video = view.video;
      write(title, titleText(view));
      const filming = view.phase === 'video' && video !== null;
      write(sub, filming ? `${CHARACTER_NAMES[video.star]} is live · ${clockText(view.left)}` : view.phase === 'intro' ? `starts in ${clockText(view.left)}` : view.phase === 'likes' ? 'posted' : 'Lodgy Air');
      scoreChip.hidden = !filming;
      if (filming) {
        write(score, `${view.score.score}`);
        bar.style.transform = `scaleX(${view.score.score / 100})`;
      }

      const posted = view.phase === 'likes' ? view.results.at(-1) : undefined;
      likes.hidden = !posted;
      if (posted) {
        if (likedSince?.index !== view.results.length) likedSince = { index: view.results.length, at: options.now() };
        write(count, likesLabel(reduced ? posted.likes : countedLikes(posted.likes, options.now() - likedSince.at)));
        write(comment, `“${posted.comment}”`);
        write(total, `${CHARACTER_NAMES[posted.star]} · ${LOUNGE_TITLES[posted.kind]} · ${posted.score} %`);
      }

      speaker.hidden = view.loudspeaker === null;
      write(speaker, view.loudspeaker ?? '');
      caption.hidden = !filming;
      // On a phone Luiz's bubble stands where the caption is.
      root.classList.toggle('moaning', view.luiz.says !== null);
      write(caption, filming ? video.caption : '');

      const mine = filming && video.star === options.me;
      poses.hidden = !mine;
      if (!mine) ask = null;
      else {
        const asked = view.asked;
        if (asked && (ask?.n !== asked.n || ask.video !== video.index)) ask = { n: asked.n, video: video.index, at: options.now(), done: false };
        const wanted = asked && !ask?.done ? asked.choice : null;
        poses.classList.toggle('waiting', wanted === null);
        buttons.forEach((b, i) => {
          write(b.querySelector('span')!, LOUNGE_POSE_NAMES[video.kind][i]!);
          b.classList.toggle('wanted', wanted === i);
          b.classList.toggle('good', view.posed?.choice === i && view.posed.good);
          b.classList.toggle('bad', view.posed?.choice === i && !view.posed.good);
          if (wanted === i) b.querySelector<SVGCircleElement>('.time')!.style.strokeDashoffset = `${82 * (1 - Math.min(1, asked!.left / LOUNGE_POSE_WITHIN))}`;
        });
      }

      const text = hintText(view, options.me);
      hint.hidden = text === '' || mine;
      write(hint, text);
    },
    dispose() {
      removeEventListener('keydown', keyed);
      root.remove();
    },
  };
}
