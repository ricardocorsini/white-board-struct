import type { Board, Edge, Port } from './model.ts';
import { protectedIds } from './groups.ts';
export const ports = { auto: 'Automática', north: 'Norte', east: 'Leste', south: 'Sul', west: 'Oeste' } as const;
export const validPort = (p: unknown): p is Port => typeof p === 'string' && Object.hasOwn(ports, p);
export type Endpoint = 'from' | 'to';
export function validEdgeStyle(e: Record<string, unknown>): boolean {
  const choice=(key:string,values:string[])=>e[key]===undefined || values.includes(e[key] as string);
  const number=(v:unknown)=>typeof v==='number' && Number.isFinite(v) && Math.abs(v)<=100000;
  const bend=e.bend as {x?:unknown;y?:unknown}|undefined;
  return choice('route',['straight','orthogonal','curve']) && choice('dash',['solid','dotted']) &&
    choice('startTip',['none','arrow']) && choice('endTip',['none','arrow']) &&
    (e.label===undefined || typeof e.label==='string' && e.label.length<=200) &&
    (e.labelPosition===undefined || typeof e.labelPosition==='number' && e.labelPosition>=.05 && e.labelPosition<=.95) &&
    (bend===undefined || !!bend && typeof bend==='object' && number(bend.x) && number(bend.y));
}
export type EdgePatch = Partial<Pick<Edge,'route'|'bend'|'label'|'labelPosition'|'dash'|'startTip'|'endTip'>>;
export function updateEdge(board: Board,id: string,patch: EdgePatch): Board {
  const old=board.items.find(i=>i.id===id);
  if(old?.kind!=='edge' || protectedIds(board.items).has(id))return board;
  const next={...old,...patch};
  for(const key of Object.keys(next) as (keyof Edge)[])if(next[key]===undefined)delete next[key];
  if(!validEdgeStyle(next) || JSON.stringify(next)===JSON.stringify(old))return board;
  return {...board,items:board.items.map(i=>i.id===id?next:i)};
}
export function connectable(board: Board, from: string, to: string): boolean {
  return from !== to && [from, to].every(id => board.items.some(i => i.id === id && i.kind === 'shape'));
}
export function reconnect(board: Board, id: string, end: Endpoint, shape: string, port: Port): Board {
  const old = board.items.find(i => i.id === id);
  if (old?.kind !== 'edge' || protectedIds(board.items).has(id)) return board;
  const next: Edge = { ...old, [end]: shape, [end === 'from' ? 'fromPort' : 'toPort']: port };
  if (!connectable(board, next.from, next.to) ||
      (old[end] === shape && (old[end === 'from' ? 'fromPort' : 'toPort'] ?? 'auto') === port)) return board;
  return { ...board, items: board.items.map(i => i.id === id ? next : i) };
}
