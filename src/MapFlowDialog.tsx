import { useMemo, useRef, useState } from 'react';
import type { Board, MindMap } from './model';
import { flowGraph } from './flow-graph';
import { flowToMindMap, mindMapBranchToFlow } from './map-flow-conversion';
import type { FlowMapDirection } from './map-flow-conversion';
import { Scene, rasterScene } from './scene';
import { Modal, errorMessage } from './ui';

type PreparedMapFlow = {
  board?: Board;
  ids?: Set<string>;
  warnings?: string[];
  focusId?: string;
  focusTopicId?: string;
  preview?: Board;
  box?: { x: number; y: number; w: number; h: number };
  error?: string;
};

export type MapFlowRequest =
  | { kind: 'map-to-flow'; board: Board; mapId: string; topicId: string }
  | { kind: 'flow-to-map'; board: Board; selected: string[] };

export function MapFlowDialog({ request, onClose, onApply }: {
  request: MapFlowRequest;
  onClose: () => void;
  onApply: (board: Board, focusId?: string, focusTopicId?: string, warnings?: string[], box?: { x: number; y: number; w: number; h: number }) => void;
}) {
  const map = request.kind === 'map-to-flow' ? request.board.items.find((item): item is MindMap => item.kind === 'mind-map' && item.id === request.mapId) : undefined;
  const graph = request.kind === 'flow-to-map' ? flowGraph(request.board, request.selected.length ? new Set(request.selected) : undefined) : undefined;
  const [rootId, setRootId] = useState(request.kind === 'map-to-flow' ? request.topicId : graph?.nodes[0]?.id ?? '');
  const [direction, setDirection] = useState<FlowMapDirection>('down');
  const [reverse, setReverse] = useState(false);
  const pending = useRef(false);
  const prepared = useMemo<PreparedMapFlow>(() => {
    try {
      const result = request.kind === 'map-to-flow'
        ? mindMapBranchToFlow(request.board, request.mapId, rootId, direction, reverse)
        : flowToMindMap(request.board, request.selected.length ? new Set(request.selected) : new Set(), rootId, undefined, reverse);
      let preview: Board;
      if (request.kind === 'map-to-flow') preview = { ...result.board, items: result.board.items.filter(item => result.ids.has(item.id)), assets: {} };
      else {
        const created = result.board.items.find((item): item is MindMap => item.kind === 'mind-map' && !request.board.items.some(old => old.id === item.id));
        if (!created) throw new Error('Não foi possível preparar a cópia do mapa.');
        preview = { ...result.board, items: [created], mapRelations: result.board.mapRelations?.filter(relation => relation.fromMapId === created.id && relation.toMapId === created.id), assets: {} };
      }
      return { ...result, preview, box: rasterScene(preview).box };
    } catch (error) { return { error: errorMessage(error) }; }
  }, [request, rootId, direction, reverse]);

  const title = request.kind === 'map-to-flow' ? 'Converter ramo em fluxograma' : 'Projetar fluxo como mapa';
  const labels = request.kind === 'map-to-flow' ? map?.topics.map(topic => ({ id: topic.id, label: topic.label })) ?? []
    : graph?.nodes.map(node => ({ id: node.id, label: node.label || 'Etapa sem nome' })) ?? [];
  const itemsCount = request.kind === 'map-to-flow' ? prepared.ids?.size : graph?.nodes.length;
  const relationCount = request.kind === 'flow-to-map' ? prepared.preview?.mapRelations?.length ?? 0 : 0;

  return <Modal title={title} onClose={onClose}>
    <form className="flow-layout-dialog" onSubmit={event => {
      event.preventDefault();
      if (pending.current || !prepared.board) return;
      pending.current = true;
      onApply(prepared.board, prepared.focusId, prepared.focusTopicId, prepared.warnings, prepared.box);
    }}>
      <p>A prévia não altera o quadro. A conversão insere uma cópia independente; cancelar mantém o original. Desfazer remove toda a inserção em um passo.</p>
      <label>{request.kind === 'map-to-flow' ? 'Tópico inicial' : 'Etapa inicial'}
        <select value={rootId} onChange={event => setRootId(event.target.value)}>
          {labels.map(value => <option key={value.id} value={value.id}>{value.label}</option>)}
        </select>
      </label>
      {request.kind === 'map-to-flow' ? <>
        <label>Direção do fluxo<select value={reverse ? 'reverse' : 'forward'} onChange={event => setReverse(event.target.value === 'reverse')}>
          <option value="forward">Da raiz para os tópicos descendentes</option><option value="reverse">Dos tópicos para a raiz</option>
        </select></label>
        <label>Organização da prévia<select value={direction} onChange={event => setDirection(event.target.value as FlowMapDirection)}>
          <option value="down">De cima para baixo</option><option value="right">Da esquerda para a direita</option>
        </select></label>
      </> : <label>Direção proposta<select value={reverse ? 'reverse' : 'forward'} onChange={event => setReverse(event.target.value === 'reverse')}>
        <option value="forward">Seguir as setas</option><option value="reverse">Inverter as setas</option>
      </select></label>}
      {prepared.preview && prepared.box && <div className="flow-preview-scroll">
        <svg className="flow-layout-preview" role="img" aria-label="Prévia da conversão" preserveAspectRatio="xMidYMid meet"
          viewBox={`${prepared.box.x - 35} ${prepared.box.y - 35} ${prepared.box.w + 70} ${prepared.box.h + 70}`}>
          <Scene board={prepared.preview} interactive={false} />
        </svg>
      </div>}
      {prepared.board && <p role="status">{itemsCount ?? 0} {request.kind === 'map-to-flow' ? 'objetos no fluxograma' : 'etapas no mapa'}{request.kind === 'flow-to-map' ? ` · ${relationCount} relações transversais` : ''}</p>}
      {!!prepared.warnings?.length && <ul aria-label="Avisos da conversão">{prepared.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
      {prepared.error && <p role="alert">{prepared.error}</p>}
      <div className="modal-buttons"><button type="button" className="btn outline" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn primary" disabled={!prepared.board}>{request.kind === 'map-to-flow' ? 'Inserir fluxograma' : 'Inserir mapa'}</button></div>
    </form>
  </Modal>;
}
