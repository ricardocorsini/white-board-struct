import { applyPins } from './pinned-layout.ts';
import { hierarchicalLayout } from './hierarchical-layout.ts';
import { pressurePath, pressureProfile } from './ink-pressure.ts';
import type { InkSample, PressurePoint } from './ink-pressure.ts';
import { captionLayout, textWidth } from './text-box.ts';
import type { TextBoxStyle } from './text-box.ts';
import { noteLayout } from './notes.ts';
import type { NotePaper } from './notes.ts';
import type { Background } from './background.ts';
import { routedLine, routeBox, lineHits } from './edge-path.ts';
import type { EdgeLine } from './edge-path.ts';
import { newShapeAnchor } from './shapes.ts';
export type Point = { x: number; y: number };
export type Camera = Point & { zoom: number };
export type Bounds = Point & { w: number; h: number };
export type ShapeKind = 'process' | 'decision' | 'terminal' | 'input-output' | 'document';
export type InkTip = 'none' | 'arrow' | 'both';
export type Tool = 'select' | 'hand' | 'pen' | 'marker' | 'eraser' | 'text' | 'equation' | 'note' | 'shape' | 'connect' | 'mind-map';
// Optional in v1 and v2: a reader that ignores them still keeps the whole lesson content.
// `group` joins objects in a single-level group. `locked` protects an object or every member of a group.
export type Protection = { group?: string; locked?: boolean };
export type Ink = Protection & Point & {
  id: string;
  kind: 'ink';
  color: string;
  width: number;
  marker: boolean;
  /** Missing in older packages: retain the historical marker/pen opacity. */
  opacity?: number;
  /** Optional stroke endpoints, not flowchart connectors. */
  tip?: InkTip;
  points: InkSample[];
};
export type Caption = Protection & Point & TextBoxStyle & { id: string; kind: 'text'; text: string; color: string; size: number };
export type NoteInk = Omit<Ink, keyof Protection>;
export type Note = Protection & Point & {
  id: string; kind: 'note'; paper: NotePaper; w: number; size: number; text: string;
  /** Each stroke's origin is local to the top-left of this note. */
  ink: NoteInk[];
};
export type Figure = Protection & Bounds & {
  id: string;
  kind: 'shape';
  shape: ShapeKind;
  label: string;
  color: string;
};
export type Picture = Protection & Bounds & { id: string; kind: 'image'; asset: string; alt: string; crop?: Bounds; turn?: 0|1|2|3 };
export type Equation = Protection & Bounds & { id: string; kind: 'equation'; source: string; color: string; size: number };
// A connector follows its shapes and is protected when both of them are locked.
export type Edge = {
  id: string; kind: 'edge'; from: string; to: string; color: string; group?: undefined; locked?: undefined;
  fromPort?: Port; toPort?: Port;
  route?: 'straight' | 'orthogonal' | 'curve'; bend?: Point; label?: string;
  labelPosition?: number; dash?: 'solid' | 'dotted'; startTip?: 'none' | 'arrow'; endTip?: 'none' | 'arrow';
};
export type Port = 'auto' | 'north' | 'east' | 'south' | 'west';
export type BranchLayout = 'org' | 'list';
export type MapLayoutMode = 'radial' | BranchLayout;
type BranchSide = 'left' | 'right';
export type MapTheme = 'classic' | 'data' | 'hypothesis' | 'verification';
export type TopicShape = 'rounded' | 'rectangle' | 'ellipse';
export type TopicSymbol = 'none' | 'data' | 'hypothesis' | 'verification' | 'star' | 'check' | 'question';
export type TopicAppearance = {
  color?: string; background?: string; shape?: TopicShape; strokeWidth?: 1 | 2 | 3;
  symbol?: TopicSymbol; outline?: boolean;
};
export type MindMapTopic = { id: string; parentId: string | null; label: string; pin?: Point; layoutMode?: BranchLayout; collapsed?: boolean; side?: BranchSide; appearance?: TopicAppearance };
export type MindMap = Protection & Point & {
  id: string;
  kind: 'mind-map';
  layoutMode?: MapLayoutMode;
  theme?: MapTheme;
  rootId: string;
  topics: MindMapTopic[];
};
export type Item = Ink | Caption | Note | Figure | Picture | Equation | Edge | MindMap;
export type Asset = { mime: string; bytes: Uint8Array<ArrayBuffer> };
export type BoardScene = { id: string; title: string; rect: Bounds };
export type Board = {
  title: string;
  id: string;
  created: string;
  grid: boolean;
  background?: Background;
  snap?: boolean;
  items: Item[];
  assets: Record<string, Asset>;
  scenes?: BoardScene[];
};
export type BoardDocument = { board: Board; camera: Camera };
export const initialCamera: Camera = { x: 0, y: 0, zoom: 1 };
export const defaultGrid = true;
export const defaultMarkerOpacity = 0.35;
export const minMapFitZoom = 0.0001;
export const colors = [
  ['Grafite', '#26334b'],
  ['Índigo', '#394ad0'],
  ['Azul', '#2882b8'],
  ['Verde', '#208267'],
  ['Âmbar', '#bd721f'],
  ['Coral', '#d95647'],
  ['Rosa', '#bf4782'],
  ['Violeta', '#815bc0'],
] as const;
export const uid = () => crypto.randomUUID();
export const MAX_MIND_MAP_TOPICS = 500;
export const MAX_MIND_MAP_LABEL = 72;

