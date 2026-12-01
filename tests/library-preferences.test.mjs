import test from 'node:test';import assert from 'node:assert/strict';
import {defaultPreferences,readPreferences,visibleLibrary,toggleFavorite,isFavorite,preferencesKey} from '../src/library-preferences.ts';
import {pack,cardFromPrefix,HEADER_SIZE} from '../src/archive.ts';import {blank,initialCamera} from '../src/model.ts';
import {listCards} from '../src/storage.ts';
const entry=(name,title,modified=10,id)=>({name,modified,size:100,revision:'r',card:{title,count:0,...(id?{id}:{})}});
test('busca normaliza acentos e caixa no título e arquivo, e ordenação é estável entre repetidos',()=>{
  const cards=Array.from({length:120},(_,i)=>entry(`${i}.wbs`,i%30===0?'Álgebra':`Aula ${i}`,i));
  assert.equal(visibleLibrary(cards,{...defaultPreferences(),query:'ALGEBRA'}).length,4);
  assert.equal(visibleLibrary(cards,{...defaultPreferences(),query:'119.wbs'})[0].name,'119.wbs');
  const repeated=[entry('b.wbs','Álgebra'),entry('a.wbs','algebra')];
  for(const order of ['title','modified'])assert.deepEqual(visibleLibrary(repeated,{...defaultPreferences(),order}).map(e=>e.name),['a.wbs','b.wbs']);
  assert.equal(visibleLibrary(cards,{...defaultPreferences(),query:'nada disso'}).length,0);
});
test('favoritos são por documento e pasta; arquivos antigos têm fallback por nome',()=>{
  const a=entry('igual.wbs','A',10,'doc-a'),b=entry('igual.wbs','B',10,'doc-b');let p=toggleFavorite(a,defaultPreferences());
  assert.ok(isFavorite(a,p));assert.ok(!isFavorite(b,p));assert.ok(isFavorite({...a,name:'renomeado.wbs'},p));
  assert.notEqual(preferencesKey('pastaA'),preferencesKey('pastaB'));assert.ok(!isFavorite(a,defaultPreferences()));
  p=toggleFavorite(a,p);assert.equal(p.favorites.length,0);
  const old={...a,card:undefined},legacy=toggleFavorite(old,defaultPreferences());assert.ok(isFavorite(a,legacy));assert.equal(toggleFavorite(a,legacy).favorites.length,0);
  assert.deepEqual(readPreferences({...p,order:'inválida',query:7,favorites:[null,7,'file:a','doc:b','doc:b']}),{query:'',order:'modified',onlyFavorites:false,favorites:['file:a','doc:b']});
});
test('120 arquivos usam só prefixos, erro de um arquivo não impede os demais e ID vem do cabeçalho',async()=>{
  const source=blank('Álgebra'),bytes=pack(source,initialCamera),calls=[];const entries=Array.from({length:120},(_,i)=>{const {card,...e}=entry(`${i}.wbs`,'Quadro',i);return e});
  const cards=await listCards({entries:async()=>entries,read:async(name,prefix)=>{calls.push({name,prefix});if(name==='3.wbs')throw Error('sem acesso');return bytes.slice(0,HEADER_SIZE)}});
  assert.equal(calls.length,120);assert.ok(calls.every(c=>c.prefix===true));assert.equal(cards.length,120);
  assert.ok(cards.find(c=>c.name==='3.wbs').readError);assert.equal(cards.filter(c=>c.card).length,119);
  assert.equal(cardFromPrefix(bytes).id,source.id);
});
