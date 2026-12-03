import type { Board, Edge, Figure, MapRelation, MindMap, MindMapTopic } from './model.ts';
import { contentBounds, layoutMindMap, uid } from './model.ts';
import { flowGraph } from './flow-graph.ts';
import { organizeFlow } from './flow-layout.ts';
import { descendants } from './map-branches.ts';

export type FlowMapDirection = 'down' | 'right';
export type FlowMapResult = { board: Board; ids: Set<string>; warnings: string[]; focusId?: string; focusTopicId?: string };

export function mindMapBranchToFlow(board: Board, mapId: string, topicId: string, direction: FlowMapDirection = 'down', reverse = false): FlowMapResult {
  const map = board.items.find(item => item.id === mapId);
  if (map?.kind !== 'mind-map' || !map.topics.some(topic => topic.id === topicId)) throw new Error('Escolha um ramo válido do mapa.');
  if (map.locked) throw new Error('Desbloqueie o mapa antes de converter o ramo.');
  const topicIds = descendants(map, topicId);
  const expanded = { ...map, topics: map.topics.map(topic => ({ ...topic, collapsed: undefined })) };
  const layout = layoutMindMap(expanded), nodes = new Map(layout.nodes.map(node => [node.topic.id, node]));
  const figures: Figure[] = map.topics.filter(topic => topicIds.has(topic.id)).map(topic => {
    const node = nodes.get(topic.id);
    if (!node) throw new Error(`Não foi possível posicionar o tópico “${topic.label}”.`);
    const w = Math.max(160, node.w), h = Math.max(80, node.h);
    return { id: uid(), kind: 'shape', shape: 'process', label: topic.label, color: '#394ad0',
      x: map.x + node.x + (node.w - w) / 2, y: map.y + node.y + (node.h - h) / 2, w, h };
  });
  const figureByTopic = new Map(map.topics.filter(topic => topicIds.has(topic.id)).map((topic, index) => [topic.id, figures[index]]));
  const edges: Edge[] = map.topics.filter(topic => topicIds.has(topic.id) && topic.parentId && topicIds.has(topic.parentId))
    .map(topic => ({ id: uid(), kind: 'edge', from: (figureByTopic.get(reverse ? topic.id : topic.parentId!)!).id,
      to: (figureByTopic.get(reverse ? topic.parentId! : topic.id)!).id, color: '#6875bc', route: 'orthogonal',
      label: topic.parentLabel ?? '', endTip: 'arrow' }));
  const ids = new Set([...figures.map(figure => figure.id), ...edges.map(edge => edge.id)]);
  const initial = { ...board, items: [...board.items, ...figures, ...edges] };
  const arranged = organizeFlow(initial, { direction, orthogonal: true, preserveBends: true, resetPorts: false }, ids);
  return { board: arranged.board, ids, warnings: arranged.warnings, focusId: figureByTopic.get(topicId)?.id };
}

export function flowToMindMap(board: Board, selection: ReadonlySet<string>, rootShapeId: string,
  at?: { x: number; y: number }, reverse = false): FlowMapResult {
  const graph = flowGraph(board, selection.size ? selection : undefined), root = graph.nodes.find(node => node.id === rootShapeId);
  if (!root) throw new Error('Escolha a etapa inicial do fluxograma.');
  if (graph.nodes.length > 500) throw new Error('O mapa comporta até 500 etapas. Reduza a seleção e tente novamente.');
  const topicIds = new Map(graph.nodes.map(node => [node.id, uid()]));
  const parents = new Map<string, { parentId: string; label: string }>();
  const treeEdges = new Set<string>(), visited = new Set([root.id]), queue = [root.id];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const from = queue[cursor];
    const nextEdges = reverse ? (graph.incoming.get(from) ?? []).map(edge => ({ ...edge, from: edge.to, to: edge.from,
      fromPort: edge.toPort, toPort: edge.fromPort, startTip: edge.endTip, endTip: edge.startTip })) : graph.outgoing.get(from) ?? [];
    for (const edge of nextEdges) {
      if (visited.has(edge.to)) continue;
      visited.add(edge.to); queue.push(edge.to); treeEdges.add(edge.id);
      parents.set(edge.to, { parentId: from, label: edge.label?.trim() ?? '' });
    }
  }
  const warnings: string[] = [];
  for (const node of graph.nodes) if (!visited.has(node.id)) {
    visited.add(node.id); parents.set(node.id, { parentId: root.id, label: '' });
    warnings.push(`“${node.label || 'Etapa sem nome'}” não é alcançável a partir do início escolhido; será incluída como ramo direto da raiz.`);
  }
  const topics: MindMapTopic[] = graph.nodes.map(node => {
    const parent = parents.get(node.id), original = node.label || 'Etapa sem nome', label = Array.from(original).slice(0, 72).join('');
    if (label !== original) warnings.push(`O tópico “${original}” excede 72 caracteres e será abreviado no mapa; o fluxograma original permanece intacto.`);
    return { id: topicIds.get(node.id)!, label, parentId: node.id === root.id ? null : topicIds.get(parent?.parentId ?? root.id)!,
      ...(parent?.label && { parentLabel: parent.label }) };
  });
  const mapId = uid(), rootId = topicIds.get(root.id)!;
  const sourceBounds = contentBounds(graph.nodes);
  const position = at ?? (sourceBounds ? { x: sourceBounds.x + sourceBounds.w + 100, y: sourceBounds.y } : { x: 0, y: 0 });
  const map: MindMap = { ...position, id: mapId, kind: 'mind-map', rootId, layoutMode: 'org', topics };
  const relations: MapRelation[] = graph.edges.filter(edge => !treeEdges.has(edge.id)).map(edge => {
    const from = reverse ? edge.to : edge.from, to = reverse ? edge.from : edge.to,
      fromPort = reverse ? edge.toPort : edge.fromPort, toPort = reverse ? edge.fromPort : edge.toPort,
      startTip = reverse ? edge.endTip : edge.startTip, endTip = reverse ? edge.startTip : edge.endTip;
    return { id: uid(), fromMapId: mapId, fromTopicId: topicIds.get(from)!, toMapId: mapId, toTopicId: topicIds.get(to)!,
    color: edge.color, ...(fromPort && { fromPort }), ...(toPort && { toPort }),
    ...(edge.route && { route: edge.route }), ...(edge.bend && { bend: edge.bend }), label: edge.label?.trim() ?? '',
    ...(edge.labelPosition !== undefined && { labelPosition: edge.labelPosition }), ...(edge.dash && { dash: edge.dash }),
    ...(startTip && { startTip }), ...(endTip && { endTip }),
  }; });
  if (graph.nodes.some(node => node.shape !== 'process')) warnings.push('Tipos de forma e estilos próprios do fluxograma não existem no mapa; o original foi mantido no quadro.');
  const result = { ...board, items: [...board.items, map], ...(relations.length ? { mapRelations: [...(board.mapRelations ?? []), ...relations] } : {}) };
  return { board: result, ids: new Set([map.id]), warnings, focusId: map.id, focusTopicId: rootId };
}
