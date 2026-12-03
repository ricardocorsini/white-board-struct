import { useEffect, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { boardObjectEntries } from './board-object-list';
import type { Board } from './model';
import { IconButton } from './ui';

export function BoardObjectList({ board, selected, onClose, onFocusItem }: {
  board: Board;
  selected: string[];
  onClose(): void;
  onFocusItem(id: string): void;
}) {
  const entries = boardObjectEntries(board);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }, []);
  function moveFocus(event: ReactKeyboardEvent<HTMLButtonElement>, offset: number) {
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const index = buttons.indexOf(event.currentTarget);
    const next = offset === -Infinity ? 0 : offset === Infinity ? buttons.length - 1 : Math.max(0, Math.min(buttons.length - 1, index + offset));
    buttons[next]?.focus();
  }
  return (
    <section className="board-object-panel" id="board-objects" role="region" aria-labelledby="board-object-title"
      data-objects-panel onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      }}>
      <header>
        <h2 id="board-object-title">Objetos do quadro</h2>
        <IconButton label="Fechar lista de objetos" onClick={onClose}><X /></IconButton>
      </header>
      <p>Setas navegam pela lista. Enter seleciona e leva o foco ao objeto no quadro. Esc fecha a lista quando ela está em foco.</p>
      {entries.length ? <ol ref={list} aria-label="Objetos">
        {entries.map(entry => (
          <li key={entry.id}>
            <button type="button" aria-pressed={selected.includes(entry.id)}
              onKeyDown={event => {
                if (event.key === 'ArrowDown') { event.preventDefault(); moveFocus(event, 1); }
                else if (event.key === 'ArrowUp') { event.preventDefault(); moveFocus(event, -1); }
                else if (event.key === 'Home') { event.preventDefault(); moveFocus(event, -Infinity); }
                else if (event.key === 'End') { event.preventDefault(); moveFocus(event, Infinity); }
                else if (event.key === 'Escape') { event.preventDefault(); onClose(); }
              }}
              onClick={() => onFocusItem(entry.id)}>{entry.name}</button>
          </li>
        ))}
      </ol> : <p>Este quadro ainda não tem objetos.</p>}
    </section>
  );
}
