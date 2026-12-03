import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Expand, X } from 'lucide-react';
import type { BoardScene, Camera, Item, Point } from './model';
import { fromMinimap, minimapContent, minimapProjection, minimapRect, minimapSize, minimapViewport, toMinimap } from './minimap';
import type { MinimapProjection, ViewSize } from './minimap';
import { IconButton } from './ui';

type Drag = { id: number; projection: MinimapProjection; offset: Point };
const colors: Record<Exclude<Item['kind'], 'edge'>, string> = {
  ink: '#704b68', text: '#526078', shape: '#5b62a6', image: '#287f76', 'mind-map': '#4678a0', note: '#ad782e',
  equation: '#7b4a9e',
};

export function BoardMinimap({ items, scenes = [], camera, view, onNavigate, onScene, onFit, onClose }: {
  items: Item[];
  scenes?: BoardScene[];
  camera: Camera;
  view: ViewSize;
  onNavigate(at: Point): void;
  onScene(id: string): void;
  onFit(): void;
  onClose(): void;
}) {
  const overview = useMemo(() => minimapContent(items, scenes), [items, scenes]);
  const viewport = minimapViewport(camera, view);
  const surface = useRef<HTMLDivElement>(null);
  const raster = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | undefined>(undefined);
  const [frozen, setFrozen] = useState<MinimapProjection>();
  const instructions = useId();
  const projection = frozen ?? minimapProjection(viewport, overview.box);
  const { center: { x: cx, y: cy }, scale } = projection;
  const visible = minimapRect(projection, viewport);
  const handleW = Math.max(4, visible.w), handleH = Math.max(4, visible.h);
  const handleX = visible.x + (visible.w - handleW) / 2, handleY = visible.y + (visible.h - handleH) / 2;

  useLayoutEffect(() => surface.current?.focus({ preventScroll: true }), []);
  useLayoutEffect(() => {
    const ctx = raster.current?.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, minimapSize.w, minimapSize.h);
    const frame = { center: { x: cx, y: cy }, scale };
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#a4adbf';
    ctx.beginPath();
    for (const [a, b] of overview.connectors) {
      const start = toMinimap(frame, a), end = toMinimap(frame, b);
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.72;
    for (const { kind, box } of overview.blocks) {
      const { x, y, w, h } = minimapRect(frame, box);
      const width = Math.max(2, w), height = Math.max(2, h);
      ctx.fillStyle = colors[kind];
      ctx.fillRect(x + (w - width) / 2, y + (h - height) / 2, width, height);
    }
    ctx.globalAlpha = 1;
  }, [overview, cx, cy, scale]);

  function at(e: ReactPointerEvent<HTMLDivElement>): Point {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - box.left) * minimapSize.w / box.width,
      y: (e.clientY - box.top) * minimapSize.h / box.height };
  }
  function move(e: ReactPointerEvent<HTMLDivElement>) {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    const point = fromMinimap(g.projection, at(e));
    onNavigate({ x: point.x - g.offset.x, y: point.y - g.offset.y });
  }
  function finish(e: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = undefined;
    setFrozen(undefined);
  }

  return (
    <section className="minimap-panel" id="board-minimap" data-minimap="" aria-label="Minimapa do quadro"
      onKeyDown={e => {
        if (e.key !== 'Escape') return;
        e.preventDefault(); e.stopPropagation(); onClose();
      }}>
      <header className="minimap-head">
        <strong>Minimapa</strong>
        <div>
          <IconButton label="Enquadrar pelo minimapa" title="Enquadrar conteúdo (0)" onClick={onFit}><Expand /></IconButton>
          <IconButton label="Recolher minimapa" onClick={onClose}><X /></IconButton>
        </div>
      </header>
      <div ref={surface} className="minimap-surface" data-minimap-surface="" data-dragging={!!frozen || undefined}
        role="application" tabIndex={0} aria-label="Navegar pelo minimapa" aria-describedby={instructions}
        onPointerDown={e => {
          if (e.button !== 0 || drag.current) return;
          e.stopPropagation();
          surface.current?.focus({ preventScroll: true });
          const point = at(e), world = fromMinimap(projection, point);
          const overView = point.x >= handleX - 3 && point.x <= handleX + handleW + 3 &&
            point.y >= handleY - 3 && point.y <= handleY + handleH + 3;
          // Keep the scale and origin fixed until release, even when dragging past the content.
          drag.current = { id: e.pointerId, projection, offset: overView
            ? { x: world.x - camera.x, y: world.y - camera.y } : { x: 0, y: 0 } };
          e.currentTarget.setPointerCapture(e.pointerId);
          setFrozen(projection);
          if (!overView) onNavigate(world);
        }}
        onPointerMove={move}
        onPointerUp={e => { move(e); finish(e); }}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
        onKeyDown={e => {
          if (e.altKey || e.metaKey || e.ctrlKey) return;
          if (e.key === '0' || e.key === 'Home') { e.preventDefault(); e.stopPropagation(); onFit(); return; }
          const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
          if (!dx && !dy) return;
          const step = e.shiftKey ? 0.65 : 0.18;
          e.preventDefault(); e.stopPropagation();
          onNavigate({ x: camera.x + step * viewport.w * dx, y: camera.y + step * viewport.h * dy });
        }}>
        <canvas ref={raster} width={minimapSize.w * 2} height={minimapSize.h * 2} aria-hidden="true" />
        <svg viewBox={`0 0 ${minimapSize.w} ${minimapSize.h}`} aria-label="Cenas salvas no minimapa">
          {(overview.scenes ?? []).map((scene, index) => {
            const frame = minimapRect({ center: { x: cx, y: cy }, scale }, scene.box);
            return <g key={scene.id} role="button" tabIndex={0} data-minimap-scene={scene.id}
              aria-label={`Enquadrar cena ${scene.title}`} onPointerDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); onScene(scene.id); }}
              onKeyDown={e => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault(); e.stopPropagation(); onScene(scene.id);
              }}>
              <rect x={frame.x} y={frame.y} width={Math.max(frame.w, 8)} height={Math.max(frame.h, 8)}
                rx="2" fill="#815bc022" stroke="#815bc0" strokeWidth="1.5" />
              {frame.w > 42 && frame.h > 12 && <text x={frame.x + 3} y={frame.y + 11} fontSize="9" fill="#4b3372"
                pointerEvents="none">{index + 1}. {scene.title}</text>}
            </g>;
          })}
          <rect data-minimap-viewport="" x={handleX} y={handleY} width={handleW} height={handleH} rx="2" aria-hidden="true" />
        </svg>
        {!overview.box && <span className="minimap-empty">Quadro vazio</span>}
      </div>
      <span className="visually-hidden" id={instructions}>Clique para centralizar ou arraste a janela destacada.
        As setas movem a vista. Zero enquadra o conteúdo e Escape recolhe o minimapa.</span>
    </section>
  );
}
