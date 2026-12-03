import type { MindMap, TopicAction } from './model.ts';

export const actionStatuses = ['todo', 'doing', 'done'] as const;
export const actionStatusLabels: Record<TopicAction['status'], string> = {
  todo: 'A fazer', doing: 'Em andamento', done: 'Concluída',
};
export const actionGlyph = (status: TopicAction['status']) => status === 'todo' ? '□' : status === 'doing' ? '↻' : '✓';

export function validCivilDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, y, m, d] = match;
  const year = Number(y), month = Number(m), day = Number(d);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function topicActions(map: MindMap) {
  const byId = new Map(map.topics.map(topic => [topic.id, topic]));
  const pathFor = (id: string) => {
    const path: string[] = [];
    for (let topic = byId.get(id); topic; topic = topic.parentId ? byId.get(topic.parentId) : undefined) path.unshift(topic.label);
    return path.join(' › ');
  };
  return map.topics.flatMap(topic => topic.action ? [{ topicId: topic.id, topicLabel: topic.label, action: topic.action,
    path: pathFor(topic.id) }] : []);
}

export function filterTopicActions(map: MindMap, filters: { status?: TopicAction['status'] | 'all'; owner?: string }) {
  const owner = filters.owner?.trim().toLocaleLowerCase('pt-BR');
  return topicActions(map).filter(row => (filters.status === undefined || filters.status === 'all' || row.action.status === filters.status) &&
    (!owner || row.action.owner?.toLocaleLowerCase('pt-BR').includes(owner)));
}

export function setTopicAction(map: MindMap, id: string, action?: TopicAction): MindMap {
  if (!map.topics.some(topic => topic.id === id)) return map;
  if (action && (!action.title.trim() || action.title.length > 200 ||
    (action.owner !== undefined && action.owner.length > 100) ||
    (action.dueDate !== undefined && !validCivilDate(action.dueDate)) || !actionStatuses.includes(action.status)))
    throw new Error('Confira o título, o responsável, o prazo e o estado da ação.');
  return { ...map, topics: map.topics.map(topic => topic.id === id ? { ...topic, action: action ? { ...action } : undefined } : topic) };
}

export function actionAccessibleName(action: TopicAction): string {
  return [action.title, actionStatusLabels[action.status], action.owner && `Responsável: ${action.owner}`,
    action.dueDate && `Prazo: ${action.dueDate}`].filter(Boolean).join('. ');
}
