import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { UnzipFileFilter, Zippable } from 'fflate';
import { minMapFitZoom, defaultGrid, initialCamera, MAX_MIND_MAP_LABEL, MAX_MIND_MAP_TOPICS, mindMapChildren, withBranchSides, usedImageIds } from './model.ts';
import type { Asset, Board, BoardDocument, BoardScene, Camera, Item, MindMapTopic, TopicAppearance } from './model.ts';
import { isSceneRect, MAX_SCENE_TITLE } from './board-scenes.ts';
import { hasInkPressure } from './ink-pressure.ts';
import { hasTextBoxStyle, textBoxMaxLength, textBoxMaxWidth, textBoxMinWidth } from './text-box.ts';
import { validBackground } from './background.ts';
import { equationMaxLength } from './equation.ts';
import { validCrop, quarterTurn } from './picture.ts';
import { validPort, validEdgeStyle } from './connections.ts';
import { styledEdge } from './edge-path.ts';
import { validShape } from './shapes.ts';
import { noteMaxTextSize, noteMaxWidth, noteMinWidth, validNotePaper } from './notes.ts';

export const EXT = '.wbs';
export const MAX_ARCHIVE = 128 * 1024 * 1024;
export const MAX_IMAGE = 24 * 1024 * 1024;
const MAX_MANIFEST = 24 * 1024 * 1024;
const MAX_ASSETS = 96 * 1024 * 1024;
const MAX_ITEMS = 100000;
const FORMAT = 'WhiteboardStruct';
export const HEADER_SIZE = 65536;
export const imageTypes: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
export type Card = { title: string; count: number; preview?: string; id?:string };
const broken = () =>
  new Error('O arquivo não contém um quadro WhiteboardStruct válido. Pode estar incompleto ou danificado.');
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const number = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e13;
const point = (v: unknown): boolean => object(v) && number(v.x) && number(v.y);
const inkPoint = (v: unknown): boolean => object(v) && point(v) &&
  (v.pressure === undefined || (number(v.pressure) && v.pressure >= 0 && v.pressure <= 1));
const id = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^[a-zA-Z0-9_-]{1,100}$/.test(v) &&
  !['__proto__', 'constructor', 'prototype'].includes(v);
