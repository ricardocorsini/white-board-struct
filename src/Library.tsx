import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  ClipboardPaste,
  File as FileIcon,
  FilePlus2,
  Folder,
  FolderOpen,
  Layers3,
  LayoutGrid,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Type,
} from 'lucide-react';
import { blank, initialCamera, lesson } from './model';
import { canPick, importPackage, listCards, native, openWorkspace, workspaceOptions,readLocalSetting,writeLocalSetting } from './storage';
import type { Entry, LibraryEntry, Mode, OpenBoard, Workspace } from './storage';
import { Brand, IconButton, OpenFileButton, errorMessage } from './ui';
import { DesktopOpen } from './DesktopOpen';
import { RecoveryList } from './RecoveryList';
import {defaultPreferences,readPreferences,preferencesKey,isFavorite,toggleFavorite,visibleLibrary} from './library-preferences';
import type {LibraryPreferences} from './library-preferences';

function CardPreview({entry}:{entry:LibraryEntry}){
  const host=useRef<HTMLDivElement>(null),[visible,setVisible]=useState(false);
  useEffect(()=>{const node=host.current;if(!node)return;
    if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect()}},{rootMargin:'150px'});
    observer.observe(node);return()=>observer.disconnect();
  },[]);
  return <div className="card-thumb" ref={host}>{entry.card?.preview?(visible?<img src={entry.card.preview} alt="" loading="lazy" decoding="async"/>:<FileIcon size={30}/>):<><FileIcon size={30}/><span>{entry.readError?'Falha de leitura':'Prévia indisponível'}</span></>}</div>;
}
import {TemplateGallery} from './TemplateGallery';
import {isTemplateFile,templateDocument} from './template-model';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="library-shell">
      <header className="library-nav">
        <div className="nav-inner">
          <Brand />
          <div className="openstruct">
            <Layers3 size={18} />
            <span>OpenStruct</span>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
