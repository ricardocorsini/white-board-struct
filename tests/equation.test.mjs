import test from 'node:test';
import assert from 'node:assert/strict';
import { renderEquation } from '../src/equation.ts';
import { blank, initialCamera, bounds } from '../src/model.ts';
import { pack, unpack } from '../src/archive.ts';
import { copySelection, pasteSelection } from '../src/selection-clipboard.ts';
const source=String.raw`M=\frac{F\cdot d^{2}}{\sqrt{x_1}}`;
test('fração, potência, índice e radical têm SVG autônomo, dimensões e cor',async()=>{
  const r=await renderEquation({source,size:32,color:'#394ad0'});
  assert.ok(r.width>0&&r.height>32);assert.match(r.svg,/<path /);
  assert.match(r.svg,/#394ad0/);assert.doesNotMatch(r.svg,/https?:\/\/(?!www\.w3\.org)|<script|<foreignObject|<use|currentColor/);
  const bigger=await renderEquation({source,size:64,color:'#394ad0'});
  assert.equal(bigger.width,2*r.width);assert.equal(bigger.height,2*r.height);
});
test('fonte inválida mantém o motor utilizável e recursos externos não são habilitados',async()=>{
  for(const invalid of [String.raw`\frac{a}{`,String.raw`\href{https://example.com}{link}`,'x'.repeat(2001)])
    await assert.rejects(()=>renderEquation({source:invalid,size:32,color:'#394ad0'}));
  assert.ok((await renderEquation({source:'x+1',size:32,color:'#394ad0'})).width>0);
});
test('fonte permanece editável no v9 e na cópia independente entre quadros',async()=>{
  const r=await renderEquation({source,size:32,color:'#394ad0'});
  const equation={id:'eq',kind:'equation',x:-180,y:-80,w:r.width,h:r.height,size:32,color:'#394ad0',source};
  const b={...blank('Equações'),items:[equation]};
  assert.deepEqual(unpack(pack(b,initialCamera)).board,b);
  assert.deepEqual(bounds(equation),{x:-180,y:-80,w:r.width,h:r.height});
  const copy=pasteSelection(blank('Destino'),copySelection(b,new Set(['eq']))).board;
  assert.notEqual(copy.items[0].id,equation.id);assert.equal(copy.items[0].source,source);
  assert.throws(()=>pack({...b,items:[{...equation,size:0}]},initialCamera));
});
