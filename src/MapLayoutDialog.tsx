import { useState } from 'react';
import { layoutMindMap } from './model';
import type { BranchLayout, MapLayoutMode, MindMap, TopicAppearance } from './model';
import { resolveTopicAppearance, shapes, symbolNames, themeNames, withTopicAppearance } from './map-appearance';
import { Modal } from './ui';

const names = { radial: 'Mapa radial', org: 'Organograma', list: 'Lista vertical' } as const;
const modes = ['radial', 'org', 'list'] as const;
let appearanceClipboard: TopicAppearance | undefined;
const sample: MindMap = {
  kind: 'mind-map', id: 'preview', rootId: 'a', x: 0, y: 0,
  topics: [
    { id: 'a', parentId: null, label: 'A' },
    { id: 'b', parentId: 'a', label: 'B', side: 'right' },
    { id: 'c', parentId: 'a', label: 'C', side: 'left' },
    { id: 'd', parentId: 'b', label: 'D' },
  ],
};

function Preview({ mode }: { mode: MapLayoutMode }) {
  const { nodes, links, box } = layoutMindMap({ ...sample, layoutMode: mode });
  return <svg aria-hidden="true" width="76" height="42"
    viewBox={`${box.x - 8} ${box.y - 8} ${box.w + 16} ${box.h + 16}`}>
    {links.map(link => <path key={link.id} d={link.path} fill="none" stroke="currentColor" strokeWidth="5" />)}
    {nodes.map(n => <rect key={n.topic.id} x={n.x} y={n.y} width={n.w} height={n.h} rx="7"
      fill={n.level === 1 ? 'currentColor' : '#dce1ff'} stroke="currentColor" strokeWidth="4" />)}
  </svg>;
}

export function MapLayoutDialog({ map, topicId, onChange, onClose }: {
  map: MindMap; topicId: string; onChange(next: MindMap): void; onClose(): void;
}) {
  const mode = map.layoutMode ?? 'radial';
  const topic = map.topics.find(t => t.id === topicId)!;
  const [hasClipboard, setHasClipboard] = useState(!!appearanceClipboard);
  const style = topic.appearance ?? {};
  const resolved = resolveTopicAppearance(map, topicId);
  function setBranch(layoutMode?: BranchLayout) {
    if (topic.layoutMode !== layoutMode)
      onChange({ ...map, topics: map.topics.map(t => t.id === topicId ? { ...t, layoutMode } : t) });
  }
  return <Modal title="Disposição do mapa" onClose={onClose}>
    <fieldset className="map-layout-options map-appearance-options"><legend>Temas e aparência</legend>
      <label>Tema do mapa<select aria-label="Tema do mapa" value={map.theme ?? 'classic'}
        onChange={event => onChange({ ...map, theme: event.target.value as NonNullable<MindMap['theme']> })}>
        {Object.entries(themeNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select></label>
      <label>Cor do tópico<input aria-label="Cor do tópico" type="color" value={style.color ?? resolved.color}
        onChange={event => onChange(withTopicAppearance(map, topicId, { ...style, color: event.target.value }))} /></label>
      <label>Fundo do tópico<input aria-label="Fundo do tópico" type="color" value={style.background ?? resolved.background}
        onChange={event => onChange(withTopicAppearance(map, topicId, { ...style, background: event.target.value }))} /></label>
      <label>Forma<select aria-label="Forma do tópico" value={style.shape ?? ''}
        onChange={event => onChange(withTopicAppearance(map, topicId, { ...style, shape: event.target.value ? event.target.value as TopicAppearance['shape'] : undefined }))}>
        <option value="">Herdar forma</option>{shapes.map(shape => <option key={shape} value={shape}>{shape === 'rounded' ? 'Arredondada' : shape === 'rectangle' ? 'Retangular' : 'Elíptica'}</option>)}
      </select></label>
      <label>Espessura<select aria-label="Espessura da linha" value={style.strokeWidth ?? ''}
        onChange={event => onChange(withTopicAppearance(map, topicId, { ...style, strokeWidth: event.target.value ? Number(event.target.value) as 1|2|3 : undefined }))}>
        <option value="">Herdar espessura</option><option value="1">Fina</option><option value="2">Média</option><option value="3">Grossa</option>
      </select></label>
      <label>Símbolo<select aria-label="Símbolo do tópico" value={style.symbol ?? ''}
        onChange={event => onChange(withTopicAppearance(map, topicId, { ...style, symbol: event.target.value ? event.target.value as TopicAppearance['symbol'] : undefined }))}>
        <option value="">Herdar símbolo</option>{Object.entries(symbolNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select></label>
      <label className="map-outline-control"><input type="checkbox" checked={!!style.outline}
        onChange={event => onChange(withTopicAppearance(map, topicId, { ...style, outline: event.target.checked || undefined }))} /> Contornar ramo visível</label>
      <div className="map-appearance-actions">
        <button type="button" className="btn outline" onClick={() => { appearanceClipboard = style; setHasClipboard(true); }}>Copiar aparência</button>
        <button type="button" className="btn outline" disabled={!hasClipboard} onClick={() => onChange(withTopicAppearance(map, topicId, appearanceClipboard))}>Colar aparência</button>
        <button type="button" className="btn outline" onClick={() => onChange(withTopicAppearance(map, topicId))}>Restaurar estilo herdado</button>
      </div>
    </fieldset>
    <fieldset className="map-layout-options"><legend>Mapa inteiro</legend>
      {modes.map(m => <button type="button" key={m} aria-pressed={mode === m}
        onClick={() => mode !== m && onChange({ ...map, layoutMode: m })}>
        <Preview mode={m} />{names[m]}
      </button>)}
    </fieldset>
    {topicId !== map.rootId && mode !== 'radial' && <fieldset className="map-layout-options">
      <legend>Ramo «{topic.label}»</legend>
      <button type="button" aria-pressed={!topic.layoutMode} onClick={() => setBranch()}>Herdar disposição</button>
      {(['org', 'list'] as const).map(m => <button type="button" key={m}
        aria-pressed={topic.layoutMode === m} onClick={() => setBranch(m)}>
        <Preview mode={m} />{names[m]}
      </button>)}
    </fieldset>}
  </Modal>;
}
