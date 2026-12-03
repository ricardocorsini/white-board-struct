import { useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, ChevronRight, ClipboardPaste, CornerDownRight, PenLine, Plus } from 'lucide-react';
import { branchCommandKeys, commandTarget } from './map-branches';
import type { BranchCommand, TopicCommand } from './map-branches';
import { visibleOutline } from './map-outline';
import type { TopicOutlineRow } from './map-outline';
import { isMindMapDirection, MAX_MIND_MAP_TOPICS } from './model';
import type { MindMap } from './model';
import { IconButton } from './ui';
import { actionAccessibleName, actionGlyph, actionStatusLabels, filterTopicActions } from './map-actions';
import type { TopicAction } from './model';

const branchButtons = [
  { command: 'up', label: 'Subir tópico', hint: 'Alt+↑', Icon: ArrowUp },
  { command: 'down', label: 'Descer tópico', hint: 'Alt+↓', Icon: ArrowDown },
  { command: 'promote', label: 'Promover tópico', hint: 'Alt+←', Icon: ArrowLeft },
  { command: 'demote', label: 'Rebaixar tópico', hint: 'Alt+→', Icon: CornerDownRight },
] as const;

export function focusOutlineTopic(tree: HTMLDivElement | null, id: string) {
  tree?.querySelector<HTMLElement>(`[data-topic="${CSS.escape(id)}"]`)?.focus();
}