export function Setup({
  onOpen,
  onCancel,
  notice,
}: {
  onOpen: (s: Workspace) => void;
  onCancel?: () => void;
  notice: (s: string) => void;
}) {
  const [options, setOptions] = useState<{ default: string; recent?: string | null }>({
    default: native() ? 'Documentos / WhiteboardStruct' : 'Neste navegador',
  });
  const [busy, setBusy] = useState(false),
    pending = useRef(false);
  useEffect(() => {
    let active = true;
    workspaceOptions()
      .then((o) => {
        if (active) setOptions(o);
      })
      .catch((e) => notice(errorMessage(e)));
    return () => {
      active = false;
    };
  }, [notice]);
  async function choose(mode: Mode) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const s = await openWorkspace(mode);
      if (s) onOpen(s);
    } catch (e) {
      notice(errorMessage(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const previous = !!options.recent && options.recent !== options.default;
  return (
    <Shell>
      <main className="library-main setup-main">
        <div className="section-trail">
          <LayoutGrid size={15} /> Biblioteca <ChevronRight size={13} />
          <span>Pasta de trabalho</span>
        </div>
        <div className="welcome-card">
          <section className="welcome-copy">
            <h1>
              Escolha a pasta
              <br />
              dos seus quadros<span>.</span>
            </h1>
            <p>
              Guarde desenhos, textos, imagens e fluxogramas em um arquivo que você pode levar para outra
              aula.
            </p>
            <div className="location-card">
              <span className="folder-icon">
                <FolderOpen size={22} />
              </span>
              <div>
                <small>
                  {previous
                    ? 'Última pasta utilizada'
                    : native()
                      ? 'Pasta padrão'
                      : 'Armazenamento padrão'}
                </small>
                <strong title={options.recent || options.default}>
                  {options.recent || options.default}
                </strong>
              </div>
            </div>
            <div className="start-actions">
              <button
                className="btn primary"
                disabled={busy}
                onClick={() => void choose(previous ? 'recent' : 'default')}
              >
                Abrir biblioteca <ArrowRight size={17} />
              </button>
              {canPick() && (
                <button className="btn outline" disabled={busy} onClick={() => void choose('choose')}>
                  <Folder size={16} /> Escolher outra pasta
                </button>
              )}
              {previous && (
                <button className="text-button" disabled={busy} onClick={() => void choose('default')}>
                  Usar {native() ? 'a pasta padrão' : 'este navegador'}
                </button>
              )}
            </div>
            {onCancel && (
              <button className="text-button cancel-space" onClick={onCancel}>
                Voltar para meus quadros
              </button>
            )}
          </section>
          <div className="welcome-art">
            <img
              src="/whiteboardstruct-socrates.webp"
              alt="Sócrates aponta para um quadro em branco com moldura grega, sobre fundo framboesa."
              width="768"
              height="768"
            />
          </div>
        </div>
        <section className="quick-guide">
          <h2>Atalhos para começar</h2>
          <div className="quick-row">
            <div>
              <span className="quick-icon ink">
                <Pencil />
              </span>
              <span>Desenhar à mão livre</span>
              <kbd>P</kbd>
            </div>
            <div>
              <span className="quick-icon mint">
                <Type />
              </span>
              <span>Escrever no quadro</span>
              <kbd>T</kbd>
            </div>
            <div>
              <span className="quick-icon gold">
                <ClipboardPaste />
              </span>
              <span>Colar uma imagem</span>
              <kbd>Ctrl + V</kbd>
            </div>
          </div>
        </section>
      </main>
    </Shell>
  );
}
function TemplatePreview() {
  return (
    <svg viewBox="0 0 270 96" aria-hidden="true" className="template-preview">
      <g fill="none" stroke="#6f7094" strokeWidth="1.8">
        <path d="M59 49h26m-5-4 5 4-5 4m51-4h25m-5-4 5 4-5 4m40 0h24m-5-4 5 4-5 4" />
      </g>
      <ellipse cx="39" cy="49" rx="24" ry="13" fill="#dfe3ff" stroke="#6473cf" strokeWidth="2" />
      <rect
        x="85"
        y="34"
        width="46"
        height="30"
        rx="4"
        fill="#d6eadf"
        stroke="#66937b"
        strokeWidth="2"
      />
      <path d="m157 49 19-21 19 21-19 21Z" fill="#f8e4b3" stroke="#ad883f" strokeWidth="2" />
      <rect
        x="218"
        y="36"
        width="37"
        height="26"
        rx="4"
        fill="#f1dce8"
        stroke="#ac7399"
        strokeWidth="2"
      />
    </svg>
  );
}
export function Library({
  space,
  onSwitch,
  onBoard,
  notice,
}: {
  space: Workspace;
  onSwitch: () => void;
  onBoard: (b: OpenBoard) => void;
  notice: (s: string) => void;
}) {
  const [cards, setCards] = useState<LibraryEntry[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [cardsSpace,setCardsSpace]=useState('');
  const [preferenceState,setPreferenceState]=useState<{id:string;value:LibraryPreferences;ready:boolean}>({id:'',value:defaultPreferences(),ready:false});
  const prefsRef=useRef(preferenceState),writeQueue=useRef<Promise<unknown>>(Promise.resolve());
  const prefsReady=preferenceState.id===space.id&&preferenceState.ready;
  const preferences=prefsReady?preferenceState.value:defaultPreferences();
  useEffect(()=>{let active=true;const initial={id:space.id,value:defaultPreferences(),ready:false};prefsRef.current=initial;setPreferenceState(initial);
    void readLocalSetting(preferencesKey(space.id)).then(value=>{if(active){const next={id:space.id,value:readPreferences(value),ready:true};prefsRef.current=next;setPreferenceState(next)}})
      .catch(()=>{if(active){const next={...initial,ready:true};prefsRef.current=next;setPreferenceState(next);notice('Não foi possível ler as preferências desta pasta. Os quadros continuam disponíveis.')}});
    return()=>{active=false};
  },[space.id,notice]);
  function updatePreferences(update:(previous:LibraryPreferences)=>LibraryPreferences){
    const state=prefsRef.current;if(state.id!==space.id||!state.ready)return;
    const next={...state,value:update(state.value)};prefsRef.current=next;setPreferenceState(next);
    const key=preferencesKey(space.id),value=next.value;
    writeQueue.current=writeQueue.current.catch(()=>{}).then(()=>writeLocalSetting(key,value)).catch(()=>notice('Não foi possível guardar as preferências. Tente alterar o filtro novamente.'));
  }
  const currentCards=cardsSpace===space.id?cards:[],shown=visibleLibrary(currentCards,preferences);
  const [modelsOpen,setModelsOpen]=useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    listCards(space)
      .then((v) => {
        if (active) setCards(v.filter(e=>!isTemplateFile(e.name)));
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) {setLoading(false);setCardsSpace(space.id);}
      });
    return () => {
      active = false;
    };
  }, [space, refresh]);
  const opening = useRef(false);
  const [reading, setReading] = useState(false);
  function openBoard(next: OpenBoard) {
    onBoard(next);
    if (next.imported) notice('Arquivo aberto. Salve para adicionar uma cópia à sua biblioteca.');
  }
  useEffect(() => () => { opening.current = false; }, []);
  async function open(from: Entry | File) {
    if (opening.current) return;
    opening.current = true;
    setReading(true);
    try {
      let next: OpenBoard;
      if (from instanceof File) {
        next = await importPackage(from);
      } else {
        next = await space.load(from.name);
      }
      if (!opening.current) return;
      openBoard(next);
    } catch (e) {
      if (opening.current) notice(errorMessage(e));
    } finally {
      opening.current = false;
      setReading(false);
    }
  }
  const newBoard = () => onBoard({ board: blank(), camera: { ...initialCamera } });
  return (
    <Shell>
      <main className="library-main">
        <DesktopOpen space={space} ready={!reading} open={openBoard} notice={notice} />
        <div className="section-trail">
          <LayoutGrid size={15} /> Biblioteca
        </div>
        <div className="library-title">
          <div>
            <h1>
              Meus quadros<span>.</span>
            </h1>
            <div className="library-location">
              <FolderOpen size={16} />
              <span title={space.label}>{space.label}</span>
              <button className="text-button" onClick={onSwitch}>
                Trocar pasta
              </button>
            </div>
          </div>
          <div className="library-actions">
            <OpenFileButton onFile={open} />
            <button className="btn primary" onClick={newBoard}>
              <Plus size={18} /> Novo quadro
            </button>
          </div>
        </div>
        <RecoveryList space={space} refresh={refresh} onBoard={onBoard} />
        <div className="library-columns">
          <section className="saved-section">
            <div className="section-heading">
              <h2>
                Quadros salvos <span className="count">{currentCards.length}</span>
              </h2>
              <IconButton label="Atualizar lista" onClick={() => setRefresh((n) => n + 1)}>
                <RefreshCw size={16} />
              </IconButton>
            </div>
            <div className="library-filters" role="search" aria-label="Encontrar aulas">
              <label>Buscar aulas<input type="search" aria-label="Buscar por título ou arquivo" maxLength={240} value={preferences.query} disabled={!prefsReady} onChange={e=>updatePreferences(p=>({...p,query:e.target.value}))} placeholder="Título ou nome do arquivo"/></label>
              <label className="favorites-filter"><input type="checkbox" checked={preferences.onlyFavorites} disabled={!prefsReady} onChange={e=>updatePreferences(p=>({...p,onlyFavorites:e.target.checked}))}/>Só favoritos</label>
              <label>Ordenar por<select aria-label="Ordenar aulas" value={preferences.order} disabled={!prefsReady} onChange={e=>updatePreferences(p=>({...p,order:e.target.value==='title'?'title':'modified'}))}><option value="modified">Última modificação</option><option value="title">Título</option></select></label>
            </div>
            {error ? (
              <div className="empty-library">
                <FolderOpen />
                <h3>Não foi possível ler a pasta</h3>
                <p>{error}</p>
                <button className="btn outline" onClick={() => setRefresh((n) => n + 1)}>
                  Tentar novamente
                </button>
              </div>
            ) : loading || cardsSpace!==space.id || !prefsReady ? (
              <div className="empty-library">
                <p>Carregando quadros…</p>
              </div>
            ) : !currentCards.length ? (
              <div className="empty-library">
                <div className="empty-icon">
                  <FilePlus2 size={28} />
                </div>
                <h3>Seu primeiro quadro começa aqui</h3>
                <p>Crie um quadro em branco ou abra um arquivo .wbs.</p>
                <button className="btn outline" onClick={newBoard}>
                  <Plus size={16} /> Criar quadro em branco
                </button>
              </div>
            ) : !shown.length ? <div className="empty-library"><h3>Nenhuma aula encontrada</h3><p>Altere a busca ou o filtro de favoritos.</p><button className="btn outline" onClick={()=>updatePreferences(p=>({...p,query:'',onlyFavorites:false}))}>Limpar filtros</button></div> : (
              <div className="board-cards">
                {shown.map((f) => (
                  <article
                    className="board-card"
                    key={f.name}
                    title={f.name}
                  >
                    <button className="board-open" onClick={()=>void open(f)}>
                    <CardPreview entry={f}/>
                    <div className="card-info">
                      <h3>{f.card?.title || f.name}</h3>
                      {f.card && <small className="card-filename">{f.name}</small>}
                      <small>
                        {new Intl.DateTimeFormat('pt-BR', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }).format(f.modified)}
                        {f.card && ` · ${f.card.count} ${f.card.count === 1 ? 'objeto' : 'objetos'}`}
                      </small>
                      {f.readError&&<small className="card-read-error">Falha ao ler o arquivo. Tente atualizar ou abrir para conferir.</small>}
                    </div>
                    </button>
                    <button className="card-favorite" aria-label={`${isFavorite(f,preferences)?'Remover favorito':'Favoritar'} ${f.card?.title||f.name}`} aria-pressed={isFavorite(f,preferences)} onClick={()=>updatePreferences(p=>toggleFavorite(f,p))}><Star size={18} fill={isFavorite(f,preferences)?'currentColor':'none'}/></button>
                  </article>
                ))}
              </div>
            )}
          </section>
          <aside className="template-section">
            <button className="btn outline" onClick={()=>setModelsOpen(true)}>Galeria de modelos</button>
            <h2>Modelo de aula</h2>
            <button
              className="template-card"
              onClick={() =>
                onBoard({ board: lesson(), camera: { ...initialCamera, zoom: 0.9 }, imported: true, origin: 'Modelo Roteiro de aula' })
              }
            >
              <TemplatePreview />
              <div>
                <span>
                  <strong>Roteiro de aula</strong>
                  <small>Fluxograma editável</small>
                </span>
                <ArrowUpRight size={19} />
              </div>
            </button>
          </aside>
        </div>
      </main>
      {modelsOpen&&<TemplateGallery space={space} mode="create" onClose={()=>setModelsOpen(false)} onChoose={(board,title)=>onBoard(templateDocument(board,title))}/>}
    </Shell>
  );
}
