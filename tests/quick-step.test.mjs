import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,anchor,edges,initialCamera} from '../src/model.ts';
import {shapeGeometry,inFigure} from '../src/shapes.ts';
import {nextFigure,quickStep} from '../src/quick-step.ts';
import {pack,unpack} from '../src/archive.ts';
import {createHistory,record,step} from '../src/history.ts';
import {strFromU8,strToU8,unzipSync,zipSync} from 'fflate';
const start={id:'start',kind:'shape',shape:'terminal',label:'Início',color:'#394ad0',x:-160,y:-40,w:120,h:80};
const board=()=>({...blank('Etapas'),items:[start]});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} vs ${b}`);
test('portas seguem as silhuetas de Entrada/Saída e Documento, com área útil interna',()=>{
  for(const kind of ['input-output','document']){
    const f={...start,shape:kind,w:200,h:100},g=shapeGeometry(kind,200,100),label=g.label;
    for(const p of [{x:label.x,y:label.y},{x:label.x+label.w,y:label.y+label.h}])assert.ok(inFigure(f,{x:f.x+p.x,y:f.y+p.y}));
    near(anchor(f,f,'north').y,f.y);
    if(kind==='input-output'){near(anchor(f,f,'east').x,f.x+182);near(anchor(f,f,'west').x,f.x+18);near(anchor(f,f,'south').y,f.y+100);}
    else near(anchor(f,f,'south').y,f.y+85);
    for(let i=0;i<16;i++){
      const angle=i*Math.PI/8,center={x:f.x+100,y:f.y+50},towards={x:center.x+1000*Math.cos(angle),y:center.y+1000*Math.sin(angle)};
      const p=anchor(f,towards),dx=p.x-center.x,dy=p.y-center.y;
      assert.ok(inFigure(f,{x:center.x+dx*.999,y:center.y+dy*.999}));
      assert.equal(inFigure(f,{x:center.x+dx*1.001,y:center.y+dy*1.001}),false);
    }
  }
});
test('criar quatro etapas gera três ligações e uma ação desfaz a última dupla',()=>{
  let b=board(),source='start',before;
  for(const kind of ['input-output','process','document']){
    before=b;const r=quickStep(b,source,'east',kind,{route:'orthogonal',dash:'dotted',startTip:'arrow'});b=r.board;source=r.shape.id;
    assert.equal(r.edge.route,'orthogonal');assert.equal(r.edge.dash,'dotted');
  }
  assert.equal(b.items.filter(i=>i.kind==='shape').length,4);assert.equal(edges(b).size,3);
  assert.equal(new Set(b.items.map(i=>i.id)).size,7);
  assert.deepEqual(step(record(createHistory(before),b),'undo').present,before);
  assert.deepEqual(unpack(pack(b,initialCamera)).board,b);
});
test('arraste não sobrepõe a origem; ligar alvo existente reutiliza o nó',()=>{
  for(const direction of ['north','east','south','west']){
    const f=nextFigure(start,direction,'document',{x:-100,y:0});
    assert.ok(f.x>=start.x+start.w||f.x+f.w<=start.x||f.y>=start.y+start.h||f.y+f.h<=start.y);
  }
  const target={...start,id:'target',x:220},b={...board(),items:[start,target]};
  const r=quickStep(b,'start','east','process',{},undefined,'target');
  assert.equal(r.shape,undefined);assert.equal(r.board.items.length,3);
  assert.equal(quickStep(r.board,'start','east','process',{},undefined,'target').board,r.board);
  assert.equal(quickStep(b,'start','east','process',{},undefined,'start'),undefined);
  assert.equal(quickStep({...b,items:[{...start,locked:true},target]},'start','east','process'),undefined);
});
test('v13 conserva as formas e recusa silhuetas desconhecidas ou versão antiga',()=>{
  const r=quickStep(board(),'start','east','document'),entries=unzipSync(pack(r.board,initialCamera));
  const m=JSON.parse(strFromU8(entries['board.json']));assert.equal(m.version,13);
  for(const mutate of [m=>m.version=12,m=>m.board.items[1].shape='unknown']){
    const copy=structuredClone(m);mutate(copy);
    assert.throws(()=>unpack(zipSync({...entries,'board.json':strToU8(JSON.stringify(copy))})));
  }
});