export function TopicOutline({
  map, shown, topicId, tree, onSelect, onNavigateAction, onEdit, onMove, onToggle, onPaste, onClose, onChangeAction,
}: {
  map: MindMap; shown: MindMap; topicId: string;
  tree: RefObject<HTMLDivElement | null>;
  onSelect(id: string): void;
  onNavigateAction(id: string): void;
  onEdit(command: TopicCommand): void;
  onMove(command: BranchCommand): void;
  onToggle(id: string): void;
  onPaste(): void;
  onClose(): void;
  onChangeAction(id: string, action?: TopicAction): void;
}) {
  const rows = useMemo(() => visibleOutline(shown), [shown]);
  const selected = rows.find(r => r.topic.id === topicId) ?? rows[0];
  const [actionTitle, setActionTitle] = useState(selected.topic.action?.title ?? '');
  const [actionOwner, setActionOwner] = useState(selected.topic.action?.owner ?? '');
  const [actionDue, setActionDue] = useState(selected.topic.action?.dueDate ?? '');
  const [actionStatus, setActionStatus] = useState<TopicAction['status']>(selected.topic.action?.status ?? 'todo');
  const [filterStatus, setFilterStatus] = useState<TopicAction['status'] | 'all'>('all');
  const [filterOwner, setFilterOwner] = useState('');
  useEffect(() => {
    setActionTitle(selected.topic.action?.title ?? '');
    setActionOwner(selected.topic.action?.owner ?? '');
    setActionDue(selected.topic.action?.dueDate ?? '');
    setActionStatus(selected.topic.action?.status ?? 'todo');
  }, [selected.topic.id, selected.topic.action]);
  const actions = useMemo(() => filterTopicActions(map, { status: filterStatus, owner: filterOwner }), [map, filterStatus, filterOwner]);
  const atLimit = map.topics.length >= MAX_MIND_MAP_TOPICS;
  const writable = !map.locked;

  function keys(e: KeyboardEvent<HTMLDivElement>, row: TopicOutlineRow, index: number) {
    if (e.target !== e.currentTarget || e.nativeEvent.isComposing || e.key === 'Process') return;
    const id = row.topic.id, cmd = e.ctrlKey || e.metaKey;
    const focus = (target?: string) => target && focusOutlineTopic(tree.current, target);
    if (e.altKey && !cmd && !e.shiftKey && isMindMapDirection(e.key)) {
      e.preventDefault();
      if (writable && !e.repeat) onMove(branchCommandKeys[e.key]);
      return;
    }
    if (e.altKey || (cmd && e.key !== 'Enter')) return;
    switch (e.key) {
      case 'ArrowUp': focus(rows[index - 1]?.topic.id); break;
      case 'ArrowDown': focus(rows[index + 1]?.topic.id); break;
      case 'Home': focus(rows[0]?.topic.id); break;
      case 'End': focus(rows.at(-1)?.topic.id); break;
      case 'ArrowLeft':
        if (writable && row.firstChild && !row.topic.collapsed) onToggle(id);
        else focus(row.topic.parentId ?? undefined);
        break;
      case 'ArrowRight':
        if (row.topic.collapsed) { if (writable) onToggle(id); }
        else focus(row.firstChild);
        break;
      case ' ':
        if (writable && row.firstChild && !e.repeat) onToggle(id);
        break;
      case 'Enter':
        if (writable && !atLimit && !e.repeat) onEdit(cmd ? 'append' : e.shiftKey ? 'above' : 'below');
        break;
      case 'F2':
        if (writable && !e.repeat) onEdit('rename');
        break;
      default: return;
    }
    e.preventDefault();
  }

  return <section className="topic-outline" aria-labelledby="topic-outline-heading">
    <div className="outline-panel">
      <header className="outline-header">
        <h2 id="topic-outline-heading">Tópicos</h2>
        <div>
          <button type="button" className="btn outline" onClick={onPaste} disabled={!writable || atLimit}>
            <ClipboardPaste /> Importar roteiro
          </button>
          <button type="button" className="btn outline" onClick={onClose}><ArrowLeft /> Voltar ao mapa</button>
        </div>
      </header>
      <div className="outline-actions" role="group" aria-label="Editar tópicos">
        <button type="button" className="btn outline" title="Nova linha (Enter)" disabled={!writable || atLimit}
          onClick={() => onEdit('below')}><Plus /> Nova linha</button>
        <button type="button" className="btn outline" title="Criar subtópico (Ctrl+Enter)" disabled={!writable || atLimit}
          onClick={() => onEdit('append')}><CornerDownRight /> Subtópico</button>
        <IconButton label="Renomear tópico" title="Renomear tópico (F2)" disabled={!writable}
          onClick={() => onEdit('rename')}><PenLine /></IconButton>
        {branchButtons.map(({ command, label, hint, Icon }) =>
          <IconButton key={command} label={label} title={`${label} (${hint})`}
            disabled={!writable || !commandTarget(map, selected.topic.id, command, true)}
            onClick={() => onMove(command)}><Icon /></IconButton>
        )}
        {map.locked && <span>Mapa bloqueado</span>}
        {atLimit && <span>Limite de tópicos atingido</span>}
      </div>
      <p id="topic-outline-keys" className="visually-hidden">
        Setas navegam pela lista. Enter cria uma linha e Ctrl mais Enter cria um subtópico.
        F2 renomeia. Alt mais seta para cima ou para baixo reordena.
        Alt mais seta esquerda promove. Alt mais seta direita rebaixa.
      </p>
      <div className="outline-tree" role="tree" aria-label="Tópicos do mapa" aria-describedby="topic-outline-keys" ref={tree}>
        {rows.map((row, index) => {
          const { topic, level, position, siblings, firstChild } = row;
          const active = topic.id === selected.topic.id, labelId = 'outline-label-' + index;
          return <div key={topic.id} role="treeitem" data-topic={topic.id} tabIndex={active ? 0 : -1}
            aria-labelledby={labelId} aria-selected={active} aria-level={level}
            aria-posinset={position} aria-setsize={siblings} aria-expanded={firstChild ? !topic.collapsed : undefined}
            aria-description={topic.action ? actionAccessibleName(topic.action) : undefined}
            style={{ paddingInlineStart: `min(${10 + (level - 1) * 18}px, 37%)` }}
            onFocus={() => onSelect(topic.id)} onClick={e => e.currentTarget.focus()}
            onDoubleClick={e => { if (writable && !(e.target as Element).closest('button')) onEdit('rename'); }}
            onKeyDown={e => keys(e, row, index)}>
            {firstChild ? <IconButton label={`${topic.collapsed ? 'Expandir' : 'Recolher'} ${topic.label}`}
              className="outline-disclosure" tabIndex={-1} disabled={!writable}
              onClick={e => { e.stopPropagation(); onToggle(topic.id); }}>
              {topic.collapsed ? <ChevronRight /> : <ChevronDown />}
            </IconButton> : <span className="outline-bullet" aria-hidden="true" />}
            <span className="outline-label" id={labelId}>{topic.label}</span>
            {topic.action && <span className={`topic-action-glyph status-${topic.action.status}`} aria-hidden="true">{actionGlyph(topic.action.status)}</span>}
          </div>;
        })}
      </div>
      <section className="topic-actions" aria-labelledby="topic-actions-heading">
        <h3 id="topic-actions-heading">Ação do tópico selecionado</h3>
        <form onSubmit={event => {
          event.preventDefault();
          onChangeAction(selected.topic.id, { title: actionTitle.trim(), owner: actionOwner.trim() || undefined,
            dueDate: actionDue || undefined, status: actionStatus });
        }}>
          <label>Título da ação<input aria-label="Título da ação" required maxLength={200} value={actionTitle}
            onChange={event => setActionTitle(event.target.value)} /></label>
          <label>Responsável<input aria-label="Responsável da ação" maxLength={100} value={actionOwner}
            onChange={event => setActionOwner(event.target.value)} /></label>
          <label>Prazo<input aria-label="Prazo da ação" type="date" value={actionDue}
            onChange={event => setActionDue(event.target.value)} /></label>
          <label>Estado<select aria-label="Estado da ação" value={actionStatus}
            onChange={event => setActionStatus(event.target.value as TopicAction['status'])}>
            <option value="todo">A fazer</option><option value="doing">Em andamento</option><option value="done">Concluída</option>
          </select></label>
          <div className="topic-action-buttons">
            <button type="submit" className="btn primary" disabled={!writable || !actionTitle.trim()}>Salvar ação</button>
            {selected.topic.action && <button type="button" className="btn outline" disabled={!writable}
              onClick={() => onChangeAction(selected.topic.id)}>Remover ação</button>}
          </div>
        </form>
        <h3>Ações do mapa</h3>
        <div className="topic-action-filters">
          <label>Filtrar por estado<select aria-label="Filtrar ações por estado" value={filterStatus}
            onChange={event => setFilterStatus(event.target.value as TopicAction['status'] | 'all')}>
            <option value="all">Todos os estados</option><option value="todo">A fazer</option>
            <option value="doing">Em andamento</option><option value="done">Concluída</option>
          </select></label>
          <label>Filtrar por responsável<input aria-label="Filtrar ações por responsável" value={filterOwner}
            onChange={event => setFilterOwner(event.target.value)} /></label>
        </div>
        <div className="topic-action-list" aria-live="polite">
          {actions.length ? actions.map(row => <button type="button" key={row.topicId}
            aria-label={`Ir para ${row.action.title}, ${row.path}`} onClick={() => onNavigateAction(row.topicId)}>
            <strong>{row.action.title}</strong><span>{row.path}</span>
            <small>{actionStatusLabels[row.action.status]}{row.action.owner ? ` · ${row.action.owner}` : ''}{row.action.dueDate ? ` · ${row.action.dueDate}` : ''}</small>
          </button>) : <p>Nenhuma ação corresponde aos filtros.</p>}
        </div>
      </section>
    </div>
  </section>;
}
