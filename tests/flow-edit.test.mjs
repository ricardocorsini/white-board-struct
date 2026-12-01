import test from 'node:test';import assert from 'node:assert/strict';
import {blank,initialCamera,edges} from '../src/model.ts';import {pack,unpack} from '../src/archive.ts';
import {createHistory,record,step} from '../src/history.ts';import {insertStep,removeStep,insertionPoint,stepLinks} from '../src/flow-edit.ts';
const shape=(id,x,label=id)=>({id,kind:'shape',shape:'process',x,y:0,w:120,h:80,label,color:'#394ad0'});
function fixture(route='straight'){return {...blank(),items:[{...shape('a',0),shape:'decision'},shape('b',600),{id:'ab',kind:'edge',from:'a',to:'b',fromPort:'east',toPort:'west',route,label:'Não',dash:'dotted',startTip:'arrow',endTip:'arrow',color:'#394ad0'}]}}
for(const route of ['straight','orthogonal','curve'])test(`inserir e retirar etapa em ${route} conserva condição, estilo, portas e undo`,()=>{
  const base=fixture(route),point=insertionPoint(base,'ab'),original=structuredClone(base),result=insertStep(base,'ab','process',point),board=result.board;
  assert.equal(board.items.length,5);assert.deepEqual(base,original);assert.equal(result.first.label,'Não');assert.equal(result.second.label,undefined);
  assert.equal(result.first.from,'a');assert.equal(result.second.to,'b');assert.equal(result.first.fromPort,'east');assert.equal(result.second.toPort,'west');
  assert.ok([result.first,result.second].every(e=>e.route===route&&e.dash==='dotted'&&edges(board).has(e.id)));
  assert.deepEqual(unpack(pack(board,initialCamera)).board,board);
  const history=record(createHistory(base,base),board);assert.equal(step(history,'undo').present,base);
  const restored=removeStep(board,result.shape.id),line=restored.items.find(i=>i.kind==='edge');assert.equal(restored.items.length,3);assert.equal(line.from,'a');assert.equal(line.to,'b');assert.equal(line.label,'Não');assert.equal(line.endTip,'arrow');
});
test('junção e decisão exigem escolha; descarte e retorno são explícitos',()=>{
  const board={...blank(),items:[shape('a',0),{...shape('m',250),shape:'decision'},shape('b',500),shape('c',700),{id:'am',kind:'edge',from:'a',to:'m',color:'#394ad0'},...['b','c'].map(to=>({id:'m'+to,kind:'edge',from:'m',to,label:to==='b'?'Sim':'Não',color:'#394ad0'}))]};
  assert.ok(stepLinks(board,'m').ambiguous);assert.throws(()=>removeStep(board,'m'),/Escolha/);
  assert.throws(()=>removeStep(board,'m',[{incoming:'am',outgoing:'mb'}]),/Confirme/);
  const next=removeStep(board,'m',[{incoming:'am',outgoing:'mb'},{incoming:'am',outgoing:'mc'}]);assert.equal(next.items.filter(i=>i.kind==='edge').length,2);assert.ok(next.items.every(i=>i.id!=='m'&&(i.kind!=='edge'||i.from!=='m'&&i.to!=='m')));
  assert.deepEqual(next.items.filter(i=>i.kind==='edge').map(i=>i.label),['Sim','Não']);assert.deepEqual(unpack(pack(next,initialCamera)).board,next);
  const returned={...board,items:board.items.map(i=>i.id==='mc'?{...i,to:'a'}:i)};assert.throws(()=>removeStep(returned,'m',[{incoming:'am',outgoing:'mc'}],true),/retorno/);
  assert.throws(()=>removeStep(board,'m',[{incoming:'am',outgoing:'mb'},{incoming:'am',outgoing:'mb'}],true),/repetido/);
});
test('bloqueios, posição inválida e ponta sem vizinhos não alteram o quadro',()=>{
  const board=fixture(),locked={...board,items:board.items.map(i=>i.id==='a'?{...i,locked:true}:i)};
  assert.throws(()=>insertStep(locked,'ab','process'),/Desbloqueie/);assert.throws(()=>insertStep(board,'ab','process',{x:NaN,y:0}),/posição/);assert.throws(()=>removeStep(board,'b'),/entrada e saída/);
});
