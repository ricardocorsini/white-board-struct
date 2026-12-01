import { useEffect, useRef, useState } from 'react';
import { renderEquation } from './equation';
import type { EquationRender, EquationSource } from './equation';
import { Modal, errorMessage } from './ui';

export function EquationDialog({ initial, onApply, onClose }: {
  initial: EquationSource; onApply(value: EquationSource, rendered: EquationRender): void; onClose(): void;
}) {
  const [draft, setDraft] = useState(initial), [result, setResult] = useState<EquationRender & { key: string }>();
  const [error, setError] = useState(''), [busy, setBusy] = useState(true);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    let active = true; setBusy(true);setError('');setResult(undefined);
    const timer = setTimeout(() => { void renderEquation(draft).then(value => { if (active) setResult({...value,key:JSON.stringify(draft)}); })
      .catch(e => { if (active) setError(errorMessage(e)); }).finally(() => { if (active) setBusy(false); }); }, 100);
    return () => { active = false; clearTimeout(timer); };
  }, [draft]);
  const insert = (text: string) => {
    const field = input.current, start = field?.selectionStart ?? draft.source.length, end = field?.selectionEnd ?? start;
    setDraft({ ...draft, source: draft.source.slice(0,start) + text + draft.source.slice(end) });
    requestAnimationFrame(() => { field?.focus();field?.setSelectionRange(start,start+text.length); });
  };
  return <Modal title="Editar equação" onClose={onClose}>
    <form className="preset-form" onSubmit={e => { e.preventDefault();if (result?.key===JSON.stringify(draft) && !busy) onApply(draft,result); }}>
      <label>Fonte LaTeX<textarea ref={input} autoFocus aria-invalid={!!error} aria-describedby={error ? 'equation-error' : undefined}
        rows={4} maxLength={2000} value={draft.source} onChange={e => setDraft({ ...draft, source:e.target.value })} /></label>
      <div role="group" aria-label="Inserção matemática guiada">
        <button type="button" className="btn" onClick={() => insert('\\frac{a}{b}')}>Fração</button>
        <button type="button" className="btn" onClick={() => insert('\\sqrt{x}')}>Raiz</button>
        <button type="button" className="btn" onClick={() => insert('x^{2}')}>Potência</button>
      </div>
      <label>Tamanho da equação<select value={draft.size} onChange={e => setDraft({ ...draft,size:Number(e.target.value) })}>
        {[...new Set([16,24,32,48,64,96,initial.size])].sort((a,b)=>a-b).map(n => <option key={n} value={n}>{n}</option>)}
      </select></label>
      <label>Cor da equação<input type="color" value={draft.color} onChange={e => setDraft({ ...draft,color:e.target.value })} /></label>
      {busy && <p role="status">Preparando prévia local…</p>}
      {error && <div id="equation-error" role="alert"><p>{error}</p><p>Trecho a revisar:</p><code style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{draft.source}</code></div>}
      {result && <img src={result.url} alt="Prévia da equação" style={{ maxWidth:'100%', maxHeight:180, objectFit:'contain' }} />}
      <div className="modal-actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn primary" type="submit" disabled={result?.key!==JSON.stringify(draft) || busy}>Aplicar equação</button></div>
    </form>
  </Modal>;
}
