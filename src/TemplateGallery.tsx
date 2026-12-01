import {useEffect,useRef,useState} from 'react';
import type {Board} from './model';
import type {Workspace} from './storage';
import {builtinTemplates} from './template-model';
import {listTemplates,readTemplate,saveTemplate} from './template-store';
import type {PersonalTemplate} from './template-store';
import {thumbnail} from './scene';
import {Modal,errorMessage} from './ui';

function BuiltinPreview({create}:{create:()=>Board}){
  const [preview,setPreview]=useState<string>();
  useEffect(()=>{let active=true;void thumbnail(create()).then(p=>{if(active)setPreview(p)}).catch(()=>{});return()=>{active=false}},[create]);
  return preview?<img src={preview} alt="" loading="lazy" decoding="async"/>:<span>Prévia do modelo</span>;
}
export function TemplateGallery({space,mode,onChoose,onClose}:{space:Workspace;mode:'create'|'insert';onChoose:(board:Board,title:string)=>void;onClose:()=>void}){
  const [models,setModels]=useState<PersonalTemplate[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[refresh,setRefresh]=useState(0),[busy,setBusy]=useState(false);
  const pending=useRef(false),active=useRef(true);
  useEffect(()=>()=>{active.current=false},[]);
  useEffect(()=>{let alive=true;setLoading(true);setError('');setModels([]);
    void listTemplates(space).then(v=>{if(alive)setModels(v)}).catch(e=>{if(alive)setError(errorMessage(e))}).finally(()=>{if(alive)setLoading(false)});
    return()=>{alive=false};
  },[space,refresh]);
  async function choose(source:Board|PersonalTemplate,title:string){
    if(pending.current)return;pending.current=true;setBusy(true);setError('');
    try{const board='items' in source?source:await readTemplate(space,source.name);if(active.current)onChoose(board,title)}
    catch(e){if(active.current)setError(errorMessage(e))}finally{pending.current=false;if(active.current)setBusy(false)}
  }
  return <Modal title={mode==='create'?'Modelos de aula':'Inserir modelo nesta aula'} onClose={onClose}>
    <div className="model-gallery">
      <p>{mode==='create'?'Cada uso cria uma aula independente.':'Escolha um modelo e depois a posição no quadro. A inserção pode ser desfeita de uma vez.'}</p>
      <h3>Modelos do aplicativo</h3>
      <div className="model-grid">{builtinTemplates.map(t=><button className="model-card" key={t.id} disabled={busy} onClick={()=>void choose(t.create(),t.title)}><BuiltinPreview create={t.create}/><strong>{t.title}</strong><small>{mode==='create'?'Criar aula a partir deste modelo':'Escolher para inserir'}</small></button>)}</div>
      <div className="section-heading"><h3>Meus modelos</h3><button className="btn outline" disabled={busy||loading} onClick={()=>setRefresh(n=>n+1)}>Atualizar modelos</button></div>
      <p className="model-source">Origem: {space.label}</p>
      {error&&<p role="alert">{error}</p>}
      {loading?<p role="status">Carregando modelos…</p>:!models.length?<p>Nenhum modelo pessoal nesta pasta. No editor, use Salvar como modelo.</p>:<div className="model-grid">{models.map(t=><button className="model-card" key={t.name} disabled={busy||!t.available} onClick={()=>void choose(t,t.title)} title={t.name}>
        {t.preview?<img src={t.preview} alt="" loading="lazy" decoding="async"/>:<span className="model-no-preview">Prévia indisponível</span>}
        <strong>{t.title}</strong><small>{!t.available?'Modelo movido ou indisponível':t.error?'Erro de leitura: atualize a galeria':t.name}</small>
      </button>)}</div>}
      <div className="modal-actions"><button className="btn outline" onClick={onClose}>Cancelar</button></div>
    </div>
  </Modal>;
}
export function SaveTemplateDialog({space,board,onClose,onSaved}:{space:Workspace;board:Board;onClose:()=>void;onSaved:(message:string)=>void}){
  const [name,setName]=useState(board.title),[preview,setPreview]=useState<string>(),[preparing,setPreparing]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const pending=useRef(false),active=useRef(true);
  useEffect(()=>{active.current=true;void thumbnail(board).then(p=>{if(active.current)setPreview(p)}).catch(e=>{if(active.current)setError(errorMessage(e))}).finally(()=>{if(active.current)setPreparing(false)});return()=>{active.current=false}},[board]);
  async function save(){if(pending.current)return;pending.current=true;setBusy(true);setError('');
    try{const result=await saveTemplate(space,board,name,preview);if(active.current)onSaved(result.warning??'Modelo salvo. A aula original permanece independente.')}
    catch(e){if(active.current)setError(errorMessage(e))}finally{pending.current=false;if(active.current)setBusy(false)}
  }
  return <Modal title="Salvar como modelo" onClose={()=>{if(!pending.current)onClose()}}><form className="model-gallery" onSubmit={e=>{e.preventDefault();void save()}}>
    <label>Nome do modelo<input autoFocus required maxLength={180} value={name} onChange={e=>setName(e.target.value)}/></label>
    <p>Origem: {space.label}. Um novo arquivo é criado; nomes iguais não sobrescrevem modelos anteriores.</p>
    {preview&&<img className="model-save-preview" src={preview} alt="Prévia do modelo"/>}
    {preparing&&<p role="status">Preparando prévia…</p>}{error&&<p role="alert">{error}</p>}
    <div className="modal-actions"><button type="button" className="btn outline" disabled={busy} onClick={onClose}>Cancelar</button><button className="btn primary" disabled={preparing||busy||!name.trim()}>{busy?'Salvando…':'Salvar modelo'}</button></div>
  </form></Modal>;
}
