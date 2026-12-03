import assert from 'node:assert/strict';
import test from 'node:test';
import { boardObjectEntries, objectAccessibleName } from '../src/board-object-list.ts';

const board = { items: [
  { id: 'shape-a', kind: 'shape', shape: 'process', label: 'Entrada', x: 0, y: 0, w: 80, h: 40, color: '#000' },
  { id: 'shape-b', kind: 'shape', shape: 'process', label: 'Saída', x: 120, y: 0, w: 80, h: 40, color: '#000', locked: true },
  { id: 'edge', kind: 'edge', from: 'shape-a', to: 'shape-b', label: 'Sim', color: '#000' },
  { id: 'image', kind: 'image', alt: 'Esquema do processo', asset: 'a', x: 0, y: 0, w: 10, h: 10 },
  { id: 'map', kind: 'mind-map', rootId: 'root', topics: [{ id: 'root', parentId: null, label: 'Plano' }], x: 0, y: 0 },
] };

test('lista objetos com nomes legíveis, texto alternativo, bloqueio e extremidades da conexão', () => {
  const entries = boardObjectEntries(board);
  assert.equal(entries.length, board.items.length);
  assert.equal(entries.find(item => item.id === 'image').name, 'Imagem: Esquema do processo');
  assert.equal(entries.find(item => item.id === 'shape-b').name, 'Forma: Saída, bloqueado');
  assert.equal(entries.find(item => item.id === 'edge').name, 'Conexão: Sim; de Entrada para Saída');
  assert.equal(objectAccessibleName(board, board.items[4]), 'Mapa mental: Plano');
});
