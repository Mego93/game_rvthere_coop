import type { SideKind } from '@lodgy/shared';

// Holds the one stage on screen; the next is opened when this one says it may go.

export function createStageSwap<S extends { leave(): boolean; dispose(): void }>(first: SideKind, open: (kind: SideKind) => S) {
  let kind = first;
  let stage = open(first);
  let next: SideKind | null = null;
  const step = () => {
    if (next === null || !stage.leave()) return;
    stage.dispose();
    kind = next;
    next = null;
    stage = open(kind);
  };
  return {
    stage: () => stage,
    kind: () => kind,
    waiting: () => next !== null,
    change(to: SideKind) {
      if (to === (next ?? kind)) return;
      next = to;
      step();
    },
    step,
    dispose: () => stage.dispose(),
  };
}
