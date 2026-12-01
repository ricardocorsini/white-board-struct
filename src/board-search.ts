import {bounds,edges,layoutMindMap} from './model.ts';
import type {Board,Bounds,MindMap} from './model.ts';
import {projectMap} from './map-visibility.ts';
export type SearchTarget={itemId:string;topicId?:string};
export type SearchEntry=SearchTarget&{key:string;kind:string;text:string;context:string};
export type SearchResult=SearchEntry&{snippet:string};
export const foldText=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
const compact=(text:string)=>text.replace(/\s+/g,' ').trim().slice(0,100);
export function indexBoard(board:Board):SearchEntry[]{
  const result:SearchEntry[]=[],items=new Map(board.items.map(i=>[i.id,i]));
  const numbers=new Map<string,number>();
  function add(itemId:string,kind:string,text:string,context:string,topicId?:string){
    if(text.trim())result.push({itemId,topicId,key:topicId?`${itemId}/topic/${topicId}`:itemId,kind,text,context});
  }
  for(const item of board.items){
    const number=(numbers.get(item.kind)??0)+1;numbers.set(item.kind,number);
    if(item.kind==='text')add(item.id,'Texto',item.text,`Texto ${number}`);
    else if(item.kind==='note')add(item.id,'Nota',item.text,`Nota ${number}`);
    else if(item.kind==='equation')add(item.id,'Equação',item.source,`Equação ${number}`);
    else if(item.kind==='image')add(item.id,'Imagem',item.alt,`Imagem ${number}`);
    else if(item.kind==='shape')add(item.id,'Etapa',item.label,`Etapa ${number}`);
    else if(item.kind==='edge'){
      const from=items.get(item.from),to=items.get(item.to);
      add(item.id,'Ligação',item.label??'',`Ligação ${number} · ${compact(from?.kind==='shape'?from.label:'Origem')} → ${compact(to?.kind==='shape'?to.label:'Destino')}`);
    }else if(item.kind==='mind-map'){
      const topics=new Map(item.topics.map(t=>[t.id,t]));
      for(const topic of item.topics){const path:string[]=[],seen=new Set<string>();let current=topic;
        while(current&&!seen.has(current.id)){seen.add(current.id);path.unshift(current.label);current=topics.get(current.parentId??'')!;}
        add(item.id,'Tópico',topic.label,path.join(' › '),topic.id);
      }
    }
  }
  return result;
}
function snippet(text:string,query:string){
  const positions:number[]=[];let folded='',offset=0;
  for(const char of text){const f=foldText(char);for(let n=0;n<f.length;n++)positions.push(offset);folded+=f;offset+=char.length;}
  const match=folded.indexOf(query),at=positions[Math.max(0,match)]??0;
  const start=Math.max(0,at-40),end=Math.min(text.length,(positions[match+query.length]??text.length)+60);
  return (start?'…':'')+compact(text.slice(start,end))+(end<text.length?'…':'');
}
export function findInBoard(index:SearchEntry[],query:string):SearchResult[]{
  const folded=foldText(query.trim());if(!folded)return [];
  return index.filter(entry=>foldText(entry.text).includes(folded)).map(entry=>({...entry,snippet:snippet(entry.text,folded)}));
}
export function locateTarget(board:Board,target:SearchTarget):{box:Bounds;projected?:MindMap}|undefined{
  const item=board.items.find(i=>i.id===target.itemId);if(!item)return;
  if(target.topicId&&item.kind==='mind-map'){
    if(!item.topics.some(t=>t.id===target.topicId))return;
    const projected=projectMap(item,undefined,target.topicId),node=layoutMindMap(projected).nodes.find(n=>n.topic.id===target.topicId);
    if(!node)return;
    return {projected,box:{x:item.x+node.x,y:item.y+node.y,w:node.w,h:node.h}};
  }
  const box=bounds(item,edges(board));return box?{box}:undefined;
}
