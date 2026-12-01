import {useMemo,useRef,useState} from 'react';
import type {Board,Edge,ShapeKind} from './model';
import {insertionPoint,insertStep,removeStep,stepLinks} from './flow-edit';
import type {FlowPair} from './flow-edit';
import {shapeNames} from './shapes';
import {Scene,rasterScene} from './scene';
import {Modal,errorMessage} from './ui';
export type FlowEdit={mode:'insert'|'remove';id:string;board:Board};

export function FlowEditDialog({edit,onApply,onClose}:{edit:FlowEdit;onApply:(board:Board,selected?:string)=>void;onClose:()=>void}){
  const {board,id,mode}=edit,point=useMemo(()=>mode==='insert'?insertionPoint(board,id):{x:0,y:0},[board,id,mode]);
  const links=useMemo(()=>mode==='remove'?stepLinks(board,id):undefined,[board,id,mode]);
  const [kind,setKind]=useState<ShapeKind>('process'),[label,setLabel]=useState('Processo'),[x,setX]=useState(String(point.x)),[y,setY]=useState(String(point.y));
  const [incoming,setIncoming]=useState(''),[outgoing,setOutgoing]=useState('');
  const [pairs,setPairs]=useState<FlowPair[]>(()=>links&&!links.ambiguous?[{incoming:links.incoming[0].id,outgoing:links.outgoing[0].id}]:[]),[discard,setDiscard]=useState(false);
  const pending=useRef(false);
  const used=new Set(pairs.flatMap(p=>[p.incoming,p.outgoing])),unused=links?[...links.incoming,...links.outgoing].filter(e=>!used.has(e.id)):[];
  const prepared=useMemo(()=>{try{
    if(mode==='insert'){
      if(!x.trim()||!y.trim())throw Error('Informe as duas coordenadas.');
      const result=insertStep(board,id,kind,{x:Number(x),y:Number(y)}),shape={...result.shape,label};
      const next={...result.board,items:result.board.items.map(i=>i.id===shape.id?shape:i)};
      const old=board.items.find(i=>i.id===id) as Edge;
      const show={...next,items:next.items.filter(i=>[old.from,old.to,shape.id,result.first.id,result.second.id].includes(i.id)),assets:{}};
      return{next,shape,show,box:rasterScene(show).box};
    }
    return{next:removeStep(board,id,pairs,discard)};
  }catch(e){return{error:errorMessage(e)}}},[board,id,mode,kind,label,x,y,pairs,discard]);
  const describe=(edge:Edge)=>{const from=board.items.find(i=>i.id===edge.from),to=board.items.find(i=>i.id===edge.to);return `${from?.kind==='shape'?from.label||from.id:edge.from} → ${to?.kind==='shape'?to.label||to.id:edge.to}${edge.label?' · '+edge.label:''} [${edge.id.slice(-6)}]`};
  const add=()=>{if(!incoming||!outgoing||pairs.some(p=>p.incoming===incoming&&p.outgoing===outgoing))return;setPairs([...pairs,{incoming,outgoing}]);setDiscard(false)};
  const box=prepared.box;
  return <Modal title={mode==='insert'?'Inserir etapa aqui':'Retirar etapa e religar'} onClose={onClose}><form className="flow-edit" onSubmit={e=>{e.preventDefault();if(prepared.next&&!pending.current){pending.current=true;onApply(prepared.next,prepared.shape?.id)}}}>
    {mode==='insert'?<>
      <p>A condição permanece na ligação de origem. A nova etapa e suas duas ligações entram em uma só operação.</p>
      <label>Tipo da nova etapa<select value={kind} onChange={e=>{const value=e.target.value as ShapeKind;setKind(value);setLabel(shapeNames[value])}}>{Object.entries(shapeNames).map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>
      <label>Rótulo da nova etapa<input value={label} maxLength={200} onChange={e=>setLabel(e.target.value)}/></label>
      <div className="flow-coordinates"><label>Centro X<input type="number" step="any" value={x} onChange={e=>setX(e.target.value)}/></label><label>Centro Y<input type="number" step="any" value={y} onChange={e=>setY(e.target.value)}/></label></div>
      {prepared.show&&box&&<svg className="flow-preview" role="img" aria-label="Prévia da inserção" viewBox={`${box.x-20} ${box.y-20} ${box.w+40} ${box.h+40}`}><Scene board={prepared.show} interactive={false}/><rect x={prepared.shape.x-5} y={prepared.shape.y-5} width={prepared.shape.w+10} height={prepared.shape.h+10} fill="none" stroke="#bd4780" strokeWidth="3" strokeDasharray="7 5"/></svg>}
    </>:<>
      <p>Retirar {links?.shape.label||'esta etapa'} mantém os vizinhos escolhidos. O novo percurso usa o estilo da entrada, a ponta do destino e os rótulos das duas ligações.</p>
      {links?.ambiguous&&<p>Há uma decisão, junção ou retorno. Escolha explicitamente os percursos que devem permanecer.</p>}
      {links&&<><label>Ligação de entrada<select value={incoming} onChange={e=>setIncoming(e.target.value)}><option value="">Escolher entrada</option>{links.incoming.map(e=><option key={e.id} value={e.id}>{describe(e)}</option>)}</select></label>
        <label>Ligação de saída<select value={outgoing} onChange={e=>setOutgoing(e.target.value)}><option value="">Escolher saída</option>{links.outgoing.map(e=><option key={e.id} value={e.id}>{describe(e)}</option>)}</select></label>
        <button type="button" className="btn outline" disabled={!incoming||!outgoing||pairs.some(p=>p.incoming===incoming&&p.outgoing===outgoing)} onClick={add}>Adicionar percurso</button>
        <ul aria-label="Percursos escolhidos">{pairs.map((p,n)=><li key={p.incoming+'|'+p.outgoing}><span>{describe(links.incoming.find(e=>e.id===p.incoming)!)} / {describe(links.outgoing.find(e=>e.id===p.outgoing)!)}</span><button type="button" aria-label={`Remover percurso ${n+1}`} onClick={()=>{setPairs(pairs.filter((_,i)=>i!==n));setDiscard(false)}}>Remover</button></li>)}</ul>
        {!!unused.length&&<label className="flow-discard"><input type="checkbox" checked={discard} onChange={e=>setDiscard(e.target.checked)}/>Remover também {unused.length} ligação(ões) não incluída(s) nos percursos: {unused.map(describe).join('; ')}</label>}
      </>}
    </>}
    {prepared.error&&<p role="alert">{prepared.error}</p>}
    <div className="modal-buttons"><button type="button" className="btn outline" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!prepared.next}>{mode==='insert'?'Inserir etapa':'Retirar e religar'}</button></div>
  </form></Modal>;
}
