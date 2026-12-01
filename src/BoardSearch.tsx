import {useEffect,useMemo,useRef,useState} from 'react';
import type {Board} from './model';
import {findInBoard,indexBoard} from './board-search';
import type {SearchResult,SearchTarget} from './board-search';
export function BoardSearch({board,focusToken,onPick,onClose}:{board:Board;focusToken:number;onPick(target:SearchTarget):void;onClose():void}){
  const input=useRef<HTMLInputElement>(null),[query,setQuery]=useState(''),[active,setActive]=useState('');
  const index=useMemo(()=>indexBoard(board),[board.items]);
  const results=useMemo(()=>findInBoard(index,query),[index,query]);
  useEffect(()=>{input.current?.focus();},[focusToken]);
  useEffect(()=>{if(active&&!results.some(r=>r.key===active))setActive('');},[active,results]);
  useEffect(()=>{
    if(active)input.current?.parentElement?.querySelector<HTMLButtonElement>(`[data-search-result="${CSS.escape(active)}"]`)?.scrollIntoView({block:'nearest'});
  },[active,results]);
  const current=results.findIndex(r=>r.key===active),start=Math.max(0,Math.min(results.length-100,current-30));
  function choose(result:SearchResult){setActive(result.key);onPick({itemId:result.itemId,topicId:result.topicId});}
  function next(direction:number){if(!results.length)return;const next=current<0?(direction>0?0:results.length-1):(current+direction+results.length)%results.length;choose(results[next]);}
  return <section className="board-search-panel" data-board-search="" aria-label="Localizar no quadro"
    onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();}
      else if(e.key==='F3'||e.key==='Enter'&&e.target===input.current){e.preventDefault();e.stopPropagation();next(e.shiftKey?-1:1);}
      else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&e.target===input.current){e.preventDefault();e.stopPropagation();next(e.key==='ArrowDown'?1:-1);}
    }}>
    <header><strong>Localizar no quadro</strong><button className="btn quiet" type="button" aria-label="Fechar Localizar" onClick={onClose}>Fechar</button></header>
    <input ref={input} type="search" aria-label="Texto para localizar" placeholder="Texto, nota, equação, etapa…" value={query}
      onChange={e=>{setQuery(e.target.value);setActive('');}}/>
    <div className="search-navigation">
      <button className="btn quiet" type="button" disabled={!results.length} onClick={()=>next(-1)}>Anterior</button>
      <span role="status">{query.trim()?`${results.length} resultado${results.length===1?'':'s'}${current>=0?` · ${current+1} de ${results.length}`:''}`:'Digite um texto para buscar.'}</span>
      <button className="btn quiet" type="button" disabled={!results.length} onClick={()=>next(1)}>Próximo</button>
    </div>
    {query.trim()&&!results.length&&<p>Nenhum resultado encontrado.</p>}
    {results.length>100&&<small>Exibindo {start+1}–{Math.min(start+100,results.length)}. Anterior/Próximo percorre todos os resultados.</small>}
    <ol aria-label="Resultados da busca">{results.slice(start,start+100).map(result=><li key={result.key}>
      <button type="button" data-search-result={result.key} aria-current={active===result.key?'true':undefined} onClick={()=>choose(result)}>
        <strong>{result.kind==='Tópico'?'Tópico · ':''}{result.context}</strong><span>{result.snippet}</span>
      </button>
    </li>)}</ol>
  </section>;
}
