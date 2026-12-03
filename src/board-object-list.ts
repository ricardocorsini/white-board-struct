import type { Board, Item } from './model';

const kindNames: Record<Item['kind'], string> = {
  ink: 'Traço', text: 'Texto', note: 'Nota', shape: 'Forma', image: 'Imagem',
  equation: 'Equação', edge: 'Conexão', 'mind-map': 'Mapa mental',
};

function contentName(board: Board, item: Item): string {
  switch (item.kind) {
    case 'ink': return 'Traço desenhado';
    case 'text': return item.text.trim() || 'sem texto';
    case 'note': return item.text.trim() || 'sem texto';
    case 'shape': return item.label.trim() || kindNames[item.kind];
    case 'image': return item.alt.trim() || 'sem descrição alternativa';
    case 'equation': return item.source.trim() || 'sem conteúdo';
    case 'mind-map': return item.topics.find(topic => topic.id === item.rootId)?.label || 'sem título';
    case 'edge': {
      const endpoint = (id: string) => {
        const target = board.items.find(candidate => candidate.id === id);
        if (!target) return 'objeto removido';
        if (target.kind === 'shape') return target.label.trim() || 'forma sem nome';
        if (target.kind === 'text' || target.kind === 'note') return target.text.trim() || 'texto sem nome';
        if (target.kind === 'mind-map') return target.topics.find(topic => topic.id === target.rootId)?.label || 'mapa sem nome';
        return kindNames[target.kind];
      };
      return `${item.label?.trim() ? `${item.label.trim()}; ` : ''}de ${endpoint(item.from)} para ${endpoint(item.to)}`;
    }
  }
}

export function objectAccessibleName(board: Board, item: Item): string {
  return `${kindNames[item.kind]}: ${contentName(board, item)}${item.locked ? ', bloqueado' : ''}`;
}

export function boardObjectEntries(board: Board) {
  return board.items.map(item => ({ id: item.id, name: objectAccessibleName(board, item), kind: item.kind }));
}
