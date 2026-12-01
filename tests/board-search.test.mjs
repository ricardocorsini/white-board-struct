import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,removeItems} from '../src/model.ts';
import {foldText,indexBoard,findInBoard,locateTarget} from '../src/board-search.ts';
import {createHistory,record,step} from '../src/history.ts';
const shape=(id,x,label)=>({id,kind:'shape',shape:'process',x,y:0,w:120,h:80,label,color:'#394ad0'});
const items=[
 {id:'text',kind:'text',x:0,y:0,text:'Seção principal',size:24,color:'#394ad0'},
 {id:'note',kind:'note',x:0,y:100,w:160,size:24,paper:'yellow',text:'SEÇÃO da nota',ink:[]},
 {id:'eq',kind:'equation',x:300,y:0,w:100,h:40,size:32,color:'#394ad0',source:'E=mc^2'},
 {id:'photo',kind:'image',x:500,y:0,w:100,h:100,asset:'foto',alt:'Seção ilustrada'},
 shape('a',-300,'Decisão A'),shape('b',0,'Destino A'),shape('c',5000,'Decisão B'),shape('d',5300,'Destino B'),
 {id:'yes1',kind:'edge',from:'a',to:'b',color:'#394ad0',label:'Sim',route:'orthogonal'},
 {id:'yes2',kind:'edge',from:'c',to:'d',color:'#394ad0',label:'Sim',route:'orthogonal'},
 {id:'map',kind:'mind-map',x:1000,y:200,rootId:'r',topics:[{id:'r',parentId:null,label:'Mapa',collapsed:true},{id:'t',parentId:'r',label:'Seção interna',side:'right'}]},
];
const board=()=>({...blank('Busca'),items:structuredClone(items)});
test('normaliza acentos e caixa e indexa todos os campos editáveis sem indexar tinta',()=>{
  assert.equal(foldText('SEÇÃO'),'secao');const b=board(),index=indexBoard(b);
  assert.deepEqual(findInBoard(index,'secao').map(r=>r.itemId),['text','note','photo','map']);
  assert.equal(findInBoard(index,'MC^2')[0].kind,'Equação');
  assert.equal(findInBoard(index,'  ').length,0);
  const results=findInBoard(index,'SIM');assert.equal(results.length,2);
  assert.notEqual(results[0].context,results[1].context);assert.deepEqual(results.map(r=>r.key),['yes1','yes2']);
  assert.ok(findInBoard(index,'seção')[0].snippet.includes('Seção'));
});
test('reindexa renomeações, exclusões e desfazer com o mesmo ID de navegação',()=>{
  const b=board(),changed={...b,items:b.items.map(i=>i.id==='c'?{...i,label:'Decisão revisada',x:8000}:i)};
  const old=locateTarget(b,{itemId:'yes2'}).box,newBox=locateTarget(changed,{itemId:'yes2'}).box;
  assert.notEqual(old.x,newBox.x);assert.ok(findInBoard(indexBoard(changed),'Sim')[1].context.includes('Decisão revisada'));
  const removed=removeItems(changed,new Set(['c']));assert.equal(findInBoard(indexBoard(removed),'Sim').length,1);
  assert.equal(locateTarget(removed,{itemId:'yes2'}),undefined);
  const restored=step(record(createHistory(changed),removed),'undo').present;
  assert.deepEqual(findInBoard(indexBoard(restored),'Sim').map(r=>r.key),['yes1','yes2']);
});
test('tópico recolhido usa caminho e projeção temporária sem alterar o documento',()=>{
  const b=board(),before=structuredClone(b),result=findInBoard(indexBoard(b),'interna')[0];
  assert.equal(result.context,'Mapa › Seção interna');
  const location=locateTarget(b,result);assert.ok(location.box.w>0);
  assert.equal(location.projected.topics[0].collapsed,undefined);
  assert.deepEqual(b,before);assert.equal(locateTarget(b,{itemId:'map',topicId:'ausente'}),undefined);
});
test('resultados não se perdem depois da primeira centena e trechos conservam texto original',()=>{
  const b={...blank('Muitos'),items:Array.from({length:250},(_,i)=>({...items[0],id:'t'+i,text:'Prefixo '.repeat(20)+'ÁLGEBRA '+i}))};
  const results=findInBoard(indexBoard(b),'algebra');assert.equal(results.length,250);
  assert.equal(new Set(results.map(r=>r.key)).size,250);assert.ok(results.every(r=>r.snippet.includes('ÁLGEBRA')));
});
