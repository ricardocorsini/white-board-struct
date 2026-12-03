import type { Board, Figure, MapRelation, MindMap, Point } from './model.ts';
import { anchor, layoutMindMap, uid } from './model.ts';
import { routedLine } from './edge-path.ts';
import type { EdgeLine } from './edge-path.ts';
import { visibleAncestor } from './map-visibility.ts';
import { validPort } from './connections.ts';

export type TopicEndpoint = { mapId: string; topicId: string };

export function topicExists(board: Pick<Board, 'items'>, endpoint: TopicEndpoint) {
  const map = board.items.find(item => item.id === endpoint.mapId);
  return map?.kind === 'mind-map' && map.topics.some(topic => topic.id === endpoint.topicId);
}

export function validMapRelation(value: unknown): value is MapRelation {
  if (!value || typeof value !== 'object') return false;
  const relation = value as MapRelation;
  const id = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value) &&
    !['__proto__', 'constructor', 'prototype'].includes(value);
  return id(relation.id) && id(relation.fromMapId) && id(relation.fromTopicId) &&
    id(relation.toMapId) && id(relation.toTopicId) &&
    (relation.fromMapId !== relation.toMapId || relation.fromTopicId !== relation.toTopicId) &&
    typeof relation.color === 'string' && /^#[\da-f]{6}$/i.test(relation.color) &&
    typeof relation.label === 'string' && relation.label.length <= 2000 &&
    (relation.fromPort === undefined || validPort(relation.fromPort)) &&
    (relation.toPort === undefined || validPort(relation.toPort)) &&
    (relation.route === undefined || ['straight', 'orthogonal', 'curve'].includes(relation.route)) &&
    (relation.bend === undefined || (!!relation.bend && typeof relation.bend === 'object' && Number.isFinite(relation.bend.x) && Number.isFinite(relation.bend.y))) &&
    (relation.labelPosition === undefined || (Number.isFinite(relation.labelPosition) && relation.labelPosition >= 0 && relation.labelPosition <= 1)) &&
    (relation.dash === undefined || relation.dash === 'solid' || relation.dash === 'dotted') &&
    (relation.startTip === undefined || relation.startTip === 'none' || relation.startTip === 'arrow') &&
    (relation.endTip === undefined || relation.endTip === 'none' || relation.endTip === 'arrow');
}

export function validBoardRelations(board: Pick<Board, 'items' | 'mapRelations'>) {
  const relations = board.mapRelations ?? [];
  if (!Array.isArray(relations) || !relations.every(validMapRelation) ||
      new Set(relations.map(relation => relation.id)).size !== relations.length) return false;
  return relations.every(relation => topicExists(board, { mapId: relation.fromMapId, topicId: relation.fromTopicId }) &&
    topicExists(board, { mapId: relation.toMapId, topicId: relation.toTopicId }));
}

export function createMapRelation(from: TopicEndpoint, to: TopicEndpoint, label: string, id = uid()): MapRelation {
  if (from.mapId === to.mapId && from.topicId === to.topicId) throw new Error('Escolha dois tópicos diferentes.');
  return { id, fromMapId: from.mapId, fromTopicId: from.topicId, toMapId: to.mapId, toTopicId: to.topicId,
    color: '#815bc0', route: 'curve', label: label.trim(), endTip: 'arrow', dash: 'dotted' };
}

export function reverseMapRelation(relation: MapRelation): MapRelation {
  return { ...relation, fromMapId: relation.toMapId, fromTopicId: relation.toTopicId,
    toMapId: relation.fromMapId, toTopicId: relation.fromTopicId,
    startTip: relation.endTip, endTip: relation.startTip };
}

