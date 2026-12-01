import { useEffect, useMemo, useRef, useState } from 'react';
import { fileStem } from './archive';
import type { Board } from './model';
import { planPng } from './png-size';
import type { PngFrame } from './png-size';
import { rasterScene, renderPng } from './scene';
import { prepareBoardFonts } from './text-box';
import { exportPng,exportSvg } from './storage';
import { Modal, errorMessage } from './ui';

const dimensions = (frame: PngFrame) =>
  `${frame.width.toLocaleString('pt-BR')} × ${frame.height.toLocaleString('pt-BR')} px`;
type Background = 'board' | 'transparent';
type Scene = ReturnType<typeof rasterScene>;
const sceneValue = (id: string) => 'scene:' + id;

export function ExportDialog({ board, selected, onExportBoard, onExported, onClose }: {
  board: Board;
  selected: string[];
  onExportBoard(): Promise<boolean>;
  onExported(): void;
  onClose(): void;
}) {
  const [format, setFormat] = useState<'wbs' | 'png' | 'svg'>('wbs');
  const [scope, setScope] = useState('board');
  const [scale, setScale] = useState<1 | 2>(1);
  const [margins, setMargins] = useState({ content: 16, scene: 0 });
  const [background, setBackground] = useState<Background>('board');
  const [reduced, setReduced] = useState(false);
  const [fonts, setFonts] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const cache = useRef<{ scene: Scene; frame: PngFrame; background: Background; image: Promise<Blob> } | null>(null);
  const sceneIndex = board.scenes?.findIndex(saved => scope === sceneValue(saved.id)) ?? -1;
  const namedScene = board.scenes?.[sceneIndex];
  const marginKind = namedScene ? 'scene' : 'content';
  const margin = margins[marginKind];

  useEffect(() => {
    if (format === 'wbs' || fonts !== 'loading') return;
    let active = true;
    void prepareBoardFonts().then(() => {
      if (active) setFonts('ready');
    }, () => {
      if (active) setFonts('error');
    });
    return () => { active = false; };
  }, [format, fonts]);

  const prepared = useMemo(() => {
    if (format === 'wbs' || fonts !== 'ready') return {};
    try {
      return { scene: rasterScene(board, namedScene ? { clip: namedScene.rect }
        : scope === 'selection' ? { selection: new Set(selected) } : undefined) };
    } catch (error) {
      return { error: errorMessage(error) };
    }
  }, [board, selected, format, fonts, scope, namedScene]);
  const scene = prepared.scene;
  const box = scene?.box;
  const plan = useMemo(() => box && (format==='svg'?{requested:{x:box.x-margin,y:box.y-margin,width:Math.max(1,Math.ceil(box.w+2*margin)),height:Math.max(1,Math.ceil(box.h+2*margin)),scale:1}}:planPng(box, scale, margin)), [box, scale, margin,format]);
  const frame = plan && (plan.reduced ? (reduced ? plan.reduced : undefined) : plan.requested);

  function clear() {
    setMessage('');
    setReduced(false);
    cache.current = null;
  }
  function png(source: Scene, output: PngFrame) {
    const current = cache.current;
    if (current?.scene === source && current.frame === output && current.background === background)
      return current.image;
    // Start after the clipboard call can claim the click's transient activation.
    const image = Promise.resolve().then(() => renderPng(source, output, background));
    cache.current = { scene: source, frame: output, background, image };
    void image.catch(() => {
      if (cache.current?.image === image) cache.current = null;
    });
    return image;
  }
  async function perform(action: 'save' | 'copy') {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setMessage('');
    try {
      if (format === 'wbs') {
        if (await onExportBoard()) onClose();
        return;
      }
      if (!scene || !frame) return;
      if (action === 'copy') {
        const fallback = 'Área de transferência indisponível. Use Salvar PNG para obter a imagem.';
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
          setMessage(fallback);
          return;
        }
        const image = png(scene, frame);
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
          await image;
          setMessage('Imagem copiada. Cole no aplicativo de destino.');
        } catch {
          await image;
          setMessage(fallback);
        }
      } else {
        const stem = namedScene ? fileStem(`${sceneIndex + 1} - ${namedScene.title} - ${board.title}`)
          : fileStem(board.title) + (scope === 'selection' ? ' - seleção' : '');
        const name = stem + '.png';
        if(format==='svg'){
          const {renderSvg}=await import('./svg-export');
          const graphic=await renderSvg(scene,frame,background,namedScene?.title??board.title,namedScene?`Cena ${sceneIndex+1} de ${board.title}`:scope==='selection'?`Seleção de ${board.title}`:`Quadro ${board.title}`);
          if(await exportSvg(stem+'.svg',graphic))onExported();
        }else if (await exportPng(name, await png(scene, frame))) onExported();
      }
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  return <Modal title="Exportar quadro" onClose={() => { if (!working.current) onClose(); }}>
    <form className="export-form" aria-busy={busy} onSubmit={e => { e.preventDefault(); void perform('save'); }}>
      <label>Formato<select disabled={busy} value={format} onChange={e => {
        setFormat(e.target.value === 'png' ? 'png' : e.target.value==='svg'?'svg':'wbs'); clear();
      }}>
        <option value="wbs">Quadro editável (.wbs)</option>
        <option value="png">Imagem PNG (.png)</option>
        <option value="svg">Imagem vetorial SVG (.svg)</option>
      </select></label>
      {format !== 'wbs' && <>
        <div className="export-options">
          <label>Alcance<select disabled={busy} value={scope} onChange={e => {
            setScope(e.currentTarget.value); clear();
          }}>
            <option value="board">Quadro inteiro</option>
            <option value="selection" disabled={!selected.length}>Seleção atual</option>
            {!!board.scenes?.length && <optgroup label="Cenas salvas">
              {board.scenes.map((saved, index) =>
                <option key={saved.id} value={sceneValue(saved.id)}>{index + 1}. {saved.title}</option>)}
            </optgroup>}
          </select></label>
          {format==='png'&&<label>Escala<select disabled={busy} value={scale} onChange={e => {
            setScale(e.target.value === '2' ? 2 : 1); clear();
          }}>
            <option value="1">1×</option><option value="2">2×</option>
          </select></label>}
          <label>Margem<select disabled={busy} value={margin} onChange={e => {
            const value = Number(e.currentTarget.value);
            setMargins(previous => ({ ...previous, [marginKind]: value })); clear();
          }}>
            <option value="0">Sem margem</option>
            {[16, 32, 64].map(n => <option key={n} value={n}>{n} px a 1×</option>)}
          </select></label>
          <label>Fundo<select disabled={busy} value={background} onChange={e => {
            setBackground(e.target.value === 'transparent' ? 'transparent' : 'board');
            setMessage('');
            cache.current = null;
          }}>
            <option value="board">Fundo do quadro</option>
            <option value="transparent">Transparente</option>
          </select></label>
        </div>
        {plan?.reduced && !reduced ? <div className="export-limit">
          <p>{dimensions(plan.requested)} excede o limite de imagem.</p>
          <button type="button" className="btn outline" onClick={() => setReduced(true)}>
            Usar escala reduzida · {dimensions(plan.reduced)}
          </button>
        </div> : <p aria-live="polite" className="export-dimensions">
          {frame ? dimensions(frame) + (plan?.reduced ? ' · escala reduzida' : '')
            : fonts === 'loading' ? 'Preparando fontes…'
            : fonts === 'error' ? 'Não foi possível carregar as fontes locais.'
            : prepared.error ?? 'Não há objetos neste alcance.'}
        </p>}
      </>}
      {message && <p role="status">{message}</p>}
      <footer className="modal-buttons">
        <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Cancelar</button>
        {format === 'png' && <button type="button" className="btn outline" disabled={busy || !frame}
          onClick={() => void perform('copy')}>Copiar como imagem</button>}
        <button type="submit" className="btn primary" disabled={busy || (format !== 'wbs' && !frame)}>
          {busy ? 'Preparando…' : format === 'png' ? 'Salvar PNG' : format==='svg'?'Salvar SVG':'Exportar .wbs'}
        </button>
      </footer>
    </form>
  </Modal>;
}
