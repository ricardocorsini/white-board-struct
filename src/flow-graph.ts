import type {Board,Edge,Figure} from './model.ts';
export function flowGraph(board:Board,selection?:ReadonlySet<string>){
  const all=board.items.filter((i):i is Figure=>i.kind==='shape'),allIds=new Set(all.map(i=>i.id));
  const chosen=selection?new Set(selection):undefined;
  if(chosen)for(const e of board.items)if(e.kind==='edge'&&chosen.has(e.id)){chosen.add(e.from);chosen.add(e.to)}
  const nodes=all.filter(n=>!chosen||chosen.has(n.id)),ids=new Set(nodes.map(n=>n.id));
  const links=board.items.filter((i):i is Edge=>i.kind==='edge'),edges=links.filter(e=>ids.has(e.from)&&ids.has(e.to));
  const incoming=new Map(nodes.map(n=>[n.id,[] as Edge[]])),outgoing=new Map(nodes.map(n=>[n.id,[] as Edge[]]));
  for(const e of edges){incoming.get(e.to)!.push(e);outgoing.get(e.from)!.push(e)}
  return{nodes,ids,edges,incoming,outgoing,boundary:links.filter(e=>ids.has(e.from)!==ids.has(e.to)),broken:links.filter(e=>(!allIds.has(e.from)||!allIds.has(e.to))&&(!chosen||chosen.has(e.id)||ids.has(e.from)||ids.has(e.to)))};
}
export type FlowGraph=ReturnType<typeof flowGraph>;
export function reachable(graph:FlowGraph,starts:Iterable<string>,reverse=false){
  const seen=new Set<string>(),queue=[...starts].filter(id=>graph.ids.has(id));for(const id of queue)seen.add(id);
  for(let n=0;n<queue.length;n++)for(const e of (reverse?graph.incoming:graph.outgoing).get(queue[n])??[]){const id=reverse?e.from:e.to;if(!seen.has(id)){seen.add(id);queue.push(id)}}return seen;
}
export function flowComponents(graph:FlowGraph,strong=false){
  const seen=new Set<string>(),finish:string[]=[];
  for(const node of graph.nodes)if(!seen.has(node.id)){
    const stack:[string,boolean][]=[[node.id,false]];
    while(stack.length){const [id,done]=stack.pop()!;if(done){finish.push(id);continue}if(seen.has(id))continue;seen.add(id);stack.push([id,true]);
      const next=strong?(graph.outgoing.get(id)??[]).map(e=>e.to):[...(graph.outgoing.get(id)??[]).map(e=>e.to),...(graph.incoming.get(id)??[]).map(e=>e.from)];
      for(const to of next.reverse())if(!seen.has(to))stack.push([to,false]);
    }
  }
  seen.clear();const components:string[][]=[];
  for(const start of finish.reverse())if(!seen.has(start)){
    const members:string[]=[],stack=[start];seen.add(start);while(stack.length){const id=stack.pop()!;members.push(id);
      const next=strong?(graph.incoming.get(id)??[]).map(e=>e.from):[...(graph.outgoing.get(id)??[]).map(e=>e.to),...(graph.incoming.get(id)??[]).map(e=>e.from)];
      for(const to of next)if(!seen.has(to)){seen.add(to);stack.push(to)}
    }components.push(members);
  }
  const order=new Map(graph.nodes.map((n,i)=>[n.id,i]));return components.map(c=>c.sort((a,b)=>order.get(a)!-order.get(b)!)).sort((a,b)=>order.get(a[0])!-order.get(b[0])!);
}
