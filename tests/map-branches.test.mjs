import assert from 'node:assert/strict';
import test from 'node:test';
import { branchMaps, commandTarget, graftBranch, moveBranch } from '../src/map-branches.ts';
import { appendMindMapTopic, createMindMap, blank, initialCamera } from '../src/model.ts';
import { createHistory, record, step } from '../src/history.ts';
import { pack, unpack } from '../src/archive.ts';
import { clipboardText, readClipboardText } from '../src/selection-clipboard.ts';

function example() {
  let map = createMindMap({ x: 20, y: 15 }, 'Aula');
  for (const [id, parentId] of [['A', map.rootId], ['B', map.rootId], ['Ensaios', 'A'], ['Solo', 'Ensaios'], ['Aco', 'Ensaios']])
    map = appendMindMapTopic(map, { id, label: id, parentId });
  return map;
}
test('mover e desfazer um ramo mantém os descendentes, IDs e ordem', () => {
  const map = example(), board = { ...blank(), items: [map] };
  for (const bad of ['Solo', 'Ensaios']) assert.equal(moveBranch(map, 'Ensaios', bad, 'child'), map);
  assert.equal(moveBranch(map, map.rootId, 'A', 'child'), map);
  const changed = moveBranch(map, 'Ensaios', 'B', 'child');
  assert.equal(changed.topics.find(t => t.id === 'Ensaios').parentId, 'B');
  assert.deepEqual(changed.topics.filter(t => t.parentId === 'Ensaios'), map.topics.filter(t => t.parentId === 'Ensaios'));
  assert.equal(step(record(createHistory(board), { ...board, items: [changed] }), 'undo').present, board);
  assert.deepEqual(commandTarget(map, 'Aco', 'demote'), { id: 'Solo', placement: 'child' });
  assert.deepEqual(commandTarget(map, 'Solo', 'down'), { id: 'Aco', placement: 'below' });
  assert.deepEqual(commandTarget(map, 'Ensaios', 'promote'), { id: 'A', placement: 'below' });
});
test('copiar pai e filho leva uma única subárvore independente entre arquivos', () => {
  const source = example(), dest = example();
  const items = branchMaps(source, new Set(['Ensaios', 'Solo']));
  assert.equal(items.length, 1);
  const fragment = readClipboardText(clipboardText({ items, assets: {} }));
  const result = graftBranch(dest, 'B', fragment.items[0]);
  assert.equal(result.map.topics.length, dest.topics.length + 3);
  const children = result.map.topics.filter(t => t.parentId === result.id);
  assert.deepEqual(children.map(t => t.label), ['Solo', 'Aco']);
  assert.ok(children.every(t => !source.topics.some(s => s.id === t.id)));
  for (const map of [source, result.map]) {
    const board = { ...blank(), items: [map] };
    assert.deepEqual(unpack(pack(board, initialCamera)).board, board);
  }
});
test('copiar um filho da raiz remove o lado externo para manter a raiz portátil válida', () => {
  const source = example();
  const rootChild = branchMaps(source, new Set(['A']))[0];
  assert.equal(rootChild.topics[0].parentId, null);
  assert.equal(rootChild.topics[0].side, undefined);
  const text = clipboardText({ items: [rootChild], assets: {} });
  const fragment = readClipboardText(text);
  assert.equal(fragment.items[0].rootId, 'A');
  assert.equal(fragment.items[0].topics[0].side, undefined);
});
test('mover um filho da raiz para dentro de um ramo remove o lado radial externo', () => {
  const source = example();
  const rootChild = source.topics.find(topic => topic.id === 'B');
  assert.ok(rootChild.side);
  const moved = moveBranch(source, 'B', 'Ensaios', 'child');
  const topic = moved.topics.find(item => item.id === 'B');
  assert.equal(topic.parentId, 'Ensaios');
  assert.equal(topic.side, undefined);
  assert.doesNotThrow(() => pack({ ...blank(), items: [moved] }, initialCamera));
});
