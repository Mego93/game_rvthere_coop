// The card sits right of the reticle, clear of the touch buttons; on a phone it starts under the team bar.
export const SOUK_STYLE = `
#souk-ui { position: fixed; inset: 0; z-index: 12; pointer-events: none; user-select: none; -webkit-user-select: none; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 13px/1.25 var(--font-text); }
#souk-ui [hidden] { display: none !important; }
#souk-ui button { pointer-events: auto; touch-action: manipulation; -webkit-tap-highlight-color: transparent; font: inherit; cursor: pointer; }
.souk-card { position: absolute; box-sizing: border-box; right: calc(24px + var(--safe-right)); top: 26%; width: 300px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 10px; pointer-events: auto; background: var(--glass-strong); border-top: 3px solid var(--hud); border-radius: 8px; }
.souk-head { display: flex; align-items: center; gap: 8px; }
.souk-art { flex: none; width: 46px; height: 46px; color: var(--hud); background: var(--glass-faint); border-radius: 6px; }
.souk-art svg { width: 100%; height: 100%; }
.souk-title { flex: 1; min-width: 0; display: grid; }
.souk-title b { font: 700 15px/1.2 var(--font-display); }
.souk-price, .souk-cash { white-space: nowrap; font-variant-numeric: tabular-nums; }
.souk-price { color: var(--hud); }
.souk-note { margin: 0; min-height: 1.25em; }
.souk-amount { display: flex; align-items: center; gap: 8px; }
.souk-amount b { flex: none; min-width: 4.6em; font: 700 18px/1 var(--font-display); font-variant-numeric: tabular-nums; }
.souk-amount input { flex: 1; min-width: 0; margin: 0; height: 24px; accent-color: var(--hud); }
.souk-steps, .souk-actions { display: flex; gap: 6px; }
#souk-ui .souk-card button, #souk-ui .souk-chip { min-height: 32px; color: var(--on-glass); background: var(--glass-faint); border: 1px solid var(--glass-line); border-radius: 6px; padding: 4px 6px; }
.souk-steps button { flex: 1; min-width: 0; }
.souk-actions button { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 5px; }
#souk-ui .souk-actions button { min-height: 40px; font-size: 15px; }
#souk-ui .souk-actions .souk-yes { background: var(--hud); border-color: var(--hud); color: var(--hud-ink); text-shadow: none; }
#souk-ui button:disabled { opacity: 0.4; cursor: default; }
#souk-ui .souk-close { flex: none; align-self: flex-start; width: 28px; min-height: 28px; padding: 0; font-size: 18px; }
#souk-ui kbd { font: 700 12px/1 var(--font-mono); padding: 2px 4px; border: 1px solid currentColor; border-radius: 3px; }
#souk-ui .souk-chip { position: absolute; right: calc(24px + var(--safe-right)); top: 34%; display: flex; gap: 6px; align-items: center; background: var(--glass-strong); border-color: var(--glass-bad); }
.souk-banner { position: absolute; left: 50%; top: 20%; transform: translateX(-50%); white-space: nowrap; padding: 6px 28px; font: 700 clamp(18px, 3.4vw, 34px)/1.2 var(--font-display); text-transform: uppercase; letter-spacing: 0.04em; border-top: 2px solid var(--hud); border-bottom: 2px solid var(--hud); background: linear-gradient(90deg, transparent, var(--hud-box) 20%, var(--hud-box) 80%, transparent); }
.souk-list { position: absolute; left: calc(var(--hud-margin) + var(--safe-left)); top: calc(var(--hud-margin) + var(--hud-radar) + 40px + var(--safe-top)); display: grid; gap: 3px; font-size: clamp(13px, calc(var(--v) * 1.75), 17px); }
.souk-list b { color: var(--hud); }
.souk-list ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 2px; }
.souk-list li { display: flex; align-items: center; gap: 6px; }
.souk-list li::before { content: ''; width: 9px; height: 9px; border: 1.5px solid var(--on-glass); border-radius: 2px; }
.souk-list li.done { color: var(--glass-good); }
.souk-list li.done::before { background: var(--glass-good); border-color: var(--glass-good); }

#souk-ui.touch .souk-card { left: calc(50% - 10px); right: calc(160px + var(--safe-right)); top: calc(78px + var(--safe-top)); width: auto; min-width: 176px; max-width: 250px; gap: 5px; padding: 7px; }
#souk-ui.touch .souk-art { width: 34px; height: 34px; }
#souk-ui.touch .souk-title b { font-size: 13px; }
#souk-ui.touch .souk-price, #souk-ui.touch .souk-cash, #souk-ui.touch .souk-note { font-size: 11.5px; }
#souk-ui.touch .souk-card .souk-steps button { min-height: 44px; }
#souk-ui.touch .souk-amount input { height: 44px; }
#souk-ui.touch .souk-card .souk-close { width: 44px; min-height: 44px; }
/* A card up: the slots and the eye under it make way. */
body.souk-offer #touch-slots, body.souk-offer #touch-view { visibility: hidden; }
#souk-ui.touch .souk-actions button { min-height: 44px; }
#souk-ui.touch .souk-chip { right: calc(160px + var(--safe-right)); top: calc(112px + var(--safe-top)); max-width: 200px; min-height: 44px; }
#souk-ui.touch .souk-list { left: calc(8px + var(--safe-left)); top: calc(148px + var(--safe-top)); }
#souk-ui.touch .souk-list ul { display: flex; gap: 4px; }
#souk-ui.touch .souk-list li { font-size: 0; gap: 0; }
/* An area's name keeps left of an open card. */
body.souk-offer #souk-ui.touch .souk-banner { left: 27%; padding: 6px 12px; font-size: 16px; }
/* The story buttons sit where the card goes. */
body.souk-offer #story-hud.touch #story-buttons { display: none; }
/* The picker is wider than the room left of the buttons. */
body.souk-picking #touch-actions, body.souk-picking #touch-slots { visibility: hidden; }

.souk-picker { position: fixed; inset: 0; margin: auto; box-sizing: border-box; width: min(620px, calc(100vw - 24px)); height: fit-content; max-height: calc(100vh - 16px); overflow-y: auto; display: grid; gap: 6px; padding: 12px 14px; pointer-events: auto; touch-action: manipulation; text-shadow: none; color: var(--ink); }
.souk-picker h2 { margin: 0; text-align: center; color: var(--teal); font: 700 20px/1.2 var(--font-display); }
.souk-picker h3 { margin: 0; font-size: 12px; color: var(--ink-soft); }
.souk-columns { display: flex; gap: 12px; align-items: center; }
.souk-columns canvas { flex: none; width: 180px; height: 278px; background: var(--paper); border-radius: var(--radius-ctl); }
.souk-choices { flex: 1; min-width: 0; display: grid; gap: 4px; }
.souk-row { display: flex; gap: 6px; }
#souk-ui .souk-row .ui-btn { flex: 1; min-width: 0; min-height: 40px; padding: 3px 6px; flex-direction: column; gap: 0; font-size: 13px; line-height: 1.15; }
.souk-row small { font-size: 12px; color: var(--ink-soft); }
.souk-row i { width: 20px; height: 20px; border-radius: 50%; border: 1px solid var(--ink); }
#souk-ui .souk-row .ui-btn[aria-pressed='true'] { background: var(--saffron); border-color: var(--ink); }
.souk-money, .souk-error { margin: 0; text-align: center; min-height: 1.25em; }
.souk-error { color: var(--danger); }
.souk-foot { display: flex; gap: 8px; }
.souk-foot .ui-btn { flex: 1; }
@media (max-width: 700px) {
  #souk-ui.touch .souk-card { left: calc(50% - 40px); right: calc(158px + var(--safe-right)); min-width: 0; }
  #souk-ui.touch .souk-art { display: none; }
  #souk-ui.touch .souk-card .souk-steps button, #souk-ui.touch .souk-card .souk-actions button { padding: 4px 0; }
}
@media (max-height: 440px) {
  .souk-picker { gap: 2px; padding: 6px 10px; }
  .souk-picker h2 { display: none; }
  .souk-columns canvas { width: 150px; height: 232px; }
  #souk-ui .souk-row .ui-btn { min-height: 34px; font-size: 12px; }
  .souk-choices { gap: 2px; }
  .souk-error { min-height: 0; }
  #souk-ui .souk-foot .ui-btn { min-height: 40px; }
}
`;
