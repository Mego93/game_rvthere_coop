import { MAP_SIZE } from './constants';
import { svg, type Writer } from './dom';
import type { HudModel } from './hudModel';
import { createMapPlan, mapScene } from './mapScene';

// An arrow pointing up, about the origin.
const ARROW = 'M0 -15L11 12L0 5L-11 12Z';
// The notch on the ring that shows where the goal is, drawn at the top and turned.
const NOTCH = `M${MAP_SIZE / 2} 14L${MAP_SIZE / 2 - 11} -2H${MAP_SIZE / 2 + 11}Z`;

// A yaw turns left, an SVG angle turns right.
const degrees = (yaw: number) => ((-yaw * 180) / Math.PI).toFixed(1);

export function createRadar(parent: HTMLElement, write: Writer, route: readonly [number, number][], finish: { x: number; z: number }) {
  const size = MAP_SIZE;
  const c = size / 2;
  const plan = createMapPlan(route, finish, size);
  const root = svg('svg', null, { viewBox: `0 0 ${size} ${size}`, width: size, height: size });
  root.id = 'hud-minimap';
  parent.append(root);
  svg('circle', root, { cx: c, cy: c, r: c - 3 }, 'back');
  svg('circle', svg('clipPath', root, { id: 'hud-radar-clip' }), { cx: c, cy: c, r: c - 3 });
  const routeNode = svg('path', root, { 'clip-path': 'url(#hud-radar-clip)' }, 'route');
  const dots = svg('g', root);
  svg('circle', root, { cx: c, cy: c, r: c - 2 }, 'ring');
  const notch = svg('path', root, { d: NOTCH }, 'notch');
  notch.id = 'hud-goal-notch';
  const nodes = new Map<string, { node: SVGElement; kind: string }>();

  return {
    update(entities: HudModel['mapEntities'], goal: HudModel['goal'], heading: number): void {
      write.toggle(notch, goal === null);
      if (goal) write.attr(notch, 'transform', `rotate(${degrees(goal.bearing)} ${c} ${c})`);
      const scene = mapScene(plan, entities);
      write.attr(routeNode, 'd', scene.path);
      const seated = !entities.some((entity) => entity.kind === 'self');
      const seen = new Set<string>();
      for (const { entity: e, x, y } of scene.items) {
        seen.add(e.id);
        const arrow = e.kind === 'self' || (e.kind === 'vehicle' && seated);
        const shape = arrow ? 'path' : e.kind === 'vehicle' || e.kind === 'finish' || e.kind === 'stop' || e.kind === 'restaurant' ? 'rect' : 'circle';
        let entry = nodes.get(e.id);
        if (entry && entry.kind !== `${e.kind}:${shape}`) {
          entry.node.remove();
          nodes.delete(e.id);
          entry = undefined;
        }
        if (!entry) nodes.set(e.id, (entry = { node: svg(shape, dots, shape === 'path' ? { d: ARROW } : {}), kind: `${e.kind}:${shape}` }));
        const { node } = entry;
        const set = (name: string, value: number | string) => write.attr(node, name, value);
        if (arrow) {
          set('class', e.kind);
          set('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${degrees(e.kind === 'self' ? (e.yaw ?? heading) : heading)})`);
          continue;
        }
        if (shape === 'circle') {
          set('class', e.kind === 'checkpoint' ? (e.reached ? 'checkpoint reached' : 'checkpoint') : e.kind === 'item' ? `item ${e.itemKind ?? ''}`.trim() : e.kind);
          set('r', e.kind === 'checkpoint' ? 9 : e.kind === 'item' || e.kind === 'traffic' ? 5 : 7);
          set('cx', x.toFixed(1));
          set('cy', y.toFixed(1));
          continue;
        }
        const half = e.kind === 'vehicle' || e.kind === 'restaurant' ? 9 : e.kind === 'finish' ? 8 : 7;
        set('class', e.kind === 'stop' ? (e.stopKind === 'garage' ? 'stop-garage' : 'stop-fuel') : e.kind);
        set('width', half * 2);
        set('height', half * 2);
        set('rx', 3);
        set('x', (x - half).toFixed(1));
        set('y', (y - half).toFixed(1));
      }
      for (const [id, entry] of nodes) {
        if (seen.has(id)) continue;
        entry.node.remove();
        nodes.delete(id);
      }
    },
  };
}
