import { strFromU8, strToU8 } from 'fflate';
import { MAX_ARCHIVE, checkBoardCapacity, pack, unpack } from './archive.ts';
import { blank, contentBounds, dissolveSingleGroups, initialCamera, uid, usedImageIds } from './model.ts';
import type { Board, Item, MapRelation, Point } from './model.ts';
import { remapRelationsForCopiedTopics } from './map-relations.ts';

const PREFIX = 'WhiteboardStruct/selection-v1:';
type Fragment = Pick<Board, 'items' | 'assets'> & Pick<Board, 'mapRelations'>;

// A connector travels only with both endpoints. Preserve the original stacking order.
export function copySelection(board: Board, ids: ReadonlySet<string>): Fragment | null {
  const items = board.items.filter(item => item.kind === 'edge'
    ? ids.has(item.from) && ids.has(item.to)
    : ids.has(item.id));
  if (!items.length) return null;
  const assets = Object.fromEntries(Array.from(usedImageIds(items), id => [id, board.assets[id]]));
  const topicIds = new Set(items.flatMap(item => item.kind === 'mind-map' ? item.topics.map(topic => topic.id) : []));
  const mapIds = new Set(items.filter(item => item.kind === 'mind-map').map(item => item.id));
  const mapRelations = board.mapRelations?.filter(relation => mapIds.has(relation.fromMapId) && mapIds.has(relation.toMapId) &&
    topicIds.has(relation.fromTopicId) && topicIds.has(relation.toTopicId));
  return structuredClone({ items, assets, ...(mapRelations?.length ? { mapRelations } : {}) });
}

export function clipboardText(fragment: Fragment): string {
  const bytes = pack({ ...blank('Seleção'), ...fragment }, initialCamera);
  return PREFIX + btoa(strFromU8(bytes, true));
}

export function readClipboardText(text: string): Fragment | null {
  if (!text.startsWith(PREFIX)) return null;
  if (text.length - PREFIX.length > Math.ceil(MAX_ARCHIVE / 3) * 4)
    throw new Error('A seleção excede o tamanho máximo de 128 MiB.');
  try {
    const { items, assets, mapRelations } = unpack(strToU8(atob(text.slice(PREFIX.length)), true)).board;
    if (!items.length) throw new Error();
    return { items, assets, ...(mapRelations?.length ? { mapRelations } : {}) };
  } catch {
    throw new Error('Não foi possível ler a seleção copiada.');
  }
}

// With a destination, center the group there. Duplicating offsets it in world coordinates.
export function pasteSelection(board: Board, fragment: Fragment, destination?: Point) {
  const box = contentBounds(fragment.items);
  if (!box) throw new Error('A seleção não contém objetos para colar.');
  const dx = destination ? destination.x - (box.x + box.w / 2) : 24;
  const dy = destination ? destination.y - (box.y + box.h / 2) : 24;
  const itemIds = new Map(fragment.items.map(item => [item.id, uid()]));
  const assetIds = new Map<string, string>();
  const assets = { ...board.assets };
  for (const [oldId, asset] of Object.entries(fragment.assets)) {
    const existing=board.assets[oldId];
    if(existing?.mime===asset.mime && existing.bytes.length===asset.bytes.length && existing.bytes.every((v,i)=>v===asset.bytes[i])){
      assetIds.set(oldId,oldId);continue;
    }
    const id = uid();
    assetIds.set(oldId, id);
    assets[id] = structuredClone(asset);
  }
  // Each copy of a group is a new group. The lock travels with the copy.
  const groupIds = new Map<string, string>();
  const copiedMaps = new Map<string, { mapId: string; topicIds: ReadonlyMap<string, string> }>();
  for (const item of fragment.items)
    if (item.kind !== 'edge' && item.group && !groupIds.has(item.group)) groupIds.set(item.group, uid());
  const inserted = dissolveSingleGroups(fragment.items).map((item): Item => {
    const id = itemIds.get(item.id)!;
    if (item.kind === 'edge')
      return { ...item, id, from: itemIds.get(item.from)!, to: itemIds.get(item.to)! };
    const position = { id, x: item.x + dx, y: item.y + dy, ...(item.group && { group: groupIds.get(item.group)! }) };
    if (item.kind === 'image') return { ...item, ...position, asset: assetIds.get(item.asset)! };
    if (item.kind === 'note') {
      const ink = item.ink.map(stroke => ({ ...structuredClone(stroke), id: uid() }));
      return { ...item, ...position, ink };
    }
    if (item.kind === 'mind-map') {
      const topicIds = new Map(item.topics.map((topic) => [topic.id, uid()]));
      copiedMaps.set(item.id, { mapId: id, topicIds });
      const topics = item.topics.map((topic) => ({
        ...topic,
        id: topicIds.get(topic.id)!,
        parentId: topic.parentId === null ? null : topicIds.get(topic.parentId)!,
      }));
      return { ...item, ...position, rootId: topicIds.get(item.rootId)!, topics };
    }
    return { ...structuredClone(item), ...position };
  });
  const copiedRelations = remapRelationsForCopiedTopics(fragment.mapRelations, copiedMaps);
  const next = { ...board, items: [...board.items, ...inserted], assets,
    ...(copiedRelations.length ? { mapRelations: [...(board.mapRelations ?? []), ...copiedRelations] } : {}) };
  checkBoardCapacity(next);
  return { board: next, ids: inserted.map(item => item.id) };
}
