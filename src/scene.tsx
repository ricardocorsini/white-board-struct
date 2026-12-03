import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Asset, Board, Bounds, Figure, Ink, Item, MapRelation, MindMap, Note, Point } from './model';
import { bounds, edges, inkOpacity, inkTipData, labelLines, layoutMindMap, mindMapChildren, paintedInkBounds, pathData, pressureInkPath, topicFontSize, topicLineHeight } from './model';
import { imageTypes, MAX_IMAGE, validImage } from './archive';
import { scenePreviewFrame } from './png-size';
import type { PngFrame } from './png-size';
import { paintOrder } from './stacking';
import { mapRelationLines } from './map-relations.ts';
import { boardFontFamily, captionFont, captionLayout, captionSlant, captionWeight, prepareBoardFonts, textWidth } from './text-box';
import type { CaptionContent } from './text-box';
import { noteLayout, notePapers, noteRadius } from './notes';
import { appearance, visiblePitch } from './background';
import type { Background } from './background';
import { renderEquation } from './equation';
import type { Equation } from './model';
import { PictureGraphic } from './PictureGraphic';
import { pictureFrame } from './picture';
import { routeBox } from './edge-path';
import type { EdgeLine } from './edge-path';
import { shapeGeometry,shapeLabel } from './shapes';

function EquationGraphic({ equation }: { equation: Equation }) {
  const [url,setUrl]=useState<string>(),[error,setError]=useState(false);
  useEffect(()=>{
    let active=true;setUrl(undefined);setError(false);
    void renderEquation(equation).then(r=>{if(active)setUrl(r.url);}).catch(()=>{if(active)setError(true);});
    return()=>{active=false;};
  },[equation.source,equation.size,equation.color]);
  return <g role="img" aria-label={`Equação: ${equation.source}`} data-equation-ready={!!url}>
    <rect width={equation.w} height={equation.h} fill={error?'#fee2e2':'transparent'} />
    {url?<image href={url} width={equation.w} height={equation.h} preserveAspectRatio="none" />
      :<text y="14" fontSize="12">{error?'Equação com erro: editar fonte':'Preparando equação…'}</text>}
  </g>;
}

export const boardPaper = '#fefefd';
export const boardGrid = { size: 24, center: 0, radius: 1, color: '#d5d7de' };
const shapeStroke = 2.5;
const edgeStroke = 2.6;
const mapLinkStroke = 2.5;
const shapeBaseline = (height: number, lines: number, line: number) => height / 2 + (line - (lines - 1) / 2) * 22 + 6;

function useImages(assets: Board['assets']) {
  const cache = useRef(new Map<string, { asset: Asset; url: string }>());
  const [urls, setUrls] = useState<Record<string, string>>({});
  useLayoutEffect(() => {
    for (const [key, r] of cache.current)
      if (assets[key] !== r.asset) {
        URL.revokeObjectURL(r.url);
        cache.current.delete(key);
      }
    for (const [key, a] of Object.entries(assets))
      if (!cache.current.has(key))
        cache.current.set(key, {
          asset: a,
          url: URL.createObjectURL(new Blob([a.bytes], { type: a.mime })),
        });
    setUrls(Object.fromEntries([...cache.current].map(([k, r]) => [k, r.url])));
  }, [assets]);
  useEffect(
    () => () => {
      for (const r of cache.current.values()) URL.revokeObjectURL(r.url);
      cache.current.clear();
    },
    [],
  );
  return urls;
}
function figureFill(color: string) {
  const c = [1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.13 + 255 * 0.87));
  return `rgb(${c.join(',')})`;
}
export const shapeText = (i: Figure) => {
  if(i.shape!=='input-output'&&i.shape!=='document')return labelLines(i.label,i.w*(i.shape==='decision'?.65:.85),18);
  const width=shapeLabel(i).w;
  return labelLines(i.label.replace(/\//g,'/ '),width,18,600).flatMap(line=>{
    const result:string[]=[];let part='';
    for(const char of line){if(part&&textWidth(part+char,18,600)>width){result.push(part);part='';}part+=char;}
    return [...result,part];
  });
};
const mapInk = '#394ad0';
const mapLink = '#6875bc';
const topicBaseline = (height: number, lines: number, n: number) =>
  height / 2 + (n - (lines - 1) / 2) * topicLineHeight + 5;

