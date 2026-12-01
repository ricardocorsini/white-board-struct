import {cardFromPrefix,pack,unpack} from './archive';
import type {Board} from './model';
import {uid} from './model';
import type {Workspace} from './storage';
import {readLocalSetting,writeLocalSetting} from './storage';
import {cloneTemplate,isTemplateFile,templatePrefix} from './template-model';
type Catalog={name:string;title:string};
export type PersonalTemplate=Catalog&{available:boolean;preview?:string;error?:string};
const key=(space:Workspace)=>'template-catalog:'+space.id;
async function catalog(space:Workspace):Promise<Catalog[]>{
  const value=await readLocalSetting(key(space));
  return Array.isArray(value)?value.filter(v=>v&&isTemplateFile(v.name)&&typeof v.title==='string'&&v.title.length<=180).slice(0,2000):[];
}
export async function listTemplates(space:Workspace):Promise<PersonalTemplate[]>{
  const known=await catalog(space),entries=(await space.entries()).filter(e=>isTemplateFile(e.name));
  const result=new Map<string,PersonalTemplate>(known.map(t=>[t.name,{...t,available:false}]));
  for(let n=0;n<entries.length;n+=8){await Promise.all(entries.slice(n,n+8).map(async entry=>{
    const old=result.get(entry.name);
    try{const card=cardFromPrefix(await space.read(entry.name,true));result.set(entry.name,{name:entry.name,title:card?.title??old?.title??entry.name,preview:card?.preview,available:true});}
    catch(error){result.set(entry.name,{name:entry.name,title:old?.title??entry.name,available:true,error:String(error)});}
  }));}
  return [...result.values()].sort((a,b)=>a.title.localeCompare(b.title,'pt-BR')||a.name.localeCompare(b.name));
}
export async function saveTemplate(space:Workspace,source:Board,title:string,preview?:string){
  title=title.trim();if(!title||title.length>180)throw Error('Informe um nome de até 180 caracteres para o modelo.');
  const values=await catalog(space);
  const board=cloneTemplate(source,title),name=templatePrefix+uid()+'.wbs';
  const entry=await space.write(name,pack(board,{x:0,y:0,zoom:1},preview));
  try{await writeLocalSetting(key(space),[...values,{name,title}]);return {entry,warning:undefined};}
  catch{return {entry,warning:'Modelo salvo na pasta. Não foi possível guardar o catálogo local; atualize a galeria para encontrá-lo.'};}
}
export async function readTemplate(space:Workspace,name:string):Promise<Board>{
  if(!isTemplateFile(name))throw Error('O modelo selecionado não pertence à galeria pessoal.');
  try{return unpack(await space.read(name)).board;}
  catch{throw Error('Não foi possível abrir o modelo. Ele pode ter sido movido, estar indisponível ou ter um arquivo inválido. Atualize a galeria.');}
}
