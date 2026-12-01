import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  cardFromPrefix,
  checkImageCapacity,
  filename,
  HEADER_SIZE,
  pack,
  unpack,
} from '../src/archive.ts';
import { blank, edges, fit, initialCamera, inkTipData, lesson, removeItems, selectLasso, selectRectangle, world, zoomAt } from '../src/model.ts';
import { importPackage, listCards } from '../src/storage.ts';

const png = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=',
    'base64',
  ),
);
const camera = { x: -9230, y: 6840, zoom: 2.75 };
const legacy = new Uint8Array(await readFile(new URL('./fixtures/whiteboardstruct-0.1.0.wbs', import.meta.url)));

test('uma aula produzida pela v0.1.0 mantém identidade, vínculos e mídia ao passar entre bibliotecas', async () => {
  const original = unzipSync(legacy);
  const manifest = JSON.parse(strFromU8(original['board.json']));
  const imported = await importPackage(new File([legacy], 'aula.wbs'));
  assert.equal(manifest.version, 1);
  assert.equal(imported.board.id, 'a76f9bda-1672-478c-8494-d25739af13c2');
  assert.equal(imported.board.title, 'Aula de revisão');
  assert.equal(imported.board.grid, false);
  assert.deepEqual(imported.camera, { x: -80, y: 48, zoom: 1.25 });
  assert.deepEqual(imported.board.items, manifest.board.items);
  const { items } = imported.board;
  assert.equal(items.find((i) => i.id === 'titulo').text, 'Tração e compressão · Δ');
  assert.deepEqual(items.find((i) => i.id === 'traco').points[1], { x: -18, y: -9 });
  assert.ok(edges(imported.board).has('ligacao'));
  assert.deepEqual(items.filter((i) => i.kind === 'image').map((i) => i.asset), ['esquema', 'esquema']);
  const title = 'Revisão da turma B';
  const board = { ...imported.board, title };
  const preview = cardFromPrefix(legacy).preview;
  const bytes = pack(board, imported.camera, preview);
  const entries = unzipSync(bytes);
  assert.deepEqual(Object.keys(entries).sort(), ['assets/esquema.png', 'board.json', 'card.json']);
  assert.deepEqual(entries['assets/esquema.png'], original['assets/esquema.png']);
  assert.deepEqual(JSON.parse(strFromU8(entries['board.json'])), {
    ...manifest, board: { ...manifest.board, title },
  });
  const reopened = await importPackage(new File([bytes], 'transferido.wbs'));
  assert.deepEqual(reopened.board, board);
  assert.deepEqual(reopened.camera, imported.camera);
  assert.notEqual(reopened.libraryId, imported.libraryId);
  assert.deepEqual(cardFromPrefix(bytes), { title, count: 7, preview, id:board.id });
});

test('a biblioteca lista a amostra histórica usando somente o primeiro registro local do ZIP', async () => {
  const entries = unzipSync(legacy);
  const expected = JSON.parse(strFromU8(entries['card.json']));
  const header = new DataView(legacy.buffer, legacy.byteOffset, legacy.byteLength);
  const end = 30 + header.getUint16(26, true) + header.getUint16(28, true) + header.getUint32(18, true);
  const prefix = legacy.subarray(0, end);
  assert.ok(end < legacy.length && end <= HEADER_SIZE);
  assert.throws(() => unpack(prefix), /incompleto/);
  const entry = { name: 'aula.wbs', modified: 0, size: legacy.length, revision: 'original' };
  const [row] = await listCards({
    entries: async () => [entry],
    read: async (name, prefixOnly) => {
      assert.equal(name, entry.name);
      assert.equal(prefixOnly, true);
      return prefix;
    },
  });
  assert.deepEqual(row.card, expected);
  assert.match(row.card.preview, /^data:image\/webp;base64,/);
});

test('v1 preenche campos opcionais ausentes e distingue uma versão futura de um arquivo inválido', () => {
  const minimal = { format: 'WhiteboardStruct', version: 1, board: {
    id: 'quadro', title: 'Aula', created: '2026-11-27T16:30:00.000Z', items: [],
  } };
  const archive = (manifest) => zipSync({ 'board.json': strToU8(JSON.stringify(manifest)) });
  const { board, camera } = unpack(archive(minimal));
  assert.equal(board.grid, true);
  assert.deepEqual(board.assets, {});
  assert.deepEqual(camera, initialCamera);
  assert.deepEqual(unpack(pack(board, camera)), { board, camera });
  for (const field of [{ grid: null }, { assets: null }, { id: '' }]) {
    assert.throws(() => unpack(archive({ ...minimal, board: { ...minimal.board, ...field } })), /válido/);
  }
  assert.throws(() => unpack(archive({ ...minimal, camera: null })), /válido/);
  for (const version of [undefined, '2', -1, 1.5]) {
    assert.throws(() => unpack(archive({ ...minimal, version })), /válido/);
  }
  assert.throws(() => unpack(archive({ format: 'WhiteboardStruct', version: 72 })), /v72.*mais recente/);
  assert.throws(() => unpack(legacy.subarray(0, -1)), /incompleto/);
});

