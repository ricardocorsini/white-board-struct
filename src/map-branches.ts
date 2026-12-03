import { MAX_MIND_MAP_TOPICS, effectiveLayout, layoutMindMap, mindMapChildren, revealTopic, uid, withBranchSides } from './model.ts';
import type { MindMap, MindMapDirection, MindMapTopic, Point } from './model.ts';

export type Placement = 'child' | 'above' | 'below';
export type TopicCommand = 'append' | 'above' | 'below' | 'rename';
export type BranchCommand = 'up' | 'down' | 'promote' | 'demote';
export const branchCommandKeys: Record<MindMapDirection, BranchCommand> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'promote', ArrowRight: 'demote',
};

export function descendants(map: MindMap, id: string) {
  const children = mindMapChildren(map);
  const ids = new Set([id]);
  for (const parent of ids) for (const topic of children.get(parent) ?? []) ids.add(topic.id);
  return ids;
}

export function removeBranch(map: MindMap, id: string): MindMap {
  if (id === map.rootId || !map.topics.some(topic => topic.id === id)) return map;
  const removed = descendants(map, id);
  return withBranchSides({ ...map, topics: map.topics.filter(topic => !removed.has(topic.id)) });
}

export function moveBranch(map: MindMap, id: string, targetId: string, placement: Placement, keepSide = false): MindMap {
  const source = map.topics.find(t => t.id === id);
  const target = map.topics.find(t => t.id === targetId);
  if (!source || !target || id === map.rootId || descendants(map, id).has(targetId)) return map;
  const parentId = placement === 'child' ? target.id : target.parentId;
  if (!parentId) return map;
  const topics = map.topics.filter(t => t !== source);
  const index = placement === 'child' ? topics.length : topics.indexOf(target) + Number(placement === 'below');
  // Reordering lines in the outline preserves each sibling's side on the radial canvas.
  const neighborSide = keepSide && parentId === source.parentId ? source.side : target.side ?? source.side;
  const side = parentId === map.rootId ? neighborSide : undefined;
  const moved: MindMapTopic = { ...source, id, label: source.label, parentId, ...(source.pin && { pin: source.pin }), ...(source.layoutMode && { layoutMode: source.layoutMode }), ...(source.collapsed && { collapsed: true }) };
  if (side) moved.side = side;
  else if (parentId !== map.rootId) delete moved.side;
  topics.splice(index, 0, moved);
  return revealTopic(withBranchSides({ ...map, topics }), id);
}

export function commandTarget(map: MindMap, id: string, command: BranchCommand, includeBothSides = false) {
  const topic = map.topics.find(t => t.id === id);
  if (!topic?.parentId) return;
  if (command === 'promote') return topic.parentId === map.rootId ? undefined :
    { id: topic.parentId, placement: 'below' as const };
  const withinSide = !includeBothSides && (map.layoutMode ?? 'radial') === 'radial';
  const siblings = map.topics.filter(t => t.parentId === topic.parentId && (!withinSide || t.side === topic.side));
  const index = siblings.indexOf(topic);
  const target = siblings[index + (command === 'down' ? 1 : -1)];
  if (target) return { id: target.id, placement: (command === 'demote' ? 'child' : command === 'up' ? 'above' : 'below') as Placement };
}

export function topicCenter(map: MindMap, id: string): Point {
  const node = layoutMindMap(revealTopic(map, id)).nodes.find(n => n.topic.id === id);
  if (!node) throw new Error('Tópico indisponível.');
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
}

export function translatePin(topic: MindMapTopic, dx: number, dy: number): MindMapTopic {
  return topic.pin ? { ...topic, pin: { x: topic.pin.x + dx, y: topic.pin.y + dy } } : topic;
}

// A subtree uses the ordinary portable map format. Only its root loses its external parent.
export function branchMaps(map: MindMap, selected: ReadonlySet<string>): MindMap[] {
  const parents = new Map(map.topics.map(t => [t.id, t.parentId]));
  return map.topics.filter(t => {
    if (!selected.has(t.id)) return false;
    for (let parent = t.parentId; parent; parent = parents.get(parent) ?? null)
      if (selected.has(parent)) return false;
    return true;
  }).map(root => {
    const ids = descendants(map, root.id);
    const origin = topicCenter(map, root.id);
    return withBranchSides({ ...map, id: uid(), layoutMode: effectiveLayout(map, root.id), rootId: root.id, topics: map.topics.filter(t => ids.has(t.id))
      .map(t => {
        if (t !== root) return translatePin(t, -origin.x, -origin.y);
        const detached = { ...t, parentId: null, pin: undefined };
        delete detached.side;
        return detached;
      }) });
  });
}

export function graftBranch(map: MindMap, parentId: string, branch: MindMap) {
  if (!map.topics.some(t => t.id === parentId) || map.topics.length + branch.topics.length > MAX_MIND_MAP_TOPICS)
    throw new Error('O destino é inválido ou o mapa excederia o limite de tópicos.');
  const ids = new Map(branch.topics.map(t => [t.id, uid()]));
  const topics = branch.topics.map(t => ({
    id: ids.get(t.id)!, label: t.label, ...(t.action && { action: { ...t.action } }),
    ...(t.layoutMode && { layoutMode: t.layoutMode }),
    ...(t.id === branch.rootId && branch.layoutMode && branch.layoutMode !== 'radial' && { layoutMode: branch.layoutMode }), ...(t.collapsed && { collapsed: true }), parentId: t.parentId === null ? parentId : ids.get(t.parentId)!,
  }));
  const id = ids.get(branch.rootId)!;
  const next = revealTopic(withBranchSides({ ...map, topics: [...map.topics, ...topics] }), id);
  const origin = topicCenter(next, id);
  const pins = new Map<string, Point>(branch.topics.filter(t => t.pin).map(t => [ids.get(t.id)!, translatePin(t, origin.x, origin.y).pin!]));
  return { map: pins.size ? { ...next, topics: next.topics.map(t => pins.has(t.id) ? { ...t, pin: pins.get(t.id) } : t) } : next, id };
}
