import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { pack, unpack } from '../src/archive.ts';
import {
  addBoardScene, captureView, dragSceneFrame, frameScene, moveBoardScene, removeBoardScene, snapSceneRect,
  renameBoardScene, sceneRectBetween, updateBoardSceneRect,
} from '../src/board-scenes.ts';
import { createHistory, hasUnsavedContent, record, step } from '../src/history.ts';
import { blank, createMindMap, initialCamera, lesson, world } from '../src/model.ts';

const rect = { x: -650, y: -75, w: 600, h: 400 };
const camera = { x: -350, y: 125, zoom: 2 };
const landscape = { w: 1200, h: 800 };
const manifest = bytes => JSON.parse(strFromU8(unzipSync(bytes)['board.json']));

test('captura a vista em coordenadas do quadro e reenquadra sem cortar em proporções diferentes', () => {
  assert.deepEqual(captureView(camera, landscape), rect);
  assert.deepEqual(frameScene(rect, landscape), camera);
  for (const view of [{ w: 390, h: 810 }, { w: 1500, h: 380 }]) {
    const fitted = frameScene(rect, view);
    const topLeft = world({ x: 0, y: 0 }, fitted, view);
    const bottomRight = world({ x: view.w, y: view.h }, fitted, view);
    assert.ok(topLeft.x <= rect.x && topLeft.y <= rect.y);
    assert.ok(bottomRight.x >= rect.x + rect.w && bottomRight.y >= rect.y + rect.h);
    assert.equal(fitted.x, camera.x);
    assert.equal(fitted.y, camera.y);
  }
  assert.equal(captureView(camera, { w: 0, h: landscape.h }), undefined);
  assert.equal(captureView({ ...camera, zoom: 0 }, landscape), undefined);
  assert.equal(frameScene(rect, { w: landscape.w, h: -1 }), undefined);
});

test('a moldura normaliza o arraste invertido e mantém o canto oposto ao redimensionar', () => {
  const frame = { x: -80, y: -60, w: 40, h: 30 };
  assert.deepEqual(sceneRectBetween({ x: -40, y: -30 }, { x: -80, y: -60 }), frame);
  assert.equal(sceneRectBetween({ x: -40, y: -45 }, { x: -40, y: -60 }), undefined);
  const d = { x: 10, y: 15 };
  assert.deepEqual(dragSceneFrame(frame, 'move', d, 6), { x: -70, y: -45, w: 40, h: 30 });
  assert.deepEqual(dragSceneFrame(frame, 'nw', d, 6), { x: -70, y: -45, w: 30, h: 15 });
  assert.deepEqual(dragSceneFrame(frame, 'ne', d, 6), { x: -80, y: -45, w: 50, h: 15 });
  assert.deepEqual(dragSceneFrame(frame, 'sw', d, 6), { x: -70, y: -60, w: 30, h: 45 });
  assert.deepEqual(dragSceneFrame(frame, 'se', d, 6), { x: -80, y: -60, w: 50, h: 45 });
  assert.deepEqual(dragSceneFrame(frame, 'nw', { x: 100, y: 100 }, 6), { x: -46, y: -36, w: 6, h: 6 });
  assert.deepEqual(dragSceneFrame({ ...frame, w: 2 }, 'se', { x: 0, y: 0 }, 6), { ...frame, w: 2 });
  assert.equal(dragSceneFrame(frame, 'move', { x: Infinity, y: 0 }, 6), undefined);
  assert.deepEqual(frameScene(frame, { w: 500, h: 300 }, 60), { x: -60, y: -45, zoom: 6 });
});

test('molduras de cena se alinham a objetos e à grade com guias visuais', () => {
  const board = { ...lesson(), items: [{ id: 'shape', kind: 'shape', shape: 'process', label: 'Etapa',
    x: 0, y: 0, w: 100, h: 60, color: '#394ad0' }] };
  const snapped = snapSceneRect(board, { x: 104, y: 65, w: 200, h: 100 }, 1, 0);
  assert.deepEqual(snapped.rect, { x: 100, y: 60, w: 200, h: 100 });
  assert.deepEqual(snapped.guides, [
    { axis: 'x', position: 100, source: 'object' },
    { axis: 'y', position: 60, source: 'object' },
  ]);
  const grid = snapSceneRect({ ...board, items: [] }, { x: 6, y: 121, w: 100, h: 80 }, 1, 24);
  assert.equal(grid.rect.x, 0);
  assert.equal(grid.guides[0].source, 'grid');
  assert.equal(snapSceneRect(board, rect, 0).guides.length, 0);
});

