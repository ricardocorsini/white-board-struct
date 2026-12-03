import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { pack, unpack } from '../src/archive.ts';
import { appendMindMapTopic, blank, createMindMap, initialCamera, layoutMindMap } from '../src/model.ts';
import { branchOutlines, copyTopicAppearance, resolveTopicAppearance, withTopicAppearance } from '../src/map-appearance.ts';

function sample() {
  let map = createMindMap({ x: 0, y: 0 }, 'Roteiro');
  map = appendMindMapTopic(map, { id: 'ramo', parentId: map.rootId, label: 'Ramo com um título comprido', appearance: { color: '#245b9e', outline: true } });
  map = appendMindMapTopic(map, { id: 'neto', parentId: 'ramo', label: 'Filho longo que ocupa mais de uma linha no mapa' });
  map = appendMindMapTopic(map, { id: 'local', parentId: 'neto', label: 'Exceção', appearance: { color: '#237454' } });
  return map;
}

test('tema, ramo e estilo local seguem precedência e permitem restaurar herança', () => {
  let map = sample();
  map = { ...map, theme: 'hypothesis' };
  assert.equal(resolveTopicAppearance(map, map.rootId).symbol, 'hypothesis');
  assert.equal(resolveTopicAppearance(map, map.rootId).shape, 'ellipse');
  assert.equal(resolveTopicAppearance(map, 'neto').color, '#245b9e');
  assert.equal(resolveTopicAppearance(map, 'local').color, '#237454');
  map = withTopicAppearance(map, 'local');
  assert.equal(resolveTopicAppearance(map, 'local').color, '#245b9e');
  assert.equal(map.topics.find(topic => topic.id === 'local').label, 'Exceção');
});

test('copiar aparência conserva texto e filhos e cada cópia pode ser editada sem afetar a origem', () => {
  const map = sample();
  const copied = copyTopicAppearance(map, 'ramo', 'neto');
  assert.equal(copied.topics.find(topic => topic.id === 'neto').label, 'Filho longo que ocupa mais de uma linha no mapa');
  assert.equal(copied.topics.find(topic => topic.id === 'neto').appearance.color, '#245b9e');
  assert.notEqual(copied, map);
  const changed = withTopicAppearance(copied, 'neto', { color: '#8b5b10' });
  assert.equal(map.topics.find(topic => topic.id === 'ramo').appearance.color, '#245b9e');
  assert.equal(changed.topics.find(topic => topic.id === 'ramo').appearance.color, '#245b9e');
});

test('contorno usa apenas descendentes desenhados nos três layouts e acompanha o recolhimento', () => {
  const map = sample();
  for (const layoutMode of ['radial', 'org', 'list']) {
    const expandedMap = { ...map, layoutMode };
    const expanded = branchOutlines(expandedMap).find(outline => outline.id === 'ramo').bounds;
    const folded = { ...expandedMap, topics: map.topics.map(topic => topic.id === 'ramo' ? { ...topic, collapsed: true } : topic) };
    const collapsed = branchOutlines(folded).find(outline => outline.id === 'ramo').bounds;
    assert.ok(expanded.w >= collapsed.w);
    assert.ok(expanded.h >= collapsed.h);
    assert.equal(collapsed.w, layoutMindMap(folded).nodes.find(node => node.topic.id === 'ramo').w + 24);
  }
});

test('tema e estilos persistem em .wbs v14 e tópico legado v13 continua abrindo', () => {
  const map = sample();
  const board = { ...blank(), items: [map] };
  const bytes = pack(board, initialCamera);
  const manifest = JSON.parse(strFromU8(unzipSync(bytes)['board.json']));
  assert.equal(manifest.version, 14);
  const reopened = unpack(bytes).board.items[0];
  assert.deepEqual(reopened.topics[1].appearance, map.topics[1].appearance);
  assert.equal(reopened.topics[1].label, map.topics[1].label);
  const legacy = { ...board, items: [{ ...map, theme: undefined, topics: map.topics.map(topic => ({ ...topic, appearance: undefined })) }] };
  const oldEntries = unzipSync(pack(legacy, initialCamera));
  const oldManifest = JSON.parse(strFromU8(oldEntries['board.json']));
  oldManifest.version = 13;
  oldEntries['board.json'] = strToU8(JSON.stringify(oldManifest));
  assert.ok(unpack(zipSync(oldEntries)).board.items[0]);
});