export function createMindMap(at: Point, label: string): MindMap {
  const rootId = uid();
  return { ...at, kind: 'mind-map', id: uid(), rootId, topics: [{ id: rootId, parentId: null, label }] };
}
export function mindMapChildren({ topics }: Pick<MindMap, 'topics'>): Map<string, MindMapTopic[]> {
  const byParent = new Map<string, MindMapTopic[]>();
  for (const topic of topics) {
    if (topic.parentId === null) continue;
    const siblings = byParent.get(topic.parentId);
    if (siblings) siblings.push(topic);
    else byParent.set(topic.parentId, [topic]);
  }
  return byParent;
}
// Array order is sibling order. Assign missing sides once, including maps from older v2 files.
export function withBranchSides(map: MindMap): MindMap {
  let left = 0, right = 0, changed = false;
  const topics = map.topics.map(topic => {
    if (topic.parentId !== map.rootId) return topic;
    const side = topic.side ?? (left < right ? 'left' : 'right');
    if (side === 'left') left++;
    else right++;
    if (topic.side === side) return topic;
    changed = true;
    return { ...topic, side };
  });
  return changed ? { ...map, topics } : map;
}
export function effectiveLayout(map: MindMap, id: string): MapLayoutMode {
  const mode = map.layoutMode ?? 'radial';
  if (mode === 'radial') return mode;
  const topics = new Map(map.topics.map(t => [t.id, t]));
  for (let t = topics.get(id); t?.parentId; t = topics.get(t.parentId))
    if (t.layoutMode) return t.layoutMode;
  return mode;
}
export function revealTopic(map: MindMap, id: string): MindMap {
  const topics = new Map(map.topics.map(t => [t.id, t]));
  const open = new Set<string>();
  for (let t = topics.get(id); t?.parentId; t = topics.get(t.parentId)) {
    if (topics.get(t.parentId)?.collapsed) open.add(t.parentId);
  }
  return open.size ? { ...map, topics: map.topics.map(t => open.has(t.id) ? { ...t, collapsed: undefined } : t) } : map;
}
export function appendMindMapTopic(map: MindMap, topic: MindMapTopic): MindMap {
  if (
    !topic.label.trim() || topic.label.length > MAX_MIND_MAP_LABEL ||
    map.topics.length >= MAX_MIND_MAP_TOPICS ||
    !map.topics.some((existing) => existing.id === topic.parentId) ||
    map.topics.some((existing) => existing.id === topic.id)
  ) return map;
  return revealTopic(withBranchSides({ ...map, topics: [...map.topics, topic] }), topic.id);
}
export function insertMindMapSibling(
  map: MindMap, referenceId: string, topic: Pick<MindMapTopic, 'id' | 'label'>, placement: 'above' | 'below',
): MindMap {
  const index = map.topics.findIndex((existing) => existing.id === referenceId);
  if (index < 0) return map;
  const reference = map.topics[index];
  const next = { ...topic, parentId: reference.parentId ?? map.rootId,
    ...(reference.side && { side: reference.side }) };
  const inserted = appendMindMapTopic(map, next);
  if (inserted === map || reference.parentId === null) return inserted;
  const at = placement === 'above' ? index : index + 1;
  const topics = inserted.topics.slice(0, -1);
  topics.splice(at, 0, inserted.topics.at(-1)!);
  return { ...map, topics };
}
export function renameMindMapTopic(map: MindMap, id: string, label: string): MindMap {
  const topic = map.topics.find((topic) => topic.id === id);
  if (!topic || topic.label === label || !label.trim() || label.length > MAX_MIND_MAP_LABEL) return map;
  return { ...map, topics: map.topics.map((topic) => topic.id === id ? { ...topic, label } : topic) };
}

