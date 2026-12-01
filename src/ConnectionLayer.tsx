import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Ref, PointerEvent as ReactPointerEvent } from 'react';
import { anchor, edges, uid } from './model';
import type { Board, Edge, Figure, Point, Port } from './model';
import { connectable, ports, reconnect, updateEdge } from './connections';
import type { Endpoint } from './connections';
import { protectedIds } from './groups';
import { EdgePanel } from './EdgePanel';

export type ConnectionActions = { choose(id: string, port: Port): void; cancel(): void; pending(): boolean; edit(): void };
type Target = { id: string; port: Port };
type Drag = { id: number; end: Endpoint; start: Point; at: Point; target?: Target };
type BendDrag = { id: number; edge: Edge; at: Point };
const cardinal = ['north', 'east', 'south', 'west'] as const;
export function ConnectionLayer({ board, current, tool, selected, z, tx, ty, cursor, color, change, select, focus, api,onInsertStep }: {
  board: Board; current(): Board; tool: string; selected: string[]; z: number; tx: number; ty: number;
  cursor?: Point; color: string; change(board: Board): void; select(id: string): void;
  focus(id?: string): void; api: Ref<ConnectionActions>;
  onInsertStep(id:string):void;
}) {
  const [source, setSource] = useState<Target>();
  const [end, setEnd] = useState<Endpoint>();
  const [drag, setDrag] = useState<Drag>();
  const dragging = useRef<Drag | undefined>(undefined);
  const [bendDrag,setBendDrag] = useState<BendDrag>();
  const bendRef=useRef<BendDrag | undefined>(undefined);
  const root = useRef<SVGSVGElement>(null);
  const shapes = board.items.filter((i): i is Figure => i.kind === 'shape');
  const edge = selected.length === 1 ? board.items.find((i): i is Edge => i.kind === 'edge' && i.id === selected[0]) : undefined;
  const locked = !!edge && protectedIds(board.items).has(edge.id);
  const from = shapes.find(i => i.id === source?.id);
  const cancel = () => {
    const id = source?.id;
    const active = !!source || !!end || !!drag || !!bendDrag;
    setSource(undefined); setEnd(undefined); setDrag(undefined); dragging.current = undefined;
    setBendDrag(undefined);bendRef.current=undefined;
    if (active) focus(id);
  };
  function choose(id: string, port: Port) {
    const b = current();
    if (end && edge && !locked) {
      const next = reconnect(b, edge.id, end, id, port);
      if (next === b && edge[end] !== id) return;
      if (next !== b) change(next);
      setEnd(undefined); focus(); return;
    }
    if (tool !== 'connect') return;
    if (!source || source.id === id) { setSource({ id, port }); return; }
    if (!connectable(b, source.id, id)) return;
    const old = b.items.find(i => i.kind === 'edge' && i.from === source.id && i.to === id &&
      (i.fromPort ?? 'auto') === source.port && (i.toPort ?? 'auto') === port);
    const line: Edge = { id: uid(), kind: 'edge', from: source.id, to: id, color,
      ...(source.port !== 'auto' && { fromPort: source.port }), ...(port !== 'auto' && { toPort: port }) };
    if (!old) change({ ...b, items: [...b.items, line] });
    select(old?.id ?? line.id); setSource(undefined); focus();
  }
  useImperativeHandle(api, () => ({ choose, cancel, pending: () => !!source || !!end || !!drag || !!bendDrag,
    edit:()=>{const input=root.current?.parentElement?.querySelector<HTMLInputElement>('[data-edge-label-input]');input?.focus();input?.select();} }));
  useEffect(() => { setSource(undefined); setEnd(undefined); setDrag(undefined); dragging.current = undefined;setBendDrag(undefined);bendRef.current=undefined; }, [tool]);
  useEffect(() => { setEnd(undefined); setDrag(undefined); dragging.current = undefined;setBendDrag(undefined);bendRef.current=undefined; }, [edge?.id]);
  useEffect(() => {
    const reset = () => { setSource(undefined); setEnd(undefined); setDrag(undefined); dragging.current = undefined;setBendDrag(undefined);bendRef.current=undefined; };
    const hidden = () => { if (document.hidden) reset(); };
    window.addEventListener('blur', reset); document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('blur', reset); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  useEffect(() => {
    if (source && !board.items.some(i => i.id === source.id && i.kind === 'shape')) setSource(undefined);
  }, [board.items, source]);
  const point = (e: ReactPointerEvent) => {
    const rect = root.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left - tx) / z, y: (e.clientY - rect.top - ty) / z };
  };
  function target(at: Point, moving: Endpoint): Target | undefined {
    const opposite = edge?.[moving === 'from' ? 'to' : 'from'];
    let found: Target | undefined, distance = 18 / z;
    for (const shape of shapes) {
      if (shape.id === opposite) continue;
      for (const port of cardinal) {
        const p = anchor(shape, at, port), d = Math.hypot(p.x - at.x, p.y - at.y);
        if (d < distance) { found = { id: shape.id, port }; distance = d; }
      }
    }
    if (found) return found;
    const shape = [...shapes].reverse().find(s => s.id !== opposite && at.x >= s.x && at.x <= s.x + s.w && at.y >= s.y && at.y <= s.y + s.h);
    return shape ? { id: shape.id, port: 'auto' } : undefined;
  }
  const line = edge && edges(board).get(edge.id);
  const bendAt=(at:Point)=>({x:Math.max(-100000,Math.min(100000,at.x-((line![0].x+line![1].x)/2))),
    y:Math.max(-100000,Math.min(100000,at.y-((line![0].y+line![1].y)/2)))});
  const bent=bendDrag && edge && edges({...board,items:board.items.map(i=>i.id===edge.id?{...edge,bend:bendAt(bendDrag.at)}:i)}).get(edge.id)?.route;
  const showPorts = tool === 'connect' || !!end || !!drag;
  const preview = from && cursor ? [anchor(from, cursor, source?.port), cursor] : undefined;
  function key(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
  }
  return <>
    <svg ref={root} className="connection-layer" aria-label="Portas e pontas das conexões" onKeyDown={key}>
      <g transform={`translate(${tx} ${ty}) scale(${z})`}>
        {preview && <path data-connection-preview="" d={`M${preview[0].x} ${preview[0].y}L${preview[1].x} ${preview[1].y}`}
          fill="none" stroke={color} strokeWidth={2 / z} strokeDasharray={`${5 / z} ${4 / z}`} />}
        {showPorts && shapes.map(s => <g key={s.id}>
          {(source?.id === s.id || drag?.target?.id === s.id) && <rect
            data-connection-target={s.id} x={s.x-4/z} y={s.y-4/z} width={s.w+8/z} height={s.h+8/z}
            fill="none" stroke="#394ad0" strokeWidth={2/z} strokeDasharray={`${4/z} ${3/z}`} />}
          {cardinal.map(port => {
            const at = anchor(s, s, port), active = drag?.target?.id === s.id && drag.target.port === port || source?.id === s.id && source.port === port;
            return <circle key={port} data-connection-port={`${s.id}:${port}`} role="button" tabIndex={0}
              aria-label={`${s.label || 'Forma'} — ${ports[port]}`} cx={at.x} cy={at.y} r={9 / z}
              fill={active ? '#394ad0' : '#ffffff'} stroke="#394ad0" strokeWidth={2 / z}
              style={{ pointerEvents: 'all', cursor: 'crosshair' }}
              onPointerDown={e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.focus(); choose(s.id, port); }}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); choose(s.id, port); } }} />;
          })}
        </g>)}
        {drag && line && <path data-reconnection-preview="" d={`M${(drag.end === 'from' ? drag.at : line[0]).x} ${(drag.end === 'from' ? drag.at : line[0]).y}L${(drag.end === 'to' ? drag.at : line[1]).x} ${(drag.end === 'to' ? drag.at : line[1]).y}`}
          fill="none" stroke="#394ad0" strokeDasharray={`${5 / z} ${4 / z}`} strokeWidth={2 / z} />}
        {bent && <path data-edge-bend-preview="" d={bent.d} fill="none" stroke="#d95647" strokeDasharray={`${5/z} ${4/z}`} strokeWidth={2/z}/>}
        {tool==='select' && edge && line?.route?.handle && !locked && <circle data-edge-bend="" role="button" tabIndex={0}
          aria-label="Ajustar percurso da conexão" cx={(bent?.handle??line.route.handle).x} cy={(bent?.handle??line.route.handle).y}
          r={8/z} fill="#fff1db" stroke="#ad782e" strokeWidth={2/z} style={{pointerEvents:'all',cursor:'move'}}
          onPointerDown={e=>{e.preventDefault();e.stopPropagation();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);
            const next={id:e.pointerId,edge,at:point(e)};bendRef.current=next;setBendDrag(next);}}
          onPointerMove={e=>{const d=bendRef.current;if(!d || d.id!==e.pointerId)return;
            const next={...d,at:point(e)};bendRef.current=next;setBendDrag(next);}}
          onPointerUp={e=>{const d=bendRef.current;if(!d || d.id!==e.pointerId)return;
            bendRef.current=undefined;setBendDrag(undefined);const b=current(),next=updateEdge(b,d.edge.id,{bend:bendAt(point(e))});
            if(next!==b)change(next);focus();}}
          onPointerCancel={cancel} onLostPointerCapture={()=>{if(bendRef.current)cancel();}}
          onKeyDown={e=>{
            const dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;
            if(!dx&&!dy)return;e.preventDefault();e.stopPropagation();const step=e.shiftKey?25:5;
            const at=line.route!.handle!,b=current(),next=updateEdge(b,edge.id,{bend:bendAt({x:at.x+dx*step,y:at.y+dy*step})});if(next!==b)change(next);
          }}/>}
        {tool === 'select' && edge && line && !locked && (['from', 'to'] as const).map((which, index) => <circle key={which}
          data-reconnect={which} role="button" tabIndex={0} aria-label={`Reconectar ${which === 'from' ? 'origem' : 'destino'}`}
          cx={line[index].x} cy={line[index].y} r={8 / z} fill="white" stroke="#394ad0" strokeWidth={2 / z}
          style={{ pointerEvents: 'all', cursor: 'grab' }}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setEnd(which); } }}
          onPointerDown={e => {
            e.preventDefault(); e.stopPropagation(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId);
            const at = point(e), next = { id: e.pointerId, end: which, start: at, at };
            dragging.current = next; setDrag(next); setEnd(undefined);
          }}
          onPointerMove={e => {
            const d = dragging.current; if (!d || d.id !== e.pointerId) return;
            const at = point(e), next = { ...d, at, target: target(at, d.end) };
            dragging.current = next; setDrag(next);
          }}
          onPointerUp={e => {
            const d = dragging.current; if (!d || d.id !== e.pointerId) return;
            dragging.current = undefined; setDrag(undefined);
            const at = point(e), to = target(at, d.end);
            if (Math.hypot(at.x - d.start.x, at.y - d.start.y) * z < 4) { setEnd(d.end); return; }
            if (to) { const next = reconnect(current(), edge.id, d.end, to.id, to.port); if (next !== current()) change(next); }
            focus();
          }}
          onPointerCancel={cancel} onLostPointerCapture={() => { if (dragging.current) cancel(); }} />)}
      </g>
    </svg>
    {(tool === 'connect' || edge) && <section className="connection-controls" aria-label="Conexões" onKeyDown={key}>
      {tool === 'connect' ? <span role="status">{source ? `Origem: ${from?.label ?? 'forma'} (${ports[source.port]}). Escolha a porta de destino.` : 'Escolha uma porta de origem e uma de destino. Clique no centro para ancoragem automática.'}</span>
        : edge && <>
          <strong>{end ? `Escolha a nova ${end === 'from' ? 'origem' : 'destino'}` : 'Pontas da conexão'}</strong>
          {(['from', 'to'] as const).map(which => <label key={which}>{which === 'from' ? 'Origem' : 'Destino'}
            <select aria-label={`Forma de ${which === 'from' ? 'origem' : 'destino'}`} disabled={locked} value={edge[which]}
              onChange={e => { const b = current(), next = reconnect(b, edge.id, which, e.target.value, edge[which === 'from' ? 'fromPort' : 'toPort'] ?? 'auto'); if (next !== b) change(next); }}>
              {shapes.filter(s => s.id !== edge[which === 'from' ? 'to' : 'from']).map(s => <option key={s.id} value={s.id}>{s.label || s.id}</option>)}
            </select>
            <select aria-label={`Porta de ${which === 'from' ? 'origem' : 'destino'}`} disabled={locked} value={edge[which === 'from' ? 'fromPort' : 'toPort'] ?? 'auto'}
              onChange={e => { const b = current(), next = reconnect(b, edge.id, which, edge[which], e.target.value as Port); if (next !== b) change(next); }}>
              {Object.entries(ports).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>)}
          <EdgePanel edge={edge} locked={locked} current={current} change={change}/>
        </>}
      {edge&&tool==='select'&&<button type="button" disabled={locked} onClick={()=>onInsertStep(edge.id)}>Inserir etapa aqui</button>}
      {(source || end || drag) && <button type="button" onClick={cancel}>Cancelar conexão</button>}
    </section>}
  </>;
}