test('pacote preserva objetos fora do enquadramento, câmera, conteúdo Unicode e imagens incorporadas', () => {
  const b = lesson();
  b.title = 'Aula ção · Δ';
  b.grid = false;
  b.assets.photo = { mime: 'image/png', bytes: png };
  b.assets.unused = { mime: 'image/png', bytes: png };
  b.items.push({
    id: 'img',
    kind: 'image',
    x: -50000,
    y: 27000,
    w: 90,
    h: 80,
    alt: 'Foto da aula',
    asset: 'photo',
  });
  b.items.push({ ...b.items.at(-1), id: 'img2', x: 750000 });
  b.items.push({
    id: 'stroke',
    kind: 'ink',
    x: 83547,
    y: -87657,
    color: '#ee44cc',
    width: 16,
    marker: true,
    opacity: 0.48,
    tip: 'both',
    points: [
      { x: 0, y: 0 },
      { x: 528, y: 883 },
    ],
  });
  const bytes = pack(b, camera),
    entries = unzipSync(bytes);
  assert.deepEqual(Object.keys(entries).sort(), ['assets/photo.png', 'board.json', 'card.json']);
  assert.equal(cardFromPrefix(bytes.slice(0, HEADER_SIZE)).title, b.title);
  assert.deepEqual(unpack(bytes), { board: { ...b, assets: { photo: b.assets.photo } }, camera });
  assert.equal(JSON.parse(strFromU8(entries['board.json'])).version, 4);
  assert.equal(inkTipData(b.items.at(-1)).startsWith('M '), true);
  assert.equal(inkTipData({ ...b.items.at(-1), tip: 'arrow' }).includes('L '), true);
  const tiny = { ...b.items.at(-1), width: 2, tip: 'both', points: [{ x: 0, y: 0 }, { x: 1e-5, y: 0 }] };
  assert.doesNotMatch(inkTipData(tiny), /NaN|Infinity/);
  const duplicateEnds = { ...tiny, points: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }] };
  assert.equal((inkTipData(duplicateEnds).match(/M /g) ?? []).length, 2);
  assert.equal(inkTipData({ ...tiny, points: [{ x: 0, y: 0 }, { x: 0, y: 0 }] }), '');
});

test('biblioteca lê apenas o prefixo do pacote e tolera prévia ausente', () => {
  const b = blank('Quadro A');
  const preview = 'data:image/png;base64,' + Buffer.from(png).toString('base64');
  const data = pack(b, initialCamera, preview);
  assert.deepEqual(cardFromPrefix(data), { title: 'Quadro A', count: 0, preview, id:b.id });
  assert.equal(cardFromPrefix(data.slice(0, 21)), undefined);
});

test('importação rejeita arquivo truncado, versão desconhecida, imagem ausente, IDs duplicados e ligação órfã', () => {
  const b = lesson(),
    data = pack(b, initialCamera);
  assert.throws(() => unpack(data.slice(0, 15)), /válido/);
  const destroy = (edit) => {
    const zip = unzipSync(data),
      m = JSON.parse(strFromU8(zip['board.json']));
    edit(m);
    zip['board.json'] = strToU8(JSON.stringify(m));
    return zipSync(zip);
  };
  assert.throws(() => unpack(destroy((m) => (m.version = 99))), /mais recente/);
  assert.throws(() => unpack(destroy((m) => m.board.items.push({ ...m.board.items[0] }))), /válido/);
  assert.throws(
    () => unpack(destroy((m) => (m.board.items.find((i) => i.kind === 'edge').from = 'absent'))),
    /válido/,
  );
  assert.throws(
    () =>
      unpack(
        destroy((m) =>
          m.board.items.push({
            id: 'pic',
            kind: 'image',
            asset: 'unknown',
            alt: '',
            x: 0,
            y: 0,
            w: 5,
            h: 5,
          }),
        ),
      ),
    /válido/,
  );
});

