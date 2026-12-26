// Everything sits in the middle column, clear of the corners' buttons; a phone gets its own sizes under `.touch`.
export const NIGHT_STYLE = `
#night-ui { position: fixed; inset: 0; z-index: 9; pointer-events: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 14px/1.3 var(--font-text); font-variant-numeric: tabular-nums; }
#night-ui[hidden], #night-ui [hidden] { display: none !important; }
#night-ui b, #night-ui h2 { font-family: var(--font-display); }
#night-ui button { pointer-events: auto; touch-action: manipulation; -webkit-tap-highlight-color: transparent; cursor: pointer; box-sizing: border-box; min-height: 40px; padding: 4px 12px; color: var(--on-glass); background: var(--glass-faint); border: 2px solid var(--glass-line); border-radius: 10px; font: 700 14px/1.1 var(--font-display); text-shadow: var(--glass-text-shadow); }
#night-ui button:disabled { opacity: 0.35; cursor: default; }
#night-ui kbd { font: 700 11px/1 var(--font-mono); padding: 2px 5px; border: 1px solid currentColor; border-radius: 3px; }
#night-ui.touch kbd { display: none; }
.night-box { box-sizing: border-box; background: var(--glass-strong); border: solid var(--hud); border-width: 2px 0; border-radius: 8px; }
.night-bar { height: 5px; border-radius: 3px; overflow: hidden; background: var(--glass-track); }
.night-bar i { display: block; height: 100%; background: var(--hud); transform-origin: left; }

#night-head { position: absolute; left: 50%; top: calc(var(--hud-face) + 26px + var(--safe-top)); transform: translateX(-50%); padding: 4px 18px; text-align: center; white-space: nowrap; }
#night-head b { display: block; font-size: 17px; color: var(--hud); }
#night-head span { display: block; }
#night-ui.touch #night-head { padding: 2px 12px; font-size: 12px; }
#night-ui.touch #night-head b { font-size: 14px; }

#night-ask { position: absolute; left: 50%; bottom: calc(14px + var(--safe-bottom)); transform: translateX(-50%); width: min(440px, calc(100vw - 32px)); padding: 10px 14px; display: grid; gap: 8px; justify-items: center; text-align: center; }
#night-ask b { font-size: 19px; }
#night-ask .night-bar { width: 100%; }
.night-answers { width: 100%; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; }
#night-ui .night-answers button { min-height: 52px; font-size: 18px; }
#night-ui .night-answers button.yes { background: var(--hud); border-color: var(--hud); color: var(--hud-ink); text-shadow: none; }

.night-tip-top { display: flex; align-items: center; justify-content: center; gap: 14px; }
.night-tip-top svg { width: 72px; height: 58px; flex: none; }
.night-hand { color: var(--on-glass); }
.night-copy { color: var(--hud); }
#night-ui .night-answers.gestures button { display: grid; justify-items: center; gap: 2px; min-height: 66px; padding: 4px; font-size: 12px; }
#night-ui .night-answers.gestures button svg { width: 34px; height: 30px; }
#night-ui.touch #night-ask { bottom: calc(8px + var(--safe-bottom)); padding: 6px 12px; gap: 5px; }
#night-ui.touch #night-ask b { font-size: 16px; }
#night-ui.touch .night-tip-top svg { width: 60px; height: 46px; }

#night-result { position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%); padding: 8px 30px; white-space: nowrap; font: 700 30px/1.2 var(--font-display); color: var(--glass-good); }
#night-result.bad { color: var(--glass-bad); }
#night-ui.touch #night-result { font-size: 22px; }

#night-luiz { position: absolute; left: calc(12px + var(--safe-left)); bottom: calc(14px + var(--safe-bottom)); min-width: 200px; padding: 8px 12px; display: grid; gap: 5px; }
#night-luiz .night-level { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
#night-luiz .night-level i { height: 12px; border-radius: 3px; background: var(--glass-track); }
#night-luiz .night-level i.on { background: var(--hud); }
#night-luiz b { font-size: 13px; white-space: nowrap; }
#night-luiz span { width: 0; min-width: 100%; min-height: 2.6em; font-size: 13px; }
#night-ui.touch #night-luiz { min-width: 160px; bottom: calc(8px + var(--safe-bottom)); padding: 5px 8px; font-size: 12px; }
#night-ui.touch #night-luiz b, #night-ui.touch #night-luiz span { font-size: 11px; }

#night-flash { position: absolute; inset: 0; background: var(--on-glass); opacity: 0; }
#night-flash.on { animation: night-flash 0.7s ease-out; }
@keyframes night-flash { 0% { opacity: 0.85; } 100% { opacity: 0; } }

#night-board { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(520px, calc(100vw - 32px)); max-height: calc(100vh - 16px); overflow: auto; padding: 10px 16px; display: grid; gap: 6px; justify-items: center; text-align: center; }
#night-board h2 { margin: 0; font-size: 22px; color: var(--hud); }
#night-board table { width: 100%; border-collapse: collapse; }
#night-board th { font-size: 11px; font-weight: 600; text-transform: uppercase; opacity: 0.75; }
#night-board th, #night-board td { padding: 2px 6px; text-align: right; white-space: nowrap; }
#night-board th:first-child, #night-board td:first-child { text-align: left; }
#night-board .good { color: var(--glass-good); }
#night-board .bad { color: var(--glass-bad); }
#night-board .night-note { display: block; font-size: 11px; color: var(--hud); }
#night-ui.touch #night-board { padding: 6px 14px; gap: 3px; font-size: 12px; }
#night-ui.touch #night-board h2 { font-size: 17px; }
#night-ui.touch #night-board th, #night-ui.touch #night-board td { padding: 1px 5px; }

.night-dot { display: inline-block; width: 10px; height: 10px; margin-right: 5px; border-radius: 50%; border: 1px solid var(--on-glass); vertical-align: -1px; }

#night-table { position: absolute; left: 50%; bottom: calc(8px + var(--safe-bottom)); transform: translateX(-50%); width: min(640px, calc(100vw - 16px - var(--safe-left) - var(--safe-right))); padding: 8px; display: grid; gap: 6px; pointer-events: auto; }
.night-row { display: flex; align-items: center; gap: 8px; }
.night-row .grow { flex: 1; min-width: 0; }
.night-title { font-size: 16px; color: var(--hud); white-space: nowrap; }
.night-money { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#night-ui .night-small { min-height: 30px; padding: 2px 10px; font-size: 12px; }
#night-cloth { display: grid; grid-template-columns: repeat(13, minmax(0, 1fr)); grid-template-rows: repeat(5, 34px); gap: 2px; padding: 3px; background: var(--felt); border-radius: 6px; }
#night-ui #night-cloth button { position: relative; min-width: 0; min-height: 0; padding: 0; font-size: 14px; border: 1px solid var(--glass-line-strong); border-radius: 3px; background: var(--felt); }
#night-ui #night-cloth button.red { background: var(--felt-red); }
#night-ui #night-cloth button.black { background: var(--felt-black); }
#night-ui #night-cloth button.green { background: var(--felt-green); }
#night-ui #night-cloth button.mine { border: 3px solid var(--hud); }
#night-ui #night-cloth button.won { outline: 3px solid var(--hud); }
#night-cloth .night-chips { position: absolute; right: 1px; bottom: 1px; display: flex; pointer-events: none; }
#night-cloth .night-chips i { width: 9px; height: 9px; margin-left: -3px; border-radius: 50%; border: 1px solid var(--on-glass); }
.night-amount { display: flex; align-items: center; gap: 4px; }
.night-amount b { min-width: 4.2em; text-align: center; font-size: 17px; }
#night-ui .night-amount button { min-width: 40px; padding: 2px 6px; }
#night-ui .night-amount button.on { border-color: var(--hud); color: var(--hud); }
#night-ui #night-ready { min-width: 96px; min-height: 44px; background: var(--hud); border-color: var(--hud); color: var(--hud-ink); text-shadow: none; }
#night-ui #night-ready.on { background: var(--glass-faint); color: var(--glass-good); border-color: var(--glass-good); text-shadow: var(--glass-text-shadow); }
.night-bets { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 14px; min-height: 18px; font-size: 13px; }
.night-bets .ready { color: var(--glass-good); }
.night-bets .won { color: var(--hud); }
.night-note-line { min-height: 16px; text-align: center; font-size: 12px; color: var(--hud); }
.night-note-line.bad { color: var(--glass-bad); }
#night-ui.touch .night-title { font-size: 14px; }
#night-ui.touch .night-money, #night-ui.touch .night-bets { font-size: 11px; }
#night-ui.touch .night-bets { min-height: 14px; gap: 0 10px; }
#night-ui.touch .night-note-line { font-size: 11px; min-height: 0; }

#night-spin { position: absolute; left: 50%; top: calc(var(--hud-face) + 26px + var(--safe-top)); transform: translateX(-50%); width: max-content; max-width: min(560px, calc(100vw - 32px)); padding: 5px 16px; display: grid; gap: 3px; justify-items: center; text-align: center; }
.night-drawn { display: inline-grid; place-items: center; width: 54px; height: 54px; border-radius: 50%; border: 3px solid var(--on-glass); font: 700 26px/1 var(--font-display); }
.night-drawn.red { background: var(--felt-red); }
.night-drawn.black { background: var(--felt-black); }
.night-drawn.green { background: var(--felt-green); }
#night-spin .night-line { font: 700 18px/1.2 var(--font-display); color: var(--glass-good); }
#night-spin .night-line.bad { color: var(--glass-bad); }
#night-open { position: absolute; left: 50%; bottom: calc(14px + var(--safe-bottom)); transform: translateX(-50%); white-space: nowrap; }
#night-ui #night-open { min-height: 48px; padding: 6px 26px; font-size: 17px; background: var(--hud); border-color: var(--hud); color: var(--hud-ink); text-shadow: none; }
#night-hint { position: absolute; left: 50%; bottom: calc(18% + var(--safe-bottom)); transform: translateX(-50%); padding: 4px 14px; white-space: nowrap; }

/* The beat ring from the gym, placed for the table. */
#beat-ring.night { bottom: calc(24px + var(--safe-bottom)); width: 104px; height: 104px; }
#beat-ring.night.touch { top: auto; right: calc(28px + var(--safe-right)); bottom: calc(24px + var(--safe-bottom)); width: 100px; height: 100px; }

/* A phone's table takes the screen but for a column at the left, where the corner buttons and Hide go. */
body.night-touch.night-busy #touch-ui #touch-menu, body.night-touch.night-busy #touch-ui #touch-chat, body.night-touch.night-busy #touch-ui #touch-emote, #night-ui.touch #night-hide { right: auto; left: calc(4px + var(--safe-left)); }
body.night-touch.night-busy #touch-ui #touch-menu { top: calc(4px + var(--safe-top)); }
body.night-touch.night-busy #touch-ui #touch-chat { top: calc(52px + var(--safe-top)); }
body.night-touch.night-busy #touch-ui #touch-emote { top: calc(100px + var(--safe-top)); }
#night-ui.touch #night-hide { position: fixed; top: calc(148px + var(--safe-top)); width: 44px; height: 44px; padding: 0; background: var(--glass-strong); }
body.night-touch.night-busy #chat-toasts { display: none !important; }
#night-ui.touch #night-table { left: calc(52px + var(--safe-left)); right: calc(4px + var(--safe-right)); bottom: var(--safe-bottom); width: auto; max-width: 640px; margin: 0 auto; transform: none; grid-template-columns: auto minmax(0, 1fr); padding: 0 2px; gap: 2px 8px; }
#night-ui.touch #night-table > * { grid-column: 1 / -1; min-width: 0; }
#night-ui.touch #night-table > .night-row:first-child { grid-column: 1; }
#night-ui.touch #night-table > .night-note-line { grid-column: 2; grid-row: 1; align-self: center; line-height: 1.1; }
#night-ui.touch #night-cloth { grid-template-rows: repeat(5, 44px); gap: 2px; padding: 2px; }
#night-ui.touch .night-amount button, #night-ui.touch #night-table .night-small, #night-ui.touch #night-clear { min-width: 44px; min-height: 44px; }

/* Indoors there is no road to read: no radar, compass or gauges. */
body.night-room #hud-minimap, body.night-room #hud-goal-notch, body.night-room #hud-vehicle, body.night-room #hud-dashboard, body.night-room #hud-place, body.night-room #hud-emblem, body.night-room #story-buttons { display: none !important; }
body.night-busy #touch-actions, body.night-busy #touch-slots, body.night-busy #touch-view, body.night-busy #touch-joystick { display: none !important; }
/* A phone has no room for both the cloth and the team and the clock. */
body.night-touch.night-busy #hud-team, body.night-touch.night-busy #hud-clock, body.night-touch.night-busy #hud-message { display: none !important; }
body.night-room #touch-slots, body.night-room #hud-slots { display: none !important; }
body.night-busy #story-needs, body.night-busy #hud-cash, body.night-busy #hud-health { display: none !important; }
@media (prefers-reduced-motion: reduce) { #night-flash.on { animation-duration: 0.2s; } }
`;
