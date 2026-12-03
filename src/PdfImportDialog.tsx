import { useEffect, useRef, useState } from 'react';
import { MAX_IMAGE, MAX_ITEMS } from './archive';
import { mib, parsePdfPageRange, pdfDescriptionLimit, pdfDocumentTitle, pdfPageTitle, pdfResolutions } from './pdf-import';
import type { PreparedPdfPage } from './pdf-import';
import type { LocalPdf } from './pdf-reader';
import { Modal, errorMessage } from './ui';

const perBatch = 8;
const formatMiB = (bytes: number) => `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(bytes / mib)} MiB`;
type Preview = { url: string; width: number; height: number } | 'unavailable';

export function PdfImportDialog({ file, availableBytes, availableItems, onClose, onImport }: {
  file: File;
  availableBytes: number;
  availableItems: number;
  onClose(): void;
  onImport(pages: PreparedPdfPage[], budget: number): void;
}) {
  const [pdf, setPdf] = useState<LocalPdf>();
  const [openFailure, setOpenFailure] = useState('');
  const [message, setMessage] = useState('');
  const [selection, setSelection] = useState<number[]>([]);
  const selected = new Set(selection);
  const [range, setRange] = useState('');
  const [descriptions, setDescriptions] = useState<Record<number, string>>({});
  const [edge, setEdge] = useState<number>(pdfResolutions[1].edge);
  const [budgetText, setBudgetText] = useState('');
  const [batch, setBatch] = useState(0);
  const [previews, setPreviews] = useState<Record<number, Preview>>({});
  const [progress, setProgress] = useState<{ number: number; done: number; bytes: number }>();
  const lifetime = useRef<AbortController | undefined>(undefined);
  const conversion = useRef<AbortController | undefined>(undefined);
  const thumbnailWork = useRef<AbortController | undefined>(undefined);
  const documentTitle = pdfDocumentTitle(file.name);
  const start = batch * perBatch + 1;
  const count = pdf ? Math.min(perBatch, pdf.pageCount - start + 1) : 0;
  const visible = Array.from({ length: Math.max(0, count) }, (_, index) => start + index);
  const limit = budgetText === '' ? availableBytes : Math.floor(Number(budgetText) * mib);
  const validBudget = Number.isFinite(limit) && limit > 0 && limit <= availableBytes;

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    void import('./pdf-reader').then(async ({ openLocalPdf }) => {
      controller.signal.throwIfAborted();
      const ready = await openLocalPdf(file, controller.signal);
      if (!controller.signal.aborted) setPdf(ready);
    }).catch(error => { if (!controller.signal.aborted) setOpenFailure(errorMessage(error)); });
    return () => {
      conversion.current?.abort();
      thumbnailWork.current?.abort();
      controller.abort();
    };
  }, [file]);

  const busy = !!progress;
  useEffect(() => {
    setPreviews({});
    if (!pdf || busy) return;
    const op = new AbortController(), urls: string[] = [];
    thumbnailWork.current = op;
    void (async () => {
      for (let index = 0; index < count && !op.signal.aborted; index++) {
        const number = start + index;
        try {
          const raster = await pdf.render(number, 220, op.signal);
          if (op.signal.aborted) return;
          const url = URL.createObjectURL(raster.blob);
          urls.push(url);
          setPreviews(previous => ({ ...previous, [number]: { width: raster.width, height: raster.height, url } }));
        } catch {
          if (op.signal.aborted) return;
          setPreviews(previous => ({ ...previous, [number]: 'unavailable' }));
        }
      }
    })();
    return () => {
      op.abort();
      urls.forEach(url => URL.revokeObjectURL(url));
      if (thumbnailWork.current === op) thumbnailWork.current = undefined;
    };
  }, [pdf, start, count, busy]);

  function toggle(number: number) {
    setMessage('');
    setSelection(current => current.includes(number) ? current.filter(n => n !== number) : [...current, number]);
  }

  function applyRange() {
    if (!pdf) return;
    try {
      const pages = parsePdfPageRange(range, pdf.pageCount);
      setSelection(pages);
      setBatch(Math.floor((pages[0] - 1) / perBatch));
      setMessage('');
    } catch (error) { setMessage(errorMessage(error)); }
  }

  async function importSelection() {
    if (!pdf || conversion.current || !validBudget || !selection.length || selection.length > availableItems) return;
    const op = new AbortController(), owner = lifetime.current?.signal;
    conversion.current = op;
    thumbnailWork.current?.abort();
    setMessage('');
    setProgress({ number: selection[0], done: 0, bytes: 0 });
    try {
      const pages: PreparedPdfPage[] = [];
      let bytes = 0;
      for (const number of selection) {
        op.signal.throwIfAborted();
        setProgress({ number, done: pages.length, bytes });
        let raster;
        try { raster = await pdf.render(number, edge, op.signal); }
        catch {
          op.signal.throwIfAborted();
          throw new Error(`Não foi possível converter a página ${number}. Desmarque-a ou confira o PDF em outro leitor.`);
        }
        if (raster.blob.size > MAX_IMAGE)
          throw new Error(`A página ${number} excede 24 MiB. Selecione uma resolução menor.`);
        bytes += raster.blob.size;
        if (bytes > limit)
          throw new Error(`A página ${number} ultrapassa o orçamento de ${formatMiB(limit)}. Reduza a resolução ou selecione menos páginas.`);
        const asset = { mime: 'image/png', bytes: new Uint8Array(await raster.blob.arrayBuffer()) };
        pages.push({ number, width: raster.width, height: raster.height, description: descriptions[number], asset });
      }
      op.signal.throwIfAborted();
      owner?.throwIfAborted();
      onImport(pages, limit);
    } catch (error) {
      if (!owner?.aborted) setMessage(op.signal.aborted
        ? 'Conversão cancelada. Nenhuma página foi inserida.' : errorMessage(error));
    } finally {
      if (conversion.current === op) conversion.current = undefined;
      if (!owner?.aborted) setProgress(undefined);
    }
  }

  return <Modal title="Importar páginas de PDF" className="pdf-import-dialog" onClose={onClose} descriptionId="pdf-import-info">
    <div className="pdf-import">
      <p id="pdf-import-info"><strong>{file.name}</strong>{pdf && ` · ${pdf.pageCount} ${pdf.pageCount === 1 ? 'página' : 'páginas'}`}<br />
        As páginas serão fundos bloqueados. Você pode escrever e desenhar por cima. O arquivo permanece no seu computador.
      </p>
      {openFailure ? <p className="pdf-import-error" role="alert">{openFailure}</p>
        : !pdf ? <p role="status">Lendo o PDF…</p> : <>
          <fieldset disabled={busy} className="pdf-import-controls">
            <legend className="visually-hidden">Seleção e tamanho</legend>
            <div className="pdf-import-range">
              <label>Páginas ou intervalo<input type="text" value={range} maxLength={1000} placeholder="1, 3–5" onChange={e => setRange(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); applyRange(); } }} /></label>
              <button type="button" className="btn outline" onClick={applyRange}>Aplicar seleção</button>
            </div>
            <div className="pdf-import-actions">
              <button type="button" className="btn outline" onClick={() => {
                if (pdf.pageCount > MAX_ITEMS) { setMessage('O documento tem mais páginas do que um quadro suporta. Selecione um intervalo.'); return; }
                setSelection(Array.from({ length: pdf.pageCount }, (_, index) => index + 1));
                setMessage('');
              }}>Selecionar tudo</button>
              <button type="button" className="btn outline" onClick={() => { setSelection([]); setRange(''); setMessage(''); }}>Limpar seleção</button>
              <p role="status">{selection.length} {selection.length === 1 ? 'página selecionada' : 'páginas selecionadas'}</p>
            </div>
            <p className="pdf-import-hint">Marque as páginas na ordem desejada ou digite os números. Use Tab e Espaço nas miniaturas.</p>
            <div className="pdf-import-settings">
              <label>Resolução<select value={edge} onChange={e => setEdge(Number(e.target.value))}>
                {pdfResolutions.map(option => <option key={option.edge} value={option.edge}>{option.label} · {option.edge} px</option>)}
              </select></label>
              <label>Orçamento (MiB)<input type="number" min="0" step="any" value={budgetText} onChange={e => setBudgetText(e.target.value)}
                aria-describedby="pdf-budget-info" /></label>
            </div>
            <p className="pdf-import-hint" id="pdf-budget-info">
              Disponível no quadro {formatMiB(availableBytes)}. Deixe em branco para usar esse limite.
              {selection.length > 0 && ` Estimativa antes da compressão: até ${formatMiB(selection.length * edge * edge * 4)}. O tamanho real em PNG é conferido na conversão.`}
            </p>
            {!validBudget && <p className="pdf-import-error" role="status">Use um orçamento maior que zero e dentro do espaço disponível.</p>}
            {selection.length > availableItems && <p className="pdf-import-error" role="status">O quadro só comporta mais {availableItems} objetos. Selecione menos páginas.</p>}
          </fieldset>
          {!busy && <fieldset className="pdf-import-controls">
            <legend className="visually-hidden">Miniaturas do PDF</legend>
            <div className="pdf-import-navigation">
              <button type="button" className="btn outline" disabled={!batch} onClick={() => setBatch(batch - 1)}>Páginas anteriores</button>
              <span role="status">{start}–{start + count - 1} de {pdf.pageCount}</span>
              <button type="button" className="btn outline" disabled={start + count > pdf.pageCount} onClick={() => setBatch(batch + 1)}>Próximas páginas</button>
            </div>
            <ul className="pdf-import-pages">
              {visible.map(number => {
                const title = pdfPageTitle(documentTitle, number), preview = previews[number];
                return <li key={number} data-pdf-preview={number}>
                  <label className="pdf-import-page">
                    <span className="pdf-import-thumbnail">
                      {preview === 'unavailable' ? <span>Prévia indisponível</span> : preview
                        ? <img src={preview.url} alt="" width={preview.width} height={preview.height} />
                        : <span>Carregando miniatura…</span>}
                    </span>
                    <span className="pdf-import-check"><input type="checkbox" checked={selected.has(number)} onChange={() => toggle(number)}
                      aria-label={`Selecionar ${title}`} /> Página {number}</span>
                  </label>
                  <label className="pdf-import-description">Texto alternativo<input type="text" aria-label={`Texto alternativo da página ${number}`}
                    placeholder="Descrição opcional" maxLength={pdfDescriptionLimit} value={descriptions[number] ?? ''}
                    onChange={e => { const value = e.currentTarget.value; setDescriptions(previous => ({ ...previous, [number]: value })); }} /></label>
                </li>;
              })}
            </ul>
          </fieldset>}
          {progress && <div className="pdf-import-progress">
            <p role="status">Convertendo página {progress.number} · {progress.done} de {selection.length} prontas · {formatMiB(progress.bytes)}</p>
            <progress max={selection.length} value={progress.done} aria-label="Páginas convertidas" />
          </div>}
        </>}
      {message && <p className="pdf-import-error" role="alert">{message}</p>}
      <footer className="modal-buttons">
        <button type="button" className="btn secondary" onClick={busy ? () => conversion.current?.abort() : onClose}>
          {busy ? 'Cancelar conversão' : 'Cancelar'}
        </button>
        <button type="button" className="btn primary" disabled={!pdf || busy || !selection.length || !validBudget || selection.length > availableItems}
          onClick={() => void importSelection()}>Importar páginas</button>
      </footer>
    </div>
  </Modal>;
}
