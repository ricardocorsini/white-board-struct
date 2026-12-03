import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  CircleHelp,
  Eraser,
  Expand,
  FileUp,
  GitFork,
  Grid2X2,
  Hand,
  Highlighter,
  ImagePlus,
  Minus,
  MousePointer2,
  Network,
  Pencil,
  Play,
  Plus,
  Redo2,
  Save,
  Trash2,
  Type,
  Undo2,
  X,
  ArrowUpRight,
  Check,
  Pipette,
  PenLine,
  CopyPlus,
  Group,
  Ungroup,
  Lock,
  LockOpen,
  ListTree,
  ListOrdered,
  BookmarkPlus,
  LassoSelect,
  StickyNote,
  SquareFunction,
  Map as MapIcon,
  Search,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DesktopOpen } from './DesktopOpen';
import {shapeGeometry} from './shapes';
import { branchCommandKeys, commandTarget, descendants, moveBranch } from './map-branches';
import type { BranchCommand, Placement, TopicCommand } from './map-branches';
import { findMapTopics, mapLevels, projectMap, setMapDepth, topicPath, visibleAncestor } from './map-visibility';
import { BranchPlacementDialog } from './BranchPlacementDialog';
import { placementNames } from './map-placement';
import type { PlacementAction } from './map-placement';
import { MapLayoutDialog } from './MapLayoutDialog';
import { BoardCanvas } from './BoardCanvas';
import {FlowReviewPanel} from './FlowReviewPanel';
import {FlowLayoutDialog} from './FlowLayoutDialog';
import {FlowEditDialog} from './FlowEditDialog';
import type {FlowEdit} from './FlowEditDialog';
import { MapFlowDialog } from './MapFlowDialog';
import type { MapFlowRequest } from './MapFlowDialog';
import {TemplateGallery,SaveTemplateDialog} from './TemplateGallery';
import {insertTemplate,rightOfContent} from './template-model';
import { BoardMinimap } from './BoardMinimap';
import type { ViewSize } from './minimap';
import {BoardSearch} from './BoardSearch';
import {locateTarget} from './board-search';
import type {SearchTarget} from './board-search';
import { BoardScenesPanel, SceneTitleDialog } from './BoardScenes';
import type { ScenePrompt } from './BoardScenes';
import { SceneFrameCoordinates, SceneFrameToolbar } from './SceneFrameControls';
import { ScenePresentation } from './ScenePresentation';
import { LaserButton, PresentationLaser } from './PresentationLaser';
import { AnnotationControls, AnnotationExitDialog } from './PresentationAnnotations';
import { appendAnnotations, createAnnotations, recordAnnotations, undoAnnotations } from './presentation-annotations';
import type { AnnotationHistory, PresentationTool } from './presentation-annotations';
import { presentationCommand, presentationStart, presentationTarget } from './presentation';
import type { PresentationCommand } from './presentation';
import { addBoardScene, moveBoardScene, removeBoardScene, renameBoardScene, updateBoardSceneRect } from './board-scenes';
import { OutlinePasteDialog } from './OutlinePasteDialog';
import { TopicOutline, focusOutlineTopic } from './TopicOutline';
import { insertOutline } from './map-outline';
import type { OutlineRow } from './map-outline';
import type { Brush, CanvasActions } from './BoardCanvas';
import { TextBoxControls } from './TextBoxControls';
import type { TextBoxStyle } from './text-box';
import { NotePapers } from './NotePapers';
import { noteDefaultSize } from './notes';
import {
  appendMindMapTopic, colors, createMindMap, defaultMarkerOpacity, findDirectionalMindMapTopic, insertMindMapSibling,
  isMindMapDirection, MAX_MIND_MAP_LABEL, MAX_MIND_MAP_TOPICS, removeItems, renameMindMapTopic, uid, minMapFitZoom,
} from './model';
import type { Board, BoardScene, Bounds, Camera, Ink, MindMap, Note, Point, ShapeKind, Tool } from './model';
import { groupItems, groupOf, moveItems, setLocked, ungroupItems, unlockedIds, withGroups } from './groups';
import { arrange, arrangeLabels, arrangementUnits } from './arrange';
import type { ArrangeAction } from './arrange';
import { appearance } from './background';
import { BackgroundDialog } from './BackgroundDialog';
import { EquationDialog } from './EquationDialog';
import { PictureDialog } from './PictureDialog';
import { PdfImportDialog } from './PdfImportDialog';
import { insertPdfPages } from './pdf-import';
import type { PreparedPdfPage } from './pdf-import';
import type { Picture } from './model';
import type { Equation } from './model';

import { rulerAngle } from './ruler';
import type { Ruler } from './ruler';
import { reorderStack, stackingLabels } from './stacking';
import type { StackAction } from './stacking';
import { createHistory, hasUnsavedContent, markSaved, record, step } from './history';
import type { BoardHistory } from './history';
import { DraftWriter } from './recovery';
import type { DraftStatus } from './recovery';
import { checkBoardCapacity, filename, MAX_ITEMS, pack, remainingImageBytes } from './archive';
import { FileProblem, writeCopy } from './file-conflicts';
import { FileConflictDialog } from './FileConflictDialog';
import { ExportDialog } from './ExportDialog';
import type { MapRelation } from './model';
import { createMapRelation, removeRelationsForTopics, reverseMapRelation } from './map-relations';
import type { FileConflict } from './FileConflictDialog';
import { exportPackage, importPackage, openWorkspace } from './storage';
import type { OpenBoard, Workspace } from './storage';
import { thumbnail } from './scene';
import { IconButton, Mark, Modal, OpenFileButton, errorMessage } from './ui';
import { PresetManager } from './PresetManager';
import { readFingerDrawing, saveFingerDrawing } from './pen-input';
import { readPresets, savePresets } from './presets';
import type { Preset } from './presets';
import { PresentationPreset, PresetSample } from './PresetSample';

type Destination = 'library' | 'close' | OpenBoard;
type FileOperation = 'read' | 'write' | 'leave' | null;
type TopicPrompt =
  | { kind: 'create'; at: Point }
  | { kind: TopicCommand; mapId: string; topicId: string; label: string };
type OutlinePaste = { text: string } & (
  { mapId: string; topicId: string } | { at: Point }
);
type SceneFrameEdit = { scene?: BoardScene; rect?: Bounds; pan: boolean; camera: Camera };
type PresentationView = { sceneId?: string; following: boolean };
type PresentationOrigin = { camera: Camera; requestedFullscreen: boolean; sawFullscreen: boolean };
const sceneFrameMargin = 40;
const topicTitles = {
  create: 'Criar mapa mental',
  append: 'Adicionar ramo',
  above: 'Criar irmão acima',
  below: 'Criar irmão abaixo',
  rename: 'Renomear tópico',
};

function TopicDialog({ prompt, onClose, onConfirm }: {
  prompt: TopicPrompt;
  onClose: () => void;
  onConfirm: (label: string) => void;
}) {
  const [label, setLabel] = useState(prompt.kind === 'rename' ? prompt.label : '');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  const title = topicTitles[prompt.kind];
  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="copy-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (label.trim()) onConfirm(label.trim());
        }}
      >
        <label htmlFor="mind-map-topic-name">Nome do tópico</label>
        {prompt.kind === 'append' && <p>Ramo de {prompt.label}</p>}
        {(prompt.kind === 'above' || prompt.kind === 'below') && <p>
          {prompt.kind === 'above' ? 'Acima de' : 'Abaixo de'} {prompt.label}
        </p>}
        <div>
          <textarea
            id="mind-map-topic-name"
            ref={field}
            value={label}
            rows={3}
            maxLength={MAX_MIND_MAP_LABEL}
            required
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              if (!e.repeat && label.trim()) e.currentTarget.form?.requestSubmit();
            }}
          />
        </div>
        <footer className="modal-buttons">
          <button className="btn secondary" type="button" onClick={onClose}>Cancelar</button>
          <button className="btn primary" type="submit" disabled={!label.trim()}>{title}</button>
        </footer>
      </form>
    </Modal>
  );
}

type RelationEndpoint = { mapId: string; topicId: string };
function MapRelationsDialog({ maps, relations, initial, onClose, onChange }: {
  maps: MindMap[]; relations: MapRelation[]; initial: RelationEndpoint;
  onClose: () => void; onChange: (relations: MapRelation[]) => void;
}) {
  const encode = (endpoint: RelationEndpoint) => JSON.stringify(endpoint);
  const endpoints = maps.flatMap(map => map.topics.map(topic => ({ mapId: map.id, topicId: topic.id,
    label: `${map.topics.find(value => value.id === map.rootId)?.label ?? 'Mapa'} — ${topic.label}` })));
  const [from, setFrom] = useState(encode(initial));
  const [to, setTo] = useState(encode(endpoints.find(value => value.mapId !== initial.mapId || value.topicId !== initial.topicId) ?? initial));
  const [label, setLabel] = useState('');
  const [editing, setEditing] = useState<string>();
  const [route, setRoute] = useState<MapRelation['route']>('curve');
  const [startTip, setStartTip] = useState<MapRelation['startTip']>('none');
  const [endTip, setEndTip] = useState<MapRelation['endTip']>('arrow');
  const [fromPort, setFromPort] = useState<MapRelation['fromPort']>('auto');
  const [toPort, setToPort] = useState<MapRelation['toPort']>('auto');
  const endpoint = (value: string) => JSON.parse(value) as RelationEndpoint;
  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!label.trim() || from === to) return;
    const a = endpoint(from), b = endpoint(to);
    if (editing) {
      onChange(relations.map(relation => relation.id === editing ? { ...relation, fromMapId: a.mapId,
        fromTopicId: a.topicId, toMapId: b.mapId, toTopicId: b.topicId, label: label.trim(), route, startTip, endTip, fromPort, toPort } : relation));
    } else onChange([...relations, { ...createMapRelation(a, b, label), route, startTip, endTip, fromPort, toPort }]);
    setEditing(undefined); setLabel('');
  }
  function edit(relation: MapRelation) {
    setEditing(relation.id); setFrom(encode({ mapId: relation.fromMapId, topicId: relation.fromTopicId }));
    setTo(encode({ mapId: relation.toMapId, topicId: relation.toTopicId })); setLabel(relation.label);
    setRoute(relation.route ?? 'straight'); setStartTip(relation.startTip ?? 'none'); setEndTip(relation.endTip ?? 'arrow');
    setFromPort(relation.fromPort ?? 'auto'); setToPort(relation.toPort ?? 'auto');
  }
  return <Modal title="Relações entre tópicos" onClose={onClose}>
    <form className="copy-form" onSubmit={save}>
      <label htmlFor="relation-from">Origem</label>
      <select id="relation-from" value={from} onChange={event => setFrom(event.target.value)}>
        {endpoints.map(value => <option key={`${value.mapId}:${value.topicId}`} value={encode(value)}>{value.label}</option>)}
      </select>
      <label htmlFor="relation-to">Destino</label>
      <select id="relation-to" value={to} onChange={event => setTo(event.target.value)}>
        {endpoints.map(value => <option key={`${value.mapId}:${value.topicId}`} value={encode(value)}>{value.label}</option>)}
      </select>
      <label htmlFor="relation-label">Significado da relação</label>
      <input id="relation-label" value={label} maxLength={2000} required onChange={event => setLabel(event.target.value)} />
      <label htmlFor="relation-route">Traçado</label>
      <select id="relation-route" value={route ?? 'straight'} onChange={event => setRoute(event.target.value as MapRelation['route'])}>
        <option value="straight">Reto</option><option value="orthogonal">Ortogonal</option><option value="curve">Curvo</option>
      </select>
      <label htmlFor="relation-start-tip">Ponta inicial</label>
      <select id="relation-start-tip" value={startTip ?? 'none'} onChange={event => setStartTip(event.target.value as MapRelation['startTip'])}>
        <option value="none">Sem seta</option><option value="arrow">Seta</option>
      </select>
      <label htmlFor="relation-end-tip">Ponta final</label>
      <select id="relation-end-tip" value={endTip ?? 'arrow'} onChange={event => setEndTip(event.target.value as MapRelation['endTip'])}>
        <option value="none">Sem seta</option><option value="arrow">Seta</option>
      </select>
      <label htmlFor="relation-from-port">Porta inicial</label>
      <select id="relation-from-port" value={fromPort ?? 'auto'} onChange={event => setFromPort(event.target.value as MapRelation['fromPort'])}>
        <option value="auto">Automática</option><option value="north">Superior</option><option value="east">Direita</option><option value="south">Inferior</option><option value="west">Esquerda</option>
      </select>
      <label htmlFor="relation-to-port">Porta final</label>
      <select id="relation-to-port" value={toPort ?? 'auto'} onChange={event => setToPort(event.target.value as MapRelation['toPort'])}>
        <option value="auto">Automática</option><option value="north">Superior</option><option value="east">Direita</option><option value="south">Inferior</option><option value="west">Esquerda</option>
      </select>
      <footer className="modal-buttons">
        <button className="btn secondary" type="button" onClick={() => { setEditing(undefined); setLabel(''); }}>Limpar</button>
        <button className="btn primary" type="submit" disabled={!label.trim() || from === to}>{editing ? 'Salvar relação' : 'Criar relação'}</button>
      </footer>
    </form>
    <ul aria-label="Relações existentes">
      {relations.map(relation => {
        const fromLabel = endpoints.find(value => value.mapId === relation.fromMapId && value.topicId === relation.fromTopicId)?.label ?? relation.fromTopicId;
        const toLabel = endpoints.find(value => value.mapId === relation.toMapId && value.topicId === relation.toTopicId)?.label ?? relation.toTopicId;
        return <li key={relation.id}>{fromLabel} → {toLabel}: {relation.label}
          <button type="button" onClick={() => edit(relation)}>Editar</button>
          <button type="button" aria-label={`Inverter ${relation.label}`} onClick={() => onChange(relations.map(value => value.id === relation.id ? reverseMapRelation(value) : value))}>Inverter</button>
          <button type="button" aria-label={`Apagar ${relation.label}`} onClick={() => onChange(relations.filter(value => value.id !== relation.id))}>Apagar</button>
        </li>;
      })}
    </ul>
    <div className="modal-buttons"><button className="btn secondary" onClick={onClose}>Fechar</button></div>
  </Modal>;
}
const editedTitle = (value: string, original: string) =>
  value === original ? original : value.trim() || 'Quadro sem título';
