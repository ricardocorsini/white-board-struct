import { withGroups } from './groups.ts';
import type { Board, Item } from './model.ts';

export const stackingLabels = {
  forward: 'Avançar',
  backward: 'Recuar',
  front: 'Trazer à frente',
  back: 'Enviar ao fundo',
} as const;
export type StackAction = keyof typeof stackingLabels;

// Locked document backdrops sit below the connector layer. Ordinary images keep their existing stacking.
export function paintOrder(items: readonly Item[]): Item[] {
  const bottom: Item[] = [], edges: Item[] = [], top: Item[] = [];
  for (const item of items) {
    if (item.kind === 'image' && item.backdrop && item.locked) bottom.push(item);
    else if (item.kind === 'edge') edges.push(item);
    else top.push(item);
  }
  return bottom.concat(edges, top);
}

export function reorderStack(board: Board, ids: Iterable<string>, action: StackAction):
  { board: Board } | { reason: 'no-objects' | 'locked' | 'limit' } {
  const selection = new Set(withGroups(board, ids));
  const objects = board.items.filter(i => i.kind !== 'edge');
  const selected = objects.filter(i => selection.has(i.id));
  if (!selected.length) return { reason: 'no-objects' };
  // Don't partially reorder a mixed selection: it would change its internal order.
  if (selected.some(i => i.locked)) return { reason: 'locked' };

  let stack = objects;
  if (action === 'front' || action === 'back') {
    const rest = objects.filter(i => !selection.has(i.id));
    stack = action === 'front' ? [...rest, ...selected] : [...selected, ...rest];
  } else {
    stack = objects.slice();
    const offset = action === 'forward' ? 1 : -1;
    // Walk away from the target boundary so each run crosses at most one neighbour.
    for (let j = offset > 0 ? stack.length - 2 : 1; j >= 0 && j < stack.length; j -= offset) {
      const k = j + offset, moving = stack[j], neighbour = stack[k];
      if (selection.has(moving.id) && !selection.has(neighbour.id)) {
        stack[j] = neighbour;
        stack[k] = moving;
      }
    }
  }

  if (stack.every((item, j) => item === objects[j])) return { reason: 'limit' };
  let j = 0;
  return { board: { ...board, items: board.items.map(i => i.kind === 'edge' ? i : stack[j++]) } };
}
