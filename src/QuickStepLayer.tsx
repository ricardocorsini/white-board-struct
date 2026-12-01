import {useEffect,useRef,useState} from 'react';
import type {PointerEvent as ReactPointerEvent} from 'react';
import {anchor,edges} from './model';
import type {Board,Edge,Figure,Point,ShapeKind} from './model';
import {inFigure,shapeGeometry,shapeKinds,shapeNames} from './shapes';
import {nextFigure,opposite,quickStep} from './quick-step';
import type {Direction,StepResult,StepStyle} from './quick-step';
import {ports} from './connections';
import {Modal} from './ui';
type Gesture={id:number;start:Point;at:Point;direction:Direction};
type Choice={direction:Direction;at?:Point};
const directions=['north','east','south','west'] as const;
export function QuickStepLayer({board,current,source,kind,style,z,tx,ty,commit,focus}:{
  board:Board;current():Board;source:Figure;kind:ShapeKind;style:StepStyle;z:number;tx:number;ty:number;
  commit(result:StepResult):void;focus():void;
}){
  const root=useRef<SVGSVGElement>(null),drag=useRef<Gesture|undefined>(undefined);
  const [gesture,setGesture]=useState<Gesture>(),[choice,setChoice]=useState<Choice>();
  const [lineStyle,setLineStyle]=useState<StepStyle>(style);
  const reset=()=>{drag.current=undefined;setGesture(undefined);setChoice(undefined);};
  const close=()=>{reset();requestAnimationFrame(focus);};
  useEffect(()=>{reset();setLineStyle(style);},[source.id]);
  useEffect(()=>{
    const blur=()=>{drag.current=undefined;setGesture(undefined);};
    window.addEventListener('blur',blur);return()=>window.removeEventListener('blur',blur);
  },[]);
  function point(e:ReactPointerEvent){const r=root.current!.getBoundingClientRect();return {x:(e.clientX-r.left-tx)/z,y:(e.clientY-r.top-ty)/z};}
  function target(at:Point){return [...board.items].reverse().find((i):i is Figure=>i.kind==='shape'&&i.id!==source.id&&inFigure(i,at));}
  function apply(which:ShapeKind,pending:Choice,targetId?:string){
    const result=quickStep(current(),source.id,pending.direction,which,lineStyle,pending.at,targetId);
    reset();if(result)commit(result);else focus();
  }
  const pending=gesture?{direction:gesture.direction,at:gesture.at}:choice;
  const destination=gesture&&target(gesture.at);
  const ghost=pending?nextFigure(source,pending.direction,kind,pending.at):undefined;
  const to=destination??ghost;
  const previewEdge:Edge|undefined=pending&&to?{...lineStyle,id:'quick-preview',kind:'edge',from:source.id,to:to.id,
    color:lineStyle.color??source.color,fromPort:pending.direction,toPort:opposite[pending.direction]}:undefined;
  const line=previewEdge&&to?edges({items:[source,to,previewEdge]}).get(previewEdge.id):undefined;
  const path=line?.route?.d??(line?`M${line[0].x} ${line[0].y}L${line[1].x} ${line[1].y}`:undefined);
  return <>
    <svg ref={root} className="connection-layer quick-step-layer" aria-label="Criar próxima etapa"
      onKeyDown={e=>{if(e.key==='Escape'&&(gesture||choice)){e.preventDefault();e.stopPropagation();close();}}}>
      <g transform={`translate(${tx} ${ty}) scale(${z})`}>
        {to&&pending&&<>
          {destination?<rect data-step-target={to.id} x={to.x-5/z} y={to.y-5/z} width={to.w+10/z} height={to.h+10/z} fill="none" stroke="#d95647" strokeWidth={2/z}/>:
            <path data-step-ghost="" transform={`translate(${to.x} ${to.y})`} d={shapeGeometry(to.shape,to.w,to.h).d} fill="#eef0ff88" stroke={to.color} strokeWidth={2/z}/>}
          {path&&<path data-step-preview="" d={path} stroke={previewEdge!.color} strokeWidth={2/z} strokeDasharray={`${5/z} ${4/z}`} fill="none"/>}
        </>}
        {directions.map(direction=>{
          const port=anchor(source,source,direction),p={
            x:port.x+(direction==='east'?24/z:direction==='west'?-24/z:0),
            y:port.y+(direction==='south'?24/z:direction==='north'?-24/z:0)};
          return <g key={direction} data-quick-step={direction} role="button" tabIndex={0}
            aria-label={`Próxima etapa — ${ports[direction]}`} transform={`translate(${p.x} ${p.y}) scale(${1/z})`}
            style={{pointerEvents:'all',cursor:'crosshair'}}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();setChoice({direction});}}}
            onPointerDown={e=>{e.preventDefault();e.stopPropagation();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);
              const at=point(e),next={id:e.pointerId,start:at,at,direction};drag.current=next;setGesture(next);}}
            onPointerMove={e=>{const g=drag.current;if(!g||g.id!==e.pointerId)return;const next={...g,at:point(e)};drag.current=next;setGesture(next);}}
            onPointerUp={e=>{const g=drag.current;if(!g||g.id!==e.pointerId)return;drag.current=undefined;setGesture(undefined);
              const at=point(e),moved=Math.hypot(at.x-g.start.x,at.y-g.start.y)*z>=4;
              const existing=moved&&target(at),pending={direction:g.direction,...(moved?{at}: {})};
              if(existing)apply(kind,pending,existing.id);else setChoice(pending);
            }}
            onPointerCancel={close} onLostPointerCapture={()=>{if(drag.current)close();}}>
            <circle r="15" fill="#fff" stroke="#394ad0" strokeWidth="1.5"/>
            <path d="M-5 0H5M0 -5V5" stroke="#394ad0" strokeWidth="2"/>
          </g>;
        })}
      </g>
    </svg>
    {choice&&<Modal title="Criar próxima etapa" onClose={close}>
      <div onKeyDown={e=>e.stopPropagation()}>
        <p>Saída {ports[choice.direction]} de {source.label}. Escolha a próxima forma.</p>
        <div className="step-shapes">{shapeKinds.map(shape=><button key={shape} type="button" aria-label={`Criar ${shapeNames[shape]}`}
          autoFocus={shape===kind}
          onClick={()=>apply(shape,choice)}><svg width="44" height="34" viewBox="-3 -3 106 86" aria-hidden="true">
            <path d={shapeGeometry(shape,100,80).d} fill="#eef0ff" stroke="#394ad0" strokeWidth="3"/></svg>{shapeNames[shape]}</button>)}</div>
        <label>Caminho da nova ligação<select aria-label="Caminho da nova ligação" value={lineStyle.route??'straight'}
          onChange={e=>setLineStyle({...lineStyle,route:e.target.value as Edge['route']})}>
          <option value="straight">Reto</option><option value="orthogonal">Ortogonal</option><option value="curve">Curva</option>
        </select></label>
        <div className="modal-actions"><button type="button" onClick={close}>Cancelar</button></div>
      </div>
    </Modal>}
  </>;
}