function MindMapGlyph({ map, activeTopic, interactive }: {
  map: MindMap; activeTopic?: string; interactive?: boolean;
}) {
  const { nodes, links } = layoutMindMap(map);
  const children = mindMapChildren(map);
  const counts = new Map<string, number>();
  function count(id: string): number {
    const total = (children.get(id) ?? []).reduce((n, child) => n + 1 + count(child.id), 0);
    counts.set(id, total);
    return total;
  }
  count(map.rootId);
  return (
    <g
      data-item={map.id} data-kind="mind-map" data-group={map.group} data-locked={map.locked || undefined}
      transform={`translate(${map.x} ${map.y})`}
      role={interactive ? 'tree' : undefined}
      aria-label={interactive ? `Mapa mental: ${nodes[0].topic.label}` : undefined}
      aria-describedby={interactive ? 'mind-map-keyboard-help' : undefined}
    >
      {links.map(({ id, path, offset }) => (
        <g key={id} fill="none" transform={offset ? `translate(${offset.x} ${offset.y})` : undefined}>
          <path d={path} stroke="transparent" strokeWidth="14" />
          <path d={path} stroke={mapLink} strokeWidth={mapLinkStroke} />
          {(() => {
            const topic = map.topics.find(value => value.id === id), child = nodes.find(value => value.topic.id === id),
              parent = topic?.parentId ? nodes.find(value => value.topic.id === topic.parentId) : undefined;
            if (!topic?.parentLabel || !child || !parent) return null;
            return <text x={(child.x + child.w / 2 + parent.x + parent.w / 2) / 2}
              y={(child.y + child.h / 2 + parent.y + parent.h / 2) / 2 - 5} fill="#394ad0"
              fontSize="12" fontWeight="600" textAnchor="middle" paintOrder="stroke" stroke="white"
              strokeWidth="4" strokeLinejoin="round" pointerEvents="none">{topic.parentLabel}</text>;
          })()}
        </g>
      ))}
      {nodes.map(({ topic, x, y, w, h, level, lines }) => {
        const root = topic.id === map.rootId, active = topic.id === activeTopic;
        const siblings = topic.parentId === null ? undefined : children.get(topic.parentId);
        return (
          <g
            key={topic.id}
            data-topic={topic.id}
            data-topic-active={active || undefined}
            transform={`translate(${x} ${y})`}
            role={interactive ? 'treeitem' : 'img'}
            aria-label={topic.label}
            tabIndex={interactive ? (topic.id === (activeTopic ?? map.rootId) ? 0 : -1) : undefined}
            aria-expanded={interactive && children.has(topic.id) ? !topic.collapsed : undefined}
            aria-description={topic.collapsed ? `${counts.get(topic.id)} descendentes ocultos` : undefined}
            aria-level={interactive ? level : undefined}
            aria-selected={interactive ? active : undefined}
            aria-posinset={interactive ? (siblings?.findIndex(sibling => sibling.id === topic.id) ?? 0) + 1 : undefined}
            aria-setsize={interactive ? siblings?.length ?? 1 : undefined}
          >
            <title>{topic.label}</title>
            <rect
              width={w} height={h} rx={12}
              fill={root ? mapInk : '#eef0ff'}
              stroke={active ? '#26334b' : mapInk}
              strokeWidth={active ? 3 : 1.5}
            />
            <text
              fill={root ? '#fff' : '#26334b'}
              textAnchor="middle"
              fontSize={topicFontSize}
              fontWeight="600"
              pointerEvents="none"
              aria-hidden="true"
            >
              {lines.map((line, n) => (
                <tspan key={n} x={w / 2} y={topicBaseline(h, lines.length, n)}>{line}</tspan>
              ))}
            </text>
            {interactive && children.has(topic.id) && (
              <g data-toggle-topic={topic.id} role="button"
                aria-label={topic.collapsed ? `Expandir ${topic.label}, ${counts.get(topic.id)} descendentes ocultos` : `Recolher ${topic.label}`}
                aria-expanded={!topic.collapsed} style={{ cursor: 'pointer' }}
                transform={`translate(${(map.layoutMode ?? 'radial') === 'radial' && x + w <= 0 ? -32 : w} ${h / 2 - 10})`}>
                <rect width="32" height="20" rx="8" fill="#eef0ff" stroke={mapLink} />
                <text x="16" y="14" textAnchor="middle" fontSize="12">{topic.collapsed ? '+' + counts.get(topic.id) : '−'}</text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
function arrow(a: Point, b: Point) {
  const theta = Math.atan2(b.y - a.y, b.x - a.x),
    size = Math.min(12, Math.hypot(b.x - a.x, b.y - a.y) / 2);
  return {
    left: { x: b.x - size * Math.cos(theta - 0.44), y: b.y - size * Math.sin(theta - 0.44) },
    right: { x: b.x - size * Math.cos(theta + 0.44), y: b.y - size * Math.sin(theta + 0.44) },
  };
}
export const InkPaths = memo(function InkPaths({ ink }: { ink: Ink }) {
  const d = pathData(ink) + ' ' + inkTipData(ink);
  const outline = pressureInkPath(ink);
  return (
    <>
      <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(12, ink.width)} />
      {outline ? <path d={outline} fill={ink.color} opacity={inkOpacity(ink)} data-pressure-outline="" /> : <path
        d={d}
        fill="none"
        stroke={ink.color}
        strokeWidth={ink.width}
        opacity={inkOpacity(ink)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />}
    </>
  );
});

function CaptionLines({ content }: { content: CaptionContent & { color: string } }) {
  return (
    <text fill={content.color} fontFamily={boardFontFamily} fontSize={content.size}
      fontWeight={captionWeight(content)} fontStyle={captionSlant(content)} xmlSpace="preserve" pointerEvents="none">
      {captionLayout(content).lines.map((line, n) => <tspan key={n} x={line.x} y={line.y}>{line.text || ' '}</tspan>)}
    </text>
  );
}

const noteTab = { x: 12, y: 8, w: 28, h: 3 };
function NoteGlyph({ note, editing }: { note: Note; editing?: boolean }) {
  const paper = notePapers[note.paper];
  const { w, h, textX, textY, content } = noteLayout(note);
  return (
    <>
      <rect x={0.5} y={0.5} width={w - 1} height={h - 1} rx={noteRadius} fill={paper.fill} stroke={paper.edge} data-note-paper="" />
      <rect x={noteTab.x} y={noteTab.y} width={noteTab.w} height={noteTab.h} rx={1.5} fill={paper.edge} pointerEvents="none" />
      {!editing && <g transform={`translate(${textX} ${textY})`}><CaptionLines content={content} /></g>}
      {note.ink.map(stroke => (
        <g key={stroke.id} data-note-ink={stroke.id} transform={`translate(${stroke.x} ${stroke.y})`}>
          <InkPaths ink={stroke} />
        </g>
      ))}
    </>
  );
}

const Glyph = memo(function Glyph({ i, line, url, activeTopic, interactive, editingText, equationSvg }: {
  i: Item; line?: EdgeLine; url?: string; activeTopic?: string; interactive?: boolean; editingText?: boolean; equationSvg?:string;
}) {
  if (i.kind === 'mind-map') return <MindMapGlyph map={i} activeTopic={activeTopic} interactive={interactive} />;
  if (i.kind === 'edge') {
    if (!line) return null;
    if (line.route) {
      const r=line.route, label=r.label;
      return <g data-item={i.id} data-kind="edge">
        <path data-edge-hit="" d={r.d} stroke="transparent" strokeWidth="15" fill="none" />
        <path data-edge-path="" d={r.d} fill="none" stroke={i.color} strokeWidth={edgeStroke}
          strokeDasharray={i.dash==='dotted'?'1 7':undefined} strokeLinecap="round" strokeLinejoin="round" />
        {r.tips.map((p,n)=><path key={n} data-edge-tip="" d={`M${p[0].x} ${p[0].y}L${p[1].x} ${p[1].y}L${p[2].x} ${p[2].y}`}
          fill="none" stroke={i.color} strokeWidth={edgeStroke} strokeLinecap="round" strokeLinejoin="round" />)}
        {label && <g data-edge-label="" role="img" aria-label={`Rótulo da conexão: ${i.label}`}>
          <rect x={label.x} y={label.y} width={label.w} height={label.h} rx="4" fill={boardPaper} />
          <text x={label.x+label.w/2} y={label.y+20} fill={i.color} textAnchor="middle" fontSize="14" fontWeight="600">
            {label.lines.map((text,n)=><tspan key={n} x={label.x+label.w/2} dy={n?19:0}>{text}</tspan>)}
          </text>
        </g>}
      </g>;
    }
    const [a, b] = line,
      tip = arrow(a, b);
    return (
      <g data-item={i.id} data-kind="edge">
        <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="transparent" strokeWidth="15" fill="none" />
        <path
          d={`M${a.x} ${a.y}L${b.x} ${b.y}M${tip.left.x} ${tip.left.y}L${b.x} ${b.y}L${tip.right.x} ${tip.right.y}`}
          fill="none"
          stroke={i.color}
          strokeWidth={edgeStroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    );
  }
  let child;
  if (i.kind === 'ink') {
    child = <InkPaths ink={i} />;
  } else if (i.kind === 'image') {
    // Paint through a pattern so hidden source pixels do not enlarge the SVG
    // object's geometry/focus box. The visible rectangle is the selectable box.
    const pattern=`picture-${i.id}`;
    child=<>
      <defs aria-hidden="true"><pattern id={pattern} width={i.w} height={i.h} patternUnits="userSpaceOnUse"
        viewBox={`0 0 ${i.w} ${i.h}`} preserveAspectRatio="none">
        <PictureGraphic picture={i} url={url}/>
      </pattern></defs>
      <rect width={i.w} height={i.h} fill={`url(#${pattern})`} role="img" aria-label={i.alt}/>
    </>;
  } else if (i.kind === 'equation') {
    child = equationSvg?<g role="img" aria-label={`Equação: ${i.source}`} dangerouslySetInnerHTML={{__html:equationSvg}}/>:<EquationGraphic equation={i} />;
  } else if (i.kind === 'note') {
    child = <NoteGlyph note={i} editing={editingText} />;
  } else if (i.kind === 'text') {
    const { box } = captionLayout(i);
    child = (
      <g visibility={editingText ? 'hidden' : undefined}>
        <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="transparent" data-text-box="" />
        <CaptionLines content={i} />
      </g>
    );
  } else {
    const paint = { fill: figureFill(i.color), stroke: i.color, strokeWidth: shapeStroke };
    const lines = shapeText(i);
    const label=shapeLabel(i);
    child = (
      <>
        {i.shape==='input-output'||i.shape==='document'?<path d={shapeGeometry(i.shape,i.w,i.h).d} {...paint}/>:i.shape === 'process' ? (
          <rect width={i.w} height={i.h} rx={7} {...paint} />
        ) : i.shape === 'terminal' ? (
          <ellipse cx={i.w / 2} cy={i.h / 2} rx={i.w / 2} ry={i.h / 2} {...paint} />
        ) : (
          <polygon points={`${i.w / 2},0 ${i.w},${i.h / 2} ${i.w / 2},${i.h} 0,${i.h / 2}`} {...paint} />
        )}
        <svg x={label.x} y={label.y} width={label.w} height={label.h} overflow="hidden" pointerEvents="none">
          <text fill="#26334b" textAnchor="middle" fontSize="18" fontWeight="600">
            {lines.map((l, n) => (
              <tspan key={n} x={label.w / 2} y={shapeBaseline(label.h, lines.length, n)}>
                {l}
              </tspan>
            ))}
          </text>
        </svg>
      </>
    );
  }
  return (
    <g
      data-item={i.id} data-kind={i.kind} data-group={i.group} data-locked={i.locked || undefined}
      tabIndex={interactive && i.kind === 'shape' ? -1 : undefined}
      transform={`translate(${i.x} ${i.y})`}
    >
      {child}
    </g>
  );
});
export function Scene({ board, focusedTopic, interactive, editingText }: {
  board: Board;
  focusedTopic?: { mapId: string; topicId: string };
  interactive: boolean;
  editingText?: string;
}) {
  const urls = useImages(board.assets),
    lines = edges(board);
  return (
    <>
      {paintOrder(board.items).map((i) => (
        <Glyph
          editingText={editingText === i.id}
          key={i.id}
          i={i}
          line={i.kind === 'edge' ? lines.get(i.id) : undefined}
          url={i.kind === 'image' ? urls[i.asset] : undefined}
          activeTopic={focusedTopic?.mapId === i.id ? focusedTopic.topicId : undefined}
          interactive={interactive}
        />
      ))}
    </>
  );
}

/** Draw cross-topic relationships beneath topic nodes so hierarchy remains legible. */
export function MapRelationLayer({ board, onReveal }: {
  board: Pick<Board, 'items' | 'mapRelations'>;
  onReveal?: (mapId: string, topicId: string) => void;
}) {
  const lines = mapRelationLines(board);
  return <g data-map-relations="" aria-label="Relações entre tópicos">
    {(board.mapRelations ?? []).flatMap((relation: MapRelation) => {
      const geometry = lines.get(relation.id);
      if (!geometry) return [];
      const { line, fromHidden, toHidden, fromCenter, toCenter } = geometry;
      const route = line.route, d = route?.d ?? `M${line[0].x} ${line[0].y} L${line[1].x} ${line[1].y}`;
      const dash = relation.dash === 'solid' ? undefined : '5 4';
      const distance = Math.hypot(toCenter.x - fromCenter.x, toCenter.y - fromCenter.y) || 1;
      const unit = { x: (toCenter.x - fromCenter.x) / distance, y: (toCenter.y - fromCenter.y) / distance };
      return <g key={relation.id} data-map-relation={relation.id}>
        <path d={d} fill="none" stroke={relation.color} strokeWidth="2" strokeDasharray={dash} pointerEvents="none" />
        {route?.tips.map((tip, index) => <path key={index} d={`M${tip[0].x} ${tip[0].y} L${tip[1].x} ${tip[1].y} L${tip[2].x} ${tip[2].y} Z`}
          fill={relation.color} pointerEvents="none" />)}
        {route?.label && <g pointerEvents="none"><rect x={route.label.x} y={route.label.y} width={route.label.w} height={route.label.h} rx="4" fill="white" />
          <text fill={relation.color} fontSize="14" fontWeight="600" textAnchor="middle">
            {route.label.lines.map((value, index) => <tspan key={index} x={route.label!.x + route.label!.w / 2} y={route.label!.y + 18 + index * 18}>{value}</tspan>)}
          </text></g>}
        {fromHidden && <RevealBadge x={line[0].x + unit.x * 11} y={line[0].y + unit.y * 11} label={relation.fromTopicId} onClick={() => onReveal?.(relation.fromMapId, relation.fromTopicId)} />}
        {toHidden && <RevealBadge x={line[1].x + unit.x * 11} y={line[1].y + unit.y * 11} label={relation.toTopicId} onClick={() => onReveal?.(relation.toMapId, relation.toTopicId)} />}
      </g>;
    })}
  </g>;
}

function RevealBadge({ x, y, label, onClick }: { x: number; y: number; label: string; onClick: () => void }) {
  return <g role="button" tabIndex={0} data-map-relation-reveal="" aria-label={`Revelar tópico ${label}`}
    onClick={onClick} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick(); } }}
    style={{ cursor: 'pointer' }}>
    <circle cx={x} cy={y} r="10" fill="#fff" stroke="#815bc0" strokeWidth="2" />
    <text x={x} y={y + 4} textAnchor="middle" fontSize="12" fill="#815bc0" pointerEvents="none">↗</text>
  </g>;
}
async function loadImage(asset: Asset) {
  const url = URL.createObjectURL(new Blob([asset.bytes], { type: asset.mime }));
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function imageAsset(file: File) {
  if (file.size > MAX_IMAGE) throw new Error('Cada imagem pode ter até 24 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = Object.keys(imageTypes).find((t) => validImage(bytes, t));
  if (!mime) throw new Error('Escolha uma imagem PNG, JPEG, WebP ou GIF.');
  const asset = { mime, bytes },
    image = await loadImage(asset);
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('Não foi possível ler essa imagem.');
  return { asset, w: image.naturalWidth, h: image.naturalHeight };
}
function drawMindMap(ctx: CanvasRenderingContext2D, map: MindMap) {
  const { nodes, links } = layoutMindMap(map);
  ctx.strokeStyle = mapLink;
  ctx.lineWidth = mapLinkStroke;
  for (const { path, offset } of links) {
    ctx.save();
    if (offset) ctx.translate(offset.x, offset.y);
    ctx.stroke(new Path2D(path));
    ctx.restore();
  }
  for (const { topic, x, y, w, h, lines } of nodes) {
    const root = topic.id === map.rootId;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fillStyle = root ? mapInk : '#eef0ff';
    ctx.fill();
    ctx.strokeStyle = mapInk;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = root ? '#fff' : '#26334b';
    ctx.font = `600 ${topicFontSize}px Barlow, sans-serif`;
    ctx.textAlign = 'center';
    lines.forEach((line, n) => ctx.fillText(line, x + w / 2, y + topicBaseline(h, lines.length, n)));
  }
}
const pad = (b: Bounds, inset: number): Bounds =>
  ({ x: b.x - inset, y: b.y - inset, w: b.w + 2 * inset, h: b.h + 2 * inset });

function paintedBounds(item: Item, lines: ReturnType<typeof edges>): Bounds | undefined {
  if (item.kind === 'edge') {
    const line = lines.get(item.id);
    if (!line) return;
    if (line.route) return pad(routeBox(line.route),edgeStroke/2);
    const [a, b] = line, { left, right } = arrow(a, b);
    const xs = [a.x, b.x, left.x, right.x], ys = [a.y, b.y, left.y, right.y];
    const x = Math.min(...xs), y = Math.min(...ys);
    return pad({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, edgeStroke / 2);
  }
  if (item.kind === 'ink') return paintedInkBounds(item);
  const box = bounds(item)!;
  if (item.kind === 'shape') {
    if (item.shape==='input-output'||item.shape==='document')return pad(box,shapeStroke*2);
    if (item.shape !== 'decision') return pad(box, shapeStroke / 2);
    // The live SVG uses a miter join, with bevel fallback above the default limit of four.
    const diagonal = Math.hypot(item.w, item.h);
    const strokeExtent = (side: number) => {
      const ratio = diagonal / side;
      return shapeStroke / 2 * (ratio <= 4 ? ratio : 1 / ratio);
    };
    const x = strokeExtent(item.h), y = strokeExtent(item.w);
    return { x: box.x - x, y: box.y - y, w: box.w + 2 * x, h: box.h + 2 * y };
  }
  if (item.kind === 'mind-map') return pad(box, mapLinkStroke / 2);
  return box;
}

type RasterScope = { selection: ReadonlySet<string> } | { clip: Bounds };
type RasterBoard = Pick<Board, 'items' | 'assets' | 'grid' | 'background' | 'mapRelations'>;
function rasterizer(board: RasterBoard, reuseBounds = false) {
  const lines = edges(board);
  const relationLines = mapRelationLines(board);
  const relations = board.mapRelations ?? [];
  const boxes = reuseBounds ? new Map<Item, Bounds>() : undefined;
  return (scope?: RasterScope) => {
    const selection = scope && 'selection' in scope ? scope.selection : undefined;
    const clip = scope && 'clip' in scope ? scope.clip : undefined;
    const items = selection ? board.items.filter(i => selection.has(i.id) ||
      (i.kind === 'edge' && selection.has(i.from) && selection.has(i.to))) : board.items;
    const mapRelations = selection ? relations.filter(relation => selection.has(relation.fromMapId) && selection.has(relation.toMapId)) : relations;
    const visible: Item[] = clip ? [] : items;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const item of items) {
      const cached = boxes?.get(item);
      const b = cached ?? paintedBounds(item, lines);
      if (!b) continue;
      if (!cached) boxes?.set(item, b);
      if (clip) {
        if (b.x <= clip.x + clip.w && clip.x <= b.x + b.w &&
            b.y <= clip.y + clip.h && clip.y <= b.y + b.h) visible.push(item);
        continue;
      }
      left = Math.min(left, b.x);
      top = Math.min(top, b.y);
      right = Math.max(right, b.x + b.w);
      bottom = Math.max(bottom, b.y + b.h);
    }
    for (const relation of mapRelations) {
      const geometry = relationLines.get(relation.id)?.line;
      if (!geometry) continue;
      const b = geometry.route ? routeBox(geometry.route) : { x: Math.min(geometry[0].x, geometry[1].x), y: Math.min(geometry[0].y, geometry[1].y),
        w: Math.abs(geometry[1].x - geometry[0].x), h: Math.abs(geometry[1].y - geometry[0].y) };
      if (clip) {
        if (b.x <= clip.x + clip.w && clip.x <= b.x + b.w && b.y <= clip.y + clip.h && clip.y <= b.y + b.h) {
          left = Math.min(left, b.x); top = Math.min(top, b.y); right = Math.max(right, b.x + b.w); bottom = Math.max(bottom, b.y + b.h);
        }
        continue;
      }
      left = Math.min(left, b.x); top = Math.min(top, b.y); right = Math.max(right, b.x + b.w); bottom = Math.max(bottom, b.y + b.h);
    }
    const box = clip ?? (Number.isFinite(left) ? { x: left, y: top, w: right - left, h: bottom - top } : undefined);
    return { items: visible, lines, mapRelations, box, clip, assets: board.assets, grid: board.grid, background: appearance(board) };
  };
}

export function rasterScene(board: RasterBoard, scope?: RasterScope) {
  return rasterizer(board)(scope);
}

type RasterScene = ReturnType<typeof rasterScene>;
// Static exports share the editor's actual glyphs, with all resources supplied locally.
export function StaticScene({scene,urls,equations}:{scene:RasterScene;urls:Record<string,string>;equations:Record<string,string>}){
  return <><MapRelationLayer board={{ items: scene.items, mapRelations: scene.mapRelations }} />{paintOrder(scene.items).map(i=><Glyph key={i.id} i={i} line={i.kind==='edge'?scene.lines.get(i.id):undefined} url={i.kind==='image'?urls[i.asset]:undefined} equationSvg={equations[i.id]}/>)}</>;
}

function paintInk(ctx: CanvasRenderingContext2D, ink: Ink) {
  const outline = pressureInkPath(ink);
  ctx.globalAlpha = inkOpacity(ink);
  if (outline) {
    ctx.fillStyle = ink.color;
    ctx.fill(new Path2D(outline));
  } else {
    ctx.strokeStyle = ink.color;
    ctx.lineWidth = ink.width;
    ctx.stroke(new Path2D(pathData(ink) + ' ' + inkTipData(ink)));
  }
}

function paintCaption(ctx: CanvasRenderingContext2D, content: CaptionContent & { color: string }, ox = 0, oy = 0) {
  ctx.fillStyle = content.color;
  ctx.font = captionFont(content);
  for (const { text, x, y } of captionLayout(content).lines) ctx.fillText(text, ox + x, oy + y);
}

function paintNote(ctx: CanvasRenderingContext2D, note: Note) {
  const { w, h, textX, textY, content } = noteLayout(note);
  const paper = notePapers[note.paper];
  ctx.beginPath();
  ctx.roundRect(0.5, 0.5, w - 1, h - 1, noteRadius);
  ctx.fillStyle = paper.fill;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = paper.edge;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(noteTab.x, noteTab.y, noteTab.w, noteTab.h, 1.5);
  ctx.fillStyle = paper.edge;
  ctx.fill();
  paintCaption(ctx, content, textX, textY);
  for (const stroke of note.ink) {
    ctx.save();
    ctx.translate(stroke.x, stroke.y);
    paintInk(ctx, stroke);
    ctx.restore();
  }
}

async function paintScene(ctx: CanvasRenderingContext2D, scene: RasterScene) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const images = new Map<string, HTMLImageElement>();
  for (const i of paintOrder(scene.items)) {
    if (i.kind === 'edge') {
      const line = scene.lines.get(i.id);
      if (!line) continue;
      if (line.route) {
        const r=line.route,p=r.points,label=r.label;
        ctx.strokeStyle=i.color;ctx.lineWidth=edgeStroke;ctx.setLineDash(i.dash==='dotted'?[1,7]:[]);
        ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);
        if(r.control)ctx.quadraticCurveTo(r.control.x,r.control.y,p.at(-1)!.x,p.at(-1)!.y);
        else p.slice(1).forEach(at=>ctx.lineTo(at.x,at.y));
        ctx.stroke();ctx.setLineDash([]);
        for(const tip of r.tips){ctx.beginPath();ctx.moveTo(tip[0].x,tip[0].y);ctx.lineTo(tip[1].x,tip[1].y);ctx.lineTo(tip[2].x,tip[2].y);ctx.stroke();}
        if(label){ctx.fillStyle=boardPaper;ctx.fillRect(label.x,label.y,label.w,label.h);
          ctx.fillStyle=i.color;ctx.font='600 14px Barlow, sans-serif';ctx.textAlign='center';
          label.lines.forEach((text,n)=>ctx.fillText(text,label.x+label.w/2,label.y+20+n*19));ctx.textAlign='start';}
        continue;
      }
      const [a, b] = line;
      const tip = arrow(a, b);
      ctx.strokeStyle = i.color;
      ctx.lineWidth = edgeStroke;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.moveTo(tip.left.x, tip.left.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(tip.right.x, tip.right.y);
      ctx.stroke();
      continue;
    }
    ctx.save();
    ctx.translate(i.x, i.y);
    if (i.kind === 'ink') {
      paintInk(ctx, i);
    } else if (i.kind === 'text') {
      paintCaption(ctx, i);
    } else if (i.kind === 'note') {
      paintNote(ctx, i);
    } else if (i.kind === 'shape') {
      ctx.beginPath();
      const outline=i.shape==='input-output'||i.shape==='document'?new Path2D(shapeGeometry(i.shape,i.w,i.h).d):undefined;
      if (i.shape === 'terminal') ctx.ellipse(i.w / 2, i.h / 2, i.w / 2, i.h / 2, 0, 0, Math.PI * 2);
      else if (i.shape === 'process') ctx.roundRect(0, 0, i.w, i.h, { x: Math.min(7, i.w / 2), y: Math.min(7, i.h / 2) });
      else {
        ctx.moveTo(i.w / 2, 0);
        ctx.lineTo(i.w, i.h / 2);
        ctx.lineTo(i.w / 2, i.h);
        ctx.lineTo(0, i.h / 2);
        ctx.closePath();
      }
      ctx.fillStyle = figureFill(i.color);
      if(outline)ctx.fill(outline);else ctx.fill();
      ctx.lineWidth = shapeStroke;
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 4;
      ctx.strokeStyle = i.color;
      if(outline)ctx.stroke(outline);else ctx.stroke();
      ctx.beginPath();
      const label=shapeLabel(i);
      ctx.rect(label.x,label.y,label.w,label.h);
      ctx.clip();
      ctx.fillStyle = '#26334b';
      ctx.font = '600 18px Barlow, sans-serif';
      ctx.textAlign = 'center';
      const lines = shapeText(i);
      lines.forEach((l, n) => ctx.fillText(l,label.x+label.w/2,label.y+shapeBaseline(label.h,lines.length,n)));
    } else if (i.kind === 'equation') {
      const rendered=await renderEquation(i),image=new Image();image.src=rendered.url;await image.decode();
      ctx.drawImage(image,0,0,i.w,i.h);
    } else if (i.kind === 'image') {
      let image = images.get(i.asset);
      if (!image) {
        image = await loadImage(scene.assets[i.asset]);
        images.set(i.asset, image);
      }
      const {turn,crop,width,height}=pictureFrame(i);
      if(turn===1){ctx.translate(i.w,0);ctx.rotate(Math.PI/2);}
      else if(turn===2){ctx.translate(i.w,i.h);ctx.rotate(Math.PI);}
      else if(turn===3){ctx.translate(0,i.h);ctx.rotate(3*Math.PI/2);}
      ctx.drawImage(image,crop.x*image.naturalWidth,crop.y*image.naturalHeight,
        crop.w*image.naturalWidth,crop.h*image.naturalHeight,0,0,width,height);
    } else {
      drawMindMap(ctx, i);
    }
    ctx.restore();
  }
  const relationLines = mapRelationLines({ items: scene.items, mapRelations: scene.mapRelations });
  for (const relation of scene.mapRelations) {
    const route = relationLines.get(relation.id)?.line.route, line = relationLines.get(relation.id)?.line;
    if (!line) continue;
    ctx.save();
    ctx.strokeStyle = relation.color; ctx.fillStyle = relation.color; ctx.lineWidth = edgeStroke;
    ctx.setLineDash(relation.dash === 'dotted' ? [1, 7] : []);
    ctx.beginPath();
    if (route?.control) { const points = route.points; ctx.moveTo(points[0].x, points[0].y); ctx.quadraticCurveTo(route.control.x, route.control.y, points.at(-1)!.x, points.at(-1)!.y); }
    else if (route) { ctx.moveTo(route.points[0].x, route.points[0].y); route.points.slice(1).forEach(point => ctx.lineTo(point.x, point.y)); }
    else { ctx.moveTo(line[0].x, line[0].y); ctx.lineTo(line[1].x, line[1].y); }
    ctx.stroke(); ctx.setLineDash([]);
    for (const tip of route?.tips ?? []) { ctx.beginPath(); ctx.moveTo(tip[0].x, tip[0].y); ctx.lineTo(tip[1].x, tip[1].y); ctx.lineTo(tip[2].x, tip[2].y); ctx.closePath(); ctx.fill(); }
    if (route?.label) { const label = route.label; ctx.fillStyle = boardPaper; ctx.fillRect(label.x, label.y, label.w, label.h);
      ctx.fillStyle = relation.color; ctx.font = '600 14px Barlow, sans-serif'; ctx.textAlign = 'center';
      label.lines.forEach((value, index) => ctx.fillText(value, label.x + label.w / 2, label.y + 20 + index * 19)); }
    ctx.restore();
  }
}

function paintPaper(ctx: CanvasRenderingContext2D, frame: PngFrame, background: Background) {
  ctx.fillStyle = background.color;
  ctx.fillRect(0, 0, frame.width, frame.height);
  if (background.style === 'plain') return;

  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const dot = tile.getContext('2d');
  if (!dot) return;
  const pitch = visiblePitch(background.step, frame.scale), factor = 64 / pitch;
  dot.fillStyle = dot.strokeStyle = '#9299a8';
  dot.lineWidth = factor;
  dot.beginPath();
  if (background.style === 'dotted') {
    for (const x of [0, 64]) for (const y of [0, 64]) {
      dot.moveTo(x + factor, y); dot.arc(x, y, factor, 0, Math.PI * 2);
    }
    dot.fill();
  } else {
    dot.moveTo(0, 0); dot.lineTo(64, 0); dot.moveTo(0, 64); dot.lineTo(64, 64);
    if (background.style === 'squared') {
      dot.moveTo(0, 0); dot.lineTo(0, 64); dot.moveTo(64, 0); dot.lineTo(64, 64);
    }
    dot.stroke();
  }
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  // Keep dots readable if a very large board has been reduced to fit the bitmap.
  pattern.setTransform({ a: pitch / 64, d: pitch / 64,
    e: (-frame.x * frame.scale) % pitch, f: (-frame.y * frame.scale) % pitch });
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, frame.width, frame.height);
}

export async function renderPng(scene: RasterScene, frame: PngFrame, background: 'board' | 'transparent') {
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível alocar a imagem.');
  try {
    if (background === 'board') paintPaper(ctx, frame, scene.background);
    ctx.setTransform(frame.scale, 0, 0, frame.scale, -frame.x * frame.scale, -frame.y * frame.scale);
    if (scene.clip) {
      // Padding is background only, even for strokes and images that cross a scene edge.
      const { x, y, w, h } = scene.clip;
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }
    await paintScene(ctx, scene);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Não foi possível gerar o PNG. Reduza a escala ou exporte uma seleção menor.'));
    }, 'image/png'));
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export function createSceneThumbnailRenderer(board: RasterBoard) {
  // Share measurements across nearby cards and decode only one preview at a time.
  let rasterize: ReturnType<typeof rasterizer> | undefined;
  let tail: Promise<unknown> = Promise.resolve();
  return (rect: Bounds, signal: AbortSignal) => {
    const task = tail.then(async () => {
      if (signal.aborted) return;
      if (!rasterize) {
        await prepareBoardFonts();
        if (signal.aborted) return;
        rasterize = rasterizer(board, true);
      }
      return renderPng(rasterize({ clip: rect }), scenePreviewFrame(rect), 'board');
    });
    tail = task.catch(() => undefined);
    return task;
  };
}

export async function thumbnail(board: Board): Promise<string | undefined> {
  await prepareBoardFonts();
  const scene = rasterScene(board);
  const b = scene.box ?? { x: 0, y: 0, w: 320, h: 160 };
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const k = Math.min(345 / Math.max(1, b.w), 155 / Math.max(1, b.h), 2);
  paintPaper(ctx, { x: b.x + b.w / 2 - 192 / k, y: b.y + b.h / 2 - 96 / k,
    width: 384, height: 192, scale: k }, scene.background);
  ctx.translate(192, 96);
  ctx.scale(k, k);
  ctx.translate(-b.x - b.w / 2, -b.y - b.h / 2);
  await paintScene(ctx, scene);
  return canvas.toDataURL('image/webp', 0.63);
}
