// Wednesday's panels: the card under the clock, the ring beside a man, the riad's marker and the last card.
export interface JamUiView {
  head: string | null;
  urgent: boolean;
  line: string | null;
  note: string | null;
  // The drivers' time gone, 0..1.
  bar: number | null;
  calm: { text: string; progress: number } | null;
  // Screen pixels.
  marker: { x: number; y: number; text: string } | null;
  ending: boolean;
}

export interface JamUi {
  update(view: JamUiView): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

const RING = 2 * Math.PI * 17;

const STYLE = `
#jam-ui { position: fixed; inset: 0; z-index: 7; pointer-events: none; user-select: none; -webkit-user-select: none; color: var(--on-glass); text-shadow: var(--glass-text-shadow); font: 600 14px/1.3 var(--font-text); }
#jam-ui[hidden], #jam-ui [hidden] { display: none !important; }
#jam-card, #jam-calm, #jam-end { position: absolute; left: 50%; transform: translateX(-50%); text-align: center; white-space: nowrap; background: var(--hud-box); border: solid var(--hud); border-width: 0 2px; }
#jam-card { top: calc(var(--v) * 15 + var(--safe-top)); padding: 5px 16px; }
#jam-card b { display: block; font: 700 19px/1.2 var(--font-display); color: var(--hud); }
#jam-card b.urgent { color: var(--glass-bad); }
#jam-card span { display: block; }
#jam-card .note { font-size: 0.86em; opacity: 0.85; }
#jam-bar { height: 3px; margin-top: 4px; background: var(--glass-track); }
#jam-bar i { display: block; height: 100%; background: var(--hud); transform-origin: left; transition: transform 1s linear; }
#jam-calm { top: 58%; display: flex; align-items: center; gap: 8px; padding: 6px 14px; }
#jam-calm svg { width: 40px; height: 40px; transform: rotate(-90deg); flex: none; }
#jam-calm circle { fill: none; stroke-width: 5; stroke: var(--glass-track); }
#jam-calm circle.done { stroke: var(--hud); stroke-dasharray: ${RING.toFixed(1)}; transition: stroke-dashoffset 1s linear; }
#jam-marker { position: absolute; transform: translate(-50%, -100%); text-align: center; white-space: nowrap; font: 700 12px/1.2 var(--font-display); }
#jam-marker i { display: block; width: 10px; height: 10px; margin: 3px auto 0; transform: rotate(45deg); background: var(--hud); border: 2px solid var(--hud-ink); }
#jam-end { top: 62%; padding: 12px 28px; font: 700 26px/1.2 var(--font-display); color: var(--hud); }
/* The view through the riad's door is left to itself. */
body.jam-ending #hud, body.jam-ending #story-needs, body.jam-ending #story-buttons, body.jam-ending #touch-actions, body.jam-ending #touch-slots, body.jam-ending #touch-view, body.jam-ending #touch-joystick { display: none !important; }
#jam-ui.touch { font-size: 11px; }
#jam-ui.touch #jam-card { top: calc(96px + var(--safe-top)); padding: 3px 10px; }
#jam-ui.touch #jam-card b { font-size: 14px; }
/* At the villa the phone's story buttons are under the clock. */
#jam-ui.touch #jam-card.villa { top: calc(142px + var(--safe-top)); }
#jam-ui.touch #jam-calm { top: 44%; padding: 3px 10px; }
#jam-ui.touch #jam-calm svg { width: 30px; height: 30px; }
#jam-ui.touch #jam-end { font-size: 18px; padding: 8px 16px; }
`;

export function createJamUi(doc: Document, opts: { touch: boolean }): JamUi {
  const root = doc.createElement('div');
  root.id = 'jam-ui';
  root.classList.toggle('touch', opts.touch);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: Element, id = '', className = '') => {
    const node = doc.createElement(tag);
    if (id) node.id = id;
    if (className) node.className = className;
    parent.append(node);
    return node;
  };
  el('style', root).textContent = STYLE;
  const marker = el('div', root, 'jam-marker');
  const markerText = el('span', marker);
  el('i', marker);
  const card = el('div', root, 'jam-card');
  const head = el('b', card);
  const line = el('span', card);
  const note = el('span', card, '', 'note');
  const bar = el('div', card, 'jam-bar');
  const fill = el('i', bar);
  const calm = el('div', root, 'jam-calm');
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 40 40');
  const [track, done] = [0, 1].map(() => {
    const circle = doc.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [name, value] of [['cx', '20'], ['cy', '20'], ['r', '17']]) circle.setAttribute(name!, value!);
    svg.append(circle);
    return circle;
  });
  done!.setAttribute('class', 'done');
  track!.setAttribute('class', 'track');
  calm.append(svg);
  const calmText = el('span', calm);
  const end = el('div', root, 'jam-end');
  end.textContent = 'The massage is coming soon';
  card.hidden = calm.hidden = marker.hidden = end.hidden = true;
  doc.body.append(root);
  let shown = '';

  return {
    update(view) {
      doc.body.classList.toggle('jam-ending', view.ending);
      marker.hidden = !view.marker || view.ending;
      if (view.marker) {
        marker.style.left = `${view.marker.x}px`;
        marker.style.top = `${view.marker.y}px`;
        markerText.textContent = view.marker.text;
      }
      const { marker: _placed, ...rest } = view;
      const key = JSON.stringify(rest);
      if (key === shown) return;
      shown = key;
      card.hidden = view.ending || (view.head === null && view.line === null);
      card.classList.toggle('villa', view.head === null);
      head.hidden = view.head === null;
      head.textContent = view.head ?? '';
      head.classList.toggle('urgent', view.urgent);
      line.hidden = view.line === null;
      line.textContent = view.line ?? '';
      note.hidden = view.note === null;
      note.textContent = view.note ?? '';
      bar.hidden = view.bar === null;
      fill.style.transform = `scaleX(${view.bar ?? 0})`;
      calm.hidden = view.ending || view.calm === null;
      calmText.textContent = view.calm?.text ?? '';
      done!.style.strokeDashoffset = String(RING * (1 - (view.calm?.progress ?? 0)));
      end.hidden = !view.ending;
    },
    setVisible: (visible) => void (root.hidden = !visible),
    dispose() {
      doc.body.classList.remove('jam-ending');
      root.remove();
    },
  };
}
