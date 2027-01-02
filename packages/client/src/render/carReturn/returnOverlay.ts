import { CHARACTER_NAMES, type CharacterId, type InspectionView } from '@lodgy/shared';

// What is written over the return: what he says, his sheet as it fills, and the dark at the end. It takes no input.

export interface SheetRow {
  key: 'fuel' | 'condition' | 'scratch';
  label: string;
  // Empty until he has looked.
  value: string;
  tone: 'blank' | 'ok' | 'cost';
}

export interface Sheet {
  rows: SheetRow[];
  total: string;
  shares: { name: string; amount: string }[];
  stamp: string;
}

export const dirhams = (amount: number): string => `${amount} dh`;
export const STAMP = 'Nothing to pay';

export function sheetOf(bill: InspectionView['bill']): Sheet {
  const row = (key: 'fuel' | 'condition', label: string): SheetRow => {
    const amount = bill[key];
    return { key, label, value: amount === undefined ? '' : amount === 0 ? '✓' : dirhams(amount), tone: amount === undefined ? 'blank' : amount === 0 ? 'ok' : 'cost' };
  };
  return {
    rows: [row('fuel', 'Fuel'), row('condition', 'Condition'), { key: 'scratch', label: 'One scratch (ours)', value: bill.scratch ? '✓' : '', tone: bill.scratch ? 'ok' : 'blank' }],
    total: bill.total === undefined ? '' : dirhams(bill.total),
    shares: Object.entries(bill.total ? (bill.shares ?? {}) : {}).map(([id, amount]) => ({ name: CHARACTER_NAMES[id as CharacterId]!, amount: dirhams(amount!) })),
    stamp: bill.total === 0 ? STAMP : '',
  };
}

const CSS = `
.return-overlay{position:absolute;inset:0;pointer-events:none;overflow:hidden;font-family:"Inter Variable",system-ui,sans-serif;color:#fff}
.return-chip{position:absolute;top:max(10px,env(safe-area-inset-top));left:max(12px,env(safe-area-inset-left));background:rgba(22,18,16,.78);border-radius:14px;padding:7px 14px;box-shadow:0 2px 10px rgba(0,0,0,.25)}
.return-chip b{display:block;font:700 17px/1.15 "Rubik Variable",system-ui,sans-serif}
.return-chip small{font-size:12px;color:#f3e3cc}
.return-sheet{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));width:250px;background:#fbf7ec;color:#2a1d14;border-radius:6px;border:7px solid #7a4a24;padding:16px 14px 12px;box-shadow:0 6px 24px rgba(0,0,0,.4)}
.return-sheet::before{content:"";position:absolute;top:-13px;left:50%;transform:translateX(-50%);width:76px;height:17px;border-radius:6px 6px 3px 3px;background:linear-gradient(#e3e6ea,#9aa1a9);box-shadow:0 2px 4px rgba(0,0,0,.3)}
.return-sheet h2{margin:0 0 6px;font:700 15px/1.2 "Rubik Variable",system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em}
.return-row{display:flex;justify-content:space-between;gap:8px;align-items:baseline;border-bottom:1px solid #d8ccb4;padding:4px 0;font-size:13px;line-height:1.3}
.return-row b{font:700 14px "Rubik Variable",system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
.return-row.ok b{color:#2c7a46}.return-row.cost b{color:#b3362a}
.return-row.total{border-bottom:2px solid #2a1d14;font-weight:700;font-size:14px}
.return-row.total b{font-size:16px}
.return-shares{display:grid;grid-template-columns:1fr 1fr;column-gap:12px;margin-top:4px}
.return-shares .return-row{font-size:12px;padding:2px 0}
.return-shares .return-row b{font-size:12px}
.return-stamp{position:absolute;left:50%;bottom:8px;transform:translate(-50%,0) rotate(-9deg);border:3px solid #2c7a46;border-radius:8px;color:#2c7a46;font:800 19px "Rubik Variable",system-ui,sans-serif;text-transform:uppercase;padding:3px 10px;white-space:nowrap;background:rgba(251,247,236,.9);animation:return-stamp .3s ease-out}
.return-sheet.perfect{padding-bottom:50px}
@keyframes return-stamp{from{transform:translate(-50%,0) rotate(-9deg) scale(2);opacity:0}}
.return-say{position:absolute;bottom:max(16px,env(safe-area-inset-bottom));left:calc(50% - 120px);transform:translateX(-50%);width:max-content;max-width:min(560px,calc(100% - 320px));background:rgba(255,246,228,.96);color:#2a1d14;border-radius:12px;padding:9px 16px;font-size:17px;line-height:1.35;text-align:center;box-shadow:0 3px 14px rgba(0,0,0,.3)}
.return-say small{display:block;font:600 12px "Rubik Variable",system-ui,sans-serif;color:#8f4a24;text-transform:uppercase;letter-spacing:.05em}
.return-overlay [hidden]{display:none}
.return-fade{position:absolute;inset:0;background:#000;opacity:0}
@media (max-height:480px){.return-sheet{width:206px;border-width:5px;padding:11px 10px 8px}.return-sheet h2{font-size:13px;margin-bottom:2px}.return-row{font-size:12px;padding:3px 0}.return-row b{font-size:12px}.return-row.total,.return-row.total b{font-size:13px}.return-say{font-size:14px;left:calc(50% - 100px);max-width:calc(100% - 270px)}.return-chip b{font-size:14px}.return-stamp{font-size:15px}.return-sheet.perfect{padding-bottom:40px}}
/* In the game on a phone: under the emote, chat and menu buttons and the faces. */
body.side-touch .return-sheet{top:calc(66px + var(--safe-top,0px))}
@media (prefers-reduced-motion:reduce){.return-stamp{animation:none}}
`;

