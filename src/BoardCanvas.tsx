import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, Dispatch, Ref, SetStateAction, PointerEvent as ReactPointerEvent } from 'react';
import { Lock } from 'lucide-react';
import { minMapFitZoom, bounds, contentBounds, defaultMarkerOpacity, edges, fit, removeItems, selectLasso, selectRectangle, uid, world, zoomAt } from './model';
import { captureView, dragSceneFrame, framePresentationScene, frameScene, sceneRectBetween } from './board-scenes';
import type { SceneFrameGrip } from './board-scenes';
import type { Board, Bounds, Camera, Caption, Figure, Ink, InkTip, Item, MindMap, Note, Picture, Point, ShapeKind, Tool } from './model';
import { moveItems, protectedIds } from './groups';
import { arrangementUnits, snapMove } from './arrange';
import type { Guide } from './arrange';
import { checkImageCapacity } from './archive';
import { imageAsset, InkPaths, Scene } from './scene';
import { appearance, patternOrigin } from './background';
import { BoardBackground } from './BoardBackground';
import { SceneFrameOutline } from './SceneFrameControls';
import { branchMaps, descendants, graftBranch, moveBranch } from './map-branches';
import type { Placement } from './map-branches';
import { clipboardText, pasteSelection, readClipboardText } from './selection-clipboard';
import { useSelectionClipboard } from './use-selection-clipboard';
import { contactPressure } from './ink-pressure';
import { nearRuler, rulerProjection, straightPoint } from './ruler';
import type { Ruler } from './ruler';
import { RulerOverlay } from './RulerOverlay';

import { eraseSegments } from './segment-eraser';
import { penEraser } from './pen-input';
import type { Equation } from './model';
import type { PresentationTool } from './presentation-annotations';
import { boardFontFamily, captionLayout, captionSlant, captionWeight, clampTextBoxWidth, textBoxDefaultWidth, textBoxMaxLength } from './text-box';
import type { CaptionContent } from './text-box';
import { appendNoteInk, eraseNoteInk, noteDefaultWidth, noteLayout, noteMaxWidth, noteMinWidth, notePapers } from './notes';
import type { ViewSize } from './minimap';
import { ConnectionLayer } from './ConnectionLayer';
import type { ConnectionActions } from './ConnectionLayer';
import {shapeNames} from './shapes';
import {QuickStepLayer} from './QuickStepLayer';
import {stepStyle} from './quick-step';
import type {StepStyle} from './quick-step';
import {locateTarget} from './board-search';
import type {SearchTarget} from './board-search';

const branchPrefix = 'WhiteboardStruct/branch-v1:';
let localBranch = '';

export { shapeNames } from './shapes';
export type Brush = { color: string; width: number; size: number; shape: ShapeKind; markerOpacity: number; tip: InkTip };
export type CanvasActions = {
  finish(): void;
  cancel(): void;
  hasTemporaryLasso(): boolean;
  hasPending(): boolean;
  snapshot(): Board;
  branchAction(action: 'copy' | 'paste' | 'duplicate'): void;
  fit(map?: MindMap): void;
  focus(): void;
  captureView(): Bounds | undefined;
  frameScene(rect: Bounds, margin?: number): void;
  zoom(factor: number): void;
  images(files: File[]): Promise<void>;
  edit(): void;
  duplicate(): void;
  focusTopic(mapId: string, topicId: string, reveal?: boolean): void;
  focusItem(id: string): void;
};
type Props = {
  onInsertStep(id:string):void;
  templatePlacement?:{board:Board;at:Point;onPlace(at:Point):void};
  searchHighlight?:SearchTarget;
  board: Board;
  projected?: MindMap;
  focusMode: boolean;
  onToggle(map: MindMap, id: string): void;
  current: () => Board;
  change: (b: Board) => void;
  onPendingChange: (pending: boolean) => void;
  onEditActivity: () => void;
  view: ViewSize;
  onViewport: Dispatch<SetStateAction<ViewSize>>;
  camera: Camera;
  onCamera: (v: Camera, source?: 'presentation-fit') => void;
  tool: Tool;
  setTool: (v: Tool) => void;
  lasso: boolean;
  brush: Brush;
  noteStyle: Pick<Note, 'paper' | 'size'>;
  drawWithFinger: boolean;
  onEquation(at: Point, equation?: Equation): void;
  onPicture(picture:Picture):void;

  ruler: Ruler | null;
  onRuler(ruler: Ruler): void;

  eraser: { mode: 'object' | 'segment'; diameter: number };
  snap: boolean;
  selected: string[];
  topicId?: string;
  // Selecting an object selects its whole group.
  select: (v: string | null, topicId?: string) => void;
  selectMany: (ids: string[]) => void;
  toggle: (id: string) => void;
  onCreateMap: (at: Point) => void;
  onPasteOutline: (text: string, at: Point) => boolean;
  outlineFocus?: (mapId: string, topicId: string) => void;
  onRenameTopic: (map: MindMap, topicId: string) => void;
  present: boolean;
  presentationRect?: Bounds;
  annotations?: { tool: PresentationTool; strokes: readonly Ink[]; onChange(strokes: readonly Ink[]): void };
  sceneFrame?: { rect?: Bounds; pan: boolean; onRect(rect: Bounds): void };
  notice: (s: string) => void;
  api: Ref<CanvasActions>;
};
type Gesture =
  | { type: 'erase-segment'; id: number; base: Board; board: Board; at: Point; radius: number }
  | { type: 'pan'; id: number; at: Point; cam: Camera }
  | { type: 'pinch'; at: Point; distance: number; cam: Camera }
  | { type: 'ink'; id: number; item: Ink; note?: Note; ruler?: Ruler; straight?: boolean }
  | { type: 'annotation-ink'; id: number; item: Ink }
  | { type: 'annotation-erase'; id: number; ids: Set<string> }
  | { type: 'move'; id: number; start: Point; ids: string[]; dx: number; dy: number }
  | {
      type: 'resize';
      id: number;
      start: Point;
      original: Caption | Note | Figure | Picture | Equation;
      item: Caption | Note | Figure | Picture | Equation;
    }
  | { type: 'branch'; id: number; mapId: string; topicId: string; start: Point }
  | { type: 'scene-frame'; id: number; start: Point; edit?: { grip: SceneFrameGrip; rect: Bounds } }
  | { type: 'erase'; id: number; ids: Set<string>; marks: Map<string, Set<string>>; warned: boolean }
  | {
      type: 'selectRect' | 'lasso';
      id: number;
      start: Point;
      points: Point[];
      shift: boolean;
      temporary?: boolean;
    };
type FrameGesture = Extract<Gesture, { type: 'scene-frame' }>;
type Edit = { item: Caption | Note | Figure; value: string; fresh: boolean };
const editValue = (edit: Edit) => edit.item.kind === 'shape' ? edit.value.trimEnd() : edit.value;
function gestureChanged(g: Gesture | null): boolean {
  if (g?.type === 'erase-segment') return g.board !== g.base;
  if (g?.type === 'selectRect' || g?.type === 'lasso') return false;
  if (g?.type === 'erase') return g.ids.size > 0 || g.marks.size > 0;
  if (g?.type === 'move') return g.dx !== 0 || g.dy !== 0;
  if (g?.type === 'resize') return g.item !== g.original;
  return g?.type === 'ink';
}
function union(boxes: (Bounds | undefined)[]): Bounds | undefined {
  const known = boxes.filter((b): b is Bounds => !!b);
  if (!known.length) return;
  const x = Math.min(...known.map((b) => b.x)), y = Math.min(...known.map((b) => b.y));
  return {
    x, y,
    w: Math.max(...known.map((b) => b.x + b.w)) - x,
    h: Math.max(...known.map((b) => b.y + b.h)) - y,
  };
}
function textChanged(edit: Edit | null): boolean {
  if (!edit) return false;
  if (edit.fresh) return edit.item.kind === 'note' || !!edit.value.trim();
  const original = edit.item.kind === 'shape' ? edit.item.label : edit.item.text;
  return editValue(edit) !== original;
}
function captionEditorStyle(box: CaptionContent & { color: string }, at: Point, zoom: number, view: { w: number; h: number }): CSSProperties {
  const { width, height, lineHeight } = captionLayout(box);
  const available = Math.max(1, view.w - 12);
  const fittingZoom = box.width === undefined ? zoom : Math.min(zoom, available / width);
  const scale = Math.max(12 / box.size, Math.min(96 / box.size, fittingZoom));
  const w = Math.min(available, box.width === undefined ? Math.max(110, width * scale + 2) : width * scale);
  const h = Math.max(lineHeight * scale, Math.min(height * scale, view.h * 0.7));
  return {
    left: Math.max(6, Math.min(at.x, view.w - w - 6)),
    top: Math.max(6, Math.min(at.y, view.h - h - 6)),
    width: w, height: h,
    color: box.color,
    fontFamily: boardFontFamily,
    fontSize: box.size * scale,
    fontWeight: captionWeight(box),
    fontStyle: captionSlant(box),
    lineHeight: `${lineHeight * scale}px`,
    textAlign: box.align ?? 'left',
  };
}
function frameAt(gesture: FrameGesture, point: Point, zoom: number) {
  const delta = { x: point.x - gesture.start.x, y: point.y - gesture.start.y };
  if (gesture.edit) return dragSceneFrame(gesture.edit.rect, gesture.edit.grip, delta, 6 / zoom);
  if (Math.abs(delta.x) * zoom < 4 || Math.abs(delta.y) * zoom < 4) return;
  return sceneRectBetween(gesture.start, point);
}