export const topicFontSize = 16;
export const topicLineHeight = 20;
const branchGap = 56, siblingGap = 24, maxLabelWidth = 208;

function measureTopic(label: string) {
  const widthOf = (text: string) => textWidth(text, topicFontSize, 600);
  const lines = labelLines(label, maxLabelWidth, topicFontSize, 600).flatMap(line => {
    if (widthOf(line) <= maxLabelWidth) return [line];
    const parts: string[] = [];
    let part = '';
    for (const character of line) {
      if (part && widthOf(part + character) > maxLabelWidth) {
        parts.push(part);
        part = '';
      }
      part += character;
    }
    return [...parts, part];
  });
  return { lines, w: Math.max(80, 24 + Math.ceil(Math.max(...lines.map(widthOf)))),
    h: Math.max(44, 20 + topicLineHeight * lines.length) };
}
export type MindMapNode = Bounds & { topic: MindMapTopic; level: number; lines: string[] };
export type MapLayout = { nodes: MindMapNode[]; links: { id: string; path: string; offset?: Point }[]; box: Bounds };
const mapLayouts = new WeakMap<MindMapTopic[], { rootId: string; mode: MapLayoutMode; layout: MapLayout }>();

export function layoutMindMap(map: MindMap): MapLayout {
  const cached = mapLayouts.get(map.topics);
  const mode = map.layoutMode ?? 'radial';
  if (cached?.rootId === map.rootId && cached.mode === mode) return cached.layout;
  const children = mindMapChildren(withBranchSides(map));
  for (const topic of map.topics) if (topic.collapsed) children.delete(topic.id);
  const root = map.topics.find(topic => topic.id === map.rootId)!;
  const sizes = new Map(map.topics.map(topic => [topic.id, measureTopic(topic.label)]));
  if (mode !== 'radial') {
    const layout = applyPins(hierarchicalLayout(root, mode, children, sizes));
    mapLayouts.set(map.topics, { rootId: map.rootId, mode, layout });
    return layout;
  }
  const heights = new Map<string, number>();
  function forestHeight(branches: MindMapTopic[]): number {
    return branches.reduce((sum, child) => sum + heights.get(child.id)!, 0) +
      Math.max(0, branches.length - 1) * siblingGap;
  }
  function measureSubtree(topic: MindMapTopic) {
    const branches = children.get(topic.id) ?? [];
    branches.forEach(measureSubtree);
    heights.set(topic.id, Math.max(sizes.get(topic.id)!.h, forestHeight(branches)));
  }
  measureSubtree(root);
  const rootSize = sizes.get(root.id)!;
  const rootNode = { topic: root, level: 1, ...rootSize, x: -rootSize.w / 2, y: -rootSize.h / 2 };
  const nodes: MindMapNode[] = [rootNode];
  const links: MapLayout['links'] = [];
  function place(branches: MindMapTopic[], parent: MindMapNode, side: BranchSide) {
    const py = parent.y + parent.h / 2;
    let top = py - forestHeight(branches) / 2;
    const right = side === 'right';
    const start = right ? parent.x + parent.w : parent.x;
    const end = start + (right ? branchGap : -branchGap);
    for (const topic of branches) {
      const size = sizes.get(topic.id)!, height = heights.get(topic.id)!;
      const cy = top + height / 2, mid = (start + end) / 2;
      const node = { topic, ...size, level: parent.level + 1,
        x: right ? end : end - size.w, y: cy - size.h / 2 };
      nodes.push(node);
      links.push({ id: topic.id, path: `M${start} ${py}C${mid} ${py} ${mid} ${cy} ${end} ${cy}` });
      place(children.get(topic.id) ?? [], node, side);
      top += height + siblingGap;
    }
  }
  const branches = children.get(root.id) ?? [];
  for (const side of ['right', 'left'] as const) {
    place(branches.filter(topic => topic.side === side), rootNode, side);
  }
  const x = Math.min(...nodes.map(n => n.x)), y = Math.min(...nodes.map(n => n.y));
  const box = { x, y, w: Math.max(...nodes.map(n => n.x + n.w)) - x,
    h: Math.max(...nodes.map(n => n.y + n.h)) - y };
  const layout = applyPins({ nodes, links, box });
  mapLayouts.set(map.topics, { rootId: map.rootId, mode, layout });
  return layout;
}

