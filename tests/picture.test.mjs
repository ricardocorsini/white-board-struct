import test from 'node:test';
import assert from 'node:assert/strict';
import { editPicture,pictureFrame,fullCrop,validCrop } from '../src/picture.ts';
import { pack,unpack } from '../src/archive.ts';
import { blank,initialCamera } from '../src/model.ts';
import { copySelection,pasteSelection } from '../src/selection-clipboard.ts';
import { createHistory,record,step } from '../src/history.ts';
import {readFileSync} from 'node:fs';
const picture={id:'photo',kind:'image',asset:'asset',alt:'Original',x:-200,y:-60,w:160,h:80};
const crop={x:.25,y:0,w:.5,h:1};
test('quatro giros, centro preservado e restauração sem alterar a mídia',()=>{
  for(const turn of [0,1,2,3]){
    const edited=editPicture(picture,crop,turn,'Recorte');
    assert.equal(edited.w,80);assert.equal(edited.h,80);
    assert.equal(edited.x+edited.w/2,picture.x+picture.w/2);
    assert.equal(edited.y+edited.h/2,picture.y+picture.h/2);
    assert.equal(edited.asset,picture.asset);assert.equal(pictureFrame(edited).turn,turn);
    assert.deepEqual(editPicture(edited,fullCrop,0,'Original'),picture);
  }
  const rotated=editPicture(picture,fullCrop,1,picture.alt);
  assert.equal(rotated.w,80);assert.equal(rotated.h,160);
});
test('recorte v10, cópias independentes e uma única mídia dentro do arquivo',()=>{
  const asset=Object.values(unpack(readFileSync(new URL('./fixtures/whiteboardstruct-0.1.0.wbs',import.meta.url))).board.assets)[0];
  const b={...blank('Imagens'),items:[editPicture(picture,crop,1,'Recorte A')],assets:{asset}};
  const result=pasteSelection(b,copySelection(b,new Set(['photo']))).board;
  assert.equal(Object.keys(result.assets).length,1);assert.equal(result.items[0].asset,result.items[1].asset);
  assert.notEqual(result.items[0].id,result.items[1].id);
  const edited=editPicture(result.items[1],{x:0,y:.5,w:1,h:.5},3,'Recorte B');
  assert.equal(result.items[0].alt,'Recorte A');assert.deepEqual(result.items[0].crop,crop);
  const final={...result,items:[result.items[0],edited]};
  assert.deepEqual(unpack(pack(final,initialCamera)).board,final);
  assert.deepEqual(step(record(createHistory(result),final),'undo').present,result);
});
test('janela de recorte não pode sair da imagem, ter área zero ou valores inválidos',()=>{
  for(const c of [{x:-.1,y:0,w:.5,h:1},{x:.8,y:0,w:.5,h:1},{x:0,y:0,w:0,h:1},{x:NaN,y:0,w:1,h:1}]){
    assert.equal(validCrop(c),false);assert.throws(()=>editPicture(picture,c,0,''));
  }
  assert.throws(()=>editPicture(picture,fullCrop,4,''));
});
