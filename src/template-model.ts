import {blank,contentBounds,initialCamera,lesson,uid} from './model.ts';
import type {Board,Point} from './model.ts';
import {copySelection,pasteSelection} from './selection-clipboard.ts';
import {checkBoardCapacity} from './archive.ts';
export const templatePrefix='modelo-openstruct-';
// Match the UUID generated when saving a template, not a user's ordinary filename with the same prefix.
export const isTemplateFile=(name:string)=>/^modelo-openstruct-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.wbs$/.test(name);
export function cloneTemplate(source:Board,title=source.title):Board{
  const base={...blank(title),grid:source.grid,
    ...(source.background?{background:structuredClone(source.background)}:{}),...(source.snap!==undefined?{snap:source.snap}:{})};
  const box=contentBounds(source.items),fragment=copySelection(source,new Set(source.items.map(i=>i.id)));
  const result=fragment&&box?pasteSelection(base,fragment,{x:box.x+box.w/2,y:box.y+box.h/2}).board:base;
  const board={...result,...(source.scenes?.length?{scenes:source.scenes.map(s=>({...structuredClone(s),id:uid()}))}:{})};
  checkBoardCapacity(board);return board;
}
export function insertTemplate(target:Board,source:Board,at:Point):Board{
  const box=contentBounds(source.items),fragment=copySelection(source,new Set(source.items.map(i=>i.id)));
  if(!box||!fragment)throw Error('O modelo não contém objetos para inserir.');
  if(![at.x,at.y].every(Number.isFinite))throw Error('Informe uma posição válida para inserir o modelo.');
  const dx=at.x-box.x-box.w/2,dy=at.y-box.y-box.h/2;
  const result=pasteSelection(target,fragment,at).board;
  const scenes=[...(target.scenes??[]),...(source.scenes??[]).map(s=>({...s,id:uid(),rect:{...s.rect,x:s.rect.x+dx,y:s.rect.y+dy}}))];
  const board={...result,...(scenes.length?{scenes}: {})};checkBoardCapacity(board);return board;
}
export function rightOfContent(target:Board,source:Board):Point{
  const to=contentBounds(target.items),from=contentBounds(source.items);
  return to&&from?{x:to.x+to.w+80+from.w/2,y:to.y+from.h/2}:{x:0,y:0};
}
function exercise(){
  const b=blank('Resolução de exercício'),titles=['Enunciado','Desenvolvimento','Síntese'];
  return {...b,items:titles.map((text,i)=>({id:uid(),kind:'text' as const,x:i*540,y:0,text:text+'\n'+['Registre os dados e a pergunta.','Descreva as etapas da resolução.','Confira o resultado e as hipóteses.'][i],size:24,color:'#26334b',width:380})),
    scenes:titles.map((title,i)=>({id:uid(),title,rect:{x:i*540-40,y:-60,w:460,h:360}}))};
}
function exitTicket(){return {...blank('Bilhete de saída'),items:['O que ficou claro?','Qual dúvida ficou?'].map((text,i)=>({id:uid(),kind:'note' as const,x:i*320,y:0,w:260,size:24,paper:i?'pink' as const:'yellow' as const,text,ink:[]}))};}
export const builtinTemplates=[{id:'roteiro',title:'Roteiro de aula',create:lesson},{id:'exercicio',title:'Resolução de exercício',create:exercise},{id:'bilhete',title:'Bilhete de saída',create:exitTicket}];
export const templateDocument=(board:Board,title=board.title)=>({board:cloneTemplate(board,title),camera:{...initialCamera},imported:true,origin:'Modelo '+title});
