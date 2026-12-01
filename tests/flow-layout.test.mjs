import test from 'node:test';import assert from 'node:assert/strict';
import {blank,initialCamera} from '../src/model.ts';import {pack,unpack} from '../src/archive.ts';
import {organizeFlow,defaultFlowLayout} from '../src/flow-layout.ts';import {flowGraph,flowComponents,reachable} from '../src/flow-graph.ts';
import {createHistory,record,step} from '../src/history.ts';
function fixture(){const items='abcdefghijk'.split('').map((id,n)=>({id,kind:'shape',shape:id==='b'?'decision':id==='a'||id==='h'?'terminal':'process',x:-300+n%3*30,y:-200+n%2*30,w:150+n%2*30,h:90,label:id,color:'#394ad0'}));
  const pairs=[['a','b'],['b','c'],['b','d'],['c','e'],['d','e'],['e','f'],['f','g'],['g','c'],['g','h'],['i','j']];
  items.push(...pairs.map(([from,to],n)=>({id:'e'+n,kind:'edge',from,to,color:'#394ad0',route:'orthogonal',dash:n%2?'dotted':'solid',...(from==='b'?{label:to==='c'?'Sim':'Não'}:{})})),{id:'note',kind:'note',x:900,y:100,w:180,size:24,paper:'yellow',text:'Preservar',ink:[]});return {...blank(),items};}
const hit=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
for(const direction of ['down','right'])test(`organização ${direction} conserva IDs, adjacências, componentes, estilo e estabilidade`,()=>{
  const board=fixture(),original=structuredClone(board),result=organizeFlow(board,{...defaultFlowLayout,direction}),next=result.board;
  assert.deepEqual(board,original);assert.deepEqual(next.items.map(i=>i.id),board.items.map(i=>i.id));assert.equal(result.components,3);assert.equal(result.returns.size,1);
  const nodes=next.items.filter(i=>i.kind==='shape');for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++)assert.ok(!hit(nodes[i],nodes[j]),`${nodes[i].id}/${nodes[j].id}`);
  for(const edge of next.items.filter(i=>i.kind==='edge')){const old=board.items.find(i=>i.id===edge.id);for(const key of ['from','to','color','label','dash','route'])assert.equal(edge[key],old[key]);}
  assert.equal(next.items.find(i=>i.id==='note'),board.items.find(i=>i.id==='note'));
  assert.deepEqual(organizeFlow(next,{...defaultFlowLayout,direction}).board,next);assert.deepEqual(unpack(pack(next,initialCamera)).board,next);
  assert.equal(step(record(createHistory(board,board),next),'undo').present,board);
});
test('formas fixadas, dobras escolhidas e conteúdo fora da seleção são preservados',()=>{
  const initial=fixture(),board={...initial,items:initial.items.map(i=>i.id==='c'?{...i,locked:true}:i.id==='e3'?{...i,bend:{x:30,y:40},fromPort:'east',toPort:'west'}:i)};
  const chosen=new Set('abcdefgh'.split('')),result=organizeFlow(board,defaultFlowLayout,chosen);
  for(const id of ['c','i','j','k','note'])assert.equal(result.board.items.find(i=>i.id===id),board.items.find(i=>i.id===id));
  const e=result.board.items.find(i=>i.id==='e3');assert.deepEqual(e.bend,{x:30,y:40});assert.equal(e.fromPort,'east');assert.ok(result.warnings.length);
  const oldNodes=result.board.items.filter(i=>i.kind==='shape');for(const n of oldNodes.filter(i=>chosen.has(i.id)&&!i.locked))for(const other of oldNodes.filter(i=>i!==n))assert.ok(!hit(n,other));
  const automatic=organizeFlow(board,{...defaultFlowLayout,preserveBends:false,resetPorts:true},chosen).board.items.find(i=>i.id==='e3');assert.equal(automatic.bend,undefined);assert.equal(automatic.fromPort,'auto');
});
test('grafo admite seleção por ligação, paralelo, múltiplas entradas e ciclo sem recursão infinita',()=>{
  const board=fixture(),graph=flowGraph(board,new Set(['e0']));assert.deepEqual(graph.nodes.map(n=>n.id),['a','b']);assert.ok(graph.boundary.length);
  const all=flowGraph(board);assert.equal(flowComponents(all,true).some(c=>c.length===4),true);assert.equal(reachable(all,['a']).has('h'),true);assert.equal(reachable(all,['h'],true).has('a'),true);
  const parallel={...board,items:[...board.items,{...board.items.find(i=>i.id==='e1'),id:'parallel',label:'Outra hipótese'}]};
  const result=organizeFlow(parallel);assert.ok(result.board.items.find(i=>i.id==='parallel').bend);assert.throws(()=>organizeFlow(board,defaultFlowLayout,new Set(['note'])),/etapa/);
});
