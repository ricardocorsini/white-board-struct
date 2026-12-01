import {useEffect,useMemo,useRef,useState} from 'react';
import type {Board} from './model';
import {flowGraph} from './flow-graph';
import {reviewFlow} from './flow-review';
import type {FlowFinding} from './flow-review';
const rules:Record<string,string>={'missing-endpoint':'Extremidade ausente',isolated:'Etapa isolada',unreachable:'Etapa não alcançável','decision-without-output':'Decisão sem saídas','missing-condition':'Saída sem descrição','repeated-condition':'Condição repetida','cycle-without-exit':'Ciclo sem caminho ao final'};
export function FlowReviewPanel({board,selected,onPick,onClose}:{board:Board;selected:string[];onPick:(id:string)=>void;onClose:()=>void}){
  const first=useRef<HTMLSelectElement>(null),[scope,setScope]=useState(flowGraph(board,new Set(selected)).nodes.length?'selection':'all'),[chosen,setChosen]=useState(selected);
  const [autoStart,setAutoStart]=useState(true),[autoEnd,setAutoEnd]=useState(true),[starts,setStarts]=useState<string[]>([]),[ends,setEnds]=useState<string[]>([]),[dismissed,setDismissed]=useState(new Set<string>()),[active,setActive]=useState('');
  const selection=useMemo(()=>scope==='selection'?new Set(chosen):undefined,[scope,chosen]);
  const result=useMemo(()=>reviewFlow(board,selection,autoStart?undefined:starts,autoEnd?undefined:ends),[board,selection,autoStart,starts,autoEnd,ends]);
  useEffect(()=>first.current?.focus(),[]);
  const visible=result.findings.filter(f=>f.kind==='structure'||!dismissed.has(f.key));
  const values=(select:HTMLSelectElement)=>Array.from(select.selectedOptions,o=>o.value);
  function findings(kind:FlowFinding['kind']){const entries=visible.filter(f=>f.kind===kind);return <section aria-label={kind==='structure'?'Inconsistências estruturais':'Sugestões de clareza'}><h3>{kind==='structure'?'Inconsistências estruturais':'Sugestões de clareza'} · {entries.length}</h3>
    {!entries.length?<p>{kind==='structure'?'Nenhum achado estrutural neste alcance.':'Nenhuma sugestão ativa neste alcance.'}</p>:<ul>{entries.map(f=><li key={f.key} data-flow-finding={f.key}>
      <button className="finding-target" type="button" aria-current={active===f.key?'true':undefined} onClick={()=>{setActive(f.key);onPick(f.target)}}><strong>{rules[f.rule]??f.rule}</strong><span>{f.name}</span><small>Enquadrar objeto</small></button><p>{f.message}</p>
      {kind==='suggestion'&&<button className="text-button" type="button" aria-label={`Dispensar ${rules[f.rule]} em ${f.name}`} onClick={()=>setDismissed(new Set([...dismissed,f.key]))}>Dispensar sugestão</button>}
    </li>)}</ul>}
  </section>}
  return <section className="flow-review-panel" aria-label="Revisar fluxo" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}}}>
    <header><strong>Revisar fluxo</strong><button className="btn quiet" type="button" aria-label="Fechar revisão do fluxo" onClick={onClose}>Fechar</button></header>
    <p>A revisão não altera o conteúdo. Um ciclo intencional com saída e vários finais são aceitos.</p>
    <label>Alcance da revisão<select ref={first} value={scope} onChange={e=>{setScope(e.target.value);setAutoStart(true);setAutoEnd(true);setChosen(selected)}}><option value="all">Fluxograma inteiro</option><option value="selection">Seleção capturada</option></select></label>
    {scope==='selection'&&<button type="button" className="btn outline" onClick={()=>{setChosen(selected);setAutoStart(true);setAutoEnd(true)}}>Usar seleção atual</button>}
    <details><summary>Configurar entradas e finais</summary>
    <p>{result.starts.length} entrada(s) · {result.finals.length} final(is) escolhido(s)</p>
    <label className="review-auto"><input type="checkbox" checked={autoStart} onChange={e=>setAutoStart(e.target.checked)}/>Entradas automáticas</label>
    <label>Entradas do fluxo<select multiple size={3} value={result.starts} onChange={e=>{setStarts(values(e.target));setAutoStart(false)}}>{result.graph.nodes.map((n,i)=><option key={n.id} value={n.id}>{n.label||`Etapa ${i+1}`}</option>)}</select></label>
    <label className="review-auto"><input type="checkbox" checked={autoEnd} onChange={e=>setAutoEnd(e.target.checked)}/>Finais automáticos</label>
    <label>Finais do fluxo<select multiple size={3} value={result.finals} onChange={e=>{setEnds(values(e.target));setAutoEnd(false)}}>{result.graph.nodes.map((n,i)=><option key={n.id} value={n.id}>{n.label||`Etapa ${i+1}`}</option>)}</select></label>
    <small>Nas listas, Ctrl/Cmd permite escolher várias etapas. Trocar entradas ou finais recalcula os achados.</small></details>
    <p role="status">{result.graph.nodes.length} etapas · {visible.filter(f=>f.kind==='structure').length} achado(s) estrutural(is) · {visible.filter(f=>f.kind==='suggestion').length} sugestão(ões)</p>
    {result.messages.map(m=><p className="review-message" key={m}>{m}</p>)}
    {findings('structure')}{findings('suggestion')}
    {!!dismissed.size&&<><p>{dismissed.size} sugestão(ões) dispensada(s) nesta revisão.</p><button type="button" className="btn outline" onClick={()=>setDismissed(new Set())}>Restaurar sugestões</button></>}
  </section>;
}
