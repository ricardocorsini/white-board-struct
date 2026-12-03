import { layoutMindMap, mindMapChildren } from './model.ts';
import type { MindMap, MapTheme, TopicAppearance, TopicShape, TopicSymbol, Bounds } from './model.ts';

export const themeNames: Record<MapTheme, string> = {
  classic: 'OpenStruct clássico', data: 'Dados', hypothesis: 'Hipóteses', verification: 'Verificação',
};
export const symbolNames: Record<TopicSymbol, string> = {
  none: 'Sem símbolo', data: 'Dados', hypothesis: 'Hipótese', verification: 'Verificação',
  star: 'Destaque', check: 'Conferido', question: 'Questão',
};
export const symbolGlyphs: Record<TopicSymbol, string> = {
  none: '', data: '▤', hypothesis: '◇', verification: '✓', star: '☆', check: '✔', question: '?',
};
export const shapes: TopicShape[] = ['rounded', 'rectangle', 'ellipse'];

const themes: Record<MapTheme, Required<Pick<TopicAppearance, 'color' | 'background' | 'shape' | 'strokeWidth' | 'symbol'>>> = {
  classic: { color: '#394ad0', background: '#eef0ff', shape: 'rounded', strokeWidth: 1, symbol: 'none' },
  data: { color: '#245b9e', background: '#e5edf5', shape: 'rectangle', strokeWidth: 2, symbol: 'data' },
  hypothesis: { color: '#8b5b10', background: '#f5ead3', shape: 'ellipse', strokeWidth: 2, symbol: 'hypothesis' },
  verification: { color: '#237454', background: '#e2efe9', shape: 'rounded', strokeWidth: 3, symbol: 'verification' },
};

export type ResolvedAppearance = Required<TopicAppearance>;
export function resolveTopicAppearance(map: MindMap, id: string): ResolvedAppearance {
  const byId = new Map(map.topics.map(topic => [topic.id, topic]));
  const path = [];
  for (let topic = byId.get(id); topic; topic = topic.parentId ? byId.get(topic.parentId) : undefined) path.push(topic);
  const theme = themes[map.theme ?? 'classic'];
  const appearance = path.reverse().reduce((current, topic) => ({ ...current, ...topic.appearance }), { ...theme, outline: false });
  return appearance as ResolvedAppearance;
}

export function withTopicAppearance(map: MindMap, id: string, appearance?: TopicAppearance): MindMap {
  if (!map.topics.some(topic => topic.id === id)) return map;
  return { ...map, topics: map.topics.map(topic => topic.id === id
    ? { ...topic, appearance: appearance && Object.keys(appearance).length ? appearance : undefined }
    : topic) };
}

export function copyTopicAppearance(map: MindMap, sourceId: string, targetId: string): MindMap {
  const source = map.topics.find(topic => topic.id === sourceId);
  const target = map.topics.find(topic => topic.id === targetId);
  if (!source || !target || sourceId === targetId) return map;
  return withTopicAppearance(map, targetId, source.appearance ? { ...source.appearance } : undefined);
}

export function branchOutlines(map: MindMap): { id: string; bounds: Bounds }[] {
  const { nodes } = layoutMindMap(map);
  const children = mindMapChildren(map);
  const byId = new Map(nodes.map(node => [node.topic.id, node]));
  const result: { id: string; bounds: Bounds }[] = [];
  for (const topic of map.topics) {
    if (!topic.appearance?.outline || !byId.has(topic.id)) continue;
    const visible: string[] = [];
    const visit = (id: string) => {
      const node = byId.get(id);
      if (node) visible.push(id);
      if (!node?.topic.collapsed) for (const child of children.get(id) ?? []) visit(child.id);
    };
    visit(topic.id);
    const laidOut = visible.map(id => byId.get(id)!);
    if (!laidOut.length) continue;
    const left = Math.min(...laidOut.map(node => node.x)), top = Math.min(...laidOut.map(node => node.y));
    const right = Math.max(...laidOut.map(node => node.x + node.w)), bottom = Math.max(...laidOut.map(node => node.y + node.h));
    result.push({ id: topic.id, bounds: { x: left - 12, y: top - 12, w: right - left + 24, h: bottom - top + 24 } });
  }
  return result;
}