const string = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const color = (v: unknown) => typeof v === 'string' && /^#[a-f\d]{6}$/i.test(v);
const positive = (v: unknown, max: number) => number(v) && v > 0 && v <= max;
function isTopic(v: unknown): v is MindMapTopic {
  return object(v) && id(v.id) && (v.parentId === null || id(v.parentId)) &&
    (v.layoutMode === undefined || v.layoutMode === 'org' || v.layoutMode === 'list') &&
    (v.pin === undefined || (v.parentId !== null && point(v.pin))) &&
    (v.collapsed === undefined || typeof v.collapsed === 'boolean') &&
    (v.side === undefined || v.side === 'right' || v.side === 'left') &&
    (v.appearance === undefined || validTopicAppearance(v.appearance)) &&
    string(v.label, MAX_MIND_MAP_LABEL) && !!v.label.trim();
}
function validTopicAppearance(v: unknown): v is TopicAppearance {
  return object(v) && Object.keys(v).every(key => ['color','background','shape','strokeWidth','symbol','outline'].includes(key)) &&
    (v.color === undefined || color(v.color)) && (v.background === undefined || color(v.background)) &&
    (v.shape === undefined || ['rounded','rectangle','ellipse'].includes(String(v.shape))) &&
    (v.strokeWidth === undefined || [1,2,3].includes(Number(v.strokeWidth))) &&
    (v.symbol === undefined || ['none','data','hypothesis','verification','star','check','question'].includes(String(v.symbol))) &&
    (v.outline === undefined || typeof v.outline === 'boolean');
}
function validMindMap(v: Record<string, unknown>): boolean {
  if (v.layoutMode !== undefined && !['radial', 'org', 'list'].some(mode => mode === v.layoutMode)) return false;
  if (v.theme !== undefined && !['classic','data','hypothesis','verification'].includes(String(v.theme))) return false;
  if (!id(v.rootId) || !Array.isArray(v.topics) || v.topics.length > MAX_MIND_MAP_TOPICS || !v.topics.every(isTopic))
    return false;
  const root = v.topics.find((topic) => topic.id === v.rootId);
  if (!root || root.parentId !== null || new Set(v.topics.map((topic) => topic.id)).size !== v.topics.length)
    return false;
  if (v.topics.some(topic => topic.side && topic.parentId !== v.rootId)) return false;
  const children = mindMapChildren({ topics: v.topics });
  const stack = [root];
  // With one parent per ID and a root without a parent, cycles and orphans are unreachable.
  let reachable = 0;
  while (stack.length) {
    const topic = stack.pop()!;
    reachable++;
    const branches = children.get(topic.id);
    if (branches) stack.push(...branches);
  }
  return reachable === v.topics.length;
}
function validInk(v: Record<string, unknown>) {
  return color(v.color) && positive(v.width, 160) && typeof v.marker === 'boolean' &&
    (v.opacity === undefined || (number(v.opacity) && v.opacity >= 0.05 && v.opacity <= 1)) &&
    (v.tip === undefined || v.tip === 'none' || v.tip === 'arrow' || v.tip === 'both') &&
    Array.isArray(v.points) && v.points.length > 0 && v.points.every(inkPoint);
}
function isItem(v: unknown): v is Item {
  if (!object(v) || !id(v.id)) return false;
  if (v.kind === 'edge')
    return id(v.from) && id(v.to) && v.from !== v.to && color(v.color) &&
      v.group === undefined && v.locked === undefined &&
      (v.fromPort === undefined || validPort(v.fromPort)) && (v.toPort === undefined || validPort(v.toPort)) && validEdgeStyle(v);
  if ((v.group !== undefined && !id(v.group)) || (v.locked !== undefined && typeof v.locked !== 'boolean'))
    return false;
  if (!point(v)) return false;
  if (v.kind === 'mind-map') return validMindMap(v);
  if (v.kind === 'equation') return string(v.source, equationMaxLength) && !!v.source.trim() && color(v.color) &&
    number(v.size) && v.size >= 8 && v.size <= 512 && positive(v.w,20000) && positive(v.h,20000);
  if (v.kind === 'ink') return validInk(v);
  if (v.kind === 'note') return validNotePaper(v.paper) && number(v.w) && v.w >= noteMinWidth && v.w <= noteMaxWidth &&
    string(v.text, textBoxMaxLength) && positive(v.size, noteMaxTextSize) && Array.isArray(v.ink) && v.ink.length <= MAX_ITEMS &&
    v.ink.every(stroke => object(stroke) && stroke.kind === 'ink' && id(stroke.id) && point(stroke) &&
      stroke.group === undefined && stroke.locked === undefined && validInk(stroke));
  if (v.kind === 'text') return color(v.color) && string(v.text, textBoxMaxLength) && positive(v.size, 512) &&
    (v.width === undefined || (number(v.width) && v.width >= textBoxMinWidth && v.width <= textBoxMaxWidth)) &&
    (v.align === undefined || v.align === 'left' || v.align === 'center' || v.align === 'right') &&
    (v.bold === undefined || typeof v.bold === 'boolean') && (v.italic === undefined || typeof v.italic === 'boolean');
  if (!positive(v.w, 1e10) || !positive(v.h, 1e10)) return false;
  if (v.kind === 'shape')
    return (
      validShape(v.shape) &&
      color(v.color) &&
      string(v.label, 2000)
    );
  return v.kind === 'image' && id(v.asset) && string(v.alt, 1024) &&
    (v.crop===undefined || validCrop(v.crop)) && (v.turn===undefined || quarterTurn(v.turn));
}
function validObjectIds(items: Item[]): boolean {
  const ids = new Set<string>();
  const add = (key: string) => {
    if (ids.has(key) || ids.size >= MAX_ITEMS) return false;
    ids.add(key);
    return true;
  };
  return items.every(item => add(item.id) && (item.kind !== 'note' || item.ink.every(stroke => add(stroke.id))));
}
function validCamera(v: unknown): v is Camera {
  return object(v) && number(v.x) && number(v.y) && number(v.zoom) && v.zoom >= minMapFitZoom && v.zoom <= 12;
}
function validScenes(v: unknown): v is BoardScene[] {
  const scene = (s: unknown): s is BoardScene => object(s) && id(s.id) &&
    string(s.title, MAX_SCENE_TITLE) && !!s.title.trim() && isSceneRect(s.rect);
  return Array.isArray(v) && v.every(scene) && new Set(v.map(s => s.id)).size === v.length;
}
export function validImage(bytes: Uint8Array, mime: string) {
  if (mime === 'image/png') return [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n);
  if (mime === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === 'image/gif') return /^GIF8[79]a/.test(String.fromCharCode(...bytes.subarray(0, 6)));
  return (
    mime === 'image/webp' &&
    String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP'
  );
}
export function fileStem(title: string) {
  let stem =
    title
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[. ]+$/, '') || 'Quadro';
  stem = Array.from(stem).slice(0, 70).join('');
  const encoder = new TextEncoder();
  while (encoder.encode(stem).length > 220) stem = Array.from(stem).slice(0, -1).join('');
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem)) stem = 'Quadro ' + stem;
  return stem;
}
export function filename(title: string, documentId: string) {
  return `${fileStem(title)} - ${documentId.slice(0, 8)}${EXT}`;
}
export function cardFromPrefix(bytes: Uint8Array): Card | undefined {
  try {
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (header.getUint32(0, true) !== 0x04034b50 || header.getUint16(8, true) !== 0) return;
    const nameLength = header.getUint16(26, true),
      start = 30 + nameLength + header.getUint16(28, true);
    const end = start + header.getUint32(18, true);
    if (
      strFromU8(bytes.subarray(30, 30 + nameLength)) !== 'card.json' ||
      end > bytes.length ||
      end > HEADER_SIZE
    )
      return;
    const data: unknown = JSON.parse(strFromU8(bytes.subarray(start, end)));
    if (
      !object(data) ||
      !string(data.title, 180) ||
      !Number.isSafeInteger(data.count) ||
      Number(data.count) < 0
    )
      return;
    const preview =
      typeof data.preview === 'string' &&
      /^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(data.preview)
        ? data.preview
        : undefined;
    return { title: data.title, count: Number(data.count), preview,...(typeof data.id==='string'&&/^[a-zA-Z0-9_-]{1,180}$/.test(data.id)?{id:data.id}:{}) };
  } catch {
    return;
  }
}
export function checkImageCapacity(board: Board, additionalBytes = 0) {
  const ids = usedImageIds(board.items);
  let total = additionalBytes;
  for (const key of ids) {
    const asset = board.assets[key];
    if (!asset || !Object.hasOwn(imageTypes, asset.mime))
      throw new Error('Uma imagem do quadro está indisponível.');
    if (asset.bytes.length > MAX_IMAGE) throw new Error('Uma imagem do quadro excede 24 MiB.');
    total += asset.bytes.length;
  }
  if (total > MAX_ASSETS) throw new Error('As imagens deste quadro excedem 96 MiB no total.');
  return ids;
}
function writeManifest(board: Board, camera: Camera, assets: Record<string, string>) {
  const { id, title, created, grid, items, scenes, background, snap } = board;
  if (background !== undefined && (!validBackground(background) || grid !== (background.style !== 'plain'))) throw broken();
  if (snap !== undefined && typeof snap !== 'boolean') throw broken();
  const maps = items.filter((item) => item.kind === 'mind-map');
  if (!maps.every(isItem)) throw broken();
  const mapAppearance = maps.some(map => map.theme !== undefined || map.topics.some(topic => topic.appearance !== undefined));
  const captions = items.filter(item => item.kind === 'text');
  if (!captions.every(isItem)) throw broken();
  const notes = items.filter(item => item.kind === 'note');
  const equations = items.filter(item => item.kind === 'equation');
  if (!equations.every(isItem)) throw broken();
  if (!notes.every(isItem) || (notes.length && !validObjectIds(items))) throw broken();
  if (scenes && !validScenes(scenes)) throw broken();
  const hasScenes = !!scenes?.length;
  const transformed=items.filter(item=>item.kind==='image' && (item.crop!==undefined || item.turn!==undefined));
  if(!transformed.every(isItem))throw broken();
  const anchored = items.filter(item => item.kind === 'edge' && (item.fromPort !== undefined || item.toPort !== undefined));
  if (!anchored.every(isItem)) throw broken();
  const styled=items.filter(item=>item.kind==='edge' && styledEdge(item));
  if(!styled.every(isItem))throw broken();
  const newShapes=items.filter(item=>item.kind==='shape'&&(item.shape==='input-output'||item.shape==='document'));
  if(!newShapes.every(isItem))throw broken();
  const version = mapAppearance ? 14 : newShapes.length ? 13 : styled.length ? 12 : anchored.length ? 11 : transformed.length ? 10 : equations.length ? 9 : notes.length ? 8
    : background !== undefined || snap !== undefined ? 7 : captions.some(hasTextBoxStyle) ? 6
    : items.some(item => item.kind === 'ink' && hasInkPressure(item.points)) ? 5
    : items.some(item => item.kind === 'ink' && (item.opacity !== undefined || item.tip !== undefined)) ? 4
    : hasScenes ? 3 : maps.length ? 2 : 1;
  const bytes = strToU8(
    JSON.stringify({
      format: FORMAT,
      version,
      board: { id, title, created, grid, items, assets, ...(hasScenes ? { scenes } : {}),
        ...(background !== undefined ? { background } : {}), ...(snap !== undefined ? { snap } : {}) },
      camera,
    }),
  );
  if (bytes.length > MAX_MANIFEST || items.length > MAX_ITEMS)
    throw new Error('O quadro atingiu o limite de objetos ou traçados por arquivo.');
  return bytes;
}