export function BoardCanvas(p: Props) {
  const host = useRef<HTMLDivElement>(null),
    area = useRef<SVGSVGElement>(null);
  const pasteTarget = useRef<HTMLTextAreaElement>(null);
  const pasteOrigin = useRef<HTMLElement | null>(null);
  const frameEditing = !!p.sceneFrame;
  const { view, onViewport } = p;
  const gesture = useRef<Gesture | null>(null),
    touches = useRef(new Map<number, Point>()),
    pens = useRef(new Set<number>());
  const [selectionPreview, setSelectionPreview] = useState<Gesture | null>(null);
  const [eraserAt, setEraserAt] = useState<Point>();
  const [templateAt,setTemplateAt]=useState<Point>();
  useEffect(()=>setTemplateAt(undefined),[p.templatePlacement?.board,p.templatePlacement?.at]);
  const templateBounds=p.templatePlacement?contentBounds(p.templatePlacement.board.items):undefined;
  const templatePosition=templateAt??p.templatePlacement?.at;
  const [guides, setGuides] = useState<Guide[]>([]);
  const spaceTap = useRef<{ mapId: string; id: string } | null>(null);
  const space = useRef(false),
    [moving, setMoving] = useState(false);
  const [draft, setDraftState] = useState<Board | null>(null);
  const connections = useRef<ConnectionActions>(null);
  const [connectionAt, setConnectionAt] = useState<Point>();
  const preferredStepStyle=useRef<StepStyle|undefined>(undefined);
  useEffect(()=>{
    const edge=p.selected.length===1?p.board.items.find(i=>i.id===p.selected[0]):undefined;
    if(edge?.kind==='edge')preferredStepStyle.current=stepStyle(edge);
  },[p.board.items,p.selected]);
  const [annotationDraft, setAnnotationDraft] = useState<readonly Ink[] | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null),
    editRef = useRef<Edit | null>(null);
  const [frameDraft, setFrameDraft] = useState<Bounds>();
  const [drop, setDrop] = useState<{ label: string; placement: Placement; rect: DOMRect } | null>(null);
  const pending = draft !== null || textChanged(edit);
  useLayoutEffect(() => {
    p.onPendingChange(pending);
  }, [p.onPendingChange, pending]);
  const field = useRef<HTMLTextAreaElement>(null),
    pointer = useRef<Point | null>(null);
  const editingId = edit?.item.id;
  useLayoutEffect(() => {
    const session = editRef.current;
    if (!session || !field.current) return;
    field.current.focus({ preventScroll: true });
    if (!session.fresh) field.current.select();
  }, [editingId]);
  const camera = useRef(p.camera);
  camera.current = p.camera;
  const setCamera = useCallback((v: Camera, source?: 'presentation-fit') => {
    camera.current = v;
    p.onCamera(v, source);
  }, [p.onCamera]);
  const editTo = (v: Edit | null) => {
    const changed = textChanged(v) || textChanged(editRef.current);
    editRef.current = v;
    setEdit(v);
    if (changed) p.onEditActivity();
  };
  function setDraft(value: Board | null) {
    setDraftState(value);
    if (value || draft) p.onEditActivity();
  }
  const local = (client: Point): Point => {
    const r = host.current!.getBoundingClientRect();
    return { x: client.x - r.left, y: client.y - r.top };
  };
  const toWorld = (client: Point) => world(local(client), camera.current, view);
  const clipboardBlocked = () => p.present || !!p.templatePlacement || !!p.sceneFrame || !!gesture.current || !!editRef.current || !!document.querySelector('[aria-modal=true]');
  const clipboard = useSelectionClipboard({
    current: p.current,
    selected: p.selected,
    change: p.change,
    destination: () => pointer.current ? toWorld(pointer.current) : camera.current,
    blocked: clipboardBlocked,
    select(ids) {
      p.selectMany(ids);
      p.setTool('select');
    },
    notice: p.notice,
  });
  const primary = p.selected.length === 1 ? p.selected[0] : null;
  const changeItem = (b: Board, i: Item): Board => ({
    ...b,
    items: b.items.map((v) => (v.id === i.id ? i : v)),
  });
  function topicSelection() {
    const map = p.current().items.find(i => i.id === primary);
    if (map?.kind === 'mind-map' && p.topicId) return { map, id: p.topicId };
  }
  function insertBranch(text: string, duplicate = false) {
    const fragment = readClipboardText(text.slice(branchPrefix.length));
    const branch = fragment?.items[0];
    if (!fragment || branch?.kind !== 'mind-map' || fragment.items.length !== 1) throw new Error('Ramo inválido.');
    const b = p.current(), selected = topicSelection();
    if (selected?.map.locked) throw new Error('Mapa bloqueado. Desbloqueie para colar ramos.');
    if (selected) {
      const source = selected.map.topics.find(t => t.id === selected.id)!;
      const result = graftBranch(selected.map, duplicate ? source.parentId ?? source.id : source.id, branch);
      const map = duplicate && source.parentId ? moveBranch(result.map, result.id, source.id, 'below') : result.map;
      p.change(changeItem(b, map));
      p.select(map.id, result.id);
      requestAnimationFrame(() => focusTopic(map.id, result.id));
    } else {
      const result = pasteSelection(b, fragment, pointer.current ? toWorld(pointer.current) : camera.current);
      p.change(result.board);
      p.select(result.ids[0]);
      p.setTool('select');
    }
  }
  function branchAction(action: 'copy' | 'paste' | 'duplicate' | 'cut') {
    try {
      if (action === 'paste') {
        if (localBranch) insertBranch(localBranch);
        else p.notice('Copie um ramo primeiro ou use Ctrl+V para colar da área de transferência.');
        return;
      }
      const selected = topicSelection();
      if (!selected) return;
      if (selected.map.locked && action !== 'copy') {
        p.notice('Mapa bloqueado. Desbloqueie para recortar ou duplicar ramos.');
        return;
      }
      const items = branchMaps(selected.map, new Set([selected.id]));
      const text = branchPrefix + clipboardText({ items, assets: {} });
      if (action === 'duplicate') return insertBranch(text, true);
      localBranch = text;
      const board = p.current(), svg = area.current;
      void navigator.clipboard.writeText(text).then(() => {
        if (action !== 'cut' || !svg?.isConnected || board !== p.current() ||
            document.activeElement?.getAttribute('data-topic') !== selected.id) return;
        const ids = descendants(selected.map, selected.id);
        const parent = selected.map.topics.find(t => t.id === selected.id)?.parentId;
        if (!parent) return;
        p.change(changeItem(board, { ...selected.map, topics: selected.map.topics.filter(t => !ids.has(t.id)) }));
        p.select(selected.map.id, parent);
        requestAnimationFrame(() => focusTopic(selected.map.id, parent));
      }).catch(() => p.notice('Ramo disponível nesta janela. Use Colar ramo.'));
    } catch (error) { p.notice(String(error)); }
  }
  function dropAt(mapId: string, topicId: string, x: number, y: number) {
    const node = document.elementFromPoint(x, y)?.closest('[data-topic]');
    if (node?.closest('[data-item]')?.getAttribute('data-item') !== mapId) return;
    const target = node!.getAttribute('data-topic')!;
    const rect = node!.getBoundingClientRect();
    const fraction = (y - rect.top) / rect.height;
    const placement = fraction < 0.25 ? 'above' : fraction > 0.75 ? 'below' : 'child';
    const map = p.current().items.find(i => i.id === mapId);
    if (map?.kind !== 'mind-map') return;
    const next = moveBranch(map, topicId, target, placement);
    if (next === map) return;
    return { next, placement, rect, label: node!.getAttribute('aria-label') ?? '' } as const;
  }
  function withText(b: Board, e: Edit | null): Board {
    if (!e || !textChanged(e)) return b;
    const value = editValue(e);
    if (e.fresh && e.item.kind !== 'shape') return { ...b, items: [...b.items, { ...e.item, text: value }] };
    const old = b.items.find((i) => i.id === e.item.id);
    if (old?.kind === 'text' && old.text !== value)
      return value.trim() ? changeItem(b, { ...old, text: value }) : removeItems(b, new Set([old.id]));
    if (old?.kind === 'note' && !old.locked && old.text !== value) return changeItem(b, { ...old, text: value });
    if (old?.kind === 'shape' && old.label !== value) return changeItem(b, { ...old, label: value });
    return b;
  }
  function finishEdit() {
    const e = editRef.current;
    if (!e) return;
    const b = p.current(), next = withText(b, e);
    editTo(null);
    if (next !== b) {
      p.change(next);
      if (e.fresh) p.select(e.item.kind === 'note' ? null : e.item.id);
    }
  }
  function begin(item: Caption | Note | Figure, fresh = false) {
    editTo({ item, value: item.kind === 'shape' ? item.label : item.text, fresh });
    p.select(item.id);
  }
  function resetGesture() {
    gesture.current = null;
    setGuides([]);
    setSelectionPreview(null);
    setDrop(null);
    setDraft(null);
    setAnnotationDraft(null);
    setFrameDraft(undefined);
    setMoving(false);
  }
  function cancel() {
    touches.current.clear();
    pens.current.clear();
    resetGesture();
    editTo(null);
    connections.current?.cancel();
  }
  function withGesture(b: Board, g: Gesture | null): Board {
    if (!g || !gestureChanged(g)) return b;
    if (g.type === 'erase-segment') return g.board;
    if (g.type === 'selectRect' || g.type === 'lasso') return b;
    if (g.type === 'ink') return g.note ? appendNoteInk(b, g.note.id, g.item) : { ...b, items: [...b.items, g.item] };
    if (g.type === 'erase') return eraseNoteInk(removeItems(b, g.ids), g.marks);
    if (g.type === 'move') return moveItems(b, g.ids, g.dx, g.dy);
    if (g.type !== 'resize') return b;
    const item = b.items.find((i) => i.id === g.item.id);
    if (!item || item.locked) return b;
    if (g.item.kind === 'text') return item.kind === 'text' ? changeItem(b, { ...item, width: g.item.width }) : b;
    if (g.item.kind === 'note') return item.kind === 'note' ? changeItem(b, { ...item, w: g.item.w }) : b;
    if (item.kind === 'equation' && g.item.kind === 'equation') return changeItem(b,g.item);
    if (item.kind === 'image' || item.kind === 'shape') return changeItem(b, { ...item, w: g.item.w, h: g.item.h });
    return b;
  }
  function finishGesture() {
    if (!gesture.current) return;
    const selection = gesture.current;
    if (selection.type === 'annotation-ink' || selection.type === 'annotation-erase') {
      resetGesture();
      const session = p.annotations;
      if (!session) return;
      if (selection.type === 'annotation-ink') session.onChange([...session.strokes, selection.item]);
      else if (selection.ids.size) session.onChange(session.strokes.filter(ink => !selection.ids.has(ink.id)));
      return;
    }
    if (selection.type === 'selectRect' || selection.type === 'lasso') {
      const b = p.current(), end = selection.points.at(-1)!;
      const ids = selection.type === 'lasso'
        ? selectLasso(b.items, selection.points, edges(b))
        : selection.points.length < 2 ? [] : selectRectangle(b.items, {
          x: Math.min(selection.start.x, end.x),
          y: Math.min(selection.start.y, end.y),
          w: Math.abs(end.x - selection.start.x),
          h: Math.abs(end.y - selection.start.y),
        }, edges(b));
      p.selectMany(selection.shift ? [...new Set([...p.selected, ...ids])] : ids);
      resetGesture();
      return;
    }
    const b = p.current(), next = withGesture(b, gesture.current);
    resetGesture();
    if (next !== b) p.change(next);
  }
  function finish() {
    finishGesture();
    finishEdit();
  }
  function focusTopic(mapId: string, topicId: string, reveal = true) {
    if (p.outlineFocus) return p.outlineFocus(mapId, topicId);
    const target = area.current?.querySelector<SVGGElement>(
      `[data-item="${CSS.escape(mapId)}"] [data-topic="${CSS.escape(topicId)}"]`,
    );
    if (!target) return;
    target.focus({ preventScroll: true });
    if (!reveal || !host.current) return;
    const frame = host.current.getBoundingClientRect(), box = target.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    const dx = x < frame.left + 24 || x > frame.right - 24 ? x - frame.left - frame.width / 2 : 0;
    const dy = y < frame.top + 24 || y > frame.bottom - 24 ? y - frame.top - frame.height / 2 : 0;
    if (dx || dy) {
      const cam = camera.current;
      setCamera({ ...cam, x: cam.x + dx / cam.zoom, y: cam.y + dy / cam.zoom });
    }
  }
  function focusItem(id: string) {
    const target = area.current?.querySelector<SVGGElement>(`[data-item="${CSS.escape(id)}"]`);
    if (!target) return;
    target.focus({ preventScroll: true });
    const frame = host.current?.getBoundingClientRect(), box = target.getBoundingClientRect();
    if (!frame) return;
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    const dx = x < frame.left + 24 || x > frame.right - 24 ? x - frame.left - frame.width / 2 : 0;
    const dy = y < frame.top + 24 || y > frame.bottom - 24 ? y - frame.top - frame.height / 2 : 0;
    if (dx || dy) {
      const cam = camera.current;
      setCamera({ ...cam, x: cam.x + dx / cam.zoom, y: cam.y + dy / cam.zoom });
    }
  }
  useEffect(() => {
    const active = document.activeElement;
    const activeId = active instanceof SVGElement ? active.getAttribute('data-item') : null;
    if (!activeId || p.selected.length !== 1 || p.selected[0] === activeId) return;
    const nextId = p.selected[0];
    requestAnimationFrame(() => focusItem(nextId));
  }, [p.selected]);
  async function insertImages(files: File[], point?: Point) {
    if (!files.length || p.present || p.sceneFrame) return;
    finish();
    const at = point ?? { x: camera.current.x, y: camera.current.y };
    const maxW = Math.min(560, view.w * 0.58) / camera.current.zoom,
      maxH = Math.min(420, view.h * 0.55) / camera.current.zoom;
    try {
      const additionalBytes = files.reduce((total, f) => total + f.size, 0);
      const before = p.current();
      checkImageCapacity(before, additionalBytes);
      const images = await Promise.all(files.map(imageAsset));
      if (!host.current) return;
      const b = p.current(),
        assets = { ...b.assets },
        items = [...b.items];
      if (b !== before) checkImageCapacity(b, additionalBytes);
      let last = '';
      images.forEach(({ asset, w, h }, idx) => {
        const key = uid(),
          scale = Math.min(1, maxW / w, maxH / h);
        assets[key] = asset;
        last = uid();
        const width = w * scale,
          height = h * scale,
          offset = (idx * 24) / camera.current.zoom;
        items.push({
          kind: 'image',
          id: last,
          asset: key,
          alt: files[idx].name.slice(0, 1024),
          w: width,
          h: height,
          x: at.x - width / 2 + offset,
          y: at.y - height / 2 + offset,
        });
      });
      p.change({ ...b, items, assets });
      p.setTool('select');
      p.select(last);
    } catch (e) {
      p.notice(e instanceof Error ? e.message : String(e));
    }
  }
  useImperativeHandle(p.api, () => ({
    finish,
    cancel,
    hasTemporaryLasso: () => gesture.current?.type === 'lasso' && !!gesture.current.temporary,
    hasPending: () => gestureChanged(gesture.current) || textChanged(editRef.current),
    snapshot: () => withText(withGesture(p.current(), gesture.current), editRef.current),
    fit: (map) => setCamera(fit(map ? [map] : p.current().items, view, minMapFitZoom)),
    focus: () => area.current?.focus({ preventScroll: true }),
    captureView: () => captureView(camera.current, view),
    frameScene: (rect, margin) => {
      const viewport = host.current ? { w: host.current.clientWidth, h: host.current.clientHeight } : view;
      const framed = frameScene(rect, viewport, margin);
      if (!framed) return;
      setCamera(framed);
      area.current?.focus({ preventScroll: true });
    },
    zoom: (factor) => setCamera(zoomAt(camera.current, factor, { x: view.w / 2, y: view.h / 2 }, view)),
    images: (files) => insertImages(files),
    focusTopic, focusItem, branchAction,
    edit() {
      const i = p.current().items.find((i) => i.id === primary);
      if (i?.kind === 'edge') connections.current?.edit();
      if (i?.kind === 'equation' && !i.locked) p.onEquation(i,i);
      if(i?.kind==='image'&&!i.locked)p.onPicture(i);
      if ((i?.kind === 'text' || i?.kind === 'note' || i?.kind === 'shape') && !i.locked) begin(i);
    },
    duplicate: clipboard.duplicate,
  }));
  // The frame editor and the presenter bar change the canvas height on entry and exit.
  useLayoutEffect(() => {
    const el = host.current!;
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      onViewport(previous => previous.w === w && previous.h === h ? previous : { w, h });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [frameEditing, onViewport, p.present]);
  useLayoutEffect(() => {
    const el = host.current, rect = p.presentationRect;
    if (!el || !rect) return;
    const next = framePresentationScene(rect, { w: el.clientWidth, h: el.clientHeight });
    const current = camera.current;
    if (next && (next.x !== current.x || next.y !== current.y || next.zoom !== current.zoom))
      setCamera(next, 'presentation-fit');
  }, [p.presentationRect, view, setCamera]);
  useEffect(() => {
    const el = host.current!;
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest('textarea')) return;
      e.preventDefault();
      if (gesture.current?.type === 'scene-frame') return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.h : 1;
      if (e.shiftKey) {
        setCamera({
          ...camera.current,
          x: camera.current.x + ((e.deltaY || e.deltaX) * unit) / camera.current.zoom,
        });
      } else {
        const scale = Math.exp(-Math.max(-400, Math.min(400, e.deltaY * unit)) * 0.002);
        setCamera(zoomAt(camera.current, scale, local({ x: e.clientX, y: e.clientY }), view));
      }
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [view, setCamera]);
  useEffect(() => {
    const editable = (target: EventTarget | null) =>
      target instanceof Element &&
      !!target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false]),dialog,[role=dialog],[data-scenes-panel],[data-minimap]');
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || p.present) return;
      if (p.sceneFrame && e.code !== 'Space') return;
      if (!editable(e.target) && !clipboardBlocked() && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey &&
          e.target instanceof Element && e.target.hasAttribute('data-topic')) {
        const selection = topicSelection();
        const key = e.key.toLowerCase();
        if (selection && selection.id !== selection.map.rootId && ['c', 'd', 'x'].includes(key)) {
          e.preventDefault();
          branchAction(key === 'x' ? 'cut' : key === 'c' ? 'copy' : 'duplicate');
          return;
        }
      }
      if (!editable(e.target)) clipboard.keyDown(e);
      // Some desktop webviews deliver a native paste only to an editable element.
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'v' && !e.altKey && !e.defaultPrevented &&
        !p.present &&
        !editable(e.target) &&
        !document.querySelector('[aria-modal=true]')
      ) {
        const target = e.target;
        pasteOrigin.current = p.outlineFocus && target instanceof HTMLElement && target.closest('.topic-outline') ? target : null;
        pasteTarget.current?.focus({ preventScroll: true });
      }
      if (!p.outlineFocus && e.code === 'Space' && !editable(e.target) && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (!e.repeat && e.target instanceof Element && e.target.hasAttribute('data-topic') && primary)
          spaceTap.current = { mapId: primary, id: e.target.getAttribute('data-topic')! };
        space.current = true;
        setMoving(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const tap = spaceTap.current;
        spaceTap.current = null;
        const map = tap && p.current().items.find(i => i.id === tap.mapId);
        if (tap && map?.kind === 'mind-map' && !p.present) p.onToggle(map, tap.id);
        space.current = false;
        setMoving(false);
      }
    };
    const blur = () => {
      spaceTap.current = null;
      space.current = false;
      touches.current.clear();
      pens.current.clear();
      resetGesture();
    };
    const visibility = () => { if (document.hidden) blur(); };
    const paste = (e: ClipboardEvent) => {
      const fromCanvas = e.target === pasteTarget.current;
      if (
        p.present || p.sceneFrame ||
        (!fromCanvas && editable(e.target)) ||
        document.querySelector('[aria-modal=true]')
      )
        return;
      if (fromCanvas) {
        e.preventDefault();
        const origin = pasteOrigin.current;
        pasteOrigin.current = null;
        (origin?.isConnected ? origin : area.current)?.focus({ preventScroll: true });
      }
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (text.startsWith(branchPrefix)) {
        e.preventDefault();
        if (!clipboardBlocked()) {
          try { insertBranch(text); } catch (error) { p.notice(String(error)); }
        }
        return;
      }
      if (clipboard.pasteText(text)) {
        e.preventDefault();
        return;
      }
      const items = Array.from(e.clipboardData?.items ?? [])
        .filter((i) => i.kind === 'file' && i.type.startsWith('image/'))
        .map((i) => i.getAsFile())
        .filter((f): f is File => !!f);
      const files = items.length
        ? items
        : Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
      if (files.length) {
        e.preventDefault();
        void insertImages(files, pointer.current ? toWorld(pointer.current) : undefined);
        return;
      }
      const onBoard = fromCanvas || (e.target instanceof Node && host.current?.contains(e.target));
      if ((onBoard || p.outlineFocus) && !clipboardBlocked() &&
          p.onPasteOutline(text, pointer.current ? toWorld(pointer.current) : camera.current)) e.preventDefault();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('paste', paste);
    };
  });
  function erase(hit: Element | null, g: Extract<Gesture, { type: 'erase' }>) {
    const id = hit?.closest('[data-item]')?.getAttribute('data-item') ?? hit?.closest('[data-lock-for]')?.getAttribute('data-lock-for');
    if (!id || g.ids.has(id)) return;
    const b = p.current();
    if (protectedIds(b.items).has(id)) {
      if (!g.warned) p.notice('Objeto bloqueado. A borracha não o apaga.');
      g.warned = true;
      return;
    }
    const strokeId = hit?.closest('[data-note-ink]')?.getAttribute('data-note-ink');
    if (strokeId) {
      const ids = g.marks.get(id) ?? new Set<string>();
      if (ids.has(strokeId)) return;
      ids.add(strokeId);
      g.marks.set(id, ids);
    } else {
      // An eraser pass that starts deleting marks must not delete their paper as it moves off them.
      if (g.marks.has(id)) return;
      g.ids.add(id);
    }
    setDraft(withGesture(b, g));
  }
  function eraseAnnotation(pos: Point, g: Extract<Gesture, { type: 'annotation-erase' }>) {
    const id = document.elementFromPoint(pos.x, pos.y)?.closest('[data-presentation-annotation]')
      ?.getAttribute('data-presentation-annotation');
    if (!id || g.ids.has(id) || !p.annotations) return;
    g.ids.add(id);
    setAnnotationDraft(p.annotations.strokes.filter(ink => !g.ids.has(ink.id)));
  }
  function inkAt(at: Point, e: ReactPointerEvent<SVGSVGElement>): Ink {
    const marker = p.tool === 'marker',
      pressure = e.pointerType === 'pen' && !marker ? contactPressure(e.pressure) : undefined;
    return {
      id: uid(),
      kind: 'ink',
      ...at,
      points: [{ x: 0, y: 0, ...(pressure !== undefined ? { pressure } : {}) }],
      width: p.brush.width * (marker ? 4 : 1),
      color: p.brush.color,
      marker,
      ...(marker && p.brush.markerOpacity !== defaultMarkerOpacity ? { opacity: p.brush.markerOpacity } : {}),
      ...(!marker && p.brush.tip !== 'none' ? { tip: p.brush.tip } : {}),
    };
  }
  function pointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    const touch = e.pointerType === 'touch', stylus = e.pointerType === 'pen';
    const stylusEraser = penEraser(e);
    const stylusLasso = stylus && !stylusEraser && (e.button === 2 || (e.buttons & 2) !== 0);
    if (e.button !== 0 && e.button !== 1 && !stylusLasso && !stylusEraser) return;
    e.preventDefault();
    if (touch && !p.drawWithFinger && pens.current.size) return;
    if (stylus) {
      pens.current.add(e.pointerId);
      if (!p.drawWithFinger && touches.current.size) {
        const previous = gesture.current;
        if (previous && (previous.type === 'pinch' || touches.current.has(previous.id))) resetGesture();
        // Do not re-activate fingers already resting on the surface after the pen lifts.
        touches.current.clear();
      }
    }
    spaceTap.current = null;
    finishEdit();
    area.current?.focus({ preventScroll: true });
    const pos = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (touch) touches.current.set(e.pointerId, pos);
    if (touch && touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()];
      setDraft(null);
      setAnnotationDraft(null);
      setFrameDraft(undefined);
      setSelectionPreview(null);
      setDrop(null);
      setMoving(true);
      gesture.current = {
        type: 'pinch',
        at: local({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        cam: camera.current,
      };
      return;
    }
    if (gesture.current) return;
    const pan = () => {
      gesture.current = { type: 'pan', id: e.pointerId, at: pos, cam: camera.current };
      setMoving(true);
    };
    if (p.present) {
      const session = p.annotations;
      if (!session || (session.tool !== 'pen' && session.tool !== 'eraser') || e.button === 1 ||
          (touch && !p.drawWithFinger) || stylusLasso) pan();
      else if (session.tool === 'eraser' || stylusEraser) {
        const g: Gesture = { type: 'annotation-erase', id: e.pointerId, ids: new Set() };
        gesture.current = g;
        eraseAnnotation(pos, g);
      } else {
        const item = inkAt(toWorld(pos), e);
        gesture.current = { type: 'annotation-ink', id: e.pointerId, item };
        setAnnotationDraft([...session.strokes, { ...item }]);
      }
      return;
    }
    const w = toWorld(pos),
      b = p.current(),
      node = e.target as Element;
    if(p.templatePlacement&&e.button===0&&!space.current){p.templatePlacement.onPlace(w);return;}
    const id = node.closest('[data-item]')?.getAttribute('data-item') ??
      node.closest('[data-lock-for]')?.getAttribute('data-lock-for') ?? null,
      item = b.items.find(i => i.id === id);
    const touchPan = touch && !p.drawWithFinger && (p.tool === 'pen' || p.tool === 'marker');
    const hand = p.tool === 'hand' && !stylusLasso && !stylusEraser;
    if (space.current || e.button === 1 || (p.sceneFrame ? p.sceneFrame.pan : hand || touchPan)) {
      pan();
      return;
    }
    if (p.sceneFrame) {
      const grip = node.closest('[data-scene-grip]')?.getAttribute('data-scene-grip') as SceneFrameGrip | null;
      const rect = p.sceneFrame.rect;
      gesture.current = { type: 'scene-frame', id: e.pointerId, start: w,
        edit: grip && rect ? { grip, rect } : undefined };
      return;
    }
    if (stylusLasso) {
      const nextGesture: Gesture = {
        type: 'lasso', id: e.pointerId, start: w, points: [w], shift: e.shiftKey, temporary: true,
      };
      gesture.current = nextGesture;
      setSelectionPreview(nextGesture);
      return;
    }
    if (stylusEraser || p.tool === 'eraser') {
      if (p.eraser.mode === 'segment') {
        const radius = p.eraser.diameter / 2;
        gesture.current = { type: 'erase-segment', id: e.pointerId, base: b,
          board: eraseSegments(b, w, w, radius), at: w, radius };
        setEraserAt(w);
        setDraft(withGesture(b, gesture.current));
        p.select(null);
        return;
      }
      const g: Gesture = { type: 'erase', id: e.pointerId, ids: new Set(), marks: new Map(), warned: false };
      gesture.current = g;
      erase(node, g);
      p.select(null);
      return;
    }
    const toggle = node.closest('[data-toggle-topic]')?.getAttribute('data-toggle-topic');
    if (p.tool === 'select' && !e.shiftKey && toggle && item?.kind === 'mind-map') {
      p.onToggle(item, toggle);
      return;
    }
    if (node.hasAttribute('data-resize') && primary) {
      const selected = b.items.find((i) => i.id === primary);
      if ((selected?.kind === 'image' || selected?.kind === 'shape' || selected?.kind === 'equation' || selected?.kind === 'text' || selected?.kind === 'note') && !selected.locked) {
        gesture.current = {
          type: 'resize',
          id: e.pointerId,
          start: w,
          original: selected,
          item: selected,
        };
        return;
      }
    }
    if (p.tool === 'select') {
      // Shift adds or removes an object (with its group) and keeps the rest of the selection.
      if (!id) {
        const type = p.lasso ? 'lasso' : 'selectRect';
        const nextGesture: Gesture = {
          type, id: e.pointerId, start: w, points: [w], shift: e.shiftKey,
        };
        gesture.current = nextGesture;
        setSelectionPreview(nextGesture);
        return;
      }
      if (e.shiftKey) {
        p.toggle(id);
        return;
      }
      // Dragging one object of a multiple selection moves the whole selection.
      const keep = !!id && p.selected.length > 1 && p.selected.includes(id);
      const topicId = item?.kind === 'mind-map' && !keep
        ? node.closest('[data-topic]')?.getAttribute('data-topic') ?? item.rootId
        : undefined;
      if (!keep) p.select(id, topicId);
      if (id && topicId) focusTopic(id, topicId, false);
      const movable = new Set(arrangementUnits(b, keep ? p.selected : id ? [id] : []).filter(u => !u.locked).flatMap(u => u.ids));
      const ids = b.items.filter(i => i.kind !== 'edge' && movable.has(i.id)).map(i => i.id);
      // A locked object is selected but stays in place. Dragging over it moves the view instead.
      if (item?.locked) pan();
      // A topic drag moves its branch inside the map; the root moves the whole map.
      else if (!keep && !item?.group && item?.kind === 'mind-map' && topicId && topicId !== item.rootId)
        gesture.current = { type: 'branch', id: e.pointerId, mapId: item.id, topicId, start: pos };
      else if (item && item.kind !== 'edge' && ids.length)
        gesture.current = { type: 'move', id: e.pointerId, start: w, ids, dx: 0, dy: 0 };
      else if (!id) pan();
      return;
    }
    if (p.tool === 'pen' || p.tool === 'marker') {
      let paper = node.matches('[data-note-paper]') ? node : undefined;
      if (!paper && (item?.kind === 'ink' || item?.kind === 'note')) {
        // Ink over the paper does not change its ownership. Opaque objects above it still take precedence.
        const surface = document.elementsFromPoint(pos.x, pos.y).find(el => el.matches('[data-note-paper]') ||
          (!!el.closest('[data-item]') && !el.closest('[data-kind="ink"],[data-kind="note"]')));
        if (surface?.matches('[data-note-paper]')) paper = surface;
      }
      const ownerId = paper?.closest('[data-item]')?.getAttribute('data-item');
      const owner = ownerId === item?.id ? item : b.items.find(i => i.id === ownerId);
      const note = owner?.kind === 'note' && !owner.locked ? owner : undefined;
      const ruler = p.ruler && nearRuler(w, p.ruler, camera.current.zoom) ? { ...p.ruler } : undefined;
      const start = ruler ? rulerProjection(w, ruler) : w;
      const ink = inkAt(note ? { x: start.x - note.x, y: start.y - note.y } : start, e);
      p.select(null);
      const g: Gesture = { type: 'ink', id: e.pointerId, item: ink, note, ruler, straight: e.shiftKey };
      gesture.current = g;
      setDraft(withGesture(b, g));
      return;
    }
    if (p.tool === 'equation') { p.onEquation(w);return; }
    if (p.tool === 'text') {
      begin({ kind: 'text', id: uid(), ...w, color: p.brush.color, size: p.brush.size, width: textBoxDefaultWidth, text: '' }, true);
      return;
    }
    if (p.tool === 'note') {
      begin({ kind: 'note', id: uid(), ...w, ...p.noteStyle, w: noteDefaultWidth, text: '', ink: [] }, true);
      return;
    }
    if (p.tool === 'mind-map') {
      p.onCreateMap(w);
      return;
    }
    if (p.tool === 'shape') {
      const h = p.brush.shape === 'decision' ? 112 : 78,
        wid = 172;
      const shape: Figure = {
        id: uid(),
        kind: 'shape',
        shape: p.brush.shape,
        label: shapeNames[p.brush.shape],
        color: p.brush.color,
        x: w.x - wid / 2,
        y: w.y - h / 2,
        w: wid,
        h,
      };
      p.change({ ...b, items: [...b.items, shape] });
      p.select(shape.id);
      p.setTool('select');
      return;
    }
    if (p.tool === 'connect' && item?.kind === 'shape') {
      connections.current?.choose(item.id, 'auto');
    }
  }
  function pointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'touch' &&
        (!touches.current.has(e.pointerId) || (!p.drawWithFinger && pens.current.size))) return;
    const pos = { x: e.clientX, y: e.clientY };
    pointer.current = pos;
    if(p.templatePlacement)setTemplateAt(toWorld(pos));
    if (p.tool === 'connect') setConnectionAt(toWorld(pos));
    if (p.tool === 'eraser' || gesture.current?.type === 'erase-segment') setEraserAt(toWorld(pos));
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, pos);
    const g = gesture.current;
    if (!g) return;
    if (g.type === 'pinch') {
      if (touches.current.size < 2) return;
      const [a, b] = [...touches.current.values()],
        mid = local({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      const next = zoomAt(g.cam, Math.hypot(a.x - b.x, a.y - b.y) / g.distance, g.at, view);
      setCamera({
        ...next,
        x: next.x - (mid.x - g.at.x) / next.zoom,
        y: next.y - (mid.y - g.at.y) / next.zoom,
      });
      return;
    }
    if (g.id !== e.pointerId) return;
    if (g.type === 'erase-segment') {
      const samples = e.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const sample of samples.length ? samples : [e.nativeEvent]) {
        const at = toWorld({ x: sample.clientX, y: sample.clientY });
        g.board = eraseSegments(g.board, g.at, at, g.radius);
        g.at = at;
      }
      setDraft(g.board === g.base ? null : g.board);
      return;
    }
    if (g.type === 'selectRect' || g.type === 'lasso') {
      const point = toWorld(pos);
      if (Math.hypot(point.x - g.points.at(-1)!.x, point.y - g.points.at(-1)!.y) > 2 / camera.current.zoom)
        g.points.push(point);
      if (g.type === 'lasso' && g.temporary && (e.buttons & 2) === 0) {
        finishGesture();
        return;
      }
      setSelectionPreview({ ...g, points: [...g.points] });
      return;
    }
    if (g.type === 'branch') {
      setDrop(dropAt(g.mapId, g.topicId, pos.x, pos.y) ?? null);
      return;
    }
    if (g.type === 'pan') {
      setCamera({
        ...g.cam,
        x: g.cam.x - (pos.x - g.at.x) / g.cam.zoom,
        y: g.cam.y - (pos.y - g.at.y) / g.cam.zoom,
      });
      return;
    }
    if (g.type === 'scene-frame') {
      setFrameDraft(frameAt(g, toWorld(pos), camera.current.zoom));
      return;
    }
    if (g.type === 'ink' || g.type === 'annotation-ink') {
      const samples = e.nativeEvent.getCoalescedEvents?.() ?? [];
      const pen = e.pointerType === 'pen' && !g.item.marker;
      const note = g.type === 'ink' ? g.note : undefined;
      for (const point of samples.length ? samples : [e.nativeEvent]) {
        const raw = toWorld({ x: point.clientX, y: point.clientY });
        const start = { x: g.item.x + (note?.x ?? 0), y: g.item.y + (note?.y ?? 0) };
        const constrained = g.type === 'ink' && (g.ruler || g.straight || e.shiftKey);
        const v = g.type === 'ink' && g.ruler ? rulerProjection(raw, g.ruler)
          : constrained ? straightPoint(start, raw) : raw,
          pressure = pen ? contactPressure(point.pressure) : undefined,
          style = pressure !== undefined ? { pressure } : {},
          q = { x: v.x - (note?.x ?? 0) - g.item.x, y: v.y - (note?.y ?? 0) - g.item.y, ...style };
        if (constrained) { g.item.points = [g.item.points[0], q]; continue; }
        const index = g.item.points.length - 1, last = g.item.points[index];
        if (Math.hypot(q.x - last.x, q.y - last.y) * camera.current.zoom >= 0.7) g.item.points.push(q);
        else if (pen && pressure !== last.pressure) g.item.points[index] = { x: last.x, y: last.y, ...style };
      }
      if (g.type === 'annotation-ink') {
        if (p.annotations) setAnnotationDraft([...p.annotations.strokes, { ...g.item }]);
      } else {
        setDraft(withGesture(p.current(), { ...g, item: { ...g.item } }));
      }
      return;
    }
    if (g.type === 'annotation-erase') {
      eraseAnnotation(pos, g);
      return;
    }
    if (g.type === 'erase') {
      erase(document.elementFromPoint(pos.x, pos.y), g);
      return;
    }
    const b = p.current(), w = toWorld(pos);
    const dx = w.x - g.start.x,
      dy = w.y - g.start.y;
    if (g.type === 'move') {
      const snapped = p.snap && !e.altKey ? snapMove(b, g.ids, { x: dx, y: dy }, p.camera.zoom)
        : { x: dx, y: dy, guides: [] };
      g.dx = snapped.x;
      g.dy = snapped.y;
      setGuides(snapped.guides);
      setDraft(gestureChanged(g) ? moveItems(b, g.ids, g.dx, g.dy) : null);
      return;
    }
    if (g.type !== 'resize') return;
    const i = g.original;
    if (i.kind === 'text') {
      const width = clampTextBoxWidth(captionLayout(i).width + dx);
      g.item = !dx || width === i.width ? i : { ...i, width };
    } else if (i.kind === 'note') {
      const w = Math.min(noteMaxWidth, Math.max(noteMinWidth, Math.round(i.w + dx)));
      g.item = !dx || w === i.w ? i : { ...i, w };
    } else if (dx === 0 && dy === 0) g.item = i;
    else {
      const width = i.kind === 'equation' ? Math.max(i.w * 8 / i.size,Math.min(i.w * Math.min(512/i.size,20000/i.w,20000/i.h),i.w+dx)) : Math.max(20, i.w + dx);
      const height = i.kind === 'image' || i.kind === 'equation'
        ? (width === i.w ? i.h : (i.h * width) / i.w)
        : Math.max(20, i.h + dy);
      g.item = width === i.w && height === i.h ? i : { ...i, w: width, h: height, ...(i.kind === 'equation' && { size:i.size*width/i.w }) };
    }
    setDraft(g.item === i ? null : changeItem(b, g.item));
  }
  function pointerUp(e: ReactPointerEvent<SVGSVGElement>, cancelled = false) {
    pens.current.delete(e.pointerId);
    const wasTouch = touches.current.delete(e.pointerId);
    const g = gesture.current;
    if (!g || (g.type === 'pinch' ? !wasTouch : g.id !== e.pointerId)) return;
    if (g.type === 'erase-segment' && !cancelled) {
      const at = toWorld({ x: e.clientX, y: e.clientY });
      g.board = eraseSegments(g.board, g.at, at, g.radius);
      g.at = at;
    }
    if (g.type === 'scene-frame') {
      const rect = !cancelled && frameAt(g, toWorld({ x: e.clientX, y: e.clientY }), camera.current.zoom);
      resetGesture();
      if (rect) p.sceneFrame?.onRect(rect);
      return;
    }
    if (g.type === 'branch' && !cancelled && Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) > 4) {
      const hit = dropAt(g.mapId, g.topicId, e.clientX, e.clientY);
      if (hit) p.change(changeItem(p.current(), hit.next));
    }
    if (cancelled) resetGesture();
    else finishGesture();
  }
  const noteDraft = useMemo(() => edit?.item.kind === 'note' ? { ...edit.item, text: edit.value } : undefined, [edit]);
  const committed = draft ?? p.board;
  const full = noteDraft ? edit?.fresh ? { ...committed, items: [...committed.items, noteDraft] }
    : changeItem(committed, noteDraft) : committed;
  const shown = p.projected ? { ...full, items: p.focusMode ? [p.projected] :
    full.items.map(i => i.id === p.projected!.id ? p.projected! : i) } : full;
  const lines = edges(shown),
    chosenIds = new Set(p.selected),
    chosen = shown.items.filter((i) => chosenIds.has(i.id)),
    selected = chosen.length === 1 ? chosen[0] : undefined;
  const searchBox=p.searchHighlight?locateTarget(shown,p.searchHighlight)?.box:undefined;
  const box =
    !p.present && !p.sceneFrame && !edit && chosen.length
      ? union(chosen.map((i) => bounds(i, lines)))
      : undefined;
  const locks = protectedIds(shown.items);
  const lockedSelection = chosen.length > 0 && chosen.every((i) => locks.has(i.id));
  const z = p.camera.zoom,
    tx = view.w / 2 - p.camera.x * z,
    ty = view.h / 2 - p.camera.y * z;
  const background = appearance(shown), pattern = patternOrigin(p.camera, view.w, view.h, background.step);
  const line = edit?.item;
  const editingNote = noteDraft && noteLayout(noteDraft);
  const captionGrip = selected?.kind === 'text' && !selected.locked && (p.tool === 'select' || p.tool === 'text')
    ? captionLayout(selected) : undefined;
  const noteGrip = selected?.kind === 'note' && !selected.locked && p.tool === 'select'
    ? noteLayout(selected) : undefined;
  const sceneOutline = p.sceneFrame ? frameDraft ?? p.sceneFrame.rect : undefined;
  const annotationTool = p.annotations?.tool;
  const cursor = moving ? 'moving' : p.present ? (annotationTool === 'pen' || annotationTool === 'eraser' ? annotationTool : 'hand')
    : p.sceneFrame ? (p.sceneFrame.pan ? 'hand' : 'frame') : p.tool;
  return (
    <div
      ref={host}
      style={{ backgroundColor: background.color }}
      className={'board-surface cursor-' + cursor}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (!p.present && !p.sceneFrame) void insertImages([...e.dataTransfer.files], toWorld({ x: e.clientX, y: e.clientY }));
      }}
    >
      <span id="mind-map-keyboard-help" className="visually-hidden">
        Setas percorrem tópicos. Tab cria um filho. Enter cria um irmão, e Shift mais Enter cria acima.
        Espaço expande ou recolhe o ramo. F2 renomeia o tópico. Escape volta às ferramentas.
      </span>
      {drop && <div className="branch-drop" role="status" style={{ left: drop.rect.left,
        top: drop.placement === 'below' ? drop.rect.bottom : drop.rect.top,
        width: drop.rect.width, height: drop.placement === 'child' ? drop.rect.height : 3 }}>
        <span>{{ child: 'Filho de', above: 'Acima de', below: 'Abaixo de' }[drop.placement]} {drop.label}</span>
      </div>}
      <svg
        ref={area}
        data-testid="canvas"
        className="drawing"
        role="application"
        aria-label="Quadro branco infinito"
        tabIndex={0}
        onKeyDownCapture={e => {
          if (e.key === 'Escape' && connections.current?.pending()) {
            e.preventDefault(); e.stopPropagation(); connections.current.cancel();
          }
        }}
        onFocus={(e) => {
          if (p.present || p.sceneFrame || !(e.target instanceof SVGElement)) return;
          const topicId = e.target.getAttribute('data-topic');
          const mapId = e.target.closest('[data-kind="mind-map"]')?.getAttribute('data-item');
          if (topicId && mapId) {
            p.select(mapId, topicId);
            if (p.tool !== 'select') p.setTool('select');
            return;
          }
          const itemId = e.target.closest('[data-item]')?.getAttribute('data-item');
          if (itemId && p.tool === 'select') {
            p.select(itemId);
          }
        }}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={(e) => pointerUp(e)}
        onPointerCancel={(e) => pointerUp(e, true)}
        onLostPointerCapture={(e) => pointerUp(e, true)}
        onPointerLeave={() => {
          setEraserAt(undefined);
          pointer.current = null;
        }}
        onClick={(e) => {
          if (e.detail !== 0 || p.present || p.sceneFrame || !(e.target instanceof Element)) return;
          const toggle = e.target.closest('[data-toggle-topic]');
          const mapId = toggle?.closest('[data-item]')?.getAttribute('data-item');
          const map = p.current().items.find(i => i.id === mapId);
          if (map?.kind === 'mind-map' && toggle) p.onToggle(map, toggle.getAttribute('data-toggle-topic')!);
        }}
        onDoubleClick={(e) => {
          if (p.present || p.sceneFrame || p.tool !== 'select') return;
          const hit = document.elementFromPoint(e.clientX, e.clientY);
          if (hit?.closest('[data-toggle-topic]')) return;
          const id = hit?.closest('[data-item]')?.getAttribute('data-item');
          const i = p.current().items.find((i) => i.id === id);
          if (!i) return;
          if (i.locked) {
            p.notice('Objeto bloqueado. Desbloqueie para editar.');
            return;
          }
          if (i.kind === 'edge') connections.current?.edit();
          if (i.kind === 'equation') p.onEquation(i,i);
          if(i.kind==='image')p.onPicture(i);
          if (i.kind === 'text' || i.kind === 'shape' || i.kind === 'note') begin(i);
          if (i.kind === 'mind-map') {
            const topicId = hit?.closest('[data-topic]')?.getAttribute('data-topic') ?? i.rootId;
            p.onRenameTopic(i, topicId);
          }
        }}
      >
        <BoardBackground background={background} pitch={pattern.pitch} x={pattern.x} y={pattern.y} />
        <g transform={`translate(${tx} ${ty}) scale(${z})`}>
          {templateBounds&&templatePosition&&<rect data-template-preview="" pointerEvents="none" x={templatePosition.x-templateBounds.w/2} y={templatePosition.y-templateBounds.h/2} width={templateBounds.w} height={templateBounds.h} fill="#bd478018" stroke="#bd4780" strokeWidth={2/z} strokeDasharray={`${8/z} ${5/z}`}/>}
          <g data-snap-guides="" pointerEvents="none" aria-hidden="true">
            {guides.map(guide => <line key={guide.axis} data-snap-source={guide.source}
              x1={guide.axis === 'x' ? guide.position : -tx / z}
              x2={guide.axis === 'x' ? guide.position : (view.w - tx) / z}
              y1={guide.axis === 'y' ? guide.position : -ty / z}
              y2={guide.axis === 'y' ? guide.position : (view.h - ty) / z}
              stroke="#bd4780" strokeWidth={1 / z} strokeDasharray={`${4 / z} ${3 / z}`} />)}
          </g>
          <Scene
            board={shown}
            interactive={!p.present && !p.sceneFrame}
            editingText={line?.kind === 'text' || line?.kind === 'note' ? line.id : undefined}
            focusedTopic={
              !p.present && !p.sceneFrame && p.tool === 'select' && primary && p.topicId
                ? { mapId: primary, topicId: p.topicId }
                : undefined
            }
          />
          {p.ruler && !p.present && !p.sceneFrame && <RulerOverlay ruler={p.ruler} zoom={z} toWorld={toWorld} onChange={p.onRuler} />}
          {searchBox&&!p.present&&<rect data-search-highlight="" x={searchBox.x-7/z} y={searchBox.y-7/z}
            width={searchBox.w+14/z} height={searchBox.h+14/z} fill="#efb74322" stroke="#bd721f" strokeWidth={3/z} pointerEvents="none"/>}

          {eraserAt && !p.present && (p.tool === 'eraser' || gesture.current?.type === 'erase-segment') &&
            <circle data-eraser-cursor="" cx={eraserAt.x} cy={eraserAt.y} r={p.eraser.diameter / 2}
              fill="#ffffff44" stroke="#bd4780" strokeWidth={1 / z} pointerEvents="none" />}
          {p.annotations && <g data-presentation-ink-layer="" aria-hidden="true">
            {(annotationDraft ?? p.annotations.strokes).map(ink => (
              <g key={ink.id} data-presentation-annotation={ink.id} transform={`translate(${ink.x} ${ink.y})`}>
                <InkPaths ink={ink} />
              </g>
            ))}
          </g>}
          {!p.present && !p.sceneFrame && shown.items.map((i) => {
            if (i.kind === 'edge' || !i.locked) return null;
            const b = bounds(i);
            if (!b) return null;
            return (
              <g
                key={'lock-' + i.id}
                data-lock-for={i.id}
                className="lock-badge"
                transform={`translate(${b.x + b.w} ${b.y}) scale(${1 / z})`}
              >
                <title>Bloqueado. Selecione e use Desbloquear (Ctrl+Shift+L).</title>
                <circle r={11} fill="#fff" stroke="#7a8194" strokeWidth={1.5} />
                <Lock x={-6.5} y={-6.5} size={13} color="#4b5468" strokeWidth={2.4} aria-hidden="true" />
              </g>
            );
          })}
          {box && (
            <g>
              <rect
                data-selection-box={chosen.length}
                x={box.x - 5 / z}
                y={box.y - 5 / z}
                width={box.w + 10 / z}
                height={box.h + 10 / z}
                rx={3 / z}
                fill="none"
                stroke={lockedSelection ? '#7a8194' : '#5766df'}
                strokeWidth={1.5 / z}
                strokeDasharray={`${5 / z} ${4 / z}`}
                pointerEvents="none"
              />
              {captionGrip && selected?.kind === 'text' && (
                <rect
                  data-resize="text" aria-label="Redimensionar largura do texto"
                  x={selected.x + captionGrip.width - 5 / z}
                  y={selected.y + captionGrip.lineHeight / 2 - 7 / z}
                  width={10 / z} height={14 / z} rx={2 / z}
                  fill="white" stroke="#394ad0" strokeWidth={2 / z}
                  style={{ cursor: 'ew-resize' }}
                />
              )}
              {noteGrip && selected?.kind === 'note' && (
                <rect data-resize="note" aria-label="Redimensionar largura da nota"
                  x={selected.x + noteGrip.w - 5 / z} y={selected.y + noteGrip.h / 2 - 7 / z}
                  width={10 / z} height={14 / z} rx={2 / z} fill="white" stroke="#394ad0"
                  strokeWidth={2 / z} style={{ cursor: 'ew-resize' }} />
              )}
              {p.tool === 'select' && !selected?.locked && (selected?.kind === 'image' || selected?.kind === 'shape' || selected?.kind === 'equation') && (
                <rect
                  data-resize="true"
                  aria-label="Redimensionar"
                  x={box.x + box.w - 2 / z}
                  y={box.y + box.h - 2 / z}
                  width={12 / z}
                  height={12 / z}
                  rx={2 / z}
                  fill="white"
                  stroke="#394ad0"
                  strokeWidth={2 / z}
                  style={{ cursor: 'nwse-resize' }}
                />
              )}
            </g>
          )}
          {selectionPreview && (selectionPreview.type === 'lasso' || selectionPreview.type === 'selectRect') && (
            selectionPreview.type === 'lasso' ? (
              <polyline
                points={selectionPreview.points.map((point) => `${point.x},${point.y}`).join(' ')}
                fill="#5766df18"
                stroke="#5766df"
                strokeWidth={1.5 / z}
                strokeDasharray={`${5 / z} ${4 / z}`}
                pointerEvents="none"
              />
            ) : (
              <rect
                x={Math.min(selectionPreview.start.x, selectionPreview.points.at(-1)!.x)}
                y={Math.min(selectionPreview.start.y, selectionPreview.points.at(-1)!.y)}
                width={Math.abs(selectionPreview.points.at(-1)!.x - selectionPreview.start.x)}
                height={Math.abs(selectionPreview.points.at(-1)!.y - selectionPreview.start.y)}
                fill="#5766df18"
                stroke="#5766df"
                strokeWidth={1.5 / z}
                strokeDasharray={`${5 / z} ${4 / z}`}
                pointerEvents="none"
              />
            )
          )}
          {sceneOutline && <SceneFrameOutline rect={sceneOutline} zoom={z} />}
        </g>
      </svg>
      <textarea
        ref={pasteTarget}
        className="paste-target"
        tabIndex={-1}
        aria-label="Receber imagem da área de transferência"
      />
      {edit && line && (
        <textarea
          ref={field}
          aria-label={line.kind === 'note' ? 'Texto da nota' : line.kind === 'text' ? 'Texto no quadro' : 'Rótulo da forma'}
          className={'inline-text' + (line.kind !== 'shape' ? ' inline-caption' : '')}
          wrap={line.kind === 'text' && line.width === undefined ? 'off' : 'soft'}
          style={line.kind === 'note' && editingNote ? {
            ...captionEditorStyle(editingNote.content,
              { x: tx + (line.x + editingNote.textX) * z, y: ty + (line.y + editingNote.textY) * z }, z, view),
            background: notePapers[line.paper].fill,
          } : line.kind === 'text' ? captionEditorStyle({ ...line, text: edit.value },
            { x: tx + line.x * z, y: ty + line.y * z }, z, view) : line.kind === 'shape' ? {
            left: tx + line.x * z,
            top: ty + line.y * z,
            fontSize: Math.max(12, 18 * z),
            width: Math.min(view.w * 0.8, Math.max(150, line.w * z)),
            minHeight: Math.max(
              38,
              Math.min(280, (edit.value.split('\n').length + 1) * 18 * z * 1.25),
            ),
          } : undefined}
          maxLength={line.kind === 'shape' ? 2000 : textBoxMaxLength}
          placeholder={line.kind === 'note' ? 'Escreva uma nota…' : 'Escreva aqui…'}
          value={edit.value}
          onChange={(e) => editTo({ ...edit, value: e.target.value })}
          onBlur={finishEdit}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              const id = editRef.current?.item.id;
              editTo(null);
              if (id) requestAnimationFrame(() => focusItem(id));
              else area.current?.focus();
            }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              const id = editRef.current?.item.id;
              finishEdit();
              if (id) requestAnimationFrame(() => focusItem(id));
              else area.current?.focus();
            }
          }}
        />
      )}
      {!p.present && !p.sceneFrame && <ConnectionLayer board={shown} current={p.current} tool={p.tool}
        onInsertStep={p.onInsertStep}
        selected={p.selected} z={z} tx={tx} ty={ty} cursor={connectionAt} color={p.brush.color}
        change={p.change} select={id => p.select(id)} api={connections}
        focus={id => {
          const shape = id ? area.current?.querySelector<SVGGElement>(`[data-item="${CSS.escape(id)}"]`) : undefined;
          (shape ?? area.current)?.focus({ preventScroll: true });
        }} />}
      {!p.present&&!p.sceneFrame&&!edit&&p.tool==='select'&&selected?.kind==='shape'&&!selected.locked&&<QuickStepLayer
        board={shown} current={p.current} source={selected} kind={p.brush.shape}
        style={preferredStepStyle.current??stepStyle(shown.items.find(i=>i.kind==='edge'&&(i.to===selected.id||i.from===selected.id)) as import('./model').Edge|undefined)}
        z={z} tx={tx} ty={ty} focus={()=>area.current?.querySelector<SVGGElement>(`[data-item="${CSS.escape(selected.id)}"]`)?.focus()}
        commit={result=>{preferredStepStyle.current=stepStyle(result.edge);if(result.board!==p.current())p.change(result.board);
          if(result.shape){const created=result.shape;p.select(created.id);requestAnimationFrame(()=>begin(created));}
          else{p.select(result.edge.id);area.current?.focus();}}}/>}
    </div>
  );
}
