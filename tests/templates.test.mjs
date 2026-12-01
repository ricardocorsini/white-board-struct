import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pack,unpack} from '../src/archive.ts';
import {blank,initialCamera,contentBounds,uid} from '../src/model.ts';
import {createHistory,record,step} from '../src/history.ts';
import {cloneTemplate,insertTemplate,builtinTemplates,isTemplateFile,rightOfContent} from '../src/template-model.ts';
const {board}=unpack(await readFile(new URL('./fixtures/whiteboardstruct-0.1.0.wbs',import.meta.url)));

test('modelos geram aulas independentes com mídias, ligações e cenas remapeadas',()=>{
  const source={...board,scenes:[{id:'scene',title:'Enunciado',rect:{x:-20,y:10,w:500,h:300}}]};
  const original=structuredClone(source),a=cloneTemplate(source,'Turma A'),b=cloneTemplate(source,'Turma B');
  assert.notEqual(a.id,b.id);assert.notEqual(a.id,source.id);
  for(const next of [a,b]){
    assert.deepEqual(unpack(pack(next,initialCamera)).board,next);
    assert.ok(next.items.every(i=>!source.items.some(j=>j.id===i.id)));
    for(const e of next.items.filter(i=>i.kind==='edge')){assert.ok(next.items.some(i=>i.id===e.from));assert.ok(next.items.some(i=>i.id===e.to))}
    assert.notEqual(next.scenes[0].id,'scene');assert.deepEqual(next.scenes[0].rect,source.scenes[0].rect);
    for(const image of next.items.filter(i=>i.kind==='image'))assert.ok(next.assets[image.asset]);
  }
  const image=a.items.find(i=>i.kind==='image');a.assets[image.asset].bytes[0]^=1;a.items[0].x+=400;
  assert.deepEqual(source,original);assert.notDeepEqual(a.assets,b.assets);
});
test('inserção desloca cenas e pode ser desfeita inteira sem perder a aula atual',()=>{
  const source=builtinTemplates[1].create(),dest={...blank('Aula atual'),scenes:[{id:'old',title:'Antes',rect:{x:0,y:0,w:100,h:100}}]};
  const position={x:1250,y:800},box=contentBounds(source.items),next=insertTemplate(dest,source,position);
  assert.equal(next.id,dest.id);assert.equal(next.title,dest.title);assert.equal(next.scenes.length,4);
  assert.equal(next.scenes[1].rect.x,source.scenes[0].rect.x+position.x-box.x-box.w/2);
  assert.equal(next.scenes[1].rect.y,source.scenes[0].rect.y+position.y-box.y-box.h/2);
  const history=record(createHistory(dest,dest),next);assert.equal(step(history,'undo').present,dest);assert.equal(step(step(history,'undo'),'redo').present,next);
  assert.ok(rightOfContent(next,source).x>contentBounds(next.items).x+contentBounds(next.items).w);
  assert.throws(()=>insertTemplate(dest,blank(),position),/não contém/);assert.throws(()=>insertTemplate(dest,source,{x:NaN,y:0}),/posição/);
});
test('modelos originais têm cenas e perguntas previstas',()=>{
  assert.deepEqual(builtinTemplates[1].create().scenes.map(s=>s.title),['Enunciado','Desenvolvimento','Síntese']);
  assert.deepEqual(builtinTemplates[2].create().items.map(i=>i.text),['O que ficou claro?','Qual dúvida ficou?']);
  for(const t of builtinTemplates)assert.deepEqual(unpack(pack(t.create(),initialCamera)).board.items.map(i=>i.kind),t.create().items.map(i=>i.kind));
});
test('somente o nome gerado para um modelo o separa dos quadros da biblioteca',()=>{
  const generated=`modelo-openstruct-${uid()}.wbs`;
  assert.ok(isTemplateFile(generated));
  for(const name of ['aula.wbs','modelo-openstruct-pilares.wbs','modelo-openstruct-abc-123.wbs',`../${generated}`])assert.ok(!isTemplateFile(name),name);
});