export function checkBoardCapacity(board: Board) {
  if (!board.items.every(isItem)) throw new Error('A seleção ultrapassa os limites do quadro.');
  const ids = checkImageCapacity(board);
  const media = Object.fromEntries(Array.from(ids, id => [id, board.assets[id].mime]));
  writeManifest(board, initialCamera, media);
}

export function pack(board: Board, camera: Camera, preview?: string): Uint8Array<ArrayBuffer> {
  const card: Card = { title: board.title, count: board.items.length, id:board.id };
  if (preview && preview.length < 57000) card.preview = preview;
  const entries: Zippable = { 'card.json': [strToU8(JSON.stringify(card)), { level: 0 }] };
  const assets: Record<string, string> = {};
  for (const key of checkImageCapacity(board)) {
    const asset = board.assets[key];
    assets[key] = asset.mime;
    entries[`assets/${key}.${imageTypes[asset.mime]}`] = [asset.bytes, { level: 0 }];
  }
  entries['board.json'] = writeManifest(board, camera, assets);
  return zipSync(entries, { level: 6 }) as Uint8Array<ArrayBuffer>;
}

function readEntries(raw: Uint8Array, include: UnzipFileFilter) {
  try {
    return unzipSync(raw, {
      filter(entry) {
        if (!include(entry)) return false;
        if (entry.compression === 0 && entry.size !== entry.originalSize) throw broken();
        return true;
      },
    });
  } catch {
    throw broken();
  }
}