const mindMapDirections = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
} as const;
export type MindMapDirection = keyof typeof mindMapDirections;
export function isMindMapDirection(key: string): key is MindMapDirection {
  return Object.hasOwn(mindMapDirections, key);
}
export function findDirectionalMindMapTopic(map: MindMap, id: string, key: MindMapDirection) {
  const { nodes } = layoutMindMap(map);
  const from = nodes.find((node) => node.topic.id === id);
  if (!from) return;
  const origin = center(from), direction = mindMapDirections[key];
  let best: string | undefined, distance = Infinity;
  for (const node of nodes) {
    const to = center(node), dx = to.x - origin.x, dy = to.y - origin.y;
    const forward = dx * direction.x + dy * direction.y;
    const across = dx * direction.y - dy * direction.x;
    if (forward <= 0) continue;
    // Favor the same visual row or column, then use the existing topic order for ties.
    const score = forward ** 2 + 4 * across ** 2;
    if (score < distance) {
      best = node.topic.id;
      distance = score;
    }
  }
  return best;
}

export function blank(title = 'Quadro sem título'): Board {
  return { id: uid(), title, created: new Date().toISOString(), grid: defaultGrid, items: [], assets: {} };
}
export function world(screen: Point, camera: Camera, view: { w: number; h: number }): Point {
  return {
    x: (screen.x - view.w / 2) / camera.zoom + camera.x,
    y: (screen.y - view.h / 2) / camera.zoom + camera.y,
  };
}
export function zoomAt(
  camera: Camera,
  scale: number,
  screen: Point,
  view: { w: number; h: number },
): Camera {
  const zoom = Math.max(Math.min(0.08, camera.zoom), Math.min(12, camera.zoom * scale));
  const at = world(screen, camera, view);
  return { zoom, x: at.x - (screen.x - view.w / 2) / zoom, y: at.y - (screen.y - view.h / 2) / zoom };
}
export function usedImageIds(items: Item[]): Set<string> {
  return new Set(items.filter((i) => i.kind === 'image').map((i) => i.asset));
}
export function removeItems(board: Board, ids: Set<string>): Board {
  const kept = board.items.filter(
    (i) => !ids.has(i.id) && !(i.kind === 'edge' && (ids.has(i.from) || ids.has(i.to))),
  );
  if (kept.length === board.items.length) return board;
  const items = dissolveSingleGroups(kept);
  if (!board.items.some((i) => i.kind === 'image' && ids.has(i.id))) return { ...board, items };
  const used = usedImageIds(items);
  const assets = Object.fromEntries(Object.entries(board.assets).filter(([key]) => used.has(key)));
  return { ...board, items, assets };
}
// A group needs at least two members. Removing the others leaves a plain object.
export function dissolveSingleGroups(items: Item[]): Item[] {
  const sizes = new Map<string, number>();
  for (const item of items)
    if (item.kind !== 'edge' && item.group) sizes.set(item.group, (sizes.get(item.group) ?? 0) + 1);
  if (![...sizes.values()].some((size) => size < 2)) return items;
  return items.map((item) => {
    if (item.kind === 'edge' || !item.group || sizes.get(item.group)! > 1) return item;
    const { group: _, ...plain } = item;
    return plain as Item;
  });
}
function* inkSegments(points: Point[]): Generator<{ end: Point; control?: Point }> {
  for (let n = 1; n < points.length - 1; n++) {
    const control = points[n], next = points[n + 1];
    yield { control, end: { x: (control.x + next.x) / 2, y: (control.y + next.y) / 2 } };
  }
  const last = points[points.length - 1];
  yield { end: points.length === 1 ? { x: last.x + 0.01, y: last.y } : last };
}
export function pathData(ink: Ink): string {
  const pts = ink.points;
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y} l 0.01 0`;
  const d = [`M ${pts[0].x} ${pts[0].y}`];
  for (const { end, control } of inkSegments(pts)) {
    d.push(control ? `Q ${control.x} ${control.y} ${end.x} ${end.y}` : `L ${end.x} ${end.y}`);
  }
  return d.join(' ');
}
function inkTipLines(ink: Ink): [Point, Point, Point][] {
  const points = ink.points;
  const heads: [Point, Point, Point][] = [];
  if (!ink.tip || ink.tip === 'none' || points.length < 2) return heads;
  const head = (index: number, step: number) => {
    const end = points[index];
    let next = index + step;
    while (next >= 0 && next < points.length &&
      Math.hypot(points[next].x - end.x, points[next].y - end.y) <= 1e-6) next += step;
    if (next < 0 || next >= points.length) return;
    const near = points[next];
    const angle = Math.atan2(end.y - near.y, end.x - near.x);
    const length = Math.min(14, Math.max(7, ink.width * 2.4));
    const spread = 0.48;
    const a = { x: end.x - length * Math.cos(angle - spread), y: end.y - length * Math.sin(angle - spread) };
    const b = { x: end.x - length * Math.cos(angle + spread), y: end.y - length * Math.sin(angle + spread) };
    heads.push([a, end, b]);
  };
  if (ink.tip === 'both') head(0, 1);
  head(points.length - 1, -1);
  return heads;
}
export function inkTipData(ink: Ink): string {
  return inkTipLines(ink).map(([a, end, b]) => `M ${a.x} ${a.y} L ${end.x} ${end.y} L ${b.x} ${b.y}`).join(' ');
}
function pressureInkLines(ink: Ink): PressurePoint[][] | undefined {
  const profile = pressureProfile(ink.points, ink.width);
  if (!profile) return;
  return [profile, ...inkTipLines(ink).map(line => {
    const radius = (line[1] === ink.points[0] ? profile[0] : profile[profile.length - 1]).radius;
    return line.map(point => ({ ...point, radius }));
  })];
}
export function pressureInkPath(ink: Ink): string | undefined {
  return pressureInkLines(ink)?.map(pressurePath).join(' ');
}
function pressureInkBounds(ink: Ink): Bounds | undefined {
  const lines = pressureInkLines(ink);
  if (!lines) return;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const line of lines) for (const { x, y, radius } of line) {
    left = Math.min(left, x - radius);
    top = Math.min(top, y - radius);
    right = Math.max(right, x + radius);
    bottom = Math.max(bottom, y + radius);
  }
  return { x: ink.x + left, y: ink.y + top, w: right - left, h: bottom - top };
}
export function inkOpacity(ink: Ink): number {
  return ink.opacity ?? (ink.marker ? defaultMarkerOpacity : 1);
}
function withInkTips(ink: Ink, left: number, top: number, right: number, bottom: number): Bounds {
  for (const line of inkTipLines(ink)) {
    for (const p of line) {
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
      top = Math.min(top, p.y);
      bottom = Math.max(bottom, p.y);
    }
  }
  const pad = ink.width / 2;
  return { x: ink.x + left - pad, y: ink.y + top - pad, w: right - left + ink.width, h: bottom - top + ink.width };
}
export function paintedInkBounds(ink: Ink): Bounds {
  const pressure = pressureInkBounds(ink);
  if (pressure) return pressure;
  let start = ink.points[0];
  let left = start.x, right = start.x, top = start.y, bottom = start.y;
  const extreme = (from: number, control: number, to: number) => {
    const t = (from - control) / (from - 2 * control + to);
    return t > 0 && t < 1 ? (1 - t) ** 2 * from + 2 * (1 - t) * t * control + t ** 2 * to : to;
  };
  for (const { end, control } of inkSegments(ink.points)) {
    const x = control ? extreme(start.x, control.x, end.x) : end.x;
    const y = control ? extreme(start.y, control.y, end.y) : end.y;
    left = Math.min(left, x, end.x);
    right = Math.max(right, x, end.x);
    top = Math.min(top, y, end.y);
    bottom = Math.max(bottom, y, end.y);
    start = end;
  }
  return withInkTips(ink, left, top, right, bottom);
}
const center = (b: Bounds) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export function anchor(figure: Figure, towards: Point, port: Port = 'auto'): Point {
  if (figure.shape === 'input-output' || figure.shape === 'document') return newShapeAnchor(figure,towards,port);
  if (port !== 'auto') {
    const c = center(figure);
    return { x: c.x + (port === 'east' ? figure.w / 2 : port === 'west' ? -figure.w / 2 : 0),
      y: c.y + (port === 'south' ? figure.h / 2 : port === 'north' ? -figure.h / 2 : 0) };
  }
  const c = center(figure),
    dx = towards.x - c.x,
    dy = towards.y - c.y;
  if (!dx && !dy) return { x: c.x + figure.w / 2, y: c.y };
  const rx = figure.w / 2,
    ry = figure.h / 2;
  let t: number;
  if (figure.shape === 'decision') t = 1 / (Math.abs(dx) / rx + Math.abs(dy) / ry);
  else if (figure.shape === 'terminal') t = 1 / Math.hypot(dx / rx, dy / ry);
  else t = 1 / Math.max(Math.abs(dx) / rx, Math.abs(dy) / ry);
  return { x: c.x + dx * t, y: c.y + dy * t };
}
export function edges(board: Pick<Board, 'items'>): Map<string, EdgeLine> {
  const shapes = new Map(board.items.filter((i) => i.kind === 'shape').map((i) => [i.id, i]));
  const lines = new Map<string, EdgeLine>();
  for (const e of board.items)
    if (e.kind === 'edge') {
      const a = shapes.get(e.from),
        b = shapes.get(e.to);
      if (a && b) lines.set(e.id, routedLine(e, a, b, [anchor(a, center(b), e.fromPort), anchor(b, center(a), e.toPort)]));
    }
  return lines;
}
const noteInkBounds = new WeakMap<NoteInk, Bounds>();
export function bounds(item: Item, lines?: Map<string, EdgeLine>): Bounds | undefined {
  if (item.kind === 'edge') {
    const pts = lines?.get(item.id);
    if (!pts) return;
    if (pts.route) return routeBox(pts.route);
    return {
      x: Math.min(pts[0].x, pts[1].x),
      y: Math.min(pts[0].y, pts[1].y),
      w: Math.abs(pts[1].x - pts[0].x),
      h: Math.abs(pts[1].y - pts[0].y),
    };
  }
  if (item.kind === 'ink') {
    const pressure = pressureInkBounds(item);
    if (pressure) return pressure;
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (const p of item.points) {
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
      top = Math.min(top, p.y);
      bottom = Math.max(bottom, p.y);
    }
    return withInkTips(item, left, top, right, bottom);
  }
  if (item.kind === 'text') {
    const { box } = captionLayout(item);
    return { ...box, x: item.x + box.x, y: item.y + box.y };
  }
  if (item.kind === 'note') {
    const { w, h, textX, layout } = noteLayout(item);
    let left = Math.min(0, textX + layout.box.x), top = 0;
    let right = Math.max(w, textX + layout.box.x + layout.box.w), bottom = h;
    for (const stroke of item.ink) {
      let b = noteInkBounds.get(stroke);
      if (!b) { b = paintedInkBounds(stroke); noteInkBounds.set(stroke, b); }
      left = Math.min(left, b.x);
      top = Math.min(top, b.y);
      right = Math.max(right, b.x + b.w);
      bottom = Math.max(bottom, b.y + b.h);
    }
    return { x: item.x + left, y: item.y + top, w: right - left, h: bottom - top };
  }
  if (item.kind === 'mind-map') {
    const { box } = layoutMindMap(item);
    return { ...box, x: item.x + box.x, y: item.y + box.y };
  }
  return { x: item.x, y: item.y, w: item.w, h: item.h };
}
function orient(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}
function segmentsCross(a: Point, b: Point, c: Point, d: Point) {
  const ab1 = orient(a, b, c),
    ab2 = orient(a, b, d),
    cd1 = orient(c, d, a),
    cd2 = orient(c, d, b);
  const on = (p: Point, q: Point, r: Point) =>
    Math.abs(orient(p, q, r)) < 1e-9 &&
    r.x >= Math.min(p.x, q.x) - 1e-9 &&
    r.x <= Math.max(p.x, q.x) + 1e-9 &&
    r.y >= Math.min(p.y, q.y) - 1e-9 &&
    r.y <= Math.max(p.y, q.y) + 1e-9;
  return (ab1 * ab2 < 0 && cd1 * cd2 < 0) || on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b);
}
function inside(point: Point, polygon: Point[]) {
  let yes = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) yes = !yes;
  }
  return yes;
}
function segmentIntersectsPolygon([a, b]: [Point, Point], polygon: Point[]) {
  return inside(a, polygon) || inside(b, polygon) ||
    polygon.some((p, i) => segmentsCross(a, b, p, polygon[(i + 1) % polygon.length]));
}
export function selectRectangle(
  items: Item[],
  rect: Bounds,
  lines?: Map<string, EdgeLine>,
): string[] {
  const corners = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h },
  ];
  return items.filter((item) => {
    if (item.kind === 'edge') {
      const line = lines?.get(item.id);
      return !!line && lineHits(line, corners, segmentIntersectsPolygon);
    }
    const b = bounds(item);
    return b && b.x <= rect.x + rect.w && b.x + b.w >= rect.x && b.y <= rect.y + rect.h && b.y + b.h >= rect.y;
  }).map((item) => item.id);
}
export function selectLasso(items: Item[], polygon: Point[], lines?: Map<string, EdgeLine>): string[] {
  if (polygon.length < 3) return [];
  return items.filter((item) => {
    if (item.kind === 'edge') {
      const line = lines?.get(item.id);
      return !!line && lineHits(line, polygon, segmentIntersectsPolygon);
    }
    if (item.kind === 'ink') {
      const at = (p: Point) => ({ x: item.x + p.x, y: item.y + p.y });
      return (
        item.points.some((p) => inside({ x: item.x + p.x, y: item.y + p.y }, polygon)) ||
        item.points.some(
          (p, i) =>
            i > 0 &&
            polygon.some((q, n) =>
              segmentsCross(
                { x: item.x + item.points[i - 1].x, y: item.y + item.points[i - 1].y },
                { x: item.x + p.x, y: item.y + p.y },
                q,
                polygon[(n + 1) % polygon.length],
              ),
            ),
        ) ||
        inkTipLines(item).some(([a, mid, b]) =>
          segmentIntersectsPolygon([at(a), at(mid)], polygon) ||
          segmentIntersectsPolygon([at(mid), at(b)], polygon),
        )
      );
    }
    const b = bounds(item, lines);
    if (!b) return false;
    const corners = [
      { x: b.x, y: b.y },
      { x: b.x + b.w, y: b.y },
      { x: b.x + b.w, y: b.y + b.h },
      { x: b.x, y: b.y + b.h },
    ];
    return (
      corners.some((p) => inside(p, polygon)) ||
      polygon.some((p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) ||
      corners.some((p, i) =>
        polygon.some((q, n) =>
          segmentsCross(p, corners[(i + 1) % corners.length], q, polygon[(n + 1) % polygon.length]),
        ),
      )
    );
  }).map((item) => item.id);
}
export function contentBounds(items: Item[]): Bounds | undefined {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  const lines = edges({ items });
  for (const i of items) {
    const b = bounds(i, lines);
    if (b) {
      left = Math.min(left, b.x);
      top = Math.min(top, b.y);
      right = Math.max(right, b.x + b.w);
      bottom = Math.max(bottom, b.y + b.h);
    }
  }
  return Number.isFinite(left) ? { x: left, y: top, w: right - left, h: bottom - top } : undefined;
}
export function fit(items: Item[], view: { w: number; h: number }, minZoom = 0.08): Camera {
  const b = contentBounds(items);
  return b
    ? {
        ...center(b),
        zoom: Math.max(
          minZoom,
          Math.min(1.5, (view.w * 0.78) / Math.max(1, b.w), (view.h * 0.72) / Math.max(1, b.h)),
        ),
      }
    : { ...initialCamera };
}
export function labelLines(text: string, width: number, size: number, weight = 500): string[] {
  const lines: string[] = [];
  for (const line of text.split('\n')) {
    let current = '';
    for (const word of line.split(/\s+/)) {
      const next = current ? current + ' ' + word : word;
      if (current && textWidth(next, size, weight) > width) {
        lines.push(current);
        current = word;
      } else current = next;
    }
    lines.push(current);
  }
  return lines;
}
export function lesson(): Board {
  const b = blank('Roteiro de aula');
  const figure = (
    shape: ShapeKind,
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
  ): Figure => ({ id: uid(), kind: 'shape', shape, label, x, y, w, h, color });
  const a = figure('terminal', 'Pergunta inicial', -285, -24, 160, 72, '#394ad0');
  const c = figure('process', 'Exploração', -80, -24, 160, 72, '#208267');
  const d = figure('decision', 'Ficou claro?', 125, -39, 160, 102, '#bd721f');
  const f = figure('process', 'Síntese', 130, 125, 150, 62, '#bf4782');
  const edge = (from: Figure, to: Figure): Edge => ({
    id: uid(),
    kind: 'edge',
    from: from.id,
    to: to.id,
    color: '#53617a',
  });
  b.items = [
    { id: uid(), kind: 'text', text: 'Roteiro de aula', size: 46, color: '#26334b', x: -285, y: -150 },
    {
      id: uid(),
      kind: 'ink',
      color: '#394ad0',
      width: 5,
      marker: false,
      x: -282,
      y: -87,
      points: [
        { x: 0, y: 0 },
        { x: 40, y: -3 },
        { x: 102, y: -5 },
        { x: 153, y: -3 },
        { x: 192, y: -5 },
      ],
    },
    a,
    c,
    d,
    f,
    edge(a, c),
    edge(c, d),
    edge(d, f),
    { id: uid(), kind: 'text', text: 'Sim', size: 17, color: '#53617a', x: 216, y: 79 },
    {
      id: uid(),
      kind: 'text',
      text: 'Anote aqui as ideias da turma.',
      size: 19,
      color: '#53617a',
      x: -285,
      y: 126,
    },
  ];
  return b;
}
