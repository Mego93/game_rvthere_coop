// Sizes follow --v (a 1080th of a wide screen is 0.0926 of it), between the 375 px phone and 1080 px.
export const STYLE = `
#hud { position: fixed; inset: 0; z-index: 5; box-sizing: border-box; padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left); pointer-events: none; user-select: none; -webkit-user-select: none; color: var(--hud); text-shadow: var(--hud-text-shadow); font: 700 13px/1.2 var(--font-display); font-variant-numeric: tabular-nums; }
#hud[hidden], #hud [hidden] { display: none !important; }
#hud svg.ico, #hud .item svg { display: block; width: 100%; height: auto; }
#hud-shade-top, #hud-shade-bottom { position: absolute; left: 0; right: 0; }
#hud-shade-top { top: 0; height: max(60px, calc(var(--v) * 11.1)); background: linear-gradient(var(--hud-shade), transparent); }
#hud-shade-bottom { bottom: 0; height: max(90px, calc(var(--v) * 15.7)); background: linear-gradient(transparent, var(--hud-shade) 65%); }

#hud #hud-minimap { position: absolute; top: calc(var(--hud-margin) + var(--safe-top)); left: calc(var(--hud-margin) + var(--safe-left)); width: var(--hud-radar); height: var(--hud-radar); overflow: visible; filter: drop-shadow(0 1px 3px var(--glass-halo)); }
#hud-minimap .back { fill: var(--hud-radar-back); }
#hud-minimap .ring { fill: none; stroke: var(--hud); stroke-width: 3; }
#hud-minimap .notch { fill: var(--hud); stroke: var(--hud-ink); stroke-width: 2; }
#hud-minimap .route { fill: none; stroke: var(--hud-route); stroke-width: 12; stroke-linejoin: round; stroke-linecap: round; }
#hud-minimap .self, #hud-minimap path.vehicle { fill: var(--hud); stroke: var(--hud-ink); stroke-width: 2.5; }
#hud-minimap rect.vehicle { fill: var(--hud); stroke: var(--hud-ink); stroke-width: 2; }
#hud-minimap .player { fill: var(--glass-good); stroke: var(--hud-ink); stroke-width: 2; }
#hud-minimap .enemy { fill: var(--glass-bad); stroke: var(--hud-ink); stroke-width: 2; }
#hud-minimap .traffic { fill: var(--glass-info); stroke: var(--hud-ink); stroke-width: 1.5; }
#hud-minimap .restaurant { fill: var(--hud); stroke: var(--on-glass); stroke-width: 3; }
#hud-minimap .stop-fuel { fill: var(--stop-fuel); }
#hud-minimap .stop-garage { fill: var(--stop-garage); }
#hud-minimap .item { stroke: var(--glass-halo); stroke-width: 1.5; }
#hud-minimap .item.jerrycan { fill: var(--item-jerrycan); }
#hud-minimap .item.toolbox { fill: var(--item-toolbox); }
#hud-minimap .item.healthKit { fill: var(--item-health); }
#hud-minimap .item.tajine { fill: var(--item-tajine); }
#hud-minimap .item.treedent { fill: var(--item-treedent); }
#hud-minimap .item.fromageBlanc { fill: var(--item-fromage); }
#hud-minimap .item.kokeZero { fill: var(--item-koke); }
#hud-minimap .item.ammo, #hud-minimap .item.gun { fill: var(--item-ammo); }
#hud-minimap .finish { fill: var(--finish-a); stroke: var(--finish-b); stroke-width: 3; }
#hud-minimap .checkpoint { fill: none; stroke: var(--on-glass); stroke-width: 3; }
#hud-minimap .checkpoint.reached { opacity: 0.3; }
#hud-place { position: absolute; top: calc(var(--hud-margin) + var(--hud-radar) + 8px + var(--safe-top)); left: calc(var(--hud-margin) + var(--safe-left)); width: var(--hud-radar); text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: clamp(11px, calc(var(--v) * 2.2), 24px); }

#hud-team { position: absolute; top: calc(8px + var(--safe-top)); left: 50%; transform: translateX(-50%); display: flex; gap: clamp(1px, calc(var(--v) * 0.37), 4px); align-items: flex-start; color: var(--on-glass); }
#hud-team .side { display: flex; gap: inherit; width: calc(3 * var(--hud-face) + 2 * clamp(1px, calc(var(--v) * 0.37), 4px)); }
#hud-team .side.left { justify-content: flex-end; }
#hud-team .face { width: var(--hud-face); text-align: center; background: linear-gradient(var(--hud-box), transparent); }
#hud-team .picture { position: relative; box-sizing: border-box; width: var(--hud-face); height: calc(var(--hud-face) * 0.92); border: 2px solid var(--glass-line); background: var(--own, var(--hud-face-empty)); overflow: hidden; }
#hud-team .self .picture { border-color: var(--hud); }
#hud-team img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; background: var(--hud-face-back); }
#hud-team .initial { color: var(--hud-ink); text-shadow: none; display: grid; place-items: center; height: 100%; font-size: calc(var(--hud-face) * 0.45); }
#hud-team b { display: block; height: clamp(3px, calc(var(--v) * 0.37), 4px); margin: 2px 0 3px; background: var(--glass-track); }
#hud-team b i { display: block; height: 100%; background: var(--on-glass); transform-origin: left; }
#hud-team b i.low { background: var(--glass-bad); }
#hud-team .name { display: block; font: 600 clamp(8.5px, calc(var(--v) * 1.2), 13px)/1.3 var(--font-text); letter-spacing: -0.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#hud-team .down img, #hud-team .down .initial { filter: grayscale(1) brightness(0.45); }
#hud-team .down .name { color: var(--glass-bad); font-weight: 700; }
#hud-team .away { opacity: 0.4; }
#hud-team .centre { width: max(74px, calc(var(--v) * 14)); align-self: stretch; text-align: center; background: linear-gradient(var(--hud-box), transparent); padding-top: clamp(2px, calc(var(--v) * 0.74), 8px); }
#hud-clock { font-size: clamp(17px, calc(var(--v) * 3.9), 42px); line-height: 1; white-space: nowrap; }
#hud-sub { margin-top: 0.4em; color: var(--hud); font-size: clamp(9px, calc(var(--v) * 1.57), 17px); text-transform: uppercase; white-space: pre; }
#hud-sub.warn { color: var(--glass-bad); }

#hud-feed { position: absolute; top: calc(var(--hud-margin) + var(--safe-top)); right: calc(var(--hud-margin) + var(--safe-right)); display: grid; justify-items: end; gap: 0.35em; color: var(--on-glass); font: 700 clamp(12px, calc(var(--v) * 1.76), 19px)/1.4 var(--font-text); }
#hud-feed .line { display: flex; gap: 0.4em; white-space: nowrap; padding: 0 0.5em 0 2em; margin-right: -0.5em; background: linear-gradient(90deg, transparent, var(--hud-box) 2em); }
#hud-feed .friend { color: var(--glass-good); }
#hud-feed .enemy { color: var(--glass-bad); }

#hud-cash { position: absolute; left: calc(var(--hud-margin) + var(--safe-left)); bottom: calc(var(--hud-margin) + var(--safe-bottom)); display: flex; align-items: baseline; gap: 0.25em; font-size: var(--hud-cash); line-height: 1; white-space: nowrap; }
#hud-cash .key { color: var(--glass-good); font-size: 0.7em; }
#hud-health { position: absolute; right: calc(50% + var(--v) * 25); bottom: calc(var(--hud-margin) + var(--safe-bottom) - 4px); display: flex; align-items: center; gap: clamp(6px, calc(var(--v) * 1.6), 18px); }
#hud-health .hp { font-size: var(--hud-num); line-height: 1; text-align: center; min-width: 1.8em; }
#hud-health .underline { height: clamp(3px, calc(var(--v) * 0.46), 5px); margin-top: 4px; background: var(--glass-track); }
#hud-health .underline i { display: block; height: 100%; background: var(--hud); transform-origin: left; }
#hud-health.low .hp { color: var(--glass-bad); }
#hud-health.low .underline i { background: var(--glass-bad); animation: hud-pulse 1.2s ease-in-out infinite; }
#hud-shield { display: flex; align-items: center; gap: 4px; font-size: calc(var(--hud-num) * 0.58); }
#hud-shield span:first-child { width: 0.9em; }
#hud-combat { position: absolute; right: calc(50% + var(--v) * 25); bottom: calc(var(--hud-margin) + var(--safe-bottom) + var(--hud-num) + 14px); display: flex; gap: 10px; font-size: clamp(11px, calc(var(--v) * 2), 22px); }
#hud-combat .chip { display: flex; align-items: center; gap: 4px; }
#hud-combat .chip > span:first-child { width: 1.5em; }
#hud-combat .chip.treedent { color: var(--item-treedent); }
#hud-combat .chip.koke { color: var(--item-koke); }
@keyframes hud-pulse { 0%, 100% { opacity: 0.6; } 50% { opacity: 1; } }

#hud-emblem { position: absolute; left: 50%; bottom: calc(8px + var(--safe-bottom)); transform: translateX(-50%); width: clamp(34px, calc(var(--v) * 7.8), 84px); aspect-ratio: 1; }
#hud-emblem::before { content: ''; position: absolute; left: 50%; top: 50%; width: calc(var(--v) * 42.6); height: 2px; transform: translate(-50%, -50%); background: linear-gradient(90deg, transparent, var(--hud), transparent); }
#hud-emblem svg { position: relative; display: block; width: 100%; height: 100%; filter: drop-shadow(0 1px 3px var(--glass-halo)); }
#hud-emblem .disc { fill: var(--hud-ink); stroke: var(--hud); stroke-width: 3; }
#hud-emblem .star { fill: none; stroke: var(--hud); stroke-width: 3; stroke-linejoin: round; }
#hud-emblem .dot { fill: var(--hud); }
#hud-emblem text { fill: var(--hud); font: 700 44px var(--font-display); }
#hud-emblem.riding .star, #hud-emblem.riding .dot, #hud-emblem:not(.riding) text { display: none; }

#hud-ammo, #hud-dashboard { position: absolute; left: calc(50% + var(--v) * 30.5); bottom: calc(var(--hud-margin) + var(--safe-bottom)); font-size: calc(var(--hud-num) * 1.06); line-height: 1; white-space: nowrap; }
#hud-ammo.low { color: var(--glass-bad); }
#hud-dashboard .unit { margin-left: 0.3em; font-size: 0.47em; }
#hud-vehicle { position: absolute; left: calc(50% + var(--v) * 50); bottom: calc(var(--hud-margin) + var(--safe-bottom)); color: var(--on-glass); font-size: clamp(10px, calc(var(--v) * 1.76), 19px); line-height: 1.5; white-space: nowrap; text-transform: uppercase; }
#hud-vehicle b { color: var(--hud); }
#hud-vehicle .low b { color: var(--glass-bad); }
#hud-seat { opacity: 0.75; }

#hud-slots { position: absolute; right: calc(var(--hud-margin) + var(--safe-right)); bottom: calc(var(--v) * 11 + var(--safe-bottom)); display: grid; justify-items: end; gap: clamp(6px, calc(var(--v) * 1.5), 16px); }
#hud-slots::before { content: ''; position: absolute; z-index: -1; inset: -12px calc(-1 * var(--hud-margin)) -12px -40px; background: radial-gradient(farthest-side at 75% 50%, var(--hud-box), transparent); }
#hud-slots .item { display: flex; align-items: flex-start; gap: clamp(6px, calc(var(--v) * 1.5), 16px); opacity: 0.65; }
#hud-slots .item.selected { opacity: 1; }
#hud-slots .item > div { display: grid; justify-items: end; }
#hud-slots .picture { width: clamp(34px, calc(var(--v) * 6.6), 72px); aspect-ratio: 64 / 44; filter: drop-shadow(0 1px 2px var(--glass-halo)); }
#hud-slots .selected .picture { width: clamp(52px, calc(var(--v) * 10.2), 110px); }
#hud-slots .empty { opacity: 0.3; }
#hud-slots .empty .picture { border: 1px dashed currentColor; box-sizing: border-box; aspect-ratio: auto; height: calc(var(--v) * 3); min-height: 16px; }
#hud-slots .label { color: var(--on-glass); font-size: clamp(11px, calc(var(--v) * 1.57), 17px); }
#hud-slots .key { min-width: 0.7em; color: var(--on-glass); font-size: clamp(10px, calc(var(--v) * 1.48), 16px); }

#hud-crosshair { position: absolute; left: 50%; top: 50%; width: 0; height: 0; color: var(--hud-cross); }
#hud-crosshair i { position: absolute; background: currentColor; box-shadow: 0 0 2px var(--glass-halo); }
#hud-crosshair i:nth-child(1), #hud-crosshair i:nth-child(2) { width: 2px; height: 8px; left: -1px; }
#hud-crosshair i:nth-child(3), #hud-crosshair i:nth-child(4) { width: 8px; height: 2px; top: -1px; }
#hud-crosshair i:nth-child(1) { bottom: 1px; }
#hud-crosshair i:nth-child(2) { top: 1px; }
#hud-crosshair i:nth-child(3) { right: 1px; }
#hud-crosshair i:nth-child(4) { left: 1px; }
#hud-crosshair.open i:nth-child(1) { bottom: 5px; }
#hud-crosshair.open i:nth-child(2) { top: 5px; }
#hud-crosshair.open i:nth-child(3) { right: 5px; }
#hud-crosshair.open i:nth-child(4) { left: 5px; }

#hud-message { position: absolute; left: 50%; bottom: calc(var(--v) * 26 + var(--safe-bottom)); transform: translateX(-50%); display: grid; justify-items: center; gap: 4px; width: max-content; max-width: 62vw; color: var(--on-glass); text-align: center; font: 700 clamp(12px, calc(var(--v) * 2.04), 22px)/1.35 var(--font-text); }
#hud-prompt { display: grid; justify-items: center; gap: 4px; }
#hud-prompt-text, #hud-seat-toast { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 18px; box-sizing: border-box; padding: 0.5em 2em; background: var(--hud-box); border: solid var(--hud); border-width: 0 2px; white-space: pre-wrap; }
#hud-prompt-text:empty { display: none; }
#hud-prompt-text .part { display: inline-flex; align-items: center; gap: 8px; }
#hud-prompt-text .keycap { display: inline-grid; place-items: center; min-width: 1.6em; height: 1.6em; box-sizing: border-box; padding: 0 0.3em; background: var(--hud); color: var(--hud-ink); text-shadow: none; font: 700 0.85em var(--font-display); }
#hud-prompt-text .keycap svg { width: 1.3em; height: 1.3em; }
#hud-prompt-text .keycap.hold { box-shadow: 0 0 0 2px var(--hud-ink), 0 0 0 3px var(--hud); margin: 3px; }
#hud-prompt-hold { width: 160px; height: 5px; background: var(--glass-track); }
#hud-prompt-hold i { display: block; height: 100%; background: var(--hud); transform-origin: left; }

#hud-downed { position: absolute; left: 0; right: 0; top: 40%; width: max-content; margin: 0 auto; padding: 8px 32px; font-size: 22px; color: var(--glass-bad); background: var(--hud-box); border: solid var(--glass-bad); border-width: 0 2px; }
#hud .marker { position: absolute; transform: translate(-50%, -100%); display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; font-size: 12px; white-space: nowrap; color: var(--on-glass); background: var(--hud-box); border-bottom: 2px solid var(--glass-bad); }

#scoreboard { position: absolute; left: 50%; top: calc(var(--v) * 15 + var(--safe-top)); transform: translateX(-50%); box-sizing: border-box; width: min(760px, 70vw); max-height: 68vh; overflow: hidden; padding: 1em 1.4em; color: var(--on-glass); background: var(--hud-box-solid); border-top: 3px solid var(--hud); font: 600 clamp(12px, calc(var(--v) * 1.7), 18px)/1.3 var(--font-text); }
#scoreboard h2 { margin: 0 0 0.5em; color: var(--hud); font: 700 1.3em var(--font-display); }
#scoreboard .row { display: grid; grid-template-columns: minmax(34%, 2.6fr) repeat(4, minmax(0, 1fr)) minmax(0, 1.5fr) minmax(0, 0.9fr); align-items: center; gap: 0.5em; padding: 0.25em 0.4em; border-bottom: 1px solid var(--glass-faint); }
#scoreboard .no-cash .row { grid-template-columns: minmax(34%, 2.6fr) repeat(4, minmax(0, 1fr)) minmax(0, 0.9fr); }
#scoreboard .row > span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; text-align: right; }
#scoreboard .row > .who { display: flex; align-items: center; gap: 0.5em; text-align: left; }
#scoreboard .who i { flex: none; width: 1.6em; height: 1.6em; background: var(--hud-face-back) center / cover; }
#scoreboard .who b { overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
#scoreboard .head { color: var(--hud); text-transform: uppercase; }
#scoreboard .head > span, #scoreboard .head b { font-size: 0.8em; }
#scoreboard .self { background: var(--glass-faint); color: var(--hud); }
#scoreboard ul { margin: 0.8em 0 0; padding: 0; list-style: none; display: grid; gap: 0.15em; }
#scoreboard li.done { opacity: 0.6; text-decoration: line-through; }
#scoreboard li.missed { color: var(--glass-bad); }
#scoreboard li.skipped { opacity: 0.5; }
#scoreboard .note { margin-top: 0.8em; font-size: 0.85em; opacity: 0.8; white-space: pre-wrap; }
body.board-open #chat-toasts, body.board-open #touch-view, body.board-open #story-buttons { display: none !important; }
#hud.touch.board #hud-feed, #hud.touch.board #hud-emblem, #hud.touch.board #hud-ammo, #hud.touch.board #hud-dashboard, #hud.touch.board #hud-vehicle { display: none !important; }
#hud.board #hud-message, #hud.board #hud-crosshair, #hud.board #hud-downed, #hud.board .marker { display: none !important; }

#hud.touch #hud-minimap { width: 96px; height: 96px; }
#hud.touch #hud-place { top: calc(104px + var(--safe-top)); width: 96px; font-size: 11px; line-height: 1.1; white-space: normal; max-height: 2.2em; }
#hud.touch #hud-team { top: calc(6px + var(--safe-top)); gap: 0; --hud-face: 34px; pointer-events: auto; touch-action: none; }
#hud.touch #hud-team .side { width: 100px; gap: 0; }
#hud.touch #hud-team .face + .face { margin-left: -1px; }
#hud.touch #hud-team .name { display: none; }
#hud.touch #hud-team .down .name { display: block; font-size: 11px; }
#hud.touch #hud-team { min-height: 44px; }
#hud.touch #hud-team .centre { width: 52px; padding-top: 4px; }
#hud.touch #hud-clock { font-size: 15px; }
#hud.touch #hud-sub { font-size: 11px; white-space: pre-line; }
#hud.touch #hud-feed { top: calc(60px + var(--safe-top)); right: auto; left: calc(112px + var(--safe-left)); justify-items: start; gap: 0; font-size: 11.5px; line-height: 1.3; }
#hud.touch #hud-feed .line { padding: 0 2em 0 0.4em; margin: 0; background: linear-gradient(270deg, transparent, var(--hud-box) 2em); }
#hud.touch #hud-cash { bottom: calc(8px + var(--safe-bottom)); font-size: 19px; }
/* The dirhams over the coins: side by side they run into the health. */
#hud.touch #hud-cash > span:first-child { display: grid; gap: 2px; }
#hud.touch #hud-cash .cash-gap { display: none; }
#hud.touch #hud-cash .cash-coins { order: -1; font-size: 14px; }
#hud.touch #hud-health { right: auto; left: calc(104px + var(--safe-left)); bottom: calc(5px + var(--safe-bottom)); gap: 4px; }
#hud.touch #hud-health .hp { font-size: 24px; }
#hud.touch #hud-shield { font-size: 14px; }
#hud.touch #hud-combat { right: auto; left: calc(8px + var(--safe-left)); bottom: calc(68px + var(--safe-bottom)); font-size: 12px; }
#hud.touch #hud-emblem { bottom: calc(76px + var(--safe-bottom)); width: 34px; }
#hud.touch #hud-emblem::before { display: none; }
#hud.touch #hud-ammo, #hud.touch #hud-dashboard { left: calc(50% + 26px); bottom: calc(80px + var(--safe-bottom)); font-size: 26px; }
#hud.touch #hud-vehicle { left: auto; right: calc(50% + 26px); bottom: calc(78px + var(--safe-bottom)); font-size: 11px; line-height: 1.3; text-align: right; }
#hud.touch #hud-seat { display: none; }
#hud.touch #hud-message { bottom: calc(118px + var(--safe-bottom)); max-width: 250px; width: max-content; font-size: 13px; }
#hud.touch #hud-prompt-text, #hud.touch #hud-seat-toast { padding: 4px 12px; white-space: normal; }
#hud.touch #hud-prompt-hold { width: 120px; }
#hud.touch #hud-prompt-text .keycap { font-size: 11.5px; }
#hud.touch #hud-downed { top: 38%; font-size: 18px; }
#hud.touch #scoreboard { left: calc(112px + var(--safe-left)); right: calc(156px + var(--safe-right)); top: calc(62px + var(--safe-top)); transform: none; width: auto; max-height: calc(100% - 145px - var(--safe-bottom)); padding: 6px 8px; font-size: 11px; }
#hud.touch #scoreboard h2 { display: none; }
#hud.touch #scoreboard .row { gap: 3px; padding: 1px 2px; }
#hud.touch #scoreboard .who { gap: 4px; }
#hud.touch #scoreboard .who i { width: 14px; height: 14px; }
#hud.touch #scoreboard ul { margin-top: 4px; gap: 0; }
#hud.touch #scoreboard .note { margin-top: 3px; font-size: 11px; }
#hud.touch #scoreboard .head > span, #hud.touch #scoreboard .head b { font-size: 11px; }
@media (prefers-reduced-motion: reduce) { #hud-health.low .underline i { animation: none; } }
`;