test('ajustar a moldura é uma edição portátil que preserva a ordem, os IDs e o conteúdo', () => {
  let board = addBoardScene(lesson(), 'Primeira', rect);
  board = addBoardScene(board, 'Sobreposta', { ...rect, x: rect.x + 80 });
  const [first, second] = board.scenes;
  const nextRect = { x: -700, y: -135, w: 280, h: 160 };
  assert.equal(updateBoardSceneRect(board, 'ausente', nextRect), board);
  assert.equal(updateBoardSceneRect(board, first.id, { ...first.rect }), board);
  assert.equal(updateBoardSceneRect(board, first.id, { ...nextRect, h: 0 }), board);
  const next = updateBoardSceneRect(board, first.id, nextRect);
  assert.equal(next.items, board.items);
  assert.equal(next.assets, board.assets);
  assert.equal(next.scenes[1], second);
  assert.deepEqual(next.scenes[0], { ...first, rect: nextRect });
  const history = record(createHistory(board), next);
  assert.ok(hasUnsavedContent(history));
  assert.equal(step(history, 'undo').present, board);
  assert.equal(step(step(history, 'undo'), 'redo').present, next);
  assert.deepEqual(unpack(pack(next, camera)).board, next);
});

test('cenas sobrepostas são independentes dos objetos e cada edição pode ser desfeita', () => {
  const board = lesson();
  const one = addBoardScene(board, ' Enunciado ', rect);
  const two = addBoardScene(one, 'Resolução', { ...rect, x: rect.x + 60 });
  const [first, second] = two.scenes;
  assert.equal(first.title, 'Enunciado');
  assert.notEqual(first.id, second.id);
  assert.equal(moveBoardScene(two, first.id, -1), two);
  assert.equal(renameBoardScene(two, first.id, ' '), two);
  assert.equal(addBoardScene(two, 'Inválida', { ...rect, w: 0 }), two);
  assert.equal(removeBoardScene(two, 'ausente'), two);

  let history = createHistory(two);
  const moved = moveBoardScene(two, second.id, -1);
  const renamed = renameBoardScene(moved, first.id, 'Hipótese');
  const removed = removeBoardScene(renamed, second.id);
  for (const changed of [moved, renamed, removed]) {
    assert.equal(changed.items, board.items);
    assert.equal(changed.assets, board.assets);
    history = record(history, changed);
    assert.ok(hasUnsavedContent(history));
  }
  assert.deepEqual(moved.scenes.map(s => s.id), [second.id, first.id]);
  assert.equal(renamed.scenes[1].rect, first.rect);
  assert.deepEqual(removed.scenes.map(s => s.title), ['Hipótese']);
  for (const expected of [renamed, moved, two]) {
    history = step(history, 'undo');
    assert.equal(history.present, expected);
  }
  assert.ok(!hasUnsavedContent(history));
  assert.equal(step(history, 'redo').present, moved);
  assert.equal(record(history, { ...two, scenes: structuredClone(two.scenes) }), history);
});

test('o .wbs v3 preserva a ordem, os retângulos e o conteúdo; v1 e v2 abrem sem cenas', () => {
  const plain = lesson();
  const withMap = { ...plain, items: [...plain.items, createMindMap({ x: -2000, y: 500 }, 'Pilares')] };
  const legacy = pack(plain, initialCamera);
  const mapArchive = pack(withMap, initialCamera);
  assert.equal(manifest(legacy).version, 1);
  assert.equal(manifest(mapArchive).version, 2);
  assert.equal(unpack(legacy).board.scenes, undefined);
  assert.equal(unpack(mapArchive).board.scenes, undefined);

  let board = addBoardScene(withMap, 'Enunciado', rect);
  board = addBoardScene(board, 'Resolução', { ...rect, x: 900 });
  board = addBoardScene(board, 'Revisão', { ...rect, x: -1500, y: -1950 });
  board = moveBoardScene(board, board.scenes[2].id, -1);
  const portable = pack(board, camera);
  assert.equal(manifest(portable).version, 3);
  assert.deepEqual(unpack(portable), { board, camera });
  for (const { id } of board.scenes) board = removeBoardScene(board, id);
  assert.deepEqual(unpack(pack(board, camera)), { board: withMap, camera });
  assert.equal(manifest(pack(board, camera)).version, 2);
});

test('o leitor v3 rejeita títulos vazios, coordenadas inválidas e IDs repetidos', () => {
  const board = addBoardScene(blank(), 'Enunciado', rect);
  const bytes = pack(board, initialCamera);
  const changeFile = change => {
    const entries = unzipSync(bytes);
    const raw = JSON.parse(strFromU8(entries['board.json']));
    change(raw);
    entries['board.json'] = strToU8(JSON.stringify(raw));
    return zipSync(entries);
  };
  for (const change of [
    m => { delete m.board.scenes; },
    m => { m.version = 2; },
    m => { m.board.scenes.push(m.board.scenes[0]); },
    m => { m.board.scenes[0].id = '__proto__'; },
    m => { m.board.scenes[0].title = '   '; },
    m => { m.board.scenes[0].rect.w = 0; },
    m => { m.board.scenes[0].rect.x = 1e13; },
    m => { m.board.scenes[0].rect.h = '300'; },
  ]) assert.throws(() => unpack(changeFile(change)), /válido/);
});