const tools: { id: Tool | 'image'; name: string; key: string; icon: LucideIcon }[] = [
  { id: 'select', name: 'Selecionar', key: 'V', icon: MousePointer2 },
  { id: 'hand', name: 'Mover quadro', key: 'H', icon: Hand },
  { id: 'pen', name: 'Caneta', key: 'P', icon: Pencil },
  { id: 'marker', name: 'Marca-texto', key: 'M', icon: Highlighter },
  { id: 'eraser', name: 'Borracha', key: 'E', icon: Eraser },
  { id: 'text', name: 'Texto', key: 'T', icon: Type },
  { id: 'equation', name: 'Equação', key: 'Q', icon: SquareFunction },
  { id: 'note', name: 'Nota adesiva', key: 'N', icon: StickyNote },
  { id: 'shape', name: 'Fluxograma', key: 'F', icon: Network },
  { id: 'mind-map', name: 'Mapa mental', key: 'G', icon: GitFork },
  { id: 'image', name: 'Inserir imagem', key: 'I', icon: ImagePlus },
];
const hints: Record<Tool, string> = {
  select: 'Clique para selecionar, Shift+clique para acrescentar e arraste para mover',
  hand: 'Arraste para navegar pelo quadro',
  pen: 'Arraste para desenhar',
  marker: 'Arraste para destacar',
  eraser: 'Passe sobre um objeto para apagá-lo',
  text: 'Clique onde deseja escrever',
  equation: 'Clique para inserir uma equação editável',
  note: 'Clique para inserir uma nota e escrever',
  shape: 'Clique para posicionar a forma',
  connect: 'Selecione duas formas para conectá-las',
  'mind-map': 'Clique para posicionar o tema central',
};
const figureTools: { id: ShapeKind | 'connect'; name: string }[] = [
  { id: 'process', name: 'Processo' },
  { id: 'decision', name: 'Decisão' },
  { id: 'terminal', name: 'Início / fim' },
  { id: 'input-output', name: 'Entrada/Saída' },
  { id: 'document', name: 'Documento' },
  { id: 'connect', name: 'Conectar' },
];
export function Editor({
  initial,
  space,
  onOpen,
  onWorkspace,
  onBack,
  notice,
}: {
  initial: OpenBoard;
  space: Workspace;
  onOpen: (next: OpenBoard) => void;
  onWorkspace: (space: Workspace) => void;
  onBack: () => void;
  notice: (s: string) => void;
}) {
  const [timeline, setTimeline] = useState(() =>
    createHistory(initial.board, initial.recovery || (initial.imported && !initial.entry) ? null : initial.board),
  );
  const latest = useRef(timeline);
  const board = timeline.present;
  const [camera, setCameraState] = useState(initial.camera),
    cam = useRef(camera);
  const [viewSize, setViewSize] = useState<ViewSize>({ w: 1000, h: 600 });
  const [flowReviewOpen,setFlowReviewOpen]=useState(false);
  const [flowLayout,setFlowLayout]=useState<{board:Board;selected:string[]}>();
  const [mapFlow,setMapFlow]=useState<MapFlowRequest>();
  const [flowEdit,setFlowEdit]=useState<FlowEdit>();
  const [modelSave,setModelSave]=useState<Board>(),[modelGallery,setModelGallery]=useState(false);
  const [placingModel,setPlacingModel]=useState<{board:Board;title:string;at:Point}>();
  const [minimapOpen, setMinimapOpen] = useState(false);
  const minimapButton = useRef<HTMLButtonElement>(null);
  const [entry, setEntry] = useState(initial.entry),
    file = useRef(initial.entry);
  const [tool, setTool] = useState<Tool>('pen'),
    [lasso, setLasso] = useState(false),
    [brush, setBrush] = useState<Brush>({
      color: colors[1][1], width: 4, size: 30, shape: 'process', markerOpacity: defaultMarkerOpacity, tip: 'none',
    });
  const [noteStyle, setNoteStyle] = useState<Pick<Note, 'paper' | 'size'>>({ paper: 'yellow', size: noteDefaultSize });
  const [presets, setPresets] = useState<Preset[]>(readPresets),
    [presetsOpen, setPresetsOpen] = useState(false),
    [lastPresetId, setLastPresetId] = useState<string>();
  const [drawWithFinger, setDrawWithFinger] = useState(readFingerDrawing);
  const [equationEdit,setEquationEdit] = useState<{ at: Point; equation?: Equation }>();
  const [pictureEdit,setPictureEdit]=useState<Picture>();
  const [pdfImport, setPdfImport] = useState<{ file: File; availableBytes: number; availableItems: number }>();
  const pdfInput = useRef<HTMLInputElement>(null);

  const [ruler, setRuler] = useState<Ruler | null>(null);

  const [eraser, setEraser] = useState<{ mode: 'object' | 'segment'; diameter: number }>({ mode: 'object', diameter: 24 });
  const activePreset = presets.find(p => p.id === lastPresetId && p.tool === tool &&
    p.color === brush.color && p.width === brush.width &&
    (p.tool === 'pen' ? p.tip === brush.tip : p.opacity === brush.markerOpacity));
  const [selection, setSelection] = useState<string[]>([]),
    [selectedTopic, setSelectedTopic] = useState<string>(),
    [help, setHelp] = useState(false);
  const [backgroundOpen, setBackgroundOpen] = useState(false);
  const snap = !!board.snap;
  const [presentation, setPresentation] = useState<PresentationView>();
  const [presentationTool, setPresentationTool] = useState<PresentationTool>('move');
  const [annotations, setAnnotations] = useState(createAnnotations);
  const latestAnnotations = useRef(annotations);
  const [annotationExit, setAnnotationExit] = useState<{ error?: string }>();
  const laser = presentationTool === 'laser';
  const updateAnnotations = useCallback((next: AnnotationHistory) => {
    if (latestAnnotations.current === next) return;
    latestAnnotations.current = next;
    setAnnotations(next);
  }, []);
  const recordInk = useCallback((strokes: readonly Ink[]) => {
    updateAnnotations(recordAnnotations(latestAnnotations.current, strokes));
  }, [updateAnnotations]);
  const [selectedSceneId, setSelectedSceneId] = useState<string>();
  const presentedFrom = useRef<PresentationOrigin | null>(null);
  const presentationSurface = useRef<HTMLDivElement>(null);
  const presentationButton = useRef<HTMLButtonElement>(null);
  const present = !!presentation;
  const scenes = board.scenes ?? [];
  const selectedScene = scenes.find(scene => scene.id === selectedSceneId);
  const presentingIndex = scenes.findIndex(scene => scene.id === presentation?.sceneId);
  const presentingScene = scenes[presentingIndex];
  const [mode, setMode] = useState<'focus' | 'search' | null>(null);
  const [targetTopic, setTargetTopic] = useState<{ mapId: string; topicId: string }>();
  const [query, setQuery] = useState('');
  const prior = useRef<{ camera: Camera; selected: string[]; topic?: string; tool: Tool } | null>(null);
  const [boardSearchOpen,setBoardSearchOpen]=useState(false),[searchFocusToken,setSearchFocusToken]=useState(0);
  const [boardSearchHit,setBoardSearchHit]=useState<SearchTarget>(),[searchFlash,setSearchFlash]=useState<SearchTarget>();
  const searchPrior=useRef<{camera:Camera;selected:string[];tool:Tool}|undefined>(undefined);
  const searchTimer=useRef<number|undefined>(undefined);
  const searchProjection=useMemo(()=>boardSearchHit?locateTarget(board,boardSearchHit)?.projected:undefined,[board,boardSearchHit]);
  useEffect(()=>()=>{window.clearTimeout(searchTimer.current);},[]);
  const maps = useMemo(() => board.items.filter(i => i.kind === 'mind-map'), [board.items]);
  const targetMap = maps.find(m => m.id === targetTopic?.mapId);
  const projected = useMemo(() => targetMap && targetTopic && projectMap(targetMap,
    mode === 'focus' ? targetTopic.topicId : undefined, mode === 'search' ? targetTopic.topicId : undefined),
    [mode, targetMap, targetTopic]);
  const results = useMemo(() => findMapTopics(maps, query), [maps, query]);
  const [placement, setPlacement] = useState<PlacementAction>();
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [outlineId, setOutlineId] = useState<string>();
  const [outlinePaste, setOutlinePaste] = useState<OutlinePaste>();
  const [exportDoc, setExportDoc] = useState<{ board: Board; selected: string[] }>();
  const [scenesOpen, setScenesOpen] = useState(false);
  const [scenePrompt, setScenePrompt] = useState<ScenePrompt>();
  const [sceneFrame, setSceneFrame] = useState<SceneFrameEdit>();
  const [sceneCoordinates, setSceneCoordinates] = useState<Bounds>();
  const scenesButton = useRef<HTMLButtonElement>(null);
  const outlineTree = useRef<HTMLDivElement>(null);
  const [topicPrompt, setTopicPrompt] = useState<TopicPrompt | null>(null);
  const [relationsOpen, setRelationsOpen] = useState(false);
  const [exit, setExit] = useState<Destination | null>(null),
    [busy, setBusy] = useState<FileOperation>(null),
    lock = useRef<FileOperation>(null);
  const [conflict, setConflict] = useState<FileConflict | null>(null);
  const [copyName, setCopyName] = useState('');
  const [conflictError, setConflictError] = useState('');
  const [title, setTitle] = useState(board.title),
    input = useRef<HTMLInputElement>(null),
    imageInput = useRef<HTMLInputElement>(null);
  const canvas = useRef<CanvasActions>(null);
  const frameActive = !!sceneFrame;
  const frameSceneSource = sceneFrame?.scene;
  useLayoutEffect(() => {
    if (!frameActive) return;
    if (frameSceneSource) canvas.current?.frameScene(frameSceneSource.rect, sceneFrameMargin);
    else canvas.current?.focus();
  }, [frameActive, frameSceneSource]);
  const selectTool = useRef<HTMLButtonElement>(null);
  const requestedTopicFocus = useRef<{ mapId: string; topicId: string } | null>(null);
  useEffect(() => {
    const focus = requestedTopicFocus.current;
    if (topicPrompt || outlinePaste || !focus) return;
    requestedTopicFocus.current = null;
    canvas.current?.focusTopic(focus.mapId, focus.topicId);
  }, [board, topicPrompt, outlineId, outlinePaste]);
  const [canvasPending, setCanvasPending] = useState(false);
  const [draftStatus, setDraftStatus] = useState<DraftStatus>(
    initial.recovery ? { kind: 'saved', time: initial.recovery.updatedAt } : { kind: 'idle' },
  );
  const [writer] = useState(() => new DraftWriter(space.id, space.drafts, initial.recovery, () => {
    const history = latest.current;
    let document = canvas.current?.snapshot() ?? history.present;
    const name = editedTitle(input.current?.value ?? document.title, document.title);
    if (document.title !== name) document = { ...document, title: name };
    if (!hasUnsavedContent({ ...history, present: document })) return null;
    return {
      board: document, camera: prior.current?.camera ?? presentedFrom.current?.camera ?? cam.current,
      entry: file.current, libraryId: initial.libraryId,
      origin: file.current?.name ?? initial.origin ?? 'Quadro novo',
    };
  }, setDraftStatus));
  useEffect(() => {
    if (initial.imported && !initial.recovery) writer.schedule();
    const onHidden = () => {
      if (document.visibilityState === 'hidden' && writer.scheduled) void writer.flush();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      writer.dispose();
    };
  }, [writer, initial]);
  const current = useCallback(() => latest.current.present, []);
  const update = useCallback((next: BoardHistory) => {
    if (next !== latest.current) {
      const edited = next.present !== latest.current.present;
      latest.current = next;
      setTimeline(next);
      if (edited) writer.schedule();
    }
  }, [writer]);
  const change = useCallback((next: Board) => update(record(latest.current, next)), [update]);
  const changeRelations = useCallback((relations: MapRelation[]) => {
    const b = current();
    change({ ...b, mapRelations: relations.length ? relations : undefined });
  }, [change, current]);
  const onCamera = useCallback((next: Camera) => {
    cam.current = next;
    setCameraState(next);
    if (!presentedFrom.current && (writer.hasWork || hasUnsavedContent(latest.current))) writer.schedule();
  }, [writer]);
  const onCanvasCamera = useCallback((next: Camera, source?: 'presentation-fit') => {
    const before = cam.current;
    onCamera(next);
    if (presentedFrom.current && source !== 'presentation-fit' &&
        (next.x !== before.x || next.y !== before.y || next.zoom !== before.zoom))
      setPresentation(previous => previous?.following ? { ...previous, following: false } : previous);
  }, [onCamera]);
  const selectedIds = useMemo(() => new Set(selection), [selection]);
  const chosen = useMemo(() => board.items.filter(i => selectedIds.has(i.id)), [board.items, selectedIds]);
  const item = chosen.length === 1 ? chosen[0] : undefined;
  const members = chosen.filter((i) => i.kind !== 'edge');
  const anyLocked = members.some((i) => i.locked);
  const editable = item && item.kind !== 'edge' && !item.locked ? item : undefined;
  const activeCaption = (tool === 'select' || tool === 'text') && editable?.kind === 'text' ? editable : undefined;
  const activeNote = tool === 'select' && editable?.kind === 'note' ? editable : undefined;
  const wholeGroup = groupOf(board, selection);
  const canGroup = members.length >= 2 && !anyLocked && !wholeGroup;
  const canUngroup = members.some((i) => i.group) && !anyLocked;
  const topic = item?.kind === 'mind-map'
    ? item.topics.find((topic) => topic.id === selectedTopic) ?? item.topics.find((topic) => topic.id === item.rootId)
    : undefined;
  const outlineMap = !present && item?.kind === 'mind-map' && item.id === outlineId ? item : undefined;
  const minimapAvailable = !present && !mode && !outlineMap && !sceneFrame;
  const shownOutline = outlineMap && (projected?.id === outlineId ? projected : outlineMap);
  const outlineTopicId = shownOutline && visibleAncestor(shownOutline, topic?.id ?? shownOutline.rootId);
  const pasteMap = outlinePaste && 'mapId' in outlinePaste ? maps.find(map => map.id === outlinePaste.mapId) : undefined;
  const blockedTargets = useMemo(() => item?.kind === 'mind-map' && topic ? descendants(item, topic.id) : new Set<string>(), [item, topic]);
  const pending = canvasPending || editedTitle(title, board.title) !== board.title;
  const dirty = useMemo(() => hasUnsavedContent(timeline), [timeline]) || pending;
  const hasPendingInput = useCallback(() => {
    const original = current().title;
    return !!canvas.current?.hasPending() ||
      editedTitle(input.current?.value ?? original, original) !== original;
  }, [current]);
  function applyTitle() {
    const b = current();
    const value = editedTitle(input.current?.value ?? b.title, b.title);
    setTitle(value);
    if (value !== b.title) change({ ...b, title: value });
  }
  function flush() {
    canvas.current?.finish();
    applyTitle();
  }
  function captureScene() {
    flush();
    const rect = canvas.current?.captureView();
    if (rect) setScenePrompt({ kind: 'capture', rect });
    else notice('Não foi possível capturar esta vista. Ajuste o enquadramento do quadro.');
  }
  function startSceneFrame(scene?: BoardScene) {
    flush();
    canvas.current?.cancel();
    setScenesOpen(false);
    setSceneFrame({ scene, rect: scene?.rect, pan: false, camera: cam.current });
  }
  function endSceneFrame(restoreCamera = false) {
    if (!sceneFrame) return;
    canvas.current?.cancel();
    if (restoreCamera) onCamera(sceneFrame.camera);
    setSceneFrame(undefined);
    setScenesOpen(true);
  }
  function changeSceneFrame(rect: Bounds) {
    setSceneFrame(previous => previous ? { ...previous, rect } : undefined);
  }
  function openSceneCoordinates() {
    const rect = sceneFrame?.rect ?? canvas.current?.captureView();
    if (rect) setSceneCoordinates(rect);
  }
  function confirmSceneFrame() {
    if (!sceneFrame?.rect) return;
    if (!sceneFrame.scene) {
      setScenePrompt({ kind: 'capture', rect: sceneFrame.rect });
      return;
    }
    change(updateBoardSceneRect(current(), sceneFrame.scene.id, sceneFrame.rect));
    endSceneFrame();
  }
  function saveScene(title: string) {
    if (!scenePrompt) return;
    const b = current();
    change(scenePrompt.kind === 'capture'
      ? addBoardScene(b, title, scenePrompt.rect)
      : renameBoardScene(b, scenePrompt.scene.id, title));
    setScenePrompt(undefined);
    if (scenePrompt.kind === 'capture' && sceneFrame) endSceneFrame();
  }
  function closeScenes() {
    setScenesOpen(false);
    scenesButton.current?.focus({ preventScroll: true });
  }
  function openPdf(file: File) {
    if (present || busy || sceneFrame || mode || outlineMap) return;
    try {
      flush();
      const base = current();
      setPdfImport({ file, availableBytes: remainingImageBytes(base), availableItems: MAX_ITEMS - base.items.length });
    } catch (error) { notice(errorMessage(error)); }
  }
  function finishPdfImport(pages: PreparedPdfPage[], budget: number) {
    if (!pdfImport) return;
    const next = insertPdfPages(current(), pdfImport.file.name, pages, cam.current, budget);
    change(next.board);
    if (boardSearchOpen) closeBoardSearch(false);
    setPlacingModel(undefined);
    setMinimapOpen(false);
    setScenesOpen(false);
    setFlowReviewOpen(false);
    setLasso(false);
    selectItem(null);
    setTool('pen');
    setSelectedSceneId(next.scenes[0].id);
    setPdfImport(undefined);
    requestAnimationFrame(() => canvas.current?.frameScene(next.scenes[0].rect, sceneFrameMargin));
    notice(pages.length === 1 ? 'Página importada como fundo de uma cena.' : `${pages.length} páginas importadas como fundos de cenas.`);
  }
  function closeMinimap() {
    setMinimapOpen(false);
    minimapButton.current?.focus({ preventScroll: true });
  }
  function locateScene(scene: BoardScene) {
    flush();
    setSelectedSceneId(scene.id);
    setScenesOpen(false);
    canvas.current?.frameScene(scene.rect);
  }
  function history(forward = false) {
    canvas.current?.cancel();
    const next = step(latest.current, forward ? 'redo' : 'undo');
    if (next === latest.current) return;
    const topicHadFocus = document.activeElement?.hasAttribute('data-topic');
    update(next);
    setTitle(next.present.title);
    let restored = selection.length === 1 ? next.present.items.find((item) => item.id === selection[0]) : undefined;
    if (selectedTopic && !(restored?.kind === 'mind-map' && restored.topics.some(t => t.id === selectedTopic))) {
      const owners = next.present.items.filter(i => i.kind === 'mind-map' && i.topics.some(t => t.id === selectedTopic));
      if (owners.length === 1) restored = owners[0];
    }
    if (restored?.kind === 'mind-map') {
      const requested = visibleAncestor(restored, selectedTopic ?? restored.rootId);
      if (topicHadFocus) requestedTopicFocus.current = { mapId: restored.id, topicId: requested };
      selectItem(restored.id, requested);
    } else selectItem(restored?.kind === 'text' || restored?.kind === 'note' ? restored.id : null);
  }
  function activate(next: Tool | 'image') {
    setPlacingModel(undefined);
    canvas.current?.finish();
    if (next !== 'select') setLasso(false);
    if (next === 'image') {
      imageInput.current?.click();
      return;
    }
    setTool(next);
    if (next !== 'select') {
      setSelection([]);
      setOutlineId(undefined);
    }
  }
  function placeModel(at:Point){
    if(!placingModel)return;
    try{const base=current(),next=insertTemplate(base,placingModel.board,at),ids=new Set(base.items.map(i=>i.id));
      change(next);setSelection(next.items.filter(i=>!ids.has(i.id)).map(i=>i.id));setPlacingModel(undefined);setTool('select');requestAnimationFrame(()=>canvas.current?.focus());
    }catch(e){notice(errorMessage(e))}
  }
  function applyPreset(preset: Preset) {
    canvas.current?.finish();
    if (!present) selectItem(null);
    setBrush(current => ({
      ...current, color: preset.color, width: preset.width,
      ...(preset.tool === 'pen' ? { tip: preset.tip } : { markerOpacity: preset.opacity }),
    }));
    setTool(preset.tool);
    setLastPresetId(preset.id);
  }
  function updatePresets(next: Preset[]) {
    setPresets(savePresets(next));
  }
  // Selecting any member of a group selects the whole group.
  function selectItem(id: string | null, topicId?: string) {
    if (outlineId && outlineId !== id) setOutlineId(undefined);
    setSelection(id ? withGroups(current(), [id]) : []);
    setSelectedTopic(topicId);
  }
  function selectMany(ids: string[]) {
    setOutlineId(undefined);
    setSelection(withGroups(current(), ids));
    setSelectedTopic(undefined);
  }
  function toggleItem(id: string) {
    const b = current(), group = new Set(withGroups(b, [id]));
    setSelection(selection.includes(id)
      ? selection.filter((n) => !group.has(n))
      : withGroups(b, [...selection, ...group]));
    setSelectedTopic(undefined);
  }
  function openOutline(map: MindMap, id: string) {
    canvas.current?.finish();
    requestedTopicFocus.current = { mapId: map.id, topicId: id };
    setOutlineId(map.id);
  }
  function closeOutline() {
    if (outlineMap && outlineTopicId)
      requestedTopicFocus.current = { mapId: outlineMap.id, topicId: outlineTopicId };
    setOutlineId(undefined);
  }
  function prepareOutlinePaste(text: string, at: Point) {
    const source = text.trim();
    const map = item?.kind === 'mind-map' && topic ? item : undefined;
    if (!source || (!map && !/[\r\n]/.test(source))) return false;
    if (map?.locked) notice('Desbloqueie o mapa para importar o roteiro.');
    else if (map && topic) setOutlinePaste({ text, mapId: map.id, topicId: topic.id });
    else setOutlinePaste({ text, at: { x: at.x, y: at.y } });
    return true;
  }
  function closeOutlinePaste() {
    if (item?.kind === 'mind-map' && topic) requestedTopicFocus.current = { mapId: item.id, topicId: topic.id };
    setOutlinePaste(undefined);
  }
  function importOutline(rows: OutlineRow[], title: string) {
    if (!outlinePaste) return;
    const b = current();
    let map: MindMap, parentId: string, addMap: boolean;
    if ('mapId' in outlinePaste) {
      const existing = b.items.find(i => i.id === outlinePaste.mapId);
      if (existing?.kind !== 'mind-map') throw new Error('O mapa de destino foi removido.');
      map = existing;
      parentId = outlinePaste.topicId;
      addMap = false;
    } else {
      map = createMindMap(outlinePaste.at, title);
      parentId = map.rootId;
      addMap = true;
    }
    const imported = insertOutline(map, parentId, rows);
    const next = { ...b, items: addMap ? [...b.items, imported.map] : b.items.map(i => i.id === map.id ? imported.map : i) };
    checkBoardCapacity(next);
    change(next);
    setOutlinePaste(undefined);
    setTool('select');
    selectItem(map.id, imported.firstId);
    requestedTopicFocus.current = { mapId: map.id, topicId: imported.firstId };
  }
  function startView(next: 'focus' | 'search') {
    setFlowReviewOpen(false);
    if(boardSearchOpen)closeBoardSearch(false);
    setScenesOpen(false);
    if (!prior.current) prior.current = { camera: cam.current, selected: selection, topic: selectedTopic, tool };
    setMode(next);
    setQuery('');
    setTool('select');
    if (next === 'focus' && item?.kind === 'mind-map' && topic) {
      setTargetTopic({ mapId: item.id, topicId: topic.id });
      canvas.current?.fit(projectMap(item, topic.id));
    } else setTargetTopic(undefined);
  }
  function endView() {
    const previous = prior.current;
    if (!previous) return;
    prior.current = null;
    setMode(null);
    setQuery('');
    setTargetTopic(undefined);
    onCamera(previous.camera);
    setTool(previous.tool);
    const map = previous.selected.length === 1 ? maps.find(m => m.id === previous.selected[0]) : undefined;
    const id = map && visibleAncestor(map, previous.topic ?? map.rootId);
    if (map) selectItem(map.id, id);
    else selectMany(previous.selected.filter(n => current().items.some(i => i.id === n)));
    if (map && id && previous.tool === 'select') requestAnimationFrame(() => canvas.current?.focusTopic(map.id, id, false));
  }
  function openBoardSearch(){
    setFlowReviewOpen(false);
    if(present||mode||outlineMap||sceneFrame)return;
    flush();
    if(!searchPrior.current)searchPrior.current={camera:{...cam.current},selected:[...selection],tool};
    setScenesOpen(false);setMinimapOpen(false);setTool('select');setBoardSearchOpen(true);setSearchFocusToken(n=>n+1);
  }
  function closeBoardSearch(restore=true){
    const previous=searchPrior.current;searchPrior.current=undefined;
    setBoardSearchOpen(false);setBoardSearchHit(undefined);setSearchFlash(undefined);window.clearTimeout(searchTimer.current);
    if(restore&&previous){onCamera(previous.camera);selectMany(previous.selected.filter(id=>current().items.some(i=>i.id===id)));setTool(previous.tool);
      requestAnimationFrame(()=>canvas.current?.focus());}
  }
  function navigateSearch(target:SearchTarget){
    const located=locateTarget(current(),target);if(!located)return;
    const b=located.box,available=Math.max(160,viewSize.w-Math.min(340,viewSize.w-24)-40);
    const zoom=Math.max(minMapFitZoom,Math.min(1.25,available*.8/Math.max(b.w,80),viewSize.h*.55/Math.max(b.h,80)));
    onCamera({x:b.x+b.w/2+(viewSize.w-available)/2/zoom,y:b.y+b.h/2,zoom});
    setBoardSearchHit(target);selectItem(target.itemId,target.topicId);setSearchFlash(target);
    window.clearTimeout(searchTimer.current);searchTimer.current=window.setTimeout(()=>setSearchFlash(undefined),1800);
  }
  function navigateFlowReview(id:string){
    const target={itemId:id},located=locateTarget(current(),target);if(!located){notice('Não foi possível enquadrar este objeto. Confira suas extremidades.');return;}
    const b=located.box,available=Math.max(160,viewSize.w-Math.min(340,viewSize.w-24)-40),zoom=Math.max(minMapFitZoom,Math.min(1.25,available*.8/Math.max(b.w,80),viewSize.h*.55/Math.max(b.h,80)));
    onCamera({x:b.x+b.w/2+(viewSize.w-available)/2/zoom,y:b.y+b.h/2,zoom});selectItem(id);setTool('select');setSearchFlash(target);window.clearTimeout(searchTimer.current);searchTimer.current=window.setTimeout(()=>setSearchFlash(undefined),1800);
  }
  useEffect(()=>{if(present)setFlowReviewOpen(false)},[present]);
  useEffect(()=>{if(present&&boardSearchOpen)closeBoardSearch(false);},[present,boardSearchOpen]);
  function applyExpansion(map: MindMap, next: MindMap, id: string) {
    if (mode === 'search') setTargetTopic(undefined);
    const b = current();
    change({ ...b, items: b.items.map(i => i.id === map.id ? next : i) });
    const visible = mode === 'focus' && targetTopic ? projectMap(next, targetTopic.topicId) : next;
    const focusId = visibleAncestor(visible, id);
    selectItem(map.id, focusId);
    requestedTopicFocus.current = { mapId: map.id, topicId: focusId };
  }
  function toggleTopic(map: MindMap, id: string) {
    if (map.locked) {
      notice('Mapa bloqueado. Desbloqueie para alterar os ramos.');
      return;
    }
    if (!map.topics.some(t => t.parentId === id)) return;
    const shown = projected?.id === map.id ? projected : map;
    const collapsed = !shown.topics.find(t => t.id === id)?.collapsed;
    applyExpansion(map, { ...map, topics: map.topics.map(t => t.id === id ? { ...t, collapsed } : t) },
      item?.id === map.id ? selectedTopic ?? id : id);
  }
  function revealRelationTopic(mapId: string, topicId: string) {
    const b = current(), map = b.items.find(candidate => candidate.id === mapId);
    if (map?.kind !== 'mind-map') return;
    if (map.locked) { notice('Mapa bloqueado. Desbloqueie para revelar o destino.'); return; }
    const path = topicPath(map, topicId);
    const expanded = new Set(path.slice(0, -1).map(value => value.id));
    const next = { ...map, topics: map.topics.map(value => expanded.has(value.id) ? { ...value, collapsed: undefined } : value) };
    change({ ...b, items: b.items.map(item => item.id === map.id ? next : item) });
    selectItem(map.id, topicId);
    requestedTopicFocus.current = { mapId: map.id, topicId };
  }
  function relocate(map: MindMap, id: string, destination: string, placement: Placement, keepSide = false) {
    if (map.locked) {
      notice('Mapa bloqueado. Desbloqueie para mover ramos.');
      return;
    }
    const next = moveBranch(map, id, destination, placement, keepSide);
    if (next === map) return;
    const b = current();
    change({ ...b, items: b.items.map(item => item.id === map.id ? next : item) });
    requestedTopicFocus.current = { mapId: map.id, topicId: id };
  }
  function runBranchCommand(map: MindMap, id: string, command: BranchCommand, inOutline = false) {
    const target = commandTarget(map, id, command, inOutline);
    if (target) relocate(map, id, target.id, target.placement, inOutline);
  }
  function promptTopic(map: MindMap, topicId: string, command: TopicCommand) {
    const reference = map.topics.find((topic) => topic.id === topicId);
    if (map.locked || !reference || (command !== 'rename' && map.topics.length >= MAX_MIND_MAP_TOPICS)) return;
    const kind = reference.parentId === null && command !== 'rename' ? 'append' : command;
    setTopicPrompt({ kind, mapId: map.id, topicId, label: reference.label });
  }
  function closeTopicPrompt() {
    if (topicPrompt && topicPrompt.kind !== 'create') {
      requestedTopicFocus.current = { mapId: topicPrompt.mapId, topicId: topicPrompt.topicId };
    }
    setTopicPrompt(null);
  }
  function confirmTopic(label: string) {
    if (!topicPrompt) return;
    const b = current();
    if (topicPrompt.kind === 'create') {
      const map = createMindMap(topicPrompt.at, label);
      change({ ...b, items: [...b.items, map] });
      selectItem(map.id, map.rootId);
      requestedTopicFocus.current = { mapId: map.id, topicId: map.rootId };
      setTool('select');
    } else {
      const { kind, mapId, topicId: referenceId } = topicPrompt;
      const map = b.items.find((item) => item.id === mapId);
      if (map?.kind !== 'mind-map' || map.locked) return closeTopicPrompt();
      const topicId = kind === 'rename' ? referenceId : uid();
      let next: MindMap;
      if (kind === 'rename') next = renameMindMapTopic(map, topicId, label);
      else if (kind === 'append') next = appendMindMapTopic(map, { id: topicId, parentId: referenceId, label });
      else next = insertMindMapSibling(map, referenceId, { id: topicId, label }, kind);
      if (next !== map) change({ ...b, items: b.items.map((item) => item.id === map.id ? next : item) });
      const focusId = next === map ? referenceId : topicId;
      selectItem(map.id, focusId);
      requestedTopicFocus.current = { mapId: map.id, topicId: focusId };
    }
    setTopicPrompt(null);
  }
  function recolor(color: string) {
    setBrush((b) => ({ ...b, color }));
    const target = activeCaption ?? (tool === 'select' ? item : undefined);
    if (target && 'color' in target && target.color !== color && !protectedItem(target.id)) {
      const b = current();
      change({ ...b, items: b.items.map(i => i.id === target.id && 'color' in i ? { ...i, color } : i) });
    }
  }
  const protectedItem = (id: string) => !unlockedIds(current(), [id]).size;
  // Locked objects stay on the board and remain selected so they can be unlocked.
  function deleteSelection() {
    const b = current(), present = b.items.filter(i => selectedIds.has(i.id)).map(i => i.id);
    if (!present.length) return;
    const removable = unlockedIds(b, present);
    if (removable.size) {
      const removedMaps = new Map(b.items.filter((i): i is MindMap => i.kind === 'mind-map' && removable.has(i.id))
        .map(map => [map.id, new Set(map.topics.map(topic => topic.id))] as const));
      change(removeRelationsForTopics(removeItems(b, removable), removedMaps));
    }
    const kept = present.filter((id) => !removable.has(id));
    setSelection(kept);
    if (kept.length) notice(removable.size
      ? `${kept.length === 1 ? 'Um objeto bloqueado foi mantido' : `${kept.length} objetos bloqueados foram mantidos`}.`
      : 'Objeto bloqueado. Desbloqueie para excluir.');
  }
  function group() {
    const b = current(), next = groupItems(b, selection);
    if (next === b) {
      notice(anyLocked ? 'Desbloqueie os objetos antes de agrupar.'
        : wholeGroup ? 'A seleção já é um grupo.'
        : 'Selecione dois ou mais objetos para agrupar. Use Shift+clique ou Ctrl+A.');
      return;
    }
    change(next);
    setSelection(withGroups(next, selection));
    setSelectedTopic(undefined);
  }
  function ungroup() {
    const b = current(), next = ungroupItems(b, selection);
    if (next === b) {
      notice(anyLocked ? 'Desbloqueie o grupo antes de desagrupar.' : 'A seleção não contém um grupo.');
      return;
    }
    change(next);
  }
  function moveInStack(action: StackAction) {
    const result = reorderStack(current(), selection, action);
    if ('board' in result) {
      change(result.board);
      return;
    }
    if (result.reason === 'locked') notice('Desbloqueie os objetos selecionados para alterar a sobreposição.');
    else if (result.reason === 'no-objects') notice('As setas ficam atrás dos objetos. Selecione um objeto para reordenar.');
    else notice(action === 'forward' || action === 'front'
      ? 'A seleção já está na frente.' : 'A seleção já está no fundo.');
  }
  function toggleLock() {
    const b = current(), next = setLocked(b, selection, !anyLocked);
    if (next === b) return;
    change(next);
    notice(anyLocked
      ? 'Desbloqueado. O objeto pode ser movido, editado e apagado.'
      : 'Bloqueado. O objeto fica no lugar ao desenhar, apagar ou usar atalhos.');
  }
  function nudge(e: KeyboardEvent) {
    const step = e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
      dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    const b = current(), next = moveItems(b, unlockedIds(b, selection), dx, dy);
    if (next !== b) change(next);
    else if (anyLocked && !e.repeat) notice('Objeto bloqueado. Desbloqueie para mover.');
  }
  function fileFailure(error: unknown, target: Workspace, operation: 'save' | 'copy') {
    if (error instanceof FileProblem) {
      if (!conflict) setCopyName(current().title + ' — cópia');
      setExit(null);
      setConflictError('');
      setConflict({ kind: error.kind, target, operation });
    } else if (conflict) {
      setConflictError(errorMessage(error));
    } else {
      notice(errorMessage(error));
    }
  }
  function openExport() {
    if (lock.current || exportDoc) return;
    flush();
    setExportDoc({ board: current(), selected: selection });
  }
  async function persist(mode: 'save' | 'copy' | 'export' = 'save', target = space): Promise<boolean> {
    if (lock.current) return false;
    flush();
    const doc = current(), view = prior.current?.camera ?? cam.current, old = file.current;
    lock.current = 'write';
    setBusy('write');
    setConflictError('');
    try {
      const preview = await thumbnail(doc).catch(() => undefined),
        bytes = pack(doc, view, preview);
      if (mode === 'export') {
        const exported = await exportPackage(filename(doc.title, doc.id), bytes);
        if (exported) notice('Cópia do quadro exportada.');
        return exported;
      }
      const name = old?.name ?? filename(doc.title, initial.libraryId ?? doc.id);
      const info = mode === 'copy'
        ? await writeCopy(target, copyName, bytes)
        : await target.write(name, bytes, old?.revision);
      file.current = info;
      setEntry(info);
      writer.setWorkspace(target.id);
      update(markSaved(latest.current, doc));
      setConflict(null);
      let preferenceError = false;
      if (target !== space) {
        onWorkspace(target);
        try { await target.remember(); } catch { preferenceError = true; }
      }
      const recovered = await writer.flush();
      const upToDate = !hasUnsavedContent(latest.current) && !hasPendingInput();
      const saved = mode === 'copy' ? `Cópia salva como ${info.name}.` : 'Quadro salvo na biblioteca.';
      notice(saved + (preferenceError ? ' Escolha a pasta novamente na próxima abertura.' : '') +
        (upToDate ? '' : ' Há alterações mais recentes por salvar.'));
      return upToDate && recovered;
    } catch (e) {
      fileFailure(e, target, mode === 'copy' ? 'copy' : 'save');
      if (mode !== 'export') await writer.flush();
      return false;
    } finally {
      lock.current = null;
      setBusy(null);
    }
  }
  async function reopenDisk() {
    if (lock.current || !conflict || !file.current) return;
    flush();
    lock.current = 'read';
    setBusy('read');
    setConflictError('');
    try {
      const disk = await conflict.target.load(file.current.name);
      const hadEdits = hasUnsavedContent(latest.current);
      if (!await writer.flush()) {
        setConflictError('A edição continua aberta. Tente novamente para guardar o rascunho antes de reabrir o arquivo.');
        return;
      }
      onWorkspace(conflict.target);
      onOpen(disk);
      notice(hadEdits ? 'Versão do disco aberta. Sua edição está nos rascunhos de recuperação.' : 'Versão do disco aberta.');
    } catch (e) {
      fileFailure(e, conflict.target, conflict.operation);
    } finally {
      lock.current = null;
      setBusy(null);
    }
  }
  async function selectFolder() {
    if (lock.current) return;
    lock.current = 'read';
    setBusy('read');
    setConflictError('');
    let chosen: Workspace | undefined;
    try {
      chosen = await openWorkspace('choose', true);
    } catch (e) {
      setConflictError(errorMessage(e));
    } finally {
      lock.current = null;
      setBusy(null);
    }
    if (!chosen) return;
    if (chosen.id === space.id) await persist(conflict?.operation ?? 'save', chosen);
    else setConflict({ kind: 'destination', target: chosen, operation: 'copy' });
  }
  async function leave(where: Destination, discard = false) {
    if (lock.current) return;
    lock.current = 'leave';
    setBusy('leave');
    const finished = await writer.flush(discard);
    lock.current = null;
    setBusy(null);
    if (!finished) { setExit(null); return; }
    if (!discard && (hasUnsavedContent(latest.current) || hasPendingInput())) {
      setExit(where);
      return;
    }
    if (where === 'close') await window.__TAURI__?.window.getCurrentWindow().destroy();
    else if (where === 'library') onBack();
    else {
      onOpen(where);
      if (where.imported) notice('Arquivo aberto. Salve para adicionar uma cópia à sua biblioteca.');
    }
  }
  function requestLeave(where: Destination) {
    flush();
    if (hasUnsavedContent(latest.current)) setExit(where);
    else void leave(where);
  }
  async function openFile(source: File) {
    if(boardSearchOpen)closeBoardSearch(false);
    if (lock.current) return;
    lock.current = 'read';
    setBusy('read');
    let next: OpenBoard | undefined;
    try {
      next = await importPackage(source);
    } catch (e) {
      notice(errorMessage(e));
    } finally {
      lock.current = null;
      setBusy(null);
    }
    if (next) requestLeave(next);
  }
  useEffect(() => {
    const needsGuard = () => lock.current === 'write' || hasUnsavedContent(latest.current) || hasPendingInput();
    function unload(e: BeforeUnloadEvent) {
      if (needsGuard()) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', unload);
    let disposed = false,
      off: (() => void) | undefined;
    window.__TAURI__?.window
      .getCurrentWindow()
      .onCloseRequested((e) => {
        if (lock.current === 'read' || lock.current === 'leave' || document.querySelector('dialog[open]')) {
          e.preventDefault();
          return;
        }
        if (needsGuard()) {
          e.preventDefault();
          setExit('close');
        } else if (writer.hasWork) {
          e.preventDefault();
          void leave('close');
        }
      })
      .then((stop) => {
        if (disposed) stop();
        else off = stop;
      })
      .catch((e) => notice(errorMessage(e)));
    return () => {
      disposed = true;
      off?.();
      window.removeEventListener('beforeunload', unload);
    };
  }, [hasPendingInput, notice, writer]);
  function startPresentation(preferred?: string) {
    if (lock.current || sceneFrame || presentedFrom.current) return;
    flush();
    canvas.current?.cancel();
    const root = document.documentElement;
    const origin: PresentationOrigin = {
      camera: cam.current, sawFullscreen: !!document.fullscreenElement,
      requestedFullscreen: !document.fullscreenElement && typeof root.requestFullscreen === 'function',
    };
    presentedFrom.current = origin;
    const sceneId = presentationStart(current().scenes ?? [], preferred ?? selectedScene?.id);
    setPresentationTool('move');
    updateAnnotations(createAnnotations());
    setAnnotationExit(undefined);
    setPresentation({ sceneId, following: !!sceneId });
    if (!origin.requestedFullscreen) return;
    try {
      void root.requestFullscreen().then(() => {
        if (presentedFrom.current === origin) {
          if (document.fullscreenElement) origin.sawFullscreen = true;
        } else if (!presentedFrom.current && document.fullscreenElement === root)
          void document.exitFullscreen?.().catch(() => {});
      }).catch(() => {});
    } catch { /* The in-window presentation is still available. */ }
  }
  const finishPresentation = useCallback(() => {
    const origin = presentedFrom.current;
    if (!origin) return;
    presentedFrom.current = null;
    canvas.current?.cancel();
    setPresentationTool('move');
    updateAnnotations(createAnnotations());
    setAnnotationExit(undefined);
    setPresentation(undefined);
    onCamera(origin.camera);
    if (origin.requestedFullscreen && document.fullscreenElement === document.documentElement)
      void document.exitFullscreen?.().catch(() => {});
    requestAnimationFrame(() => {
      if (!presentedFrom.current) presentationButton.current?.focus({ preventScroll: true });
    });
  }, [onCamera, updateAnnotations]);
  const disableLaser = useCallback(() => setPresentationTool(tool => tool === 'laser' ? 'move' : tool), []);
  const endPresentation = useCallback(() => {
    if (!presentedFrom.current) return;
    canvas.current?.finish();
    if (latestAnnotations.current.strokes.length) {
      canvas.current?.cancel();
      disableLaser();
      setAnnotationExit(previous => previous ?? {});
    } else finishPresentation();
  }, [disableLaser, finishPresentation]);
  function returnToPresentation() {
    setAnnotationExit(undefined);
    requestAnimationFrame(() => canvas.current?.focus());
  }
  function keepAnnotations() {
    const next = appendAnnotations(current(), latestAnnotations.current.strokes);
    try { checkBoardCapacity(next); } catch (error) {
      setAnnotationExit({ error: errorMessage(error) });
      return;
    }
    finishPresentation();
    change(next);
  }
  useLayoutEffect(() => {
    if (present) canvas.current?.focus();
  }, [present]);
  useEffect(() => {
    const full = () => {
      const origin = presentedFrom.current;
      if (!origin) return;
      if (document.fullscreenElement) origin.sawFullscreen = true;
      else if (origin.sawFullscreen) {
        origin.sawFullscreen = false;
        endPresentation();
      }
    };
    document.addEventListener('fullscreenchange', full);
    return () => document.removeEventListener('fullscreenchange', full);
  }, [endPresentation]);
  function selectPresentationTool(tool: PresentationTool) {
    canvas.current?.finish();
    canvas.current?.cancel();
    setPresentationTool(tool);
    canvas.current?.focus();
  }
  function toggleLaser() {
    selectPresentationTool(laser ? 'move' : 'laser');
  }
  function undoAnnotation() {
    canvas.current?.finish();
    updateAnnotations(undoAnnotations(latestAnnotations.current));
    canvas.current?.focus();
  }
  function clearAnnotations() {
    canvas.current?.finish();
    recordInk([]);
    canvas.current?.focus();
  }
  function zoomPresentation(factor: number) {
    canvas.current?.finish();
    canvas.current?.zoom(factor);
  }
  function jumpPresentation(id: string) {
    if (!current().scenes?.some(scene => scene.id === id)) return;
    canvas.current?.finish();
    setPresentation(previous => previous ? { sceneId: id, following: true } : previous);
    canvas.current?.focus();
  }
  function stepPresentation(command: PresentationCommand) {
    const route = current().scenes;
    canvas.current?.finish();
    if (!route?.length) {
      if (command === 'return') canvas.current?.fit();
      return;
    }
    setPresentation(previous => {
      if (!previous) return previous;
      const next = presentationTarget(command, route.findIndex(s => s.id === previous.sceneId), route.length);
      return next === undefined ? previous : { sceneId: route[next].id, following: true };
    });
    canvas.current?.focus();
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || help || presetsOpen || exit || conflict || topicPrompt || relationsOpen || mapFlow || outlinePaste || exportDoc || pdfImport || scenePrompt || sceneCoordinates || annotationExit || (e.target instanceof Element && e.target.closest('dialog,[data-minimap]'))) return;
      const target = e.target instanceof Element ? e.target : null,
        editing = !!target?.closest('input,textarea,select,[contenteditable=true]'),
        cmd = e.ctrlKey || e.metaKey;
      const favorite = !editing && !cmd && !e.altKey && !e.shiftKey && /^[1-3]$/.test(e.key)
        ? presets[Number(e.key) - 1] : undefined;
      if (present) {
        const letter = e.key.toLowerCase();
        if (e.key === 'Escape') {
          e.preventDefault();
          endPresentation();
        } else if (cmd && (letter === 'z' || letter === 'y' || letter === 's')) {
          e.preventDefault();
          if (letter === 'z' && !e.shiftKey && !e.altKey && !e.repeat) undoAnnotation();
        } else if (!editing && !cmd && !e.altKey) {
          if (favorite) {
            e.preventDefault();
            if (!e.repeat) applyPreset(favorite);
            return;
          }
          if (letter === 'l') {
            e.preventDefault();
            if (!e.repeat) toggleLaser();
            return;
          }
          const annotationTool = letter === 'p' ? 'pen' : letter === 'e' ? 'eraser' : letter === 'h' ? 'move' : undefined;
          if (annotationTool) {
            e.preventDefault();
            if (!e.repeat) selectPresentationTool(annotationTool);
            return;
          }
          const command = presentationCommand(e.key);
          if (command) {
            e.preventDefault();
            stepPresentation(command);
          } else if (['+', '=', '-'].includes(e.key)) {
            e.preventDefault();
            zoomPresentation(e.key === '-' ? 0.8 : 1.25);
          } else if (e.key === 'Delete' || e.key === 'Backspace') e.preventDefault();
        }
        return;
      }
      if (sceneFrame) {
        if (e.key === 'Escape') {
          e.preventDefault();
          endSceneFrame(true);
        } else if (!cmd && target?.classList.contains('drawing')) {
          if (e.key === 'Enter' && sceneFrame.rect) {
            e.preventDefault();
            confirmSceneFrame();
          } else if (['+', '=', '-'].includes(e.key)) {
            e.preventDefault();
            canvas.current?.zoom(e.key === '-' ? 0.8 : 1.25);
          }
        } else if (cmd && e.key.toLowerCase() === 's') e.preventDefault();
        return;
      }
      const focusedTopic = topic && target?.getAttribute('data-topic') === topic.id ? topic : undefined;
      if (cmd && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey) openExport();
        else void persist();
        return;
      }
      if (outlineMap && !editing && e.key === 'Escape') {
        e.preventDefault();
        closeOutline();
        return;
      }
      if (mode && e.key === 'Escape') {
        e.preventDefault();
        endView();
        return;
      }
      if(placingModel&&!editing&&(e.key==='Escape'||e.key==='Enter')){e.preventDefault();if(e.key==='Escape')setPlacingModel(undefined);else placeModel(placingModel.at);return;}
      if(flowReviewOpen&&e.key==='Escape'&&!editing){e.preventDefault();setFlowReviewOpen(false);requestAnimationFrame(()=>canvas.current?.focus());return;}
      if(boardSearchOpen&&e.key==='Escape'&&!editing){e.preventDefault();closeBoardSearch();return;}
      const historyKey = cmd && ['z', 'y'].includes(e.key.toLowerCase());
      // The stack menu changes the board, not a field with a separate edit history.
      if (editing && !(historyKey && target?.classList.contains('stack-select'))) return;
      if (favorite) {
        e.preventDefault();
        if (!e.repeat) applyPreset(favorite);
        return;
      }
      if (cmd && e.key.toLowerCase() === 'f' && !outlineMap) {
        e.preventDefault();
        if(!boardSearchOpen&&(target?.closest('[data-topic]')||mode))startView('search');else openBoardSearch();
        return;
      }
      if (e.key === 'Escape') {
        const preserveTool = canvas.current?.hasTemporaryLasso();
        canvas.current?.cancel();
        selectItem(null);
        if (!preserveTool) setTool('select');
        if (focusedTopic) {
          e.preventDefault();
          selectTool.current?.focus();
        }
        return;
      }
      if (historyKey) {
        e.preventDefault();
        history(e.shiftKey || e.key.toLowerCase() === 'y');
        return;
      }
      if (outlineMap) return;
      if (e.altKey && !cmd && !e.shiftKey && focusedTopic && item?.kind === 'mind-map' && isMindMapDirection(e.key)) {
        e.preventDefault();
        runBranchCommand(item, focusedTopic.id, branchCommandKeys[e.key]);
        return;
      }
      if (cmd && !e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        canvas.current?.finish();
        setTool('select');
        selectMany(current().items.map((i) => i.id));
        return;
      }
      if (cmd && !e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (!e.repeat && selection.length) {
          if (e.shiftKey) ungroup();
          else group();
        }
        return;
      }
      if (cmd && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        if (!e.repeat && members.length) toggleLock();
        return;
      }
      if (cmd || e.altKey) return;
      if (item?.kind === 'mind-map' && focusedTopic) {
        if (isMindMapDirection(e.key) && !e.shiftKey) {
          e.preventDefault();
          const next = findDirectionalMindMapTopic(projected?.id === item.id ? projected : item, focusedTopic.id, e.key);
          if (next) canvas.current?.focusTopic(item.id, next);
          return;
        }
        if ((e.key === 'Tab' && !e.shiftKey) || e.key === 'Enter' || e.key === 'F2') {
          e.preventDefault();
          if (e.repeat) return;
          if (item.locked) {
            notice('Mapa bloqueado. Desbloqueie para criar ou renomear tópicos.');
            return;
          }
          const command = e.key === 'Tab' ? 'append'
            : e.key === 'F2' ? 'rename'
            : e.shiftKey ? 'above' : 'below';
          promptTopic(item, focusedTopic.id, command);
          return;
        }
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (!e.repeat) deleteSelection();
        return;
      }
      if (e.key === 'Enter' && item && !target?.closest('button')) {
        e.preventDefault();
        if (item.kind !== 'edge' && item.locked) notice('Objeto bloqueado. Desbloqueie para editar.');
        else if (item.kind === 'mind-map' && topic) promptTopic(item, topic.id, 'rename');
        else canvas.current?.edit();
        return;
      }
      if (members.length && e.key.startsWith('Arrow')) {
        e.preventDefault();
        nudge(e);
        return;
      }
      if (e.key === '?') {
        setHelp(true);
        return;
      }
      if (e.key === '0') {
        canvas.current?.fit();
        return;
      }
      if (e.key === '+' || e.key === '=') {
        canvas.current?.zoom(1.25);
        return;
      }
      if (e.key === '-') {
        canvas.current?.zoom(0.8);
        return;
      }
      const shortcut = tools.find((t) => t.key === e.key.toUpperCase());
      if (shortcut) {
        e.preventDefault();
        activate(shortcut.id);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const chosenColor = activeCaption?.color ?? (tool === 'select' && item && 'color' in item ? item.color : brush.color);
  const recolorable = !!item && unlockedIds(board, [item.id]).size > 0;
  const showColor =
    ['pen', 'marker', 'text', 'shape', 'connect'].includes(tool) ||
    (tool === 'select' && item && 'color' in item && recolorable);
  const showPen = tool === 'pen' || tool === 'marker' || (tool === 'select' && editable?.kind === 'ink');
  const showNote = tool === 'note' || !!activeNote;
  const showText = tool === 'text' || !!activeCaption || showNote;
  const currentTextSize = showNote ? activeNote?.size ?? noteStyle.size : activeCaption?.size ?? brush.size;
  const textSizes = [...new Set([18, 24, 30, 40, 56, 72, currentTextSize])].sort((a, b) => a - b);
  const selectionName = topic?.label ?? (
    item?.kind === 'note' ? 'Nota adesiva' : chosen.length < 2 ? 'Seleção' : wholeGroup ? `Grupo · ${chosen.length} objetos` : `${chosen.length} objetos`
  );
  const activeName = tool === 'connect' ? 'Conector' : tools.find((t) => t.id === tool)?.name;
  const annotationControls = present && <AnnotationControls tool={presentationTool}
    canUndo={annotations.past.length > 0} hasInk={annotations.strokes.length > 0}
    onTool={selectPresentationTool} onUndo={undoAnnotation} onClear={clearAnnotations} />;
  function strokeWidth(size: number) {
    setBrush((b) => ({ ...b, width: size }));
    if (tool === 'select' && item?.kind === 'ink' && !item.locked) {
      const edited = { ...item, width: size * (item.marker ? 4 : 1) };
      const b = current();
      change({
        ...b,
        items: b.items.map((i) => (i.id === edited.id ? edited : i)),
      });
    }
  }
  function textSize(size: number) {
    if (showNote) { formatNote({ size }); return; }
    setBrush((b) => ({ ...b, size }));
    formatCaption({ size });
  }
  function formatCaption(style: TextBoxStyle & { size?: number }) {
    if (!activeCaption) return;
    canvas.current?.finish();
    const b = current();
    const caption = b.items.find(i => i.id === activeCaption.id);
    if (caption?.kind !== 'text' || caption.locked) return;
    const next = { ...caption, ...style };
    for (const key of ['width', 'align', 'bold', 'italic'] as const) if (next[key] === undefined) delete next[key];
    change({ ...b, items: b.items.map(i => i === caption ? next : i) });
  }
  function formatNote(style: Partial<typeof noteStyle>) {
    if (!activeNote) { setNoteStyle(previous => ({ ...previous, ...style })); return; }
    canvas.current?.finish();
    const b = current();
    change({ ...b, items: b.items.map(i => i.id === activeNote.id && i.kind === 'note' && !i.locked ? { ...i, ...style } : i) });
  }
  return (
    <main className={'editor' + (present ? ' presenting' : '')}>
      <DesktopOpen space={space} ready={!present && !busy && !exit && !conflict && !help && !scenePrompt && !sceneFrame && !flowEdit && !flowLayout && !mapFlow && !pdfImport} open={requestLeave} notice={notice} />
      {!present && (
        <header className="editor-header" inert={frameActive}>
          <div className="doc-identity">
            <IconButton
              label="Voltar para Meus quadros"
              onClick={() => requestLeave('library')}
              disabled={!!busy}
            >
              <ArrowLeft size={19} />
            </IconButton>
            <Mark />
            <div className="doc-title">
              <input
                ref={input}
                className="title-input"
                aria-label="Título do quadro"
                maxLength={180}
                value={title}
                onChange={(e) => { setTitle(e.target.value); writer.schedule(); }}
                onBlur={applyTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    e.currentTarget.value = current().title;
                    e.currentTarget.blur();
                    writer.schedule();
                  }
                }}
              />
              <small>
                <i className={'status-dot ' + (dirty ? 'unsaved' : '')} />
                {busy
                  ? (busy === 'read' ? 'Abrindo…' : busy === 'leave' ? 'Fechando…' : 'Gravando…')
                  : dirty
                    ? 'Alterações por salvar'
                    : entry ? 'Salvo na pasta' : 'Quadro novo'}
              </small>
            </div>
          </div>
          <div className="header-actions">
            <div className="history-buttons">
              <IconButton
                label="Desfazer"
                title="Desfazer (Ctrl+Z)"
                disabled={!timeline.past.length && !pending}
                onClick={() => history()}
              >
                <Undo2 />
              </IconButton>
              <IconButton
                label="Refazer"
                title="Refazer (Ctrl+Shift+Z)"
                disabled={!timeline.future.length}
                onClick={() => history(true)}
              >
                <Redo2 />
              </IconButton>
            </div>
            <OpenFileButton compact onFile={openFile} disabled={!!busy} />
            <IconButton label="Importar páginas de PDF" disabled={!!busy || !!mode || !!outlineMap || !!sceneFrame}
              onClick={() => pdfInput.current?.click()}><FileUp size={18} /></IconButton>
            <IconButton label="Revisar fluxo" disabled={!!busy||!!mode||!!outlineMap||!!sceneFrame} onClick={()=>{flush();if(boardSearchOpen)closeBoardSearch(false);setScenesOpen(false);setMinimapOpen(false);setTool('select');setFlowReviewOpen(true)}}><ListTree size={18}/></IconButton>
            <IconButton label="Organizar fluxo" disabled={!!busy} onClick={()=>{flush();setFlowLayout({board:current(),selected:[...selection]})}}><Network size={18}/></IconButton>
            <IconButton label="Projetar fluxo como mapa" disabled={!!busy || !board.items.some(item => item.kind === 'shape')}
              onClick={() => { flush(); setMapFlow({ kind: 'flow-to-map', board: current(), selected: [...selection] }); }}><GitFork size={18}/></IconButton>
            <IconButton label="Salvar como modelo" disabled={!!busy} onClick={()=>{canvas.current?.finish();setModelSave(current())}}><BookmarkPlus size={18}/></IconButton>
            <IconButton label="Inserir modelo" disabled={!!busy} onClick={()=>{canvas.current?.finish();setModelGallery(true)}}><CopyPlus size={18}/></IconButton>
            <IconButton label="Localizar no quadro" title="Localizar no quadro (Ctrl+F)" disabled={!!busy||present||!!mode||!!outlineMap||!!sceneFrame} onClick={openBoardSearch}><Search/></IconButton>
            <button
              className="btn quiet export-button"
              aria-label="Exportar"
              title="Exportar quadro (Ctrl+Shift+S)"
              onClick={openExport}
              disabled={!!busy}
            >
              <ArrowDownToLine /> <span>Exportar</span>
            </button>
            <button
              className="btn outline"
              ref={presentationButton}
              aria-label="Apresentar"
              title={selectedScene ? 'Apresentar a partir de ' + selectedScene.title : 'Apresentar quadro'}
              disabled={!!busy}
              onClick={() => startPresentation()}
            >
              <Play /> <span>Apresentar</span>
            </button>
            <button
              className="btn primary"
              aria-label="Salvar"
              title="Salvar quadro (Ctrl+S)"
              onClick={() => void persist()}
              disabled={!!busy}
            >
              <Save /> <span>Salvar</span>
            </button>
          </div>
        </header>
      )}
      {sceneFrame && (
        <SceneFrameToolbar title={sceneFrame.scene?.title} pan={sceneFrame.pan} hasFrame={!!sceneFrame.rect}
          onPan={() => setSceneFrame(previous => previous ? { ...previous, pan: !previous.pan } : undefined)}
          onFit={() => { if (sceneFrame.rect) canvas.current?.frameScene(sceneFrame.rect, sceneFrameMargin); }}
          onCoordinates={openSceneCoordinates} onCancel={() => endSceneFrame(true)} onConfirm={confirmSceneFrame} />
      )}
      <div className="editing-area" ref={presentationSurface} data-outline={outlineMap ? true : undefined}
        data-laser-active={present && laser ? true : undefined}>
        {flowReviewOpen&&!present&&<FlowReviewPanel board={board} selected={selection} onPick={navigateFlowReview} onClose={()=>{setFlowReviewOpen(false);requestAnimationFrame(()=>canvas.current?.focus())}}/>}
        {boardSearchOpen&&!present&&<BoardSearch board={board} focusToken={searchFocusToken} onPick={navigateSearch} onClose={()=>closeBoardSearch()}/>}
        {outlineMap && shownOutline && outlineTopicId && (
          <TopicOutline
            map={outlineMap} shown={shownOutline} topicId={outlineTopicId} tree={outlineTree}
            onSelect={id => { if (id !== selectedTopic) setSelectedTopic(id); }}
            onEdit={command => promptTopic(outlineMap, outlineTopicId, command)}
            onMove={command => runBranchCommand(outlineMap, outlineTopicId, command, true)}
            onToggle={id => toggleTopic(outlineMap, id)}
            onPaste={() => setOutlinePaste({ text: '', mapId: outlineMap.id, topicId: outlineTopicId })}
            onClose={closeOutline}
          />
        )}
        {!present && mode && <section className="map-view-panel" aria-label={mode === 'search' ? 'Localizar tópicos' : 'Foco no ramo'}>
          {mode === 'search' && <>
            <input autoFocus aria-label="Localizar tópico no quadro" placeholder="Localizar tópico…" value={query}
              onChange={e => { setQuery(e.target.value); setTargetTopic(undefined); }} />
            {query.trim() && !results.length && <span>Nenhum tópico encontrado.</span>}
            {results.map(result => <button key={result.mapId + '/' + result.topicId} onClick={() => {
              setTargetTopic(result);
              selectItem(result.mapId, result.topicId);
              requestAnimationFrame(() => canvas.current?.focusTopic(result.mapId, result.topicId));
            }}>{result.path}</button>)}
          </>}
          <button onClick={endView}>{mode === 'focus' ? 'Sair do foco' : 'Fechar busca'}</button>
        </section>}
        <BoardCanvas
          onInsertStep={id=>{canvas.current?.finish();setFlowEdit({mode:'insert',id,board:current()})}}
          templatePlacement={placingModel?{board:placingModel.board,at:placingModel.at,onPlace:placeModel}:undefined}
          board={board}
          projected={present ? undefined : boardSearchOpen?searchProjection:projected}
          searchHighlight={searchFlash}
          focusMode={!present && mode === 'focus'}
          onToggle={toggleTopic}
          onRevealRelation={revealRelationTopic}
          current={current}
          change={change}
          onPendingChange={setCanvasPending}
          onEditActivity={writer.schedule}
          view={viewSize}
          onViewport={setViewSize}
          camera={camera}
          onCamera={onCanvasCamera}
          tool={tool}
          setTool={setTool}
          lasso={lasso}
          brush={brush}
          noteStyle={noteStyle}
          drawWithFinger={drawWithFinger}
          onEquation={(at,equation) => setEquationEdit({at,equation})}
          onPicture={setPictureEdit}

          ruler={ruler}
          onRuler={setRuler}

          eraser={eraser}
          snap={snap}
          selected={selection}
          topicId={topic?.id}
          select={selectItem}
          selectMany={selectMany}
          toggle={toggleItem}
          onPasteOutline={prepareOutlinePaste}
          outlineFocus={outlineMap && ((mapId, id) => {
            if (mapId === outlineMap.id) focusOutlineTopic(outlineTree.current, visibleAncestor(shownOutline ?? outlineMap, id));
          })}
          onCreateMap={(at) => setTopicPrompt({ kind: 'create', at })}
          onRenameTopic={(map, topicId) => promptTopic(map, topicId, 'rename')}
          api={canvas}
          present={present}
          presentationRect={presentation?.following ? presentingScene?.rect : undefined}
          annotations={present ? { tool: presentationTool, strokes: annotations.strokes, onChange: recordInk } : undefined}
          sceneFrame={sceneFrame && { rect: sceneFrame.rect, pan: sceneFrame.pan, onRect: changeSceneFrame }}
          notice={notice}
        />
        {present && laser && <PresentationLaser surface={presentationSurface} sceneId={presentation?.sceneId}
          camera={camera} onDeactivate={disableLaser} />}
        {!present && !sceneFrame && (
          <>
            <div className="tool-rail" role="toolbar" aria-label="Ferramentas do quadro">
              {tools.map(({ id, name, key, icon: Icon }, index) => (
                <div
                  key={id}
                  className={(index === 2 || index === 5 ? 'rail-divider ' : '') + 'rail-slot'}
                >
                  <button
                    ref={id === 'select' ? selectTool : undefined}
                    className={
                      'rail-button ' +
                      (id === tool || (id === 'shape' && tool === 'connect') ? 'active' : '')
                    }
                    aria-label={name}
                    aria-pressed={id === tool || (id === 'shape' && tool === 'connect')}
                    onClick={() => activate(id)}
                    title={`${name} (${key})`}
                  >
                    <Icon size={21} />
                  </button>
                </div>
              ))}
              <div className="rail-slot rail-divider">
                <button
                  type="button"
                  className={'rail-button ' + (lasso ? 'active' : '')}
                  aria-label="Laço de seleção"
                  aria-pressed={lasso}
                  title="Laço de seleção"
                  onClick={() => {
                    canvas.current?.finish();
                    setTool('select');
                    setLasso((value) => !value);
                  }}
                >
                  <LassoSelect size={21} />
                </button>
              </div>
            </div>
            {(showColor || showNote || tool === 'eraser' || chosen.length > 0 || presets.length > 0) && (
              <div className="property-bar">
                {tool === 'eraser' && <>
                  <label>Borracha <select aria-label="Modo da borracha" value={eraser.mode}
                    onChange={e => { canvas.current?.finish(); setEraser({ ...eraser, mode: e.target.value as 'object' | 'segment' }); }}>
                    <option value="object">Objeto</option><option value="segment">Trecho</option>
                  </select></label>
                  <label>Diâmetro <select aria-label="Diâmetro da borracha em unidades do quadro" value={eraser.diameter}
                    onChange={e => { canvas.current?.finish(); setEraser({ ...eraser, diameter: Number(e.target.value) }); }}>
                    {[8,16,24,40,80,160].map(d => <option key={d} value={d}>{d} unidades</option>)}
                  </select></label>
                </>}
                {(showColor || showNote || chosen.length > 0) && (
                  <div className="property-name" title={chosen.length > 0 ? selectionName : undefined}>
                    {chosen.length > 0 ? selectionName : activeName}
                  </div>
                )}
                {tool === 'select' && anyLocked && (
                  <span className="lock-state" role="status">
                    <Lock size={14} aria-hidden="true" /> Bloqueado
                  </span>
                )}
                {(tool === 'shape' || tool === 'connect') && (
                  <div className="shape-choices">
                    {figureTools.map((s) => (
                      <button
                        key={s.id}
                        title={s.name}
                        aria-label={s.name}
                        aria-pressed={s.id === (tool === 'connect' ? 'connect' : brush.shape)}
                        className={
                          s.id === (tool === 'connect' ? 'connect' : brush.shape) ? 'chosen' : ''
                        }
                        onClick={() => {
                          if (s.id === 'connect') setTool('connect');
                          else {
                            setBrush({ ...brush, shape: s.id });
                            setTool('shape');
                          }
                        }}
                      >
                        {s.id==='connect'?<ArrowUpRight size={16}/>:<svg width="20" height="16" viewBox="-3 -3 106 86" aria-hidden="true">
                          <path d={shapeGeometry(s.id,100,80).d} fill="none" stroke="currentColor" strokeWidth="8"/></svg>}
                        <span>{s.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                {showColor && (
                  <div className="swatches" aria-label="Paleta de cores">
                    {colors.map(([name, c]) => (
                      <button
                        key={c}
                        className={'swatch ' + (chosenColor === c ? 'chosen' : '')}
                        title={name}
                        aria-label={'Cor ' + name}
                        aria-pressed={chosenColor === c}
                        style={{ backgroundColor: c }}
                        onClick={() => recolor(c)}
                      >
                        {chosenColor === c && <Check size={13} />}
                      </button>
                    ))}
                    <label className="custom-color" title="Escolher cor personalizada">
                      <Pipette size={15} />
                      <input
                        aria-label="Cor personalizada"
                        type="color"
                        value={chosenColor}
                        onChange={(e) => recolor(e.target.value)}
                      />
                    </label>
                  </div>
                )}
                {showPen && (
                  <label className="size-select">
                    <span>Traço</span>
                    <select
                      aria-label="Espessura do traço"
                      value={
                        tool === 'select' && item?.kind === 'ink'
                          ? item.width / (item.marker ? 4 : 1)
                          : brush.width
                      }
                      onChange={(e) => strokeWidth(+e.target.value)}
                    >
                      {[2, 4, 7, 12].map((s) => (
                        <option key={s} value={s}>
                          {s} px
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="tool-presets" role="group" aria-label="Favoritos de ferramentas">
                  {presets.slice(0, 3).map((preset, index) => (
                    <button type="button" key={preset.id} className="tool-preset" onClick={() => applyPreset(preset)}
                      aria-label={`Aplicar favorito: ${preset.name}`} aria-keyshortcuts={String(index + 1)}
                      aria-pressed={activePreset?.id === preset.id}
                      title={`${preset.name} — ${preset.tool === 'marker' ? 'marca-texto' : 'caneta'}, ${preset.width} px (atalho ${index + 1})`}>
                      <span className="preset-key" aria-hidden="true">{index + 1}</span>
                      <PresetSample preset={preset} />
                      <span className="preset-name">{preset.name}</span>
                    </button>
                  ))}
                  <button className="tool-preset-manage" onClick={() => setPresetsOpen(true)} aria-label="Gerenciar estojo de ferramentas" title="Gerenciar favoritos">
                    <BookmarkPlus size={17} /><span>Estojo</span>
                  </button>
                </div>
                {tool === 'pen' && (
                  <label className="size-select">
                    <span>Pontas</span>
                    <select aria-label="Pontas da caneta" value={brush.tip} onChange={(e) => setBrush({ ...brush, tip: e.target.value as Brush['tip'] })}>
                      <option value="none">Sem seta</option><option value="arrow">Uma seta</option><option value="both">Duas setas</option>
                    </select>
                  </label>
                )}
                {tool === 'marker' && (
                  <label className="marker-opacity">
                    <span>Opacidade {Math.round(brush.markerOpacity * 100)}%</span>
                    <input aria-label="Opacidade do marca-texto" type="range" min="5" max="100"
                      value={Math.round(brush.markerOpacity * 100)}
                      aria-valuetext={Math.round(brush.markerOpacity * 100) + '%'}
                      onChange={(e) => setBrush({ ...brush, markerOpacity: +e.target.value / 100 })} />
                  </label>
                )}
                {(tool === 'pen' || tool === 'marker') && (
                  <label className="finger-drawing" title="Desligue para mover com o dedo e ignorar toques enquanto usa a caneta">
                    <input type="checkbox" checked={drawWithFinger}
                      onChange={e => setDrawWithFinger(saveFingerDrawing(e.currentTarget.checked))} />
                    Desenhar com o dedo
                  </label>
                )}
                {showText && (
                  <label className="size-select">
                    <span>Texto</span>
                    <select
                      aria-label="Tamanho do texto"
                      value={currentTextSize}
                      onChange={(e) => textSize(+e.target.value)}
                    >
                      {textSizes.map((s) => (
                        <option key={s} value={s}>
                          {s} px
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {activeCaption && <TextBoxControls caption={activeCaption} onChange={formatCaption} />}
                {showNote && <NotePapers inserting={tool === 'note'} value={activeNote?.paper ?? noteStyle.paper}
                  onChange={paper => formatNote({ paper })} />}
                {tool === 'select' && editable?.kind === 'mind-map' && item?.kind === 'mind-map' && topic && (
                  <div className="shape-choices topic-choices" role="group" aria-label="Ações do tópico">
                    <button
                      type="button"
                      onClick={() => promptTopic(item, topic.id, 'append')}
                      disabled={item.topics.length >= MAX_MIND_MAP_TOPICS}
                      title={item.topics.length >= MAX_MIND_MAP_TOPICS ? 'Limite de tópicos atingido' : undefined}
                    >
                      <Plus size={16} />
                      Adicionar ramo
                    </button>
                    <button
                      type="button" title="Criar irmão acima (Shift+Enter)"
                      disabled={item.topics.length >= MAX_MIND_MAP_TOPICS}
                      onClick={() => promptTopic(item, topic.id, 'above')}
                    >
                      Irmão acima
                    </button>
                    <button
                      type="button" title="Criar irmão abaixo (Enter)"
                      disabled={item.topics.length >= MAX_MIND_MAP_TOPICS}
                      onClick={() => promptTopic(item, topic.id, 'below')}
                    >
                      Irmão abaixo
                    </button>
                    <button type="button" onClick={() => promptTopic(item, topic.id, 'rename')}>
                      <PenLine size={16} />
                      Renomear tópico
                    </button>
                    <button type="button" onClick={() => setRelationsOpen(true)}>Relações entre tópicos</button>
                    <button type="button" onClick={() => { flush(); setMapFlow({ kind: 'map-to-flow', board: current(), mapId: item.id, topicId: topic.id }); }}>Converter ramo em fluxograma</button>
                    <select aria-label="Operações do ramo" value="" onChange={event => {
                      const action = event.target.value;
                      if (Object.hasOwn(placementNames, action)) setPlacement(action as PlacementAction);
                      else if (action === 'focus' || action === 'search') startView(action);
                      else if (action.startsWith('depth:')) applyExpansion(item, setMapDepth(item, Number(action.slice(6))), topic.id);
                      else if (action === 'copy' || action === 'paste' || action === 'duplicate') {
                        canvas.current?.branchAction(action);
                      } else if (action.startsWith('child:')) {
                        relocate(item, topic.id, action.slice(6), 'child');
                      } else runBranchCommand(item, topic.id, action as BranchCommand);
                    }}>
                      <option value="" disabled>Operações do ramo</option>
                      {([['up', 'Mover acima'], ['down', 'Mover abaixo'], ['promote', 'Promover'],
                        ['demote', 'Rebaixar']] as const).map(([action, label]) =>
                        <option key={action} value={action} disabled={!commandTarget(item, topic.id, action)}>{label}</option>)}
                      <option value="detach" disabled={topic.id === item.rootId}>Destacar ramo</option>
                      <option value="attach" disabled={topic.id !== item.rootId || !maps.some(m => m.id !== item.id && !m.locked)}>Anexar a um tópico</option>
                      <option value="pin" disabled={topic.id === item.rootId}>Fixar posição</option>
                      <option value="unpin" disabled={!topic.pin}>Voltar ao layout automático</option>
                      <option value="focus">Focar neste ramo</option>
                      <option value="search">Localizar tópico</option>
                      <optgroup label="Exibir até o nível">
                        {Array.from({ length: Math.max(...mapLevels(item).values()) }, (_, index) =>
                          <option key={index} value={'depth:' + (index + 1)}>Nível {index + 1}</option>)}
                      </optgroup>
                      <option value="copy">Copiar ramo</option>
                      <option value="duplicate" disabled={topic.id === item.rootId}>Duplicar ramo</option>
                      <option value="paste">Colar ramo como filho</option>
                      {topic.id !== item.rootId && <optgroup label="Mover como filho de">
                        {item.topics.filter(t => !blockedTargets.has(t.id)).map(t =>
                          <option key={t.id} value={'child:' + t.id}>{t.label}</option>)}
                      </optgroup>}
                    </select>
                    <button type="button" onClick={() => setLayoutOpen(true)}>Disposição do mapa</button>
                    <button type="button" onClick={() => canvas.current?.fit(projected?.id === item.id ? projected : item)}>
                      Ajustar este mapa à tela
                    </button>
                  </div>
                )}
                {tool === 'select' && item?.kind === 'mind-map' && topic && (
                  <button type="button" className="btn outline outline-switch" onClick={() => openOutline(item, topic.id)}>
                    <ListTree size={16} /> Tópicos
                  </button>
                )}
                {tool === 'select' && chosen.length > 0 && (
                  <div className="selection-actions" role="group" aria-label="Ações da seleção">
                    {editable?.kind==='image'&&<IconButton label="Editar imagem" onClick={()=>setPictureEdit(editable)}><PenLine size={16}/></IconButton>}
                    <select className="stack-select" aria-label="Alinhar e distribuir" value=""
                      title="Grupos são uma unidade. Bloqueados ficam fora dos alvos e do movimento."
                      onChange={event => {
                        canvas.current?.finish();
                        const next = arrange(current(), selection, event.target.value as ArrangeAction);
                        change(next);
                        canvas.current?.focus();
                      }}>
                      <option value="" disabled>Alinhar e distribuir</option>
                      {Object.entries(arrangeLabels).map(([action, label]) => <option key={action} value={action}
                        disabled={arrangementUnits(board, selection).filter(u => !u.locked).length < (action.startsWith('space') ? 3 : 2)}>{label}</option>)}
                    </select>
                    <span className="arrange-lock-note">Bloqueados não participam</span>
                    {(editable?.kind === 'text' || editable?.kind === 'shape' || editable?.kind === 'equation') && (
                      <IconButton label={editable?.kind === 'equation' ? 'Editar equação' : 'Editar texto'} onClick={() => canvas.current?.edit()}>
                        <PenLine size={16} />
                      </IconButton>
                    )}
                    {activeNote && <IconButton label="Editar nota" title="Editar nota (Enter)" onClick={() => canvas.current?.edit()}>
                      <PenLine size={16} />
                    </IconButton>}
                    {editable?.kind==='shape'&&<IconButton label="Retirar etapa e religar" onClick={()=>{canvas.current?.finish();setFlowEdit({mode:'remove',id:editable.id,board:current()})}}><GitFork size={16}/></IconButton>}
                    {members.length > 0 && (
                      <>
                        {wholeGroup ? (
                          <IconButton
                            label="Desagrupar"
                            title={canUngroup ? 'Desagrupar (Ctrl+Shift+G)' : 'Desbloqueie o grupo para desagrupar'}
                            disabled={!canUngroup}
                            onClick={ungroup}
                          >
                            <Ungroup size={16} />
                          </IconButton>
                        ) : (
                          <IconButton
                            label="Agrupar"
                            title={canGroup ? 'Agrupar (Ctrl+G)'
                              : anyLocked ? 'Desbloqueie os objetos para agrupar'
                              : 'Selecione dois ou mais objetos com Shift+clique para agrupar'}
                            disabled={!canGroup}
                            onClick={group}
                          >
                            <Group size={16} />
                          </IconButton>
                        )}
                        <IconButton
                          label={anyLocked ? 'Desbloquear' : 'Bloquear'}
                          title={(anyLocked ? 'Desbloquear' : 'Bloquear') + ' (Ctrl+Shift+L)'}
                          className={anyLocked ? 'unlock-button' : undefined}
                          onClick={toggleLock}
                        >
                          {anyLocked ? <LockOpen size={16} /> : <Lock size={16} />}
                        </IconButton>
                      </>
                    )}
                    <select
                      className="stack-select"
                      aria-label="Sobreposição"
                      title="Ordem de sobreposição dos objetos"
                      value=""
                      onChange={event => moveInStack(event.target.value as StackAction)}
                    >
                      <option value="" disabled>Sobreposição</option>
                      {Object.entries(stackingLabels).map(([action, label]) =>
                        <option key={action} value={action}>{label}</option>
                      )}
                    </select>
                    <IconButton label="Duplicar" title="Duplicar (Ctrl+D)" onClick={() => canvas.current?.duplicate()}>
                      <CopyPlus size={16} />
                    </IconButton>
                    <IconButton
                      label={chosen.length > 1 ? 'Excluir seleção' : 'Excluir objeto'}
                      title={anyLocked ? 'Objetos bloqueados não são excluídos' : undefined}
                      disabled={!unlockedIds(board, selection).size}
                      onClick={deleteSelection}
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                )}
              </div>
            )}
            <div className="canvas-note">
              <span className="active-tool">{activeName}</span>
              <span>
                {tool === 'eraser' && eraser.mode === 'segment' ? 'Arraste para apagar só o trecho de tinta · Desfazer recompõe a passada'
                  : tool !== 'select' ? hints[tool]
                  : anyLocked ? 'Objeto bloqueado · Ctrl+Shift+L desbloqueia'
                  : topic ? 'Tab cria filho · Enter cria irmão · F2 renomeia · Esc sai do mapa'
                  : chosen.length > 1 ? 'Shift+clique acrescenta ou retira · Ctrl+G agrupa · Esc limpa a seleção'
                  : hints[tool]}
              </span>
            </div>
          </>
        )}
        {!present && (draftStatus.kind === 'error' ? (
          <div className="draft-status draft-error" role="alert">
            <span>Falha no rascunho de recuperação. {draftStatus.message}</span>
            <button className="text-button" onClick={() => void writer.flush()}>Tentar novamente</button>
          </div>
        ) : !present && !sceneFrame && dirty && draftStatus.kind === 'saved' && (
          <div className="draft-status" aria-live="polite">
            Rascunho recuperável às {new Date(draftStatus.time).toLocaleTimeString('pt-BR')}
          </div>
        ))}
        {present && !presentingScene && <>
          <div className="presentation-annotations-float">{annotationControls}</div>
          <div className="presentation-actions">
            <PresentationPreset preset={activePreset} />
            <button className="btn presentation-exit" onClick={endPresentation}>
              <X size={16} /> Sair da apresentação
            </button>
          </div>
        </>}
        {!presentingScene && <div className="view-dock">
          {minimapAvailable && minimapOpen && <BoardMinimap items={board.items} camera={camera} view={viewSize}
            onNavigate={at => {
              const previous = cam.current;
              if (Number.isFinite(at.x) && Number.isFinite(at.y) && (at.x !== previous.x || at.y !== previous.y))
                onCanvasCamera({ ...previous, ...at });
            }}
            onFit={() => canvas.current?.fit()} onClose={closeMinimap} />}
          {present && <LaserButton active={laser} onToggle={toggleLaser} />}
          {!present && !sceneFrame && (
            <>
              <button type="button" className="text-button" aria-pressed={!!ruler} onClick={() => {
                canvas.current?.finish(); setRuler(ruler ? null : { x: cam.current.x - 180, y: cam.current.y + 80, angle: 0, snap: false });
              }}>{ruler ? 'Recolher régua' : 'Régua'}</button>
              {ruler && <>
                <label>Ângulo <input aria-label="Ângulo da régua em graus" type="number" min="-180" max="180" step="1"
                  value={ruler.angle} style={{ width: 70 }} onChange={e => {
                    const angle = e.target.valueAsNumber;
                    if (Number.isFinite(angle)) setRuler({ ...ruler, angle: rulerAngle(angle, ruler.snap) });
                  }} />°</label>
                <label><input type="checkbox" checked={ruler.snap} onChange={e => setRuler({ ...ruler, snap: e.target.checked,
                  angle: rulerAngle(ruler.angle, e.target.checked) })} /> Encaixar a 15°</label>
              </>}
              <button type="button" className="text-button" aria-pressed={snap}
                title="Encaixar bordas, centros e grade no passo do fundo. Alt suspende durante o arraste."
                onClick={() => change({ ...current(), snap: !snap })}>Encaixe {snap ? 'ligado' : 'desligado'}</button>
              <IconButton
                label="Fundo do quadro"
                active={board.grid}
                onClick={() => { canvas.current?.finish(); setBackgroundOpen(true); }}
              >
                <Grid2X2 />
              </IconButton>
              <i />
            </>
          )}
          <IconButton label="Diminuir zoom" onClick={() => present ? zoomPresentation(0.8) : canvas.current?.zoom(0.8)}>
            <Minus />
          </IconButton>
          <button
            className="zoom-value"
            title="Restaurar zoom de 100%"
            aria-label="Restaurar zoom de 100%"
            onClick={() => present ? zoomPresentation(1 / cam.current.zoom) : canvas.current?.zoom(1 / cam.current.zoom)}
          >
            {camera.zoom < 0.01 ? Number((camera.zoom * 100).toFixed(2)).toLocaleString('pt-BR') : Math.round(camera.zoom * 100)}%
          </button>
          <IconButton label="Aumentar zoom" onClick={() => present ? zoomPresentation(1.25) : canvas.current?.zoom(1.25)}>
            <Plus />
          </IconButton>
          <i />
          <IconButton
            label="Enquadrar conteúdo"
            title="Enquadrar conteúdo (0)"
            onClick={() => present ? stepPresentation('return') : canvas.current?.fit()}
          >
            <Expand />
          </IconButton>
          {minimapAvailable && <button type="button" ref={minimapButton} className={'icon-button' + (minimapOpen ? ' active' : '')}
            aria-label="Minimapa" title="Minimapa do quadro" aria-expanded={minimapOpen}
            aria-controls={minimapOpen ? 'board-minimap' : undefined}
            onClick={() => {
              if (minimapOpen) closeMinimap();
              else { canvas.current?.finish(); setScenesOpen(false); setMinimapOpen(true); }
            }}><MapIcon /></button>}
          {!present && !mode && !sceneFrame && (
            <button className="btn quiet scene-toggle" type="button" ref={scenesButton}
              aria-label="Cenas" title="Cenas do quadro" aria-expanded={scenesOpen}
              aria-controls={scenesOpen ? 'board-scenes' : undefined}
              onClick={() => {
                if (scenesOpen) closeScenes();
                else { setMinimapOpen(false); setScenesOpen(true); }
              }}>
              <ListOrdered /> <span>Cenas</span>
            </button>
          )}
          {!present && !sceneFrame && (
            <IconButton label="Atalhos do teclado" onClick={() => setHelp(true)}>
              <CircleHelp />
            </IconButton>
          )}
        </div>}
        {scenesOpen && !present && !outlineMap && !mode && (
          <BoardScenesPanel board={board} onClose={closeScenes}
            selectedSceneId={selectedScene?.id} onPresent={scene => startPresentation(scene.id)}
            onCapture={captureScene} onDraw={() => startSceneFrame()} onAdjust={startSceneFrame}
            onLocate={locateScene} onRename={scene => setScenePrompt({ kind: 'rename', scene })}
            onMove={(scene, offset) => change(moveBoardScene(current(), scene.id, offset))}
            onRemove={scene => change(removeBoardScene(current(), scene.id))} />
        )}
      </div>
      {presentation && presentingScene && (
        <ScenePresentation scenes={scenes} index={presentingIndex} following={presentation.following}
          favorite={activePreset} annotations={annotationControls} laser={laser} onLaser={toggleLaser}
          onCommand={stepPresentation} onJump={jumpPresentation} onZoom={zoomPresentation} onExit={endPresentation} />
      )}
      <input
        type="file"
        ref={imageInput}
        hidden
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-label="Arquivo de imagem"
        onChange={(e) => {
          const files = [...(e.currentTarget.files ?? [])];
          e.currentTarget.value = '';
          void canvas.current?.images(files);
        }}
      />
      {annotationExit && <AnnotationExitDialog count={annotations.strokes.length} error={annotationExit.error}
        onReturn={returnToPresentation} onDiscard={finishPresentation} onKeep={keepAnnotations} />}
      <input type="file" ref={pdfInput} hidden accept=".pdf,application/pdf" aria-label="Arquivo PDF para importação"
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) openPdf(file);
        }} />
      {pdfImport && <PdfImportDialog {...pdfImport} onImport={finishPdfImport}
        onClose={() => { setPdfImport(undefined); requestAnimationFrame(() => canvas.current?.focus()); }} />}
      {presetsOpen && <PresetManager presets={presets} onChange={updatePresets} onClose={() => setPresetsOpen(false)} brush={brush} tool={tool === 'marker' ? 'marker' : 'pen'} />}
      {pictureEdit&&board.assets[pictureEdit.asset]&&<PictureDialog picture={pictureEdit} asset={board.assets[pictureEdit.asset]}
        onClose={()=>{setPictureEdit(undefined);canvas.current?.focus();}}
        onApply={picture=>{const b=current();if(!b.items.some(i=>i.id===picture.id&&i.kind==='image'&&!i.locked))return;
          change({...b,items:b.items.map(i=>i.id===picture.id?picture:i)});setPictureEdit(undefined);canvas.current?.focus();}} />}
      {modelSave&&<SaveTemplateDialog space={space} board={modelSave} onClose={()=>{setModelSave(undefined);requestAnimationFrame(()=>canvas.current?.focus())}} onSaved={message=>{setModelSave(undefined);notice(message);requestAnimationFrame(()=>canvas.current?.focus())}}/>}
      {modelGallery&&<TemplateGallery space={space} mode="insert" onClose={()=>{setModelGallery(false);requestAnimationFrame(()=>canvas.current?.focus())}} onChoose={(source,title)=>{setModelGallery(false);if(boardSearchOpen)closeBoardSearch(false);setPlacingModel({board:source,title,at:rightOfContent(current(),source)});setTool('select');requestAnimationFrame(()=>canvas.current?.focus())}}/>}
      {placingModel&&!present&&<div className="model-placement" role="region" aria-label="Posicionar modelo"><strong>{placingModel.title}</strong><span>Clique no quadro para inserir ou confirme a posição. Esc cancela.</span>{(['x','y'] as const).map(axis=><label key={axis}>{axis.toUpperCase()}<input type="number" value={placingModel.at[axis]} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))setPlacingModel({...placingModel,at:{...placingModel.at,[axis]:n}})}}/></label>)}<button className="btn primary" onClick={()=>placeModel(placingModel.at)}>Inserir nesta posição</button><button className="btn outline" onClick={()=>placeModel(rightOfContent(current(),placingModel.board))}>Inserir à direita</button><button className="btn outline" onClick={()=>setPlacingModel(undefined)}>Cancelar inserção</button></div>}
      {equationEdit && <EquationDialog initial={equationEdit.equation ?? { source:'M = F \\cdot d',size:32,color:brush.color }}
        onClose={() => {setEquationEdit(undefined);canvas.current?.focus();}}
        onApply={(value,rendered) => {
          const old=equationEdit.equation,b=current();
          if(old && !b.items.some(i=>i.id===old.id && i.kind==='equation' && !i.locked))return;
          const next:Equation={...(old ?? equationEdit.at),id:old?.id ?? uid(),kind:'equation',...value,w:rendered.width,h:rendered.height};
          change({...b,items:old ? b.items.map(i=>i.id===old.id?next:i):[...b.items,next]});
          setEquationEdit(undefined);setTool('select');setSelection([next.id]);canvas.current?.focus();
        }} />}
      {backgroundOpen && <BackgroundDialog initial={appearance(board)} onClose={() => setBackgroundOpen(false)}
        onApply={background => { change({ ...current(), background, grid: background.style !== 'plain' }); setBackgroundOpen(false); canvas.current?.focus(); }} />}
      {help && (
        <Modal title="Atalhos do quadro" onClose={() => setHelp(false)}>
          <div className="shortcut-list">
            {[
              ...tools.map((t) => [t.name, t.key]),
              ['Mover o quadro', 'Espaço + arrastar'],
              ['Zoom no cursor', 'Roda do mouse'],
              ['Enquadrar conteúdo', '0'],
              ['Mover a vista no minimapa', 'Setas / Shift+setas'],
              ['Desfazer / refazer', 'Ctrl+Z / Ctrl+Shift+Z'],
              ['Copiar / recortar seleção', 'Ctrl+C / Ctrl+X'],
              ['Colar uma seleção ou imagem', 'Ctrl+V'],
              ['Colar a cópia local nesta janela', 'Ctrl+Alt+V'],
              ['Duplicar seleção', 'Ctrl+D'],
              ['Acrescentar ou retirar da seleção', 'Shift+clique'],
              ['Selecionar tudo', 'Ctrl+A'],
              ['Agrupar / desagrupar', 'Ctrl+G / Ctrl+Shift+G'],
              ['Bloquear ou desbloquear', 'Ctrl+Shift+L'],
              ['Mover a seleção', 'Setas / Shift+setas'],
              ['Salvar / exportar', 'Ctrl+S / Ctrl+Shift+S'],
              ['Aplicar favorito do estojo', '1 / 2 / 3'],
              ['Editar o texto ou a nota selecionada', 'Enter'],
              ['Concluir um texto', 'Ctrl+Enter'],
              ['Cancelar a edição em andamento', 'Esc'],
              ['Excluir seleção', 'Delete'],
            ].map(([n, k]) => (
              <div key={n}>
                <span>{n}</span>
                <kbd>{k}</kbd>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {placement && item?.kind === 'mind-map' && topic && (
        <BranchPlacementDialog board={board} map={item} topicId={topic.id} action={placement}
          onClose={() => {
            setPlacement(undefined);
            requestAnimationFrame(() => canvas.current?.focusTopic(item.id, topic.id));
          }}
          onApply={(next, mapId) => {
            try { checkBoardCapacity(next); } catch (error) { notice(errorMessage(error)); return; }
            if (mode) endView();
            change(next);
            setPlacement(undefined);
            setTool('select');
            selectItem(mapId, topic.id);
            requestedTopicFocus.current = { mapId, topicId: topic.id };
          }} />
      )}
      {layoutOpen && item?.kind === 'mind-map' && topic && (
        <MapLayoutDialog map={item} topicId={topic.id} onChange={next => {
          const b = current();
          change({ ...b, items: b.items.map(i => i.id === next.id ? next : i) });
        }} onClose={() => {
          setLayoutOpen(false);
          requestAnimationFrame(() => canvas.current?.focusTopic(item.id, topic.id));
        }} />
      )}
      {flowEdit&&<FlowEditDialog edit={flowEdit} onClose={()=>{setFlowEdit(undefined);requestAnimationFrame(()=>canvas.current?.focus())}} onApply={(next,id)=>{if(current()!==flowEdit.board){notice('O quadro mudou. Abra novamente a operação para conferir os percursos.');setFlowEdit(undefined);return;}change(next);setSelection(id?[id]:[]);setFlowEdit(undefined);requestAnimationFrame(()=>{canvas.current?.focus();if(id)canvas.current?.edit()})}}/>}
      {flowLayout&&<FlowLayoutDialog board={flowLayout.board} selected={flowLayout.selected} onClose={()=>{setFlowLayout(undefined);requestAnimationFrame(()=>canvas.current?.focus())}} onApply={(next,ids,box)=>{if(current()!==flowLayout.board){notice('O quadro mudou. Abra novamente a organização.');setFlowLayout(undefined);return;}change(next);setSelection([...ids]);setFlowLayout(undefined);if(box)onCamera({x:box.x+box.w/2,y:box.y+box.h/2,zoom:Math.max(.08,Math.min(1,(viewSize.w-100)/Math.max(box.w,1),(viewSize.h-180)/Math.max(box.h,1)))});requestAnimationFrame(()=>canvas.current?.focus())}}/>}
      {mapFlow && <MapFlowDialog request={mapFlow} onClose={() => { setMapFlow(undefined); requestAnimationFrame(() => canvas.current?.focus()); }}
        onApply={(next, focusId, focusTopicId, warnings, box) => {
          if (current() !== mapFlow.board) { notice('O quadro mudou. Abra novamente a conversão para revisar a prévia.'); setMapFlow(undefined); return; }
          change(next); setMapFlow(undefined);
          if (focusId) selectItem(focusId, focusTopicId);
          if (box) onCamera({ x: box.x + box.w / 2, y: box.y + box.h / 2,
            zoom: Math.max(.08, Math.min(1, (viewSize.w - 100) / Math.max(box.w, 1), (viewSize.h - 180) / Math.max(box.h, 1))) });
          const createdMap = focusTopicId ? next.items.find((value): value is MindMap => value.kind === 'mind-map' && value.topics.some(topic => topic.id === focusTopicId)) : undefined;
          requestAnimationFrame(() => { if (createdMap && focusTopicId) canvas.current?.focusTopic(createdMap.id, focusTopicId); else canvas.current?.focus(); });
          if (warnings?.length) notice(warnings.join(' '));
        }} />}
      {exportDoc && <ExportDialog board={exportDoc.board} selected={exportDoc.selected}
        onExportBoard={() => persist('export')}
        onClose={() => setExportDoc(undefined)}
        onExported={() => {
          setExportDoc(undefined);
          notice('Imagem exportada.');
        }} />}
      {scenePrompt && (
        <SceneTitleDialog prompt={scenePrompt} onClose={() => setScenePrompt(undefined)} onSubmit={saveScene} />
      )}
      {sceneCoordinates && (
        <SceneFrameCoordinates initial={sceneCoordinates} onClose={() => setSceneCoordinates(undefined)}
          onSubmit={rect => {
            changeSceneFrame(rect);
            setSceneCoordinates(undefined);
            requestAnimationFrame(() => canvas.current?.frameScene(rect, sceneFrameMargin));
          }} />
      )}
      {outlinePaste && (
        <OutlinePasteDialog text={outlinePaste.text}
          destination={pasteMap && 'topicId' in outlinePaste
            ? pasteMap.topics.find(t => t.id === outlinePaste.topicId)?.label : undefined}
          capacity={MAX_MIND_MAP_TOPICS - (pasteMap?.topics.length ?? 1)}
          onImport={importOutline} onClose={closeOutlinePaste} />
      )}
      {topicPrompt && (
        <TopicDialog prompt={topicPrompt} onClose={closeTopicPrompt} onConfirm={confirmTopic} />
      )}
      {relationsOpen && item?.kind === 'mind-map' && topic && (
        <MapRelationsDialog maps={maps} relations={board.mapRelations ?? []}
          initial={{ mapId: item.id, topicId: topic.id }} onClose={() => setRelationsOpen(false)} onChange={changeRelations} />
      )}
      {conflict && (
        <FileConflictDialog conflict={conflict} filename={entry?.name} name={copyName} setName={setCopyName}
          busy={!!busy} error={conflictError} onClose={() => { if (!lock.current) setConflict(null); }}
          onCopy={() => void persist('copy', conflict.target)} onReload={() => void reopenDisk()}
          onRetry={() => void persist(conflict.operation, conflict.target)}
          onPick={() => void selectFolder()} onExport={() => void persist('export')} />
      )}
      {exit && !conflict && (
        <Modal
          title={typeof exit === 'object' ? 'Salvar antes de abrir outro quadro?' : 'Salvar antes de sair?'}
          onClose={() => { if (!lock.current) setExit(null); }}
        >
          <p>Há alterações no quadro atual. Você pode salvá-las na pasta escolhida antes de sair.</p>
          <div className="modal-buttons">
            <button className="btn quiet" disabled={!!busy} onClick={() => setExit(null)}>
              Continuar editando
            </button>
            <button className="btn outline" disabled={!!busy} onClick={() => void leave(exit, true)}>
              Descartar
            </button>
            <button
              className="btn primary"
              disabled={!!busy}
              onClick={async () => {
                if (await persist()) void leave(exit);
                else setExit(null);
              }}
            >
              {typeof exit === 'object' ? 'Salvar e abrir' : 'Salvar e sair'}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