export function removeRelationsForTopics(board: Board, removed: ReadonlyMap<string, ReadonlySet<string>>): Board {
  if (!board.mapRelations?.length) return board;
  const exists = (mapId: string, topicId: string) => !removed.get(mapId)?.has(topicId);
  const relations = board.mapRelations.filter(relation =>
    exists(relation.fromMapId, relation.fromTopicId) && exists(relation.toMapId, relation.toTopicId));
  return relations.length === board.mapRelations.length ? board : { ...board, mapRelations: relations };
}

export function remapRelationsForCopiedTopics(relations: MapRelation[] | undefined,
  copiedMaps: ReadonlyMap<string, { mapId: string; topicIds: ReadonlyMap<string, string> }>): MapRelation[] {
  if (!relations?.length) return [];
  return relations.flatMap(relation => {
    const from = copiedMaps.get(relation.fromMapId), to = copiedMaps.get(relation.toMapId);
    const fromId = from?.topicIds.get(relation.fromTopicId), toId = to?.topicIds.get(relation.toTopicId);
    if (!from || !to || !fromId || !toId) return [];
    return [{ ...relation, id: uid(), fromMapId: from.mapId, fromTopicId: fromId, toMapId: to.mapId, toTopicId: toId }];
  });
}

export function remapDetachedRelationEndpoints(relations: MapRelation[] | undefined, oldMapId: string,
  newMap: MindMap, movedTopicIds: ReadonlySet<string>): MapRelation[] | undefined {
  if (!relations?.length) return relations;
  return relations.map(relation => ({ ...relation,
    ...(relation.fromMapId === oldMapId && movedTopicIds.has(relation.fromTopicId) && { fromMapId: newMap.id }),
    ...(relation.toMapId === oldMapId && movedTopicIds.has(relation.toTopicId) && { toMapId: newMap.id }),
  }));
}

export function mapRelationLines(board: Pick<Board, 'items' | 'mapRelations'>) {
  const maps = new Map(board.items.filter((item): item is MindMap => item.kind === 'mind-map').map(map => [map.id, map]));
  const lines = new Map<string, { line: EdgeLine; fromHidden: boolean; toHidden: boolean; fromCenter: Point; toCenter: Point }>();
  for (const relation of board.mapRelations ?? []) {
    const fromMap = maps.get(relation.fromMapId), toMap = maps.get(relation.toMapId);
    if (!fromMap || !toMap) continue;
    const fromTopic = visibleAncestor(fromMap, relation.fromTopicId), toTopic = visibleAncestor(toMap, relation.toTopicId);
    const fromNode = layoutMindMap(fromMap).nodes.find(node => node.topic.id === fromTopic);
    const toNode = layoutMindMap(toMap).nodes.find(node => node.topic.id === toTopic);
    if (!fromNode || !toNode) continue;
    const fromCenter = { x: fromMap.x + fromNode.x + fromNode.w / 2, y: fromMap.y + fromNode.y + fromNode.h / 2 };
    const toCenter = { x: toMap.x + toNode.x + toNode.w / 2, y: toMap.y + toNode.y + toNode.h / 2 };
    const fromBox = { x: fromMap.x + fromNode.x, y: fromMap.y + fromNode.y, w: fromNode.w, h: fromNode.h };
    const toBox = { x: toMap.x + toNode.x, y: toMap.y + toNode.y, w: toNode.w, h: toNode.h };
    const figure = (box: typeof fromBox, id: string): Figure => ({ ...box, id, kind: 'shape', shape: 'process', label: '', color: '#815bc0' });
    const a = figure(fromBox, relation.fromTopicId), b = figure(toBox, relation.toTopicId);
    const edge = { ...relation, kind: 'edge' as const, from: relation.fromTopicId, to: relation.toTopicId };
    const line = routedLine(edge, a, b, [anchor(a, toCenter, relation.fromPort), anchor(b, fromCenter, relation.toPort)]);
    lines.set(relation.id, { line, fromHidden: fromTopic !== relation.fromTopicId, toHidden: toTopic !== relation.toTopicId, fromCenter, toCenter });
  }
  return lines;
}
