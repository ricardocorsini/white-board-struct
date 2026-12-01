import {edges as geometry} from './model.ts';
import type {Board,Bounds,Edge,Figure,Point} from './model.ts';
import {flowGraph,flowComponents} from './flow-graph.ts';
import {linePoints} from './edge-path.ts';
export type FlowLayoutOptions={direction:'down'|'right';orthogonal:boolean;preserveBends:boolean;resetPorts:boolean};
export const defaultFlowLayout:FlowLayoutOptions={direction:'down',orthogonal:false,preserveBends:true,resetPorts:false};
const overlaps=(a:Bounds,b:Bounds,pad=24)=>a.x<b.x+b.w+pad&&a.x+a.w+pad>b.x&&a.y<b.y+b.h+pad&&a.y+a.h+pad>b.y;
const round=(v:number)=>Math.round(v*1000)/1000;
function segmentCrosses(a:Point,b:Point,r:Bounds){let lo=0,hi=1;for(const [axis,size] of [['x','w'],['y','h']] as const){const d=b[axis]-a[axis],min=r[axis]+1,max=r[axis]+r[size]-1;if(!d){if(a[axis]<=min||a[axis]>=max)return false;continue}const u=(min-a[axis])/d,v=(max-a[axis])/d;lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));if(lo>=hi)return false}return true}
export function organizeFlow(board:Board,options:FlowLayoutOptions=defaultFlowLayout,selection?:ReadonlySet<string>){
  const graph=flowGraph(board,selection);if(!graph.nodes.length)throw Error('Escolha ao menos uma etapa de fluxograma.');
  if(graph.nodes.length>1000)throw Error('Organize até 1.000 etapas por vez usando uma seleção menor.');
  const order=new Map(graph.nodes.map((n,i)=>[n.id,i])),state=new Map<string,number>(),returns=new Set<string>();
  for(const node of graph.nodes)if(!state.has(node.id)){
    const stack:{id:string;next:number}[]=[{id:node.id,next:0}];state.set(node.id,1);
    while(stack.length){const current=stack.at(-1)!,links=graph.outgoing.get(current.id)!;if(current.next>=links.length){state.set(current.id,2);stack.pop();continue}
      const e=links[current.next++];if(state.get(e.to)===1)returns.add(e.id);else if(!state.has(e.to)){state.set(e.to,1);stack.push({id:e.to,next:0})}
    }
  }
  const degree=new Map(graph.nodes.map(n=>[n.id,graph.incoming.get(n.id)!.filter(e=>!returns.has(e.id)).length])),ranks=new Map(graph.nodes.map(n=>[n.id,0]));
  const queue=graph.nodes.filter(n=>degree.get(n.id)===0).map(n=>n.id);
  while(queue.length){queue.sort((a,b)=>order.get(a)!-order.get(b)!);const id=queue.shift()!;for(const e of graph.outgoing.get(id)!)if(!returns.has(e.id)){ranks.set(e.to,Math.max(ranks.get(e.to)!,ranks.get(id)!+1));degree.set(e.to,degree.get(e.to)!-1);if(degree.get(e.to)===0)queue.push(e.to)}}
  const down=options.direction==='down',major=down?'y':'x',perp=down?'x':'y',majorSize=down?'h':'w',perpSize=down?'w':'h';
  const origin={x:Math.min(...graph.nodes.map(n=>n.x)),y:Math.min(...graph.nodes.map(n=>n.y))},maxRank=Math.max(...ranks.values());
  const widths=Array.from({length:maxRank+1},(_,r)=>Math.max(...graph.nodes.filter(n=>ranks.get(n.id)===r).map(n=>n[majorSize]),0));
  const oldLines=geometry(board),labelGap=Math.max(120,...graph.edges.map(e=>{const b=oldLines.get(e.id)?.route?.label;return b?(down?b.h:b.w)+64:0}));
  const majorAt=[origin[major]];for(let r=1;r<=maxRank;r++)majorAt[r]=majorAt[r-1]+widths[r-1]+labelGap;
  const fixed=board.items.filter((i):i is Figure=>i.kind==='shape'&&(!graph.ids.has(i.id)||!!i.locked)),occupied:Bounds[]=[...fixed],positions=new Map<string,Figure>();
  for(const n of graph.nodes)if(n.locked)positions.set(n.id,n);
  let band=origin[perp];
  for(const component of flowComponents(graph)){
    let end=band;
    for(let r=0;r<=maxRank;r++){
      let slot=band;
      for(const id of component.filter(id=>ranks.get(id)===r)){
        const n=graph.nodes[order.get(id)!];if(n.locked){end=Math.max(end,n[perp]+n[perpSize]);continue}
        let next={...n,[major]:round(majorAt[r]),[perp]:round(slot)};let tries=0;
        while(occupied.some(b=>overlaps(next,b))){const hits=occupied.filter(b=>overlaps(next,b));slot=Math.max(slot+40,...hits.map(b=>b[perp]+b[perpSize]+80));next={...next,[perp]:round(slot)};if(++tries>board.items.length+100)throw Error('Não foi possível acomodar as etapas entre as formas fixadas.');}
        if(![next.x,next.y].every(v=>Number.isFinite(v)&&Math.abs(v)<1e13))throw Error('A organização excede os limites de posição. Mova o fluxo para mais perto da origem.');
        positions.set(id,next);occupied.push(next);slot=next[perp]+next[perpSize]+80;end=Math.max(end,next[perp]+next[perpSize]);
      }
    }band=Math.max(band+120,end+120);
  }
  const warnings:string[]=[],manual=graph.edges.filter(e=>!!e.bend&&options.preserveBends).length;
  if(manual)warnings.push(`${manual} ligação(ões) com ajuste de dobra existente preservado. Confira os percursos na prévia.`);
  if(graph.nodes.some(n=>n.locked))warnings.push('Etapas fixadas mantêm a posição, mesmo que fiquem fora da sequência de níveis.');
  if(graph.boundary.length)warnings.push(`${graph.boundary.length} ligação(ões) cruza(m) o alcance escolhido; os objetos de fora não serão movidos.`);
  const updated=new Map<string,Edge>();
  for(const edge of graph.edges){const next={...edge};if(options.orthogonal&&(!edge.route||edge.route==='straight')&&!edge.bend)next.route='orthogonal';if(!options.preserveBends)delete next.bend;if(options.resetPorts){next.fromPort='auto';next.toPort='auto'}updated.set(edge.id,next);}
  const moved={...board,items:board.items.map(i=>positions.get(i.id)??updated.get(i.id)??i)},lines=geometry(moved);
  const outer=Math.min(...[...positions.values()].map(n=>n[perp]))-120;let lane=0,straightReturns=0;
  const parallel=new Map<string,Edge[]>();for(const e of graph.edges){const key=e.from+'|'+e.to;parallel.set(key,[...(parallel.get(key)??[]),e])}
  for(const edge of graph.edges){const next=updated.get(edge.id)!;if(next.bend)continue;const line=lines.get(edge.id);if(!line)continue;
    const mid={x:(line[0].x+line[1].x)/2,y:(line[0].y+line[1].y)/2};
    if(returns.has(edge.id)){
      if(!next.route||next.route==='straight'){straightReturns++;continue}
      const at={...mid,[perp]:outer-lane++*70};next.bend={x:round(at.x-mid.x),y:round(at.y-mid.y)};
    }else{
      const peers=parallel.get(edge.from+'|'+edge.to)!;
      if(peers.length>1&&next.route&&next.route!=='straight'){const offset=(peers.findIndex(e=>e.id===edge.id)-(peers.length-1)/2)*100;next.bend=down?{x:offset,y:0}:{x:0,y:offset};}
    }
  }
  if(straightReturns)warnings.push(`${straightReturns} retorno(s) com estilo reto preservado. Ative os percursos ortogonais para desviá-los por fora.`);
  const items=board.items.map(i=>{const next=positions.get(i.id)??updated.get(i.id);return next&&JSON.stringify(next)!==JSON.stringify(i)?next:i}),next=items.some((v,i)=>v!==board.items[i])?{...board,items}:board;
  const finalLines=geometry(next);let conflicts=0;
  for(const edge of graph.edges){const line=finalLines.get(edge.id);if(!line)continue;const points=linePoints(line),label=line.route?.label;
    if([...positions.values()].some(n=>n.id!==edge.from&&n.id!==edge.to&&(points.slice(1).some((p,i)=>segmentCrosses(points[i],p,n))||!!label&&overlaps(label,n,0))))conflicts++;
  }
  if(conflicts)warnings.push(`${conflicts} ligação(ões) ou legenda(s) atravessa(m) outra etapa. Revise portas e dobras antes de aplicar.`);
  return{board:next,warnings,ids:graph.ids,returns,components:flowComponents(graph).length};
}