export interface ReturnOverlay {
  update(view: InspectionView): void;
  dispose(): void;
}

export function createReturnOverlay(parent: HTMLElement): ReturnOverlay {
  const root = document.createElement('div');
  root.className = 'return-overlay';
  root.innerHTML = `<style>${CSS}</style>
<div class="return-chip"><b>Car return</b><small>Do not touch the vehicle</small></div>
<div class="return-sheet"><h2>Return sheet</h2><div class="return-rows"></div><div class="return-row total"><span>Total</span><b></b></div><div class="return-shares"></div><div class="return-stamp" hidden></div></div>
<div class="return-say" role="status" data-low hidden><small>The man from Avide</small><span></span></div>
<div class="return-fade"></div>`;
  parent.append(root);
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const [sheet, rows, total, shares, stamp] = [find('.return-sheet'), find('.return-rows'), find('.return-row.total b'), find('.return-shares'), find('.return-stamp')];
  const [say, said, fade] = [find('.return-say'), find('.return-say span'), find('.return-fade')];
  let shown = '';
  const line = (label: string, value: string, tone = '') => {
    const row = document.createElement('div');
    row.className = `return-row ${tone}`;
    row.append(Object.assign(document.createElement('span'), { textContent: label }), Object.assign(document.createElement('b'), { textContent: value }));
    return row;
  };

  return {
    update(view) {
      const next = sheetOf(view.bill);
      const key = JSON.stringify(next);
      if (key !== shown) {
        shown = key;
        rows.replaceChildren(...next.rows.map((r) => line(r.label, r.value, r.tone)));
        total.textContent = next.total;
        shares.replaceChildren(...next.shares.map((s) => line(s.name, s.amount)));
        stamp.textContent = next.stamp;
        stamp.hidden = !next.stamp;
        sheet.classList.toggle('perfect', !!next.stamp);
      }
      say.hidden = !view.line;
      if (view.line && said.textContent !== view.line) said.textContent = view.line;
      fade.style.opacity = String(view.fade);
    },
    dispose() {
      root.remove();
    },
  };
}
