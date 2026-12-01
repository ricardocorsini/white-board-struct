import { uid } from './model.ts';
import type { Board, Edge, Figure, Point, Port, ShapeKind } from './model.ts';
import { validEdgeStyle } from './connections.ts';
import { shapeNames,validShape } from './shapes.ts';
export type Direction=Exclude<Port,'auto'>;
export type StepStyle=Pick<Edge,'route'|'dash'|'startTip'|'endTip'> & {color?:string};
export const opposite:Record<Direction,Direction>={north:'south',east:'west',south:'north',west:'east'};
export function stepStyle(edge?:Edge):StepStyle{
  return edge?Object.fromEntries(Object.entries({route:edge.route,dash:edge.dash,startTip:edge.startTip,endTip:edge.endTip,color:edge.color}).filter(([,v])=>v!==undefined)):{};
}
export function nextFigure(source:Figure,direction:Direction,kind:ShapeKind,at?:Point):Figure{
  const w=172,h=kind==='decision'?112:78,gap=80;
  const center=at??{x:source.x+source.w/2+(direction==='east'?source.w/2+w/2+gap:direction==='west'?-(source.w/2+w/2+gap):0),
    y:source.y+source.h/2+(direction==='south'?source.h/2+h/2+gap:direction==='north'?-(source.h/2+h/2+gap):0)};
  let x=center.x-w/2,y=center.y-h/2;
  if(x<source.x+source.w&&x+w>source.x&&y<source.y+source.h&&y+h>source.y){
    if(direction==='east')x=source.x+source.w+gap;if(direction==='west')x=source.x-w-gap;
    if(direction==='south')y=source.y+source.h+gap;if(direction==='north')y=source.y-h-gap;
  }
  return {id:uid(),kind:'shape',shape:kind,label:shapeNames[kind],color:source.color,x,y,w,h};
}
export type StepResult={board:Board;shape?:Figure;edge:Edge};
export function quickStep(board:Board,sourceId:string,direction:Direction,kind:ShapeKind,style:StepStyle={},at?:Point,targetId?:string):StepResult|undefined{
  const source=board.items.find(i=>i.id===sourceId);
  if(source?.kind!=='shape'||source.locked||!validShape(kind)||!validEdgeStyle(style)||style.color!==undefined&&!/^#[a-f\d]{6}$/i.test(style.color)||at&&(!Number.isFinite(at.x)||!Number.isFinite(at.y)))return;
  const existing=targetId?board.items.find(i=>i.id===targetId):undefined;
  if(targetId&&(existing?.kind!=='shape'||existing.id===sourceId))return;
  const shape=existing?.kind==='shape'?undefined:nextFigure(source,direction,kind,at);
  const destination=shape??existing as Figure;
  const clean=Object.fromEntries(Object.entries(style).filter(([,v])=>v!==undefined));
  const edge:Edge={...clean,id:uid(),kind:'edge',from:sourceId,to:destination.id,color:style.color??source.color,
    fromPort:direction,toPort:opposite[direction]};
  if(!shape){const old=board.items.find(i=>i.kind==='edge'&&i.from===edge.from&&i.to===edge.to&&i.fromPort===edge.fromPort&&i.toPort===edge.toPort);
    if(old?.kind==='edge')return {board,edge:old};}
  return {board:{...board,items:[...board.items,...(shape?[shape]:[]),edge]},shape,edge};
}