function readManifest(raw: Uint8Array) {
  const seen = new Set<string>();
  const entries = readEntries(raw, ({ name, originalSize }) => {
    if (seen.has(name) || seen.size >= MAX_ITEMS + 5) throw broken();
    seen.add(name);
    if (name !== 'board.json') return false;
    if (originalSize > MAX_MANIFEST) throw broken();
    return true;
  });
  if (!entries['board.json']) throw broken();
  let manifest: unknown;
  try {
    manifest = JSON.parse(strFromU8(entries['board.json']));
  } catch {
    throw broken();
  }
  if (!object(manifest) || manifest.format !== FORMAT) throw broken();
  const version = manifest.version;
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) throw broken();
  if (version <= 14)
    return normalizeManifest(manifest, version);
  throw new Error(`O formato .wbs v${version} precisa de uma versão mais recente do WhiteboardStruct.`);
}

function normalizeManifest(manifest: Record<string, unknown>, version: number) {
  const b = manifest.board;
  if (!object(b)) throw broken();
  const grid = b.grid === undefined ? defaultGrid : b.grid;
  if (b.background !== undefined && (version < 7 || !validBackground(b.background) || grid !== (b.background.style !== 'plain'))) throw broken();
  if (b.snap !== undefined && (version < 7 || typeof b.snap !== 'boolean')) throw broken();
  const media = b.assets === undefined ? {} : b.assets;
  const camera = manifest.camera === undefined ? { ...initialCamera } : manifest.camera;
  const scenes = version === 3 || (version >= 4 && b.scenes !== undefined) ? b.scenes : [];
  if (
    !id(b.id) ||
    !string(b.title, 180) ||
    !string(b.created, 60) ||
    !Number.isFinite(Date.parse(b.created)) ||
    typeof grid !== 'boolean' ||
    !object(media) ||
    !Array.isArray(b.items) ||
    b.items.length > MAX_ITEMS ||
    !b.items.every(isItem) ||
    !validCamera(camera)
  )
    throw broken();
  if (!validScenes(scenes) || (version < 3 && b.scenes !== undefined)) throw broken();
  const items = b.items.map(item => item.kind === 'mind-map' ? withBranchSides(item) : item);
  if (version === 1 && items.some((i) => i.kind === 'mind-map')) throw broken();
  if (version < 5 && items.some(item => item.kind === 'ink' && hasInkPressure(item.points))) throw broken();
  if (version < 6 && items.some(item => item.kind === 'text' && hasTextBoxStyle(item))) throw broken();
  if (version < 8 && items.some(item => item.kind === 'note')) throw broken();
  if (version < 9 && items.some(item => item.kind === 'equation')) throw broken();
  if(version<10 && items.some(item=>item.kind==='image' && (item.crop!==undefined || item.turn!==undefined)))throw broken();
  if (version < 11 && items.some(item => item.kind === 'edge' && (item.fromPort !== undefined || item.toPort !== undefined))) throw broken();
  if (version < 12 && items.some(item => item.kind === 'edge' && styledEdge(item))) throw broken();
  if (version < 13 && items.some(item=>item.kind==='shape'&&(item.shape==='input-output'||item.shape==='document'))) throw broken();
  if (!validObjectIds(items)) throw broken();
  const shapes = new Set(items.filter((i) => i.kind === 'shape').map((i) => i.id));
  if (items.some((i) => i.kind === 'edge' && (!shapes.has(i.from) || !shapes.has(i.to)))) throw broken();
  return { board: { id: b.id, title: b.title, created: b.created, grid, items,
    ...(b.background !== undefined ? { background: b.background as NonNullable<Board['background']> } : {}),
    ...(b.snap !== undefined ? { snap: b.snap as boolean } : {}),
    ...(scenes.length ? { scenes } : {}) }, camera, media };
}

