import test from 'node:test';
import assert from 'node:assert/strict';
import { anchor, blank, edges, initialCamera, removeItems } from '../src/model.ts';
import { reconnect } from '../src/connections.ts';
import { pack, unpack } from '../src/archive.ts';
import { createHistory, record, step } from '../src/history.ts';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
const shape = (id, kind, x, y) => ({ id, kind: 'shape', shape: kind, x, y, w: 120, h: 80, label: id, color: '#394ad0' });
const a = shape('a', 'decision', -240, -120), b = shape('b', 'process', 100, 60), c = shape('c', 'terminal', 350, -120);
const edge = { id: 'e', kind: 'edge', from: 'a', to: 'b', fromPort: 'east', toPort: 'north', color: '#394ad0' };
const board = () => ({ ...blank('Âncoras'), items: [a, b, c, edge] });
test('portas cardinais estão na borda de retângulo, elipse e losango', () => {
  for (const s of [a, b, c]) for (const [port, x, y] of [
    ['north', s.x+s.w/2, s.y], ['east', s.x+s.w, s.y+s.h/2],
    ['south', s.x+s.w/2, s.y+s.h], ['west', s.x, s.y+s.h/2],
  ]) assert.deepEqual(anchor(s, { x: -1000, y: 300 }, port), { x, y });
  const old = { ...edge }; delete old.fromPort; delete old.toPort;
  assert.deepEqual(edges({ items: [a,b,old] }).get('e'), [anchor(a,{x:160,y:100}), anchor(b,{x:-180,y:-80})]);
  const moved = { ...a, x: 800, y: -700, w: 200, h: 200 };
  assert.deepEqual(edges({ items: [moved,b,edge] }).get('e'), [{x:1000,y:-600},{x:160,y:60}]);
});
test('reconectar, desfazer, remover um nó e restaurar não deixa ligações órfãs', () => {
  const b0=board(), b1=reconnect(b0,'e','to','c','west');
  assert.equal(b1.items.at(-1).to,'c'); assert.equal(b1.items.at(-1).toPort,'west');
  assert.deepEqual(step(record(createHistory(b0),b1),'undo').present,b0);
  for (const id of ['a','ausente']) assert.equal(reconnect(b0,'e','to',id,'south'),b0);
  assert.equal(reconnect(b0,'e','to','b','north'),b0);
  const removed=removeItems(b1,new Set(['c']));
  assert.equal(removed.items.some(i=>i.kind==='edge'),false);
  assert.deepEqual(step(record(createHistory(b1),removed),'undo').present,b1);
  const locked={...b0,items:b0.items.map(i=>i.kind==='shape'?{...i,locked:true}:i)};
  assert.equal(reconnect(locked,'e','to','c','west'),locked);
});
test('arquivo v11 preserva portas e rejeita versões, alvos ou âncoras inválidos', () => {
  const b0=board(), packed=pack(b0,initialCamera);
  assert.deepEqual(unpack(packed).board,b0);
  const entries=unzipSync(packed), m=JSON.parse(strFromU8(entries['board.json']));
  assert.equal(m.version,11);
  for (const change of [m=>m.version=10,m=>m.board.items.at(-1).toPort='diagonal',m=>m.board.items.at(-1).to='ausente']) {
    const copy=structuredClone(m);change(copy);
    assert.throws(()=>unpack(zipSync({...entries,'board.json':strToU8(JSON.stringify(copy))})));
  }
});
