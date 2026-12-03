import { bounds, edges } from './model.ts';
import type { BoardScene, Bounds, Camera, Item, Point } from './model.ts';
import { linePoints } from './edge-path.ts';

export type ViewSize = Pick<Bounds, 'w' | 'h'>;
export const minimapSize: ViewSize = { w: 224, h: 132 };
const inset = 9;

type Overview = {
  box?: Bounds;
  blocks: { kind: Exclude<Item['kind'], 'edge'>; box: Bounds }[];
  connectors: [Point, Point][];
  scenes?: { id: string; title: string; box: Bounds }[];
};

export function minimapContent(items: Item[], scenes: BoardScene[] = []): Overview {
  const connectors = edges({ items });
  const blocks: Overview['blocks'] = [];
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const item of items) {
    const box = bounds(item, connectors);
    if (!box || ![box.x, box.y, box.w, box.h].every(Number.isFinite)) continue;
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.w);
    bottom = Math.max(bottom, box.y + box.h);
    if (item.kind !== 'edge') blocks.push({ kind: item.kind, box });
  }
  const sceneFrames = scenes.map(({ id, title, rect }) => ({ id, title, box: rect }));
  for (const { box } of sceneFrames) {
    left = Math.min(left, box.x); top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.w); bottom = Math.max(bottom, box.y + box.h);
  }
  return { blocks, ...(sceneFrames.length ? { scenes: sceneFrames } : {}), connectors: [...connectors.values()].flatMap(line => {
    const p=linePoints(line);return p.slice(1).map((point,i):[Point,Point]=>[p[i],point]);
  }),
    box: Number.isFinite(left) ? { x: left, y: top, w: right - left, h: bottom - top } : undefined };
}

export function minimapViewport(camera: Camera, view: ViewSize): Bounds {
  const w = Math.max(1, view.w) / camera.zoom, h = Math.max(1, view.h) / camera.zoom;
  return { x: camera.x - w / 2, y: camera.y - h / 2, w, h };
}

export type MinimapProjection = { center: Point; scale: number };
export function minimapProjection(viewport: Bounds, content?: Bounds): MinimapProjection {
  const x = Math.min(viewport.x, content?.x ?? viewport.x);
  const y = Math.min(viewport.y, content?.y ?? viewport.y);
  const w = Math.max(viewport.x + viewport.w, content ? content.x + content.w : -Infinity) - x;
  const h = Math.max(viewport.y + viewport.h, content ? content.y + content.h : -Infinity) - y;
  return { center: { x: x + w / 2, y: y + h / 2 },
    scale: Math.min((minimapSize.w - 2 * inset) / Math.max(1, w), (minimapSize.h - 2 * inset) / Math.max(1, h)) };
}

export function toMinimap({ center, scale }: MinimapProjection, point: Point): Point {
  return { x: (point.x - center.x) * scale + minimapSize.w / 2, y: (point.y - center.y) * scale + minimapSize.h / 2 };
}

export function fromMinimap({ center, scale }: MinimapProjection, point: Point): Point {
  return { x: center.x + (point.x - minimapSize.w / 2) / scale, y: center.y + (point.y - minimapSize.h / 2) / scale };
}

export function minimapRect(projection: MinimapProjection, rect: Bounds): Bounds {
  return { ...toMinimap(projection, rect), w: rect.w * projection.scale, h: rect.h * projection.scale };
}
