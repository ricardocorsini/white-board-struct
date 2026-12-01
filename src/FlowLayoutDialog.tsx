import {useMemo,useRef,useState} from 'react';
import type {Board,Bounds} from './model';
import {organizeFlow,defaultFlowLayout} from './flow-layout';
import {flowGraph} from './flow-graph';
import {Scene,rasterScene} from './scene';
import {Modal,errorMessage} from './ui';
export function FlowLayoutDialog({board,selected,onApply,onClose}:{board:Board;selected:string[];onApply:(next:Board,ids:Set<string>,box?:Bounds)=>void;onClose:()=>void}){
  const hasSelection=flowGraph(board,new Set(selected)).nodes.length>0;
  const [scope,setScope]=useState(hasSelection?'selection':'all'),[options,setOptions]=useState(defaultFlowLayout),[previewZoom,setPreviewZoom]=useState(1),pending=useRef(false);
  const prepared=useMemo<{board?:Board;ids?:Set<string>;returns?:Set<string>;components?:number;warnings?:string[];preview?:Board;box?:Bounds;error?:string}>(()=>{try{const result=organizeFlow(board,options,scope==='selection'?new Set(selected):undefined),graph=flowGraph(result.board,scope==='selection'?new Set(selected):undefined),preview={...result.board,items:[...graph.nodes,...graph.edges],assets:{}};return{...result,preview,box:rasterScene(preview).box};}catch(e){return{error:errorMessage(e)}}},[board,selected,options,scope]);
  const box=prepared.box;
  return <Modal title="Organizar fluxo" onClose={onClose}><form className="flow-layout-dialog" onSubmit={e=>{e.preventDefault();if(prepared.board&&prepared.ids&&!pending.current){pending.current=true;onApply(prepared.board,prepared.ids,box)}}}>
    <p>Confira a prévia antes de aplicar. Notas, desenhos e etapas fora do alcance mantêm a posição. Desfazer reverte a organização inteira.</p>
    <div className="layout-options"><label>Alcance do fluxo<select value={scope} onChange={e=>setScope(e.target.value)}><option value="all">Fluxograma inteiro</option><option value="selection" disabled={!hasSelection}>Seleção atual</option></select></label>
      <label>Orientação<select value={options.direction} onChange={e=>setOptions({...options,direction:e.target.value==='right'?'right':'down'})}><option value="down">Cima para baixo</option><option value="right">Esquerda para direita</option></select></label></div>
    <label><input type="checkbox" checked={options.orthogonal} onChange={e=>setOptions({...options,orthogonal:e.target.checked})}/>Converter ligações retas sem dobra para ortogonais</label>
    <label><input type="checkbox" checked={options.preserveBends} onChange={e=>setOptions({...options,preserveBends:e.target.checked})}/>Preservar ajustes de dobra existentes</label>
    <label><input type="checkbox" checked={options.resetPorts} onChange={e=>setOptions({...options,resetPorts:e.target.checked})}/>Usar ancoragem automática em todas as ligações do alcance</label>
    {prepared.preview&&box&&<><label>Ampliação da prévia<select value={previewZoom} onChange={e=>setPreviewZoom(Number(e.target.value))}><option value="1">Visão geral</option><option value="2">2×</option><option value="4">4×</option></select></label><div className="flow-preview-scroll"><svg className="flow-layout-preview" style={{width:`${previewZoom*100}%`,height:260*previewZoom}} role="img" aria-label="Prévia da organização" preserveAspectRatio="xMinYMin meet" viewBox={`${box.x-30} ${box.y-30} ${box.w+60} ${box.h+60}`}><Scene board={prepared.preview} interactive={false}/></svg></div></>}
    {prepared.ids&&<p role="status">{prepared.ids.size} etapas · {prepared.components} componente(s) · {prepared.returns?.size} retorno(s)</p>}
    {!!prepared.warnings?.length&&<ul aria-label="Avisos da organização">{prepared.warnings.map(w=><li key={w}>{w}</li>)}</ul>}
    {prepared.error&&<p role="alert">{prepared.error}</p>}
    <div className="modal-buttons"><button type="button" className="btn outline" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!prepared.board}>Aplicar organização</button></div>
  </form></Modal>;
}
