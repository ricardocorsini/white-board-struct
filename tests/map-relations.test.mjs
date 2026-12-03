import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, initialCamera, createMindMap } from '../src/model.ts';
import { pack, unpack } from '../src/archive.ts';
import { createMapRelation, mapRelationLines, remapRelationsForCopiedTopics, reverseMapRelation, validBoardRelations } from '../src/map-relations.ts';
import { copySelection, pasteSelection } from '../src/selection-clipboard.ts';
import { attachMap, detachBranch } from '../src/map-placement.ts';

function fixture() {
  const first = createMindMap({ x: 0, y: 0 }, 'Mapa A');
  first.topics.push({ id: 'topic-a', parentId: first.rootId, label: 'Rigidez' });
  const second = createMindMap({ x: 400, y: 0 }, 'Mapa B');
  second.topics.push({ id: 'topic-b', parentId: second.rootId, label: 'Deslocamento' });
  const board = { ...blank('Relações'), items: [first, second], assets: {} };
  const relation = createMapRelation({ mapId: first.id, topicId: 'topic-a' },
    { mapId: second.id, topicId: 'topic-b' }, 'influencia', 'relation-1');
  return { board: { ...board, mapRelations: [relation] }, first, second, relation };
}

test('relação transversal rotulada é validada e sobrevive a salvar e reabrir', () => {
  const { board, relation } = fixture();
  assert.equal(validBoardRelations(board), true);
  const reopened = unpack(pack(board, initialCamera)).board;
  assert.deepEqual(reopened.mapRelations, [relation]);
  assert.equal(validBoardRelations(reopened), true);
});

test('inverter relação troca as pontas sem perder o rótulo e rejeita autorrelação', () => {
  const { relation, first } = fixture();
  const reversed = reverseMapRelation(relation);
  assert.equal(reversed.fromTopicId, relation.toTopicId);
  assert.equal(reversed.toTopicId, relation.fromTopicId);
  assert.equal(reversed.label, 'influencia');
  assert.throws(() => createMapRelation({ mapId: first.id, topicId: first.rootId },
    { mapId: first.id, topicId: first.rootId }, 'self'));
});

test('cópia preserva a relação somente quando os dois mapas e tópicos são remapeados', () => {
  const { relation } = fixture();
  const maps = new Map([
    [relation.fromMapId, { mapId: 'copy-map-a', topicIds: new Map([[relation.fromTopicId, 'copy-topic-a']]) }],
    [relation.toMapId, { mapId: 'copy-map-b', topicIds: new Map([[relation.toTopicId, 'copy-topic-b']]) }],
  ]);
  const [copy] = remapRelationsForCopiedTopics([relation], maps);
  assert.equal(copy.fromMapId, 'copy-map-a');
  assert.equal(copy.fromTopicId, 'copy-topic-a');
  assert.equal(copy.toMapId, 'copy-map-b');
  assert.equal(copy.toTopicId, 'copy-topic-b');
  assert.notEqual(copy.id, relation.id);
  assert.deepEqual(remapRelationsForCopiedTopics([relation], new Map([[relation.fromMapId, maps.get(relation.fromMapId)]])), []);
});

test('copiar e colar os dois mapas cria relação independente, e copiar um mapa não a duplica', () => {
  const { board, first, second } = fixture();
  const fragment = copySelection(board, new Set([first.id, second.id]));
  assert.equal(fragment?.mapRelations?.length, 1);
  const pasted = pasteSelection(board, fragment);
  const copy = pasted.board.mapRelations.at(-1);
  assert.notEqual(copy.id, board.mapRelations[0].id);
  assert.equal(validBoardRelations(pasted.board), true);
  const partial = copySelection(board, new Set([first.id]));
  assert.equal(partial?.mapRelations, undefined);
});

test('destacar e anexar um ramo conserva as extremidades por ID', () => {
  const { board, first, second } = fixture();
  const detachedBoard = detachBranch(board, first, 'topic-a', 'detached-map', { x: 0, y: 0 });
  assert.equal(detachedBoard.mapRelations[0].fromMapId, 'detached-map');
  assert.equal(validBoardRelations(detachedBoard), true);
  const detached = detachedBoard.items.find(item => item.id === 'detached-map');
  const attached = attachMap(detachedBoard, detached, first.id, first.rootId);
  assert.equal(attached.mapRelations[0].fromMapId, first.id);
  assert.equal(validBoardRelations(attached), true);
  assert.equal(second.topics.find(topic => topic.id === 'topic-b').label, 'Deslocamento');
});

test('tópico recolhido mantém a relação visível no ancestral e a ponta ainda resolve', () => {
  const { board, first, relation } = fixture();
  first.topics.push({ id: 'topic-hidden', parentId: 'topic-a', label: 'Rigidez local' });
  first.topics = first.topics.map(topic => topic.id === 'topic-a' ? { ...topic, collapsed: true } : topic);
  const updated = { ...board, items: [first, ...board.items.slice(1)], mapRelations: [
    { ...relation, fromTopicId: 'topic-hidden' },
  ] };
  const geometry = mapRelationLines(updated).get(relation.id);
  assert.equal(geometry.fromHidden, true);
  assert.equal(validBoardRelations(updated), true);
});