function readAssets(raw: Uint8Array, items: Item[], media: Record<string, unknown>) {
  const paths = new Map<string, { id: string; mime: string }>();
  for (const id of usedImageIds(items)) {
    const mime = media[id];
    if (typeof mime !== 'string' || !Object.hasOwn(imageTypes, mime)) throw broken();
    paths.set(`assets/${id}.${imageTypes[mime]}`, { id, mime });
  }
  const assets: Record<string, Asset> = {};
  if (!paths.size) return assets;
  let total = 0;
  const entries = readEntries(raw, ({ name, originalSize }) => {
    if (!paths.has(name)) return false;
    total += originalSize;
    if (originalSize > MAX_IMAGE || total > MAX_ASSETS) throw broken();
    return true;
  });
  for (const [path, { id, mime }] of paths) {
    const bytes = entries[path];
    if (!bytes || !validImage(bytes, mime)) throw broken();
    assets[id] = { mime, bytes: bytes as Uint8Array<ArrayBuffer> };
  }
  return assets;
}

export function unpack(raw: Uint8Array): BoardDocument {
  if (raw.length > MAX_ARCHIVE) throw new Error('O arquivo excede 128 MiB.');
  if (raw.length < 22) throw broken();
  const { board, camera, media } = readManifest(raw);
  return { board: { ...board, assets: readAssets(raw, board.items, media) }, camera };
}
