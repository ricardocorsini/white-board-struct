import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, createMindMap, initialCamera, uid } from '../src/model.ts';
import { pack, unpack } from '../src/archive.ts';
import { flowToMindMap, mindMapBranchToFlow } from '../src/map-flow-conversion.ts';
import { copySelection, pasteSelection } from '../src/selection-clipboard.ts';

const shape = (label, shapeKind = 'process') => ({ id: uid(), kind: 'shape', shape: shapeKind, label, x: 0, y: 0, w: 160, h: 80, color: '#394ad0' });
const edge = (from, to, label, id = uid()) => ({ id, kind: 'edge', from, to, color: '#394ad0', label, route: 'curve', endTip: 'arrow' });

test('converter um ramo insere formas e setas independentes e mantém a fonte sem alterações', () => {
  const map = createMindMap({ x: 100, y: 100 }, 'Estrutura');
  map.topics.push({ id: 'a', parentId: map.rootId, label: 'Rigidez' },
    { id: 'b', parentId: 'a', label: 'Deslocamento', parentLabel: 'Sim' },
    { id: 'c', parentId: map.rootId, label: 'Carga' });
  const board = { ...blank(), items: [map], assets: {} }, before = structuredClone(board);
  const result = mindMapBranchToFlow(board, map.id, map.rootId, 'right');
  assert.deepEqual(board, before);
  const added = result.board.items.filter(item => result.ids.has(item.id));
  assert.equal(added.filter(item => item.kind === 'shape').length, 4);
  assert.equal(added.filter(item => item.kind === 'edge').length, 3);
  assert.ok(added.some(item => item.kind === 'edge' && item.label === 'Sim'));
  assert.equal(result.board.items[0], map);
  assert.equal(new Set(added.map(item => item.id)).size, added.length);
  const reverse = mindMapBranchToFlow(board, map.id, 'a', 'down', true);
  assert.ok(reverse.board.items.some(item => item.kind === 'edge' && item.to === reverse.focusId));
});

test('projetar ciclo, junção e múltiplas entradas cria uma árvore sem repetir etapas e relações rotuladas', () => {
  const a = shape('Início', 'decision'), b = shape('Ação'), c = shape('Junção'), d = shape('Revisão');
  const links = [edge(a.id, b.id, 'Sim'), edge(a.id, c.id, 'Não'), edge(b.id, d.id, 'Revisar'),
    edge(d.id, c.id, 'Concluir'), edge(c.id, b.id, 'Retorno')];
  const board = { ...blank(), items: [a, b, c, d, ...links], assets: {} }, before = structuredClone(board);
  const result = flowToMindMap(board, new Set([a.id, b.id, c.id, d.id]), a.id);
  assert.deepEqual(board, before);
  const map = result.board.items.find(item => item.kind === 'mind-map');
  assert.equal(map.topics.length, 4);
  assert.equal(new Set(map.topics.map(topic => topic.id)).size, 4);
  assert.deepEqual(map.topics.filter(topic => topic.parentLabel).map(topic => topic.parentLabel).sort(), ['Não', 'Revisar', 'Sim']);
  assert.deepEqual(result.board.mapRelations.filter(relation => relation.fromMapId === map.id).map(relation => relation.label).sort(), ['Concluir', 'Retorno']);
  const reopened = unpack(pack(result.board, initialCamera)).board;
  const reopenedMap = reopened.items.find(item => item.kind === 'mind-map');
  assert.equal(reopenedMap.topics.length, 4);
  assert.deepEqual(reopened.mapRelations.map(relation => relation.label).sort(), ['Concluir', 'Retorno']);
  assert.deepEqual(reopenedMap.topics.map(topic => topic.parentLabel).filter(Boolean).sort(), ['Não', 'Revisar', 'Sim']);
  assert.equal(result.board.items.filter(item => item.kind === 'shape').length, 4);
  assert.ok(result.warnings.some(warning => warning.includes('Tipos de forma')));
});

test('a cópia do mapa remapeia tópicos e relações sem compartilhar IDs com o original', () => {
  const a = shape('A'), b = shape('B');
  const board = { ...blank(), items: [a, b, edge(a.id, b.id, 'Vai'), edge(b.id, a.id, 'Volta')], assets: {} };
  const first = flowToMindMap(board, new Set([a.id, b.id]), a.id).board;
  const map = first.items.find(item => item.kind === 'mind-map');
  const selection = copySelection(first, new Set([map.id]));
  const copied = pasteSelection(first, selection).board;
  const maps = copied.items.filter(item => item.kind === 'mind-map');
  assert.equal(maps.length, 2);
  assert.notEqual(maps[0].id, maps[1].id);
  assert.ok(maps[0].topics.every(topic => !maps[1].topics.some(copy => copy.id === topic.id)));
  assert.equal(first.mapRelations.length, 1);
  assert.equal(copied.mapRelations.length, 2);
  const [originalRelation, copiedRelation] = copied.mapRelations;
  assert.notEqual(originalRelation.id, copiedRelation.id);
  assert.equal(copiedRelation.fromMapId, maps[1].id);
  assert.equal(copiedRelation.toMapId, maps[1].id);
  assert.ok(!maps[0].topics.some(topic => topic.id === copiedRelation.fromTopicId || topic.id === copiedRelation.toTopicId));
});
