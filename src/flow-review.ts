import type {Board} from './model.ts';
import {flowGraph,flowComponents,reachable} from './flow-graph.ts';
import {foldText} from './board-search.ts';
export type FlowFinding={key:string;rule:string;kind:'structure'|'suggestion';target:string;name:string;message:string;related?:string[]};
export function reviewFlow(board:Board,selection?:ReadonlySet<string>,entries?:string[],ends?:string[]){
  const graph=flowGraph(board,selection),starts=(entries??graph.nodes.filter(n=>!graph.incoming.get(n.id)!.length).map(n=>n.id)).filter(id=>graph.ids.has(id)),finals=(ends??graph.nodes.filter(n=>!graph.outgoing.get(n.id)!.length).map(n=>n.id)).filter(id=>graph.ids.has(id));
  const findings:FlowFinding[]=[],messages:string[]=[],names=new Map(graph.nodes.map((n,i)=>[n.id,n.label.trim()||`Etapa ${i+1}`]));
  const seen=reachable(graph,starts),canEnd=reachable(graph,finals,true);
  const add=(rule:string,kind:FlowFinding['kind'],target:string,message:string,name=names.get(target)??'Ligação',related?:string[])=>findings.push({key:rule+':'+target,rule,kind,target,name,message,...(related?{related}:{})});
  if(!graph.nodes.length)messages.push('Não há etapas no alcance escolhido.');
  else{if(!starts.length)messages.push('Escolha pelo menos uma entrada para conferir os caminhos alcançáveis.');if(!finals.length)messages.push('Escolha pelo menos um final para conferir os ciclos sem saída.');}
  if(graph.boundary.length)messages.push(`Revisão parcial: ${graph.boundary.length} ligação(ões) atravessa(m) o alcance. Os trechos de fora não são avaliados.`);
  for(const e of graph.broken)add('missing-endpoint','structure',graph.ids.has(e.from)?e.from:graph.ids.has(e.to)?e.to:e.id,'Esta ligação referencia uma etapa ausente. Confira as duas extremidades.',e.label?.trim()||'Ligação com extremidade ausente');
  for(const n of graph.nodes){
    const incoming=graph.incoming.get(n.id)!,outgoing=graph.outgoing.get(n.id)!;
    if(!incoming.length&&!outgoing.length)add('isolated','structure',n.id,'A etapa está isolada: não tem ligação de entrada nem de saída neste alcance.');
    else if(starts.length&&!seen.has(n.id))add('unreachable','structure',n.id,'Não há caminho das entradas escolhidas até esta etapa. Confira a direção das ligações ou acrescente outra entrada.');
    if(n.shape==='decision'){
      if(!outgoing.length&&incoming.length)add('decision-without-output','suggestion',n.id,'Esta decisão ainda não tem saídas. Defina os resultados quando concluir este trecho.');
      for(const e of outgoing)if(!e.label?.trim())add('missing-condition','suggestion',e.id,`A saída para ${names.get(e.to)} está sem descrição. Nomeie a condição para distinguir os resultados.`,`${names.get(n.id)} → ${names.get(e.to)}`);
      const grouped=new Map<string,typeof outgoing>();for(const e of outgoing){const key=foldText(e.label?.trim()??'');if(key)grouped.set(key,[...(grouped.get(key)??[]),e])}
      for(const values of grouped.values())if(values.length>1)add('repeated-condition','suggestion',values[0].id,`${values.length} saídas usam a mesma condição “${values[0].label?.trim()}”. Confira se precisam de nomes distintos.`,names.get(n.id),values.map(e=>e.id));
    }
  }
  if(starts.length&&finals.length)for(const component of flowComponents(graph,true)){
    const cyclic=component.length>1||graph.edges.some(e=>e.from===component[0]&&e.to===component[0]);
    if(cyclic&&component.some(id=>seen.has(id))&&!component.some(id=>canEnd.has(id)))add('cycle-without-exit','structure',component[0],`O ciclo ${component.map(id=>names.get(id)).join(' → ')} é alcançável, mas não tem caminho até nenhum final escolhido. Um retorno com saída é aceito.`,names.get(component[0]),component);
  }
  return{graph,starts,finals,findings,messages};
}
