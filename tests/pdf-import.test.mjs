import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, initialCamera } from '../src/model.ts';
import { MAX_IMAGE, pack, remainingImageBytes, unpack } from '../src/archive.ts';
import { createHistory, record, step } from '../src/history.ts';
import { paintOrder } from '../src/stacking.ts';
import { insertPdfPages, parsePdfPageRange, pdfPageSize, pdfPageTitle } from '../src/pdf-import.ts';

const asset = { mime: 'image/png', bytes: Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10) };
const page = (number, width = 420, height = 630, description) => ({ number, width, height, description, asset });
const shape = (id, x) => ({ id, kind: 'shape', x, y: 60, w: 160, h: 90, shape: 'process', label: id, color: '#394ad0' });

test('intervalos preservam a ordem digitada e não duplicam páginas', () => {
  assert.deepEqual(parsePdfPageRange('3–5, 1; 3, 2', 5), [3, 4, 5, 1, 2]);
  assert.deepEqual(parsePdfPageRange('1, 3', 5), [1, 3]);
  for (const range of ['', '1,,2', 'a', '3-', '0', '6', '5–2', '1-9007199254740992'])
    assert.throws(() => parsePdfPageRange(range, 5), undefined, range);
  assert.throws(() => parsePdfPageRange('1-100001', 100001), /mais páginas/);
});

test('proporção e orientação independem da resolução', () => {
  assert.deepEqual(pdfPageSize(420, 630, 1500), { w: 1000, h: 1500 });
  assert.deepEqual(pdfPageSize(630, 420, 900), { w: 900, h: 600 });
  assert.throws(() => pdfPageSize(Infinity, 45, 900), /dimensões/);
  const title = pdfPageTitle('📐'.repeat(110), 930);
  assert.ok(title.length <= 180);
  assert.match(title, /^(?:📐)+ · página 930$/u);
});

test('o fundo fica atrás das setas; cenas e mídias sobrevivem ao arquivo e a um único desfazer', () => {
  const link = { id: 'ab', kind: 'edge', from: 'a', to: 'b', color: '#394ad0' };
  const board = { ...blank(), items: [shape('a', -100), shape('b', 400), link],
    scenes: [{ id: 'antiga', title: 'Já existia', rect: { x: -100, y: 60, w: 120, h: 80 } }] };
  const before = structuredClone(board);
  const result = insertPdfPages(board, 'Slides.pdf', [page(1), page(3, 630, 420, ' Vista da viga ')], initialCamera, 10000);
  const next = result.board, [first, second] = next.items;
  assert.deepEqual(board, before);
  assert.deepEqual(next.scenes.map(scene => scene.title), ['Já existia', 'Slides · página 1', 'Slides · página 3']);
  assert.equal(first.locked, true);
  assert.equal(second.backdrop, true);
  assert.equal(second.alt, 'Slides · página 3 — Vista da viga');
  assert.ok(first.x > 560 && first.h > first.w && second.w > second.h && second.y > first.y + first.h);
  assert.deepEqual(paintOrder(next.items).slice(0, 3), [first, second, link]);
  assert.equal(paintOrder([link, { ...first, locked: false }])[0], link);
  assert.deepEqual(unpack(pack(next, initialCamera)).board, next);
  const saved = record(createHistory(board), next);
  assert.equal(step(saved, 'undo').present, board);
  assert.equal(step(step(saved, 'undo'), 'redo').present, next);
});

test('erro em uma página descarta toda a preparação e nunca cria imagens órfãs', () => {
  const board = blank(), clone = structuredClone(board);
  assert.throws(() => insertPdfPages(board, 'a.pdf', [page(1), page(3)], initialCamera, 10), /página 3.*orçamento/);
  assert.throws(() => insertPdfPages(board, 'a.pdf', [page(1), page(1)], initialCamera, 100), /repetida/);
  assert.throws(() => insertPdfPages(board, 'a.pdf', [page(1)], initialCamera, remainingImageBytes(board) + 1), /espaço disponível/);
  const oversized = new Uint8Array(MAX_IMAGE + 1);
  oversized.set(asset.bytes);
  assert.throws(() => insertPdfPages(board, 'a.pdf', [page(1), { ...page(2), asset: { ...asset, bytes: oversized } }], initialCamera, remainingImageBytes(board)), /página 2.*resolução/);
  assert.deepEqual(board, clone);
});
