import {edges,uid,removeItems} from './model.ts';
import type {Board,Edge,Figure,Point,ShapeKind} from './model.ts';
import {linePoints} from './edge-path.ts';
import {shapeNames,validShape} from './shapes.ts';
import {checkBoardCapacity} from './archive.ts';

function figure(board:Board,id:string):Figure{
  const item=board.items.find(i=>i.id===id);if(item?.kind!=='shape')throw Error('Etapa não encontrada.');return item;
}
function unlocked(board:Board,ids:string[]){if(ids.some(id=>figure(board,id).locked))throw Error('Desbloqueie as etapas envolvidas antes de alterar o fluxo.');}
export function insertionPoint(board:Board,edgeId:string):Point{
  const line=edges(board).get(edgeId);if(!line)throw Error('Ligação não encontrada.');
  const points=linePoints(line),lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y));let distance=lengths.reduce((a,b)=>a+b,0)/2;
  for(let i=0;i<lengths.length;i++){if(distance<=lengths[i]){const t=lengths[i]?distance/lengths[i]:0;return{x:points[i].x+(points[i+1].x-points[i].x)*t,y:points[i].y+(points[i+1].y-points[i].y)*t}}distance-=lengths[i]}
  return points[0];
}
export function insertStep(board:Board,edgeId:string,kind:ShapeKind,at=insertionPoint(board,edgeId)){
  const old=board.items.find(i=>i.id===edgeId);if(old?.kind!=='edge')throw Error('Ligação não encontrada.');
  unlocked(board,[old.from,old.to]);
  if(!validShape(kind)||![at.x,at.y].every(v=>Number.isFinite(v)&&Math.abs(v)<1e12))throw Error('Informe uma forma e posição válidas.');
  const shape:Figure={id:uid(),kind:'shape',shape:kind,x:at.x-86,y:at.y-(kind==='decision'?56:39),w:172,h:kind==='decision'?112:78,label:shapeNames[kind],color:old.color};
  const first:Edge={...old,id:uid(),to:shape.id,toPort:'auto',endTip:'arrow'},second:Edge={...old,id:uid(),from:shape.id,fromPort:'auto',startTip:'none'};
  delete second.label;delete second.labelPosition;
  const next={...board,items:[...board.items.flatMap(i=>i.id===edgeId?[first,second]:[i]),shape]};checkBoardCapacity(next);return{board:next,shape,first,second};
}
export function stepLinks(board:Board,id:string){
  const shape=figure(board,id),incoming=board.items.filter((i):i is Edge=>i.kind==='edge'&&i.to===id),outgoing=board.items.filter((i):i is Edge=>i.kind==='edge'&&i.from===id);
  return{shape,incoming,outgoing,ambiguous:shape.shape==='decision'||incoming.length!==1||outgoing.length!==1||incoming[0]?.from===outgoing[0]?.to};
}
export type FlowPair={incoming:string;outgoing:string};
export function removeStep(board:Board,id:string,pairs?:FlowPair[],allowDiscard=false):Board{
  const {shape,incoming,outgoing,ambiguous}=stepLinks(board,id);
  unlocked(board,[id,...incoming.map(e=>e.from),...outgoing.map(e=>e.to)]);
  if(!incoming.length||!outgoing.length)throw Error('Esta etapa precisa ter entrada e saída para religar os vizinhos.');
  if(!pairs){if(ambiguous)throw Error('Escolha os percursos antes de retirar esta etapa.');pairs=[{incoming:incoming[0].id,outgoing:outgoing[0].id}]}
  if(!pairs.length||pairs.length>100)throw Error('Escolha de 1 a 100 percursos para religar.');
  const used=new Set<string>(),keys=new Set<string>();
  const created=pairs.map(p=>{
    const a=incoming.find(e=>e.id===p.incoming),b=outgoing.find(e=>e.id===p.outgoing),key=p.incoming+'|'+p.outgoing;
    if(!a||!b||a.from===b.to||a.from===shape.id||b.to===shape.id||keys.has(key))throw Error('Percurso inválido, repetido ou com retorno à mesma etapa. Escolha outros vizinhos.');
    keys.add(key);used.add(a.id);used.add(b.id);
    const next:Edge={...a,id:uid(),to:b.to,toPort:b.toPort??'auto',endTip:b.endTip??'arrow'};
    const labels=[a.label?.trim(),b.label?.trim()].filter(Boolean);if(labels.length){next.label=[...new Set(labels)].join(' / ');if(next.label.length>200)throw Error('Os rótulos combinados excedem 200 caracteres. Edite-os antes de retirar a etapa.');}
    return next;
  });
  const unused=[...incoming,...outgoing].filter(e=>!used.has(e.id));if(unused.length&&!allowDiscard)throw Error('Há ligações fora dos percursos escolhidos. Confirme a remoção dessas ligações.');
  const base=removeItems(board,new Set([id])),next={...base,items:[...base.items,...created]};checkBoardCapacity(next);return next;
}
