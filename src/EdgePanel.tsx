import { useEffect, useState } from 'react';
import type { Board, Edge } from './model';
import { updateEdge } from './connections';
import type { EdgePatch } from './connections';

function NumberField({label,value,min=-100000,max=100000,step=10,disabled,apply}:{
  label:string;value:number;min?:number;max?:number;step?:number;disabled:boolean;apply(n:number):void;
}){
  const [draft,setDraft]=useState(String(value));
  useEffect(()=>setDraft(String(value)),[value]);
  const commit=(text:string)=>{const n=Number(text);if(text.trim() && Number.isFinite(n) && n>=min && n<=max)apply(n);else setDraft(String(value));};
  return <label>{label}<input aria-label={label} type="number" min={min} max={max} step={step} disabled={disabled}
    value={draft} onChange={e=>setDraft(e.target.value)} onBlur={e=>commit(e.target.value)}
    onKeyDown={e=>{
      if(e.key==='Enter'){e.preventDefault();e.stopPropagation();commit(e.currentTarget.value);e.currentTarget.blur();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s')commit(e.currentTarget.value);
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();e.currentTarget.value=String(value);setDraft(String(value));e.currentTarget.blur();}
    }}/></label>;
}
export function EdgePanel({edge,locked,current,change}:{edge:Edge;locked:boolean;current():Board;change(b:Board):void}){
  const [label,setLabel]=useState(edge.label??'');
  useEffect(()=>setLabel(edge.label??''),[edge.id,edge.label]);
  function apply(patch:EdgePatch){const b=current(),next=updateEdge(b,edge.id,patch);if(next!==b)change(next);}
  const saveLabel=(text:string)=>apply({label:text.trim()?text.trimEnd():undefined});
  const bend=edge.bend??{x:0,y:edge.route==='curve'?-80:0};
  return <div className="edge-style-panel" aria-label="Estilo da conexão">
    <label>Caminho<select aria-label="Caminho da conexão" disabled={locked} value={edge.route??'straight'}
      onChange={e=>apply({route:e.target.value as Edge['route'],bend:undefined})}>
      <option value="straight">Reto</option><option value="orthogonal">Ortogonal</option><option value="curve">Curva</option>
    </select></label>
    <label>Rótulo<input data-edge-label-input="" aria-label="Rótulo da conexão" maxLength={200} value={label} disabled={locked}
      onChange={e=>setLabel(e.target.value)} onBlur={e=>saveLabel(e.target.value)} onKeyDown={e=>{
        if(e.key==='Enter'){e.preventDefault();e.stopPropagation();saveLabel(e.currentTarget.value);e.currentTarget.blur();}
        if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s')saveLabel(e.currentTarget.value);
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();e.currentTarget.value=edge.label??'';setLabel(edge.label??'');e.currentTarget.blur();}
      }}/></label>
    <label>Traço<select aria-label="Traço da conexão" disabled={locked} value={edge.dash??'solid'} onChange={e=>apply({dash:e.target.value as Edge['dash']})}>
      <option value="solid">Contínuo</option><option value="dotted">Pontilhado</option></select></label>
    {(['startTip','endTip'] as const).map((key,i)=><label key={key}>{i?'Ponta final':'Ponta inicial'}
      <select aria-label={i?'Ponta final':'Ponta inicial'} disabled={locked} value={edge[key]??(i?'arrow':'none')}
        onChange={e=>apply({[key]:e.target.value})}>
        <option value="none">Sem ponta</option><option value="arrow">Seta</option>
      </select></label>)}
    {edge.route && edge.route!=='straight' && <>
      <NumberField label="Ajuste horizontal" value={bend.x} disabled={locked} apply={x=>apply({bend:{...bend,x}})}/>
      <NumberField label="Ajuste vertical" value={bend.y} disabled={locked} apply={y=>apply({bend:{...bend,y}})}/>
      <button type="button" disabled={locked||!edge.bend} onClick={()=>apply({bend:undefined})}>Restaurar percurso</button>
    </>}
    {!!edge.label && <NumberField label="Posição do rótulo (%)" min={5} max={95} step={5} disabled={locked}
      value={(edge.labelPosition??.5)*100} apply={value=>apply({labelPosition:value/100})}/>}
  </div>;
}
