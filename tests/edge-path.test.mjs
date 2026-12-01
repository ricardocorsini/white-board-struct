import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, edges, bounds, initialCamera, selectRectangle, selectLasso } from '../src/model.ts';
import { crossesBox, routeBox } from '../src/edge-path.ts';
import { updateEdge, reconnect } from '../src/connections.ts';
import { pack,unpack } from '../src/archive.ts';
import { copySelection,pasteSelection } from '../src/selection-clipboard.ts';
import { createHistory,record,step } from '../src/history.ts';
import {strFromU8,strToU8,unzipSync,zipSync} from 'fflate';
const shape=(id,x,y,kind='process')=>({id,kind:'shape',shape:kind,x,y,w:120,h:80,label:id,color:'#394ad0'});
const a=shape('a',-240,-100,'decision'),b=shape('b',100,80),c=shape('c',400,-100,'terminal');
const edge={id:'e',kind:'edge',from:'a',to:'b',fromPort:'east',toPort:'west',color:'#394ad0',route:'orthogonal',label:'Sim'};
const board=()=>({...blank('Caminhos'),items:[a,b,c,edge]});
test('roteamento ortogonal respeita portas em quadrantes distintos e nós próximos',()=>{
  for(const [x,y] of [[220,200],[220,-200],[-300,200],[-300,-200],[121,0],[0,81]]){
    const first=shape('a',0,0),second=shape('b',x,y);
    for(const fromPort of ['north','east','south','west'])for(const toPort of ['north','east','south','west']){
      const e={...edge,fromPort,toPort},line=edges({items:[first,second,e]}).get('e');
      const points=line.route.points;assert.ok(points.length>=2);
      for(let i=1;i<points.length;i++){
        assert.ok(Math.abs(points[i].x-points[i-1].x)<1e-7||Math.abs(points[i].y-points[i-1].y)<1e-7);
        for(const r of [first,second])assert.equal(crossesBox(points[i-1],points[i],r),false,JSON.stringify({x,y,fromPort,toPort,points}));
      }
    }
  }
});
test('curva ajustável tem duas pontas, rótulo e seleção no caminho e na legenda',()=>{
  const e={...edge,route:'curve',bend:{x:30,y:-240},label:'retroalimenta',startTip:'arrow',endTip:'arrow',dash:'dotted'};
  const b0={...board(),items:[a,b,c,e]},lines=edges(b0),line=lines.get('e'),r=line.route;
  assert.ok(r.d.includes('Q'));assert.equal(r.tips.length,2);
  const at=r.points[Math.floor(r.points.length/2)],rect={x:at.x-2,y:at.y-2,w:4,h:4};
  assert.ok(selectRectangle(b0.items,rect,lines).includes('e'));
  assert.ok(selectLasso(b0.items,[{x:rect.x,y:rect.y},{x:rect.x+4,y:rect.y},{x:rect.x+4,y:rect.y+4},{x:rect.x,y:rect.y+4}],lines).includes('e'));
  const label=r.label;assert.ok(selectRectangle(b0.items,{x:label.x+1,y:label.y+1,w:2,h:2},lines).includes('e'));
  assert.deepEqual(bounds(e,lines),routeBox(r));
});
test('estilos e ajuste manual sobrevivem ao arquivo, movimento, reconexão, cópia e desfazer',()=>{
  const b0=board(),styled=updateEdge(b0,'e',{route:'curve',bend:{x:40,y:-160},dash:'dotted',startTip:'arrow',label:'Não'});
  const copy=unpack(pack(styled,initialCamera)).board;assert.deepEqual(copy,styled);
  const moved={...copy,items:copy.items.map(i=>i.id==='b'?{...i,x:-800,y:-500}:i)};
  assert.notEqual(edges(moved).get('e').route.d,edges(copy).get('e').route.d);
  assert.deepEqual(moved.items.at(-1).bend,{x:40,y:-160});
  const changed=reconnect(moved,'e','to','c','south');assert.equal(changed.items.at(-1).label,'Não');
  assert.deepEqual(step(record(createHistory(styled),changed),'undo').present,styled);
  const pasted=pasteSelection(styled,copySelection(styled,new Set(['a','b']))).board;
  const twin=pasted.items.filter(i=>i.kind==='edge').at(-1);assert.notEqual(twin.id,'e');assert.deepEqual(twin.bend,{x:40,y:-160});
  const removed=updateEdge(styled,'e',{label:undefined});assert.equal(removed.items.at(-1).label,undefined);
  assert.equal(removed.items.at(-1).route,'curve');assert.equal(removed.items.length,styled.items.length);
});
test('seta reta antiga permanece sem atributos novos e com a geometria automática original',()=>{
  const old={id:'old',kind:'edge',from:'a',to:'b',color:'#394ad0'},b0={...board(),items:[a,b,old]};
  const line=edges(b0).get('old');assert.equal(line.route,undefined);
  assert.deepEqual(unpack(pack(b0,initialCamera)).board.items.at(-1),old);
});
test('v12 valida rótulos, padrão, pontas e coordenadas sem aceitar corrupção silenciosa',()=>{
  const b0=board(),packed=pack(b0,initialCamera),entries=unzipSync(packed),m=JSON.parse(strFromU8(entries['board.json']));
  assert.equal(m.version,12);
  for(const patch of [{route:'diagonal'},{bend:{x:Infinity,y:0}},{label:'x'.repeat(201)},{labelPosition:2},{dash:'outro'},{startTip:'triangulo'}])
    assert.equal(updateEdge(b0,'e',patch),b0);
  for(const patch of [{route:'diagonal'},{bend:{x:'1',y:0}},{labelPosition:-1},{endTip:'x'}]){
    const copy=structuredClone(m);Object.assign(copy.board.items.at(-1),patch);
    assert.throws(()=>unpack(zipSync({...entries,'board.json':strToU8(JSON.stringify(copy))})));
  }
});
