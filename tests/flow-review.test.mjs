import test from 'node:test';import assert from 'node:assert/strict';import {blank} from '../src/model.ts';import {reviewFlow} from '../src/flow-review.ts';
const shape=(id,kind='process')=>({id,kind:'shape',shape:kind,x:0,y:0,w:120,h:80,label:id,color:'#394ad0'});
const edge=(from,to,label)=>({id:from+'-'+to,kind:'edge',from,to,color:'#394ad0',...(label!==undefined?{label}:{})});
function fixture(){return {...blank(),items:[shape('a','terminal'),shape('b','decision'),shape('c'),shape('d'),shape('e','terminal'),shape('i'),edge('a','b'),edge('b','c','Sim'),edge('b','d'),edge('c','b'),edge('d','e')]}}
test('ciclo legítimo com saída é aceito; isolada e condição ausente são separadas',()=>{
  const board=fixture(),original=structuredClone(board),result=reviewFlow(board,undefined,['a'],['e']);
  assert.deepEqual(board,original);assert.deepEqual(result.findings.map(f=>[f.rule,f.kind,f.target]),[['missing-condition','suggestion','b-d'],['isolated','structure','i']]);
  assert.ok(!result.findings.some(f=>f.rule==='cycle-without-exit'));
});
test('ciclo alcançável sem caminho ao final e caminhos não alcançáveis são diagnosticados',()=>{
  const source=fixture(),board={...source,items:source.items.filter(i=>i.id!=='b-d')};
  const result=reviewFlow(board,undefined,['a'],['e']);assert.ok(result.findings.some(f=>f.rule==='cycle-without-exit'));assert.ok(result.findings.some(f=>f.rule==='unreachable'&&f.target==='d'));
  const changed=reviewFlow(board,undefined,['a','d'],['b','e']);assert.ok(!changed.findings.some(f=>f.rule==='unreachable'));assert.ok(!changed.findings.some(f=>f.rule==='cycle-without-exit'));
});
test('três resultados nomeados, dois finais e convergência não geram falsos positivos',()=>{
  const board={...blank(),items:[shape('a','terminal'),shape('b','decision'),shape('c'),shape('d'),shape('e','terminal'),shape('f','terminal'),edge('a','b'),edge('b','c','Aprovado'),edge('b','d','Rever'),edge('b','f','Encerrar'),edge('c','e'),edge('d','e')]};
  assert.equal(reviewFlow(board).findings.length,0);
  const repeated={...board,items:board.items.map(i=>i.id==='b-d'?{...i,label:'aprovádo'}:i)};assert.ok(reviewFlow(repeated).findings.some(f=>f.rule==='repeated-condition'));
});
test('revisão parcial e ausência de entradas/finais são explícitas; IDs sobrevivem a edição e movimento',()=>{
  const board=fixture(),partial=reviewFlow(board,new Set(['b','c']));assert.ok(partial.messages.some(m=>m.includes('parcial')));
  const none=reviewFlow(board,undefined,[],[]);assert.ok(none.messages.some(m=>m.includes('entrada')));assert.ok(none.messages.some(m=>m.includes('final')));assert.ok(!none.findings.some(f=>f.rule==='unreachable'||f.rule==='cycle-without-exit'));
  const before=reviewFlow(board),renamed={...board,items:board.items.map(i=>i.id==='d'?{...i,label:'Destino revisado',x:900}:i)},after=reviewFlow(renamed);
  assert.equal(after.findings.find(f=>f.rule==='missing-condition').key,before.findings.find(f=>f.rule==='missing-condition').key);assert.ok(after.findings.find(f=>f.rule==='missing-condition').message.includes('Destino revisado'));
  assert.ok(!reviewFlow({...renamed,items:renamed.items.map(i=>i.id==='b-d'?{...i,label:'Não'}:i)}).findings.some(f=>f.rule==='missing-condition'));
});
