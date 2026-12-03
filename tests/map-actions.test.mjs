import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { pack, unpack } from '../src/archive.ts';
import { blank, createMindMap, initialCamera, appendMindMapTopic } from '../src/model.ts';
import { copySelection, pasteSelection } from '../src/selection-clipboard.ts';
import { branchMaps, graftBranch, moveBranch, removeBranch } from '../src/map-branches.ts';
import { createHistory, record, step } from '../src/history.ts';
import { filterTopicActions, setTopicAction, validCivilDate } from '../src/map-actions.ts';

const action = { title: 'Revisar desenho', owner: 'Ana', dueDate: '2028-02-29', status: 'doing' };
function sample() {
  let map = createMindMap({ x: 0, y: 0 }, 'Entrega');
  map = appendMindMapTopic(map, { id: 'a', parentId: map.rootId, label: 'Estrutura', action });
  map = appendMindMapTopic(map, { id: 'b', parentId: map.rootId, label: 'Instalações' });
  map = appendMindMapTopic(map, { id: 'c', parentId: 'a', label: 'Detalhe' });
  return map;
}

test('prazo é uma data civil válida, inclusive em ano bissexto, sem conversão por fuso', () => {
  assert.equal(validCivilDate('2028-02-29'), true);
  assert.equal(validCivilDate('2027-02-29'), false);
  assert.equal(validCivilDate('2028-13-01'), false);
  assert.equal(validCivilDate('2028-1-01'), false);
  assert.equal(validCivilDate('0000-01-01'), false);
});

test('uma ação por tópico pode ser encontrada por responsável e estado', () => {
  const map = sample();
  assert.equal(filterTopicActions(map, { status: 'doing', owner: 'an' })[0].path, 'Entrega › Estrutura');
  assert.equal(filterTopicActions(map, { status: 'done' }).length, 0);
  assert.throws(() => setTopicAction(map, 'b', { ...action, dueDate: '2027-02-29' }), /prazo/);
});

test('duplicação cria cópia independente e preserva ação em movimento, destaque e anexação', () => {
  const map = sample();
  const board = { ...blank(), items: [map] };
  const fragment = copySelection(board, new Set([map.id]));
  const duplicate = pasteSelection(board, fragment).board.items[1];
  const duplicateAction = duplicate.topics.find(topic => topic.label === 'Estrutura').action;
  assert.deepEqual(duplicateAction, action);
  const edited = setTopicAction(duplicate, duplicate.topics.find(topic => topic.label === 'Estrutura').id,
    { ...duplicateAction, status: 'done' });
  assert.equal(map.topics.find(topic => topic.id === 'a').action.status, 'doing');
  assert.equal(edited.topics.find(topic => topic.label === 'Estrutura').action.status, 'done');
  assert.equal(moveBranch(map, 'a', 'b', 'below').topics.find(topic => topic.id === 'a').action.title, action.title);
  const [branch] = branchMaps(map, new Set(['a']));
  assert.deepEqual(branch.topics.find(topic => topic.id === 'a').action, action);
  const grafted = graftBranch({ ...map, topics: map.topics.filter(topic => topic.id !== 'a' && topic.id !== 'c') }, 'b', branch).map;
  const attached = grafted.topics.find(topic => topic.id !== 'a' && topic.label === 'Estrutura');
  assert.deepEqual(attached.action, action);
  assert.notEqual(attached.action, branch.topics.find(topic => topic.id === 'a').action);
});

test('excluir ramo remove ações descendentes e desfazer/refazer restaura o estado completo', () => {
  const map = sample();
  const before = { ...blank(), items: [map] };
  const removed = { ...before, items: [removeBranch(map, 'a')] };
  assert.equal(removed.items[0].topics.some(topic => topic.action), false);
  const history = record(createHistory(before), removed);
  assert.deepEqual(step(history, 'undo').present, before);
  assert.deepEqual(step(history, 'redo').present, removed);
});

test('ações reabrem offline pelo pacote .wbs v14 e ações inválidas são rejeitadas', () => {
  const map = sample();
  const board = { ...blank(), items: [map] };
  const bytes = pack(board, initialCamera);
  const manifest = JSON.parse(strFromU8(unzipSync(bytes)['board.json']));
  assert.equal(manifest.version, 14);
  assert.deepEqual(unpack(bytes).board.items[0].topics.find(topic => topic.id === 'a').action, action);
  const corrupt = { ...board, items: [{ ...map, topics: map.topics.map(topic => topic.id === 'a'
    ? { ...topic, action: { ...action, status: 'blocked' } } : topic) }] };
  assert.throws(() => pack(corrupt, initialCamera), /WhiteboardStruct válido/);
});
