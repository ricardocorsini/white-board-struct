import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromMinimap, minimapContent, minimapProjection, minimapRect, minimapSize, minimapViewport, toMinimap } from '../src/minimap.ts';

const figure = (id, x, y) => ({ id, kind: 'shape', x, y, w: 120, h: 60, shape: 'process', label: id, color: '#394ad0' });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} versus ${b}`);

test('equações participam do enquadramento com suas dimensões visíveis', () => {
  const equation = { id: 'eq', kind: 'equation', x: -350, y: 900, w: 240, h: 80,
    source: 'E=mc^2', size: 32, color: '#000000' };
  const box = { x: -350, y: 900, w: 240, h: 80 };
  assert.deepEqual(minimapContent([equation]), {
    blocks: [{ kind: 'equation', box }], box, connectors: [],
  });
});

test('projeção mantém a proporção e converte em ambos os sentidos no quadro distante', () => {
  const camera = { x: -7500, y: 1240, zoom: 1.25 };
  const viewport = minimapViewport(camera, { w: 1400, h: 850 });
  const frame = minimapProjection(viewport, { x: 5800, y: -3000, w: 1800, h: 900 });
  for (const point of [{ x: -7550, y: 1250 }, { x: 7321, y: -2760 }, { x: 0, y: 0 }]) {
    const miniature = toMinimap(frame, point);
    const back = fromMinimap(frame, miniature);
    near(back.x, point.x);
    near(back.y, point.y);
  }
  const rect = minimapRect(frame, viewport);
  near(rect.w / rect.h, viewport.w / viewport.h);
  assert.ok(rect.x > 0 && rect.x + rect.w < minimapSize.w);
});

test('o limite da miniatura reúne massas, vínculos e uma câmera completamente fora do conteúdo', () => {
  const a = figure('a', -6400, -280), b = figure('b', 7100, 350);
  const edge = { id: 'e', kind: 'edge', from: 'a', to: 'b', color: '#394ad0' };
  const image = { id: 'photo', kind: 'image', x: -800, y: 2500, w: 550, h: 120, alt: 'Foto', asset: 'raw' };
  const overview = minimapContent([a, b, edge, image]);
  assert.deepEqual(overview.blocks.map(i => i.kind), ['shape', 'shape', 'image']);
  assert.equal(overview.connectors.length, 1);
  assert.equal(overview.connectors[0][0].x, a.x + a.w);
  assert.equal(overview.connectors[0][1].x, b.x);
  assert.deepEqual(overview.box, { x: -6400, y: -280, w: 13620, h: 2900 });

  const viewport = minimapViewport({ x: 39000, y: -34000, zoom: 3 }, { w: 1200, h: 800 });
  const frame = minimapProjection(viewport, overview.box);
  for (const box of [overview.box, viewport]) {
    const r = minimapRect(frame, box);
    assert.ok(r.x > 0 && r.y > 0 && r.x + r.w < minimapSize.w && r.y + r.h < minimapSize.h);
  }
});

test('quadro vazio, ponto único e duas proporções sempre produzem um retângulo utilizável', () => {
  assert.deepEqual(minimapContent([]), { blocks: [], box: undefined, connectors: [] });
  const camera = { x: -1000, y: 1500, zoom: 2 };
  const square = minimapViewport(camera, { w: 400, h: 400 });
  const tall = minimapViewport(camera, { w: 300, h: 780 });
  for (const view of [square, tall, { x: camera.x, y: camera.y, w: 0, h: 0 }]) {
    for (const box of [undefined, { x: 1000, y: -1500, w: 0, h: 0 }]) {
      const projection = minimapProjection(view, box);
      assert.ok(Number.isFinite(projection.scale) && projection.scale > 0);
      const click = fromMinimap(projection, toMinimap(projection, camera));
      near(click.x, camera.x);
      near(click.y, camera.y);
    }
  }
  near(square.w / square.h, 1);
  assert.ok(tall.w < square.w && tall.h > square.h);
  assert.ok(minimapViewport({ ...camera, zoom: 4 }, { w: 400, h: 400 }).w < square.w);
});

test('cenas aparecem como alvos navegáveis e ampliam o enquadramento do minimapa', () => {
  const scene = { id: 'review', title: 'Revisão', rect: { x: -900, y: 1400, w: 500, h: 360 } };
  const overview = minimapContent([figure('item', 0, 0)], [scene]);
  assert.deepEqual(overview.scenes, [{ id: 'review', title: 'Revisão', box: scene.rect }]);
  assert.deepEqual(overview.box, { x: -900, y: 0, w: 1020, h: 1760 });
  const projection = minimapProjection(minimapViewport({ x: 2000, y: -2000, zoom: 1 }, { w: 800, h: 600 }), overview.box);
  const frame = minimapRect(projection, overview.scenes[0].box);
  assert.ok(frame.x > 0 && frame.y > 0 && frame.w > 0 && frame.h > 0);
});
