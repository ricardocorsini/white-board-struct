import { getDocument, GlobalWorkerOptions, PermissionFlag } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { MAX_ARCHIVE } from './archive';
import { pdfPageSize } from './pdf-import';

GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfRaster = { width: number; height: number; blob: Blob };
export type LocalPdf = {
  pageCount: number;
  render(number: number, edge: number, signal: AbortSignal): Promise<PdfRaster>;
};

function openError(error: unknown) {
  const name = error instanceof Error ? error.name : (error as { name?: string } | null)?.name;
  if (name === 'PasswordException') return new Error('Este PDF é protegido por senha. Abra uma cópia sem senha para importar.');
  if (name === 'InvalidPDFException' || name === 'ResponseException')
    return new Error('O PDF está danificado, incompleto ou não tem páginas válidas.');
  return new Error('Não foi possível ler o PDF localmente. Confira se ele abre em outro leitor.');
}

export async function openLocalPdf(file: File, signal: AbortSignal): Promise<LocalPdf> {
  if (file.size > MAX_ARCHIVE) throw new Error('O PDF de origem excede o limite de 128 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  if (!new TextDecoder('ascii').decode(bytes.subarray(0, 1024)).includes('%PDF-'))
    throw new Error('O arquivo não é um PDF válido ou está danificado.');

  const local = new URL(`${import.meta.env.BASE_URL}pdf-resources/`, document.baseURI);
  const loading = getDocument({
    data: bytes,
    cMapUrl: new URL('cmaps/', local).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('standard_fonts/', local).href,
    wasmUrl: new URL('wasm/', local).href,
    iccUrl: new URL('iccs/', local).href,
    useWorkerFetch: false,
    useSystemFonts: false,
    disableFontFace: true,
    enableXfa: false,
    stopAtErrors: true,
    isEvalSupported: false,
    canvasMaxAreaInBytes: 32 * 1024 * 1024,
  });
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener('abort', dispose);
    void loading.destroy().catch(() => {});
  };
  signal.addEventListener('abort', dispose, { once: true });
  let pdf;
  try {
    pdf = await loading.promise;
  } catch (error) {
    dispose();
    signal.throwIfAborted();
    throw openError(error);
  }
  try {
    signal.throwIfAborted();
    const permissions = await pdf.getPermissions();
    signal.throwIfAborted();
    if (permissions && !permissions.includes(PermissionFlag.COPY))
      throw new Error('Este PDF protegido não permite copiar conteúdo. Use uma cópia que autorize a importação.');
    if (!Number.isSafeInteger(pdf.numPages) || pdf.numPages < 1)
      throw new Error('O PDF não contém páginas válidas.');
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    pageCount: pdf.numPages,
    async render(number, edge, operation) {
      signal.throwIfAborted();
      operation.throwIfAborted();
      const page = await pdf.getPage(number);
      const surface = document.createElement('canvas');
      try {
        signal.throwIfAborted();
        operation.throwIfAborted();
        const source = page.getViewport({ scale: 1 });
        const size = pdfPageSize(source.width, source.height, edge);
        const viewport = page.getViewport({ scale: edge / Math.max(source.width, source.height) });
        surface.width = Math.max(1, Math.ceil(size.w));
        surface.height = Math.max(1, Math.ceil(size.h));
        const task = page.render({ canvas: surface, viewport, background: '#ffffff' });
        const abort = () => task.cancel();
        operation.addEventListener('abort', abort, { once: true });
        try { await task.promise; }
        finally { operation.removeEventListener('abort', abort); }
        signal.throwIfAborted();
        operation.throwIfAborted();
        const blob = await new Promise<Blob>((resolve, reject) => surface.toBlob(
          value => value ? resolve(value) : reject(new Error('Não foi possível codificar a imagem.')), 'image/png'));
        signal.throwIfAborted();
        operation.throwIfAborted();
        return { width: source.width, height: source.height, blob };
      } finally {
        surface.width = surface.height = 0;
        if (!disposed) page.cleanup();
      }
    },
  };
}
