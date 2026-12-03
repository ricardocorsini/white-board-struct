import { MAX_IMAGE, MAX_ITEMS, checkBoardCapacity, remainingImageBytes, validImage } from './archive.ts';
import { MAX_SCENE_TITLE, isSceneRect } from './board-scenes.ts';
import { contentBounds, uid } from './model.ts';
import type { Asset, Board, BoardScene, Picture, Point } from './model.ts';

export const pdfResolutions = [
  { edge: 900, label: 'Compacta' },
  { edge: 1500, label: 'Padrão' },
  { edge: 2200, label: 'Alta' },
] as const;
export const pdfDescriptionLimit = 800;
export const mib = 1024 * 1024;
const pageGap = 96;

export type PreparedPdfPage = {
  number: number;
  width: number;
  height: number;
  description?: string;
  asset: Asset;
};

// Keep the first occurrence of each page and preserve the order of the typed ranges.
export function parsePdfPageRange(value: string, pageCount: number): number[] {
  const result = new Set<number>();
  for (const part of value.split(/[,;]/)) {
    const match = /^\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*$/.exec(part);
    if (!match) throw new Error('Informe páginas ou intervalos, por exemplo 1, 3–5.');
    const first = Number(match[1]), last = Number(match[2] ?? match[1]);
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last > pageCount || first > last)
      throw new Error(`Use páginas de 1 a ${pageCount}, com o início de cada intervalo antes do fim.`);
    if (last - first + 1 > MAX_ITEMS) throw new Error('Este intervalo contém mais páginas do que um quadro suporta.');
    for (let page = first; page <= last; page++) {
      result.add(page);
      if (result.size > MAX_ITEMS) throw new Error('Esta seleção contém mais páginas do que um quadro suporta.');
    }
  }
  return [...result];
}

export function pdfPageSize(width: number, height: number, longEdge: number) {
  if (![width, height, longEdge].every(n => Number.isFinite(n) && n > 0))
    throw new Error('A página tem dimensões inválidas.');
  const longest = Math.max(width, height);
  const size = { w: width / longest * longEdge, h: height / longest * longEdge };
  if (!size.w || !size.h) throw new Error('A proporção da página não pode ser representada.');
  return size;
}

export function pdfDocumentTitle(fileName: string) {
  return fileName.replace(/\.pdf$/i, '').replace(/\s+/g, ' ').trim() || 'Documento PDF';
}

export function pdfPageTitle(document: string, number: number) {
  const suffix = ` · página ${number}`;
  let title = '';
  for (const character of document) {
    if (title.length + character.length + suffix.length > MAX_SCENE_TITLE) break;
    title += character;
  }
  return title + suffix;
}

export function checkPdfImportBudget(board: Board, pageCount: number, bytes: number) {
  if (pageCount < 1 || pageCount > MAX_ITEMS - board.items.length)
    throw new Error('Escolha uma quantidade de páginas que caiba no limite de objetos do quadro.');
  if (!(bytes > 0) || bytes > remainingImageBytes(board))
    throw new Error('O limite escolhido deve caber no espaço disponível para imagens do quadro.');
}

export function insertPdfPages(board: Board, fileName: string, pages: readonly PreparedPdfPage[],
  center: Point, budget: number): { board: Board; scenes: BoardScene[] } {
  checkPdfImportBudget(board, pages.length, budget);
  const media = { ...board.assets }, items: Picture[] = [], scenes: BoardScene[] = [];
  const occupied = contentBounds(board.items), numbers = new Set<number>();
  const firstSize = pdfPageSize(pages[0].width, pages[0].height, 1000);
  const x = occupied ? occupied.x + occupied.w + pageGap : center.x - firstSize.w / 2;
  let top = occupied?.y ?? center.y - firstSize.h / 2, used = 0;
  for (const page of pages) {
    const { number, description, asset } = page;
    if (!Number.isSafeInteger(number) || number < 1 || numbers.has(number))
      throw new Error('A seleção contém uma página inválida ou repetida.');
    numbers.add(number);
    if (asset.mime !== 'image/png' || !validImage(asset.bytes, asset.mime) || asset.bytes.length > MAX_IMAGE)
      throw new Error(`A página ${number} não cabe como imagem. Use uma resolução menor.`);
    used += asset.bytes.length;
    if (used > budget) throw new Error(`A página ${number} ultrapassa o orçamento. Reduza a resolução ou importe menos páginas.`);
    const rect = { x, y: top, ...pdfPageSize(page.width, page.height, 1000) };
    if (!isSceneRect(rect)) throw new Error('Não há espaço para posicionar as páginas ao lado do conteúdo existente.');
    const title = pdfPageTitle(pdfDocumentTitle(fileName), number);
    const alt = description?.trim() ? `${title} — ${description.trim().slice(0, pdfDescriptionLimit)}` : title;
    const imageId = uid();
    media[imageId] = asset;
    items.push({ ...rect, id: uid(), kind: 'image', asset: imageId, alt, locked: true, backdrop: true });
    scenes.push({ id: uid(), title, rect });
    top += rect.h + pageGap;
  }
  const next = { ...board, items: [...items, ...board.items], assets: media, scenes: [...(board.scenes ?? []), ...scenes] };
  checkBoardCapacity(next);
  return { board: next, scenes };
}