test('seta acompanha as duas formas e remoção de um nó apaga somente as ligações incidentes', () => {
  const b = lesson(),
    edge = b.items.find((i) => i.kind === 'edge'),
    original = edges(b).get(edge.id);
  const moved = {
    ...b,
    items: b.items.map((i) => (i.id === edge.to ? { ...i, x: i.x + 100, y: i.y + 80 } : i)),
  };
  assert.notDeepEqual(edges(moved).get(edge.id), original);
  const after = removeItems(b, new Set([edge.to]));
  assert.ok(after.items.some((i) => i.id === edge.from));
  assert.ok(after.items.some((i) => i.kind === 'edge'));
  assert.ok(
    after.items.every(
      (i) => i.id !== edge.to && !(i.kind === 'edge' && (i.from === edge.to || i.to === edge.to)),
    ),
  );
});

test('zoom preserva o ponto sob o cursor em coordenadas negativas e enquadramento inclui extremos', () => {
  const view = { w: 1150, h: 670 },
    mouse = { x: 35, y: 593 },
    a = world(mouse, camera, view);
  for (const factor of [0.0001, 0.6, 2, 100]) {
    const next = zoomAt(camera, factor, mouse, view),
      b = world(mouse, next, view);
    assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9);
    assert.ok(next.zoom >= 0.08 && next.zoom <= 12);
  }
  const b = lesson(),
    frame = fit(b.items, view);
  assert.ok(frame.zoom > 0 && Number.isFinite(frame.x));
  assert.deepEqual(fit([], view), initialCamera);
});

test('seleção retangular usa coordenadas do quadro e o laço respeita o contorno, incluindo traços e setas', () => {
  const board = blank();
  const a = { id: 'a', kind: 'shape', shape: 'process', label: 'A', color: '#123456', x: -30, y: -20, w: 20, h: 20 };
  const b = { ...a, id: 'b', x: 40, y: 40 };
  const stroke = { id: 'ink', kind: 'ink', x: -8, y: 2, color: '#000', width: 2, marker: false, points: [{ x: 0, y: 0 }, { x: 12, y: 0 }] };
  const edge = { id: 'edge', kind: 'edge', from: 'a', to: 'b', color: '#000' };
  board.items = [a, b, stroke, edge];
  const lines = edges(board);
  assert.deepEqual(selectRectangle(board.items, { x: -35, y: -25, w: 25, h: 30 }, lines), ['a', 'edge']);
  const polygon = [{ x: -35, y: -25 }, { x: 5, y: -25 }, { x: 5, y: 10 }, { x: -35, y: 10 }];
  assert.deepEqual(selectLasso(board.items, polygon, lines), ['a', 'ink', 'edge']);
  const triangle = [{ x: -30, y: -20 }, { x: 10, y: -20 }, { x: -30, y: 20 }];
  const cornerBoxOnly = { ...b, x: 5, y: 5 };
  assert.ok(!selectLasso([cornerBoxOnly], triangle).includes('b'), 'não seleciona só por estar na caixa delimitadora do laço');
});

test('nomes portáteis removem separadores e diferenciam quadros com o mesmo título', () => {
  assert.equal(filename('  Aula / 5: estudo?', 'abcd1234-9'), 'Aula 5 estudo - abcd1234.wbs');
  assert.notEqual(filename('Aula', 'abcd1234'), filename('Aula', 'efgh5678'));
});

test('a última referência libera a imagem e o limite é verificado antes da inserção', () => {
  const b = blank();
  b.assets.foto = { mime: 'image/png', bytes: png };
  const photo = { kind: 'image', asset: 'foto', alt: 'Foto', x: 0, y: 0, w: 50, h: 60 };
  b.items = [
    { ...photo, id: 'primeira' },
    { ...photo, id: 'segunda' },
  ];
  const one = removeItems(b, new Set(['primeira'])),
    empty = removeItems(one, new Set(['segunda']));
  assert.equal(one.assets.foto, b.assets.foto);
  assert.deepEqual(empty.assets, {});
  assert.throws(() => checkImageCapacity(one, 96 * 1024 * 1024), /96 MiB/);
  assert.doesNotThrow(() => checkImageCapacity(empty, 96 * 1024 * 1024));
});

test('retângulo só seleciona a seta quando toca o segmento', () => {
  const edge = { kind: 'edge', id: 'diagonal', from: 'a', to: 'b', color: '#394ad0' };
  const lines = new Map([[edge.id, [{ x: 0, y: 0 }, { x: 100, y: 100 }]]]);
  assert.deepEqual(selectRectangle([edge], { x: 1, y: 85, w: 10, h: 10 }, lines), []);
  assert.deepEqual(selectRectangle([edge], { x: 47, y: 46, w: 10, h: 10 }, lines), ['diagonal']);
  assert.deepEqual(selectRectangle([edge], { x: 0, y: 0, w: 1, h: 1 }, lines), ['diagonal']);
});
