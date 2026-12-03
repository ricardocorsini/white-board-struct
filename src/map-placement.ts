import { descendants, topicCenter, translatePin } from './map-branches.ts';
import { effectiveLayout, MAX_MIND_MAP_TOPICS, revealTopic, withBranchSides } from './model.ts';
import type { Board, MindMap, Point } from './model.ts';
import { remapDetachedRelationEndpoints } from './map-relations.ts';

export type PlacementAction = 'detach' | 'attach' | 'pin' | 'unpin';
export const placementNames = { detach: 'Destacar ramo', attach: 'Anexar a um tópico',
  pin: 'Fixar posição', unpin: 'Voltar ao layout automático' } as const;
const replace = (board: Board, map: MindMap) =>
  ({ ...board, items: board.items.map(item => item.id === map.id ? map : item) });

export function positionBranch(board: Board, map: MindMap, id: string, pin?: Point): Board {
  if (id === map.rootId || !map.topics.some(t => t.id === id)) throw new Error('Selecione um ramo.');
  if (pin && !validPosition(pin)) throw new Error('Informe coordenadas válidas.');
  return replace(board, { ...map, topics: map.topics.map(t => t.id === id ? { ...t, pin } : t) });
}
export function validPosition(point: Point) {
  return [point.x, point.y].every(n => Number.isFinite(n) && Math.abs(n) < 1e13);
}

export function detachBranch(board: Board, map: MindMap, id: string, newId: string, at: Point): Board {
  if (id === map.rootId || !validPosition(at) || board.items.some(i => i.id === newId))
    throw new Error('Não foi possível destacar este ramo.');
  const center = topicCenter(map, id), ids = descendants(map, id);
  const topics = map.topics.filter(t => ids.has(t.id)).map(t => t.id === id
    ? { ...t, parentId: null, parentLabel: undefined, pin: undefined, side: undefined, layoutMode: undefined }
    : translatePin(t, -center.x, -center.y));
  const detached = withBranchSides({ ...map, ...at, id: newId, rootId: id, layoutMode: effectiveLayout(map, id), topics });
  const remaining = replace(board, { ...map, topics: map.topics.filter(t => !ids.has(t.id)) });
  const relations = remapDetachedRelationEndpoints(board.mapRelations, map.id, detached, ids);
  return { ...remaining, items: [...remaining.items, detached], ...(relations ? { mapRelations: relations } : {}) };
}

export function attachMap(board: Board, source: MindMap, targetId: string, parentId: string, before?: string): Board {
  const target = board.items.find(i => i.id === targetId);
  if (source.locked || target?.locked) throw new Error('Desbloqueie o mapa antes de anexar.');
  if (source.id === targetId || target?.kind !== 'mind-map' || !target.topics.some(t => t.id === parentId))
    throw new Error('Escolha um tópico em outro mapa.');
  if (source.topics.length + target.topics.length > MAX_MIND_MAP_TOPICS) throw new Error('O destino excederia o limite de tópicos.');
  const existing = new Set(target.topics.map(t => t.id));
  if (source.topics.some(t => existing.has(t.id))) throw new Error('Os mapas têm tópicos com o mesmo identificador.');
  const index = before ? target.topics.findIndex(t => t.id === before && t.parentId === parentId) : target.topics.length;
  if (index < 0) throw new Error('Escolha a ordem entre os filhos do destino.');
  const side = parentId === target.rootId && before ? target.topics[index].side : undefined;
  const moved = source.topics.map(t => t.id === source.rootId
    ? { ...t, parentId, side, layoutMode: source.layoutMode === 'radial' ? undefined : source.layoutMode }
    : { ...translatePin(t, source.x - target.x, source.y - target.y), side: undefined });
  const topics = [...target.topics.slice(0, index), ...moved, ...target.topics.slice(index)];
  const merged = revealTopic(withBranchSides({ ...target, topics }), source.rootId);
  const relations = board.mapRelations?.map(relation => ({ ...relation,
    ...(relation.fromMapId === source.id && { fromMapId: targetId }),
    ...(relation.toMapId === source.id && { toMapId: targetId }),
  }));
  return { ...board, items: board.items.filter(i => i.id !== source.id).map(i => i.id === targetId ? merged : i),
    ...(relations ? { mapRelations: relations } : {}) };
}
