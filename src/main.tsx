import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { X } from 'lucide-react';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow/latin-500-italic.css';
import '@fontsource/barlow/latin-700-italic.css';
import { uid } from './model';
import { prepareBoardFonts } from './text-box';
import { Editor } from './Editor';
import { Setup, Library } from './Library';
import type { OpenBoard, Workspace } from './storage';
import {isTemplateFile,templateDocument} from './template-model';
import './style.css';

function App() {
  const [space, setSpace] = useState<Workspace>(),
    [setup, setSetup] = useState(true),
    [session, setSession] = useState<{ key: string; board: OpenBoard }>();
  const open = (board: OpenBoard) => setSession({ key: uid(), board:board.entry&&isTemplateFile(board.entry.name)?templateDocument(board.board):board });
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null);
  const notice = useCallback((text: string) => setMessage({ text, id: performance.now() }), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 6500);
    return () => clearTimeout(t);
  }, [message]);
  return (
    <>
      {session && space ? (
        <Editor
          key={session.key}
          initial={session.board}
          space={space}
          onOpen={open}
          onWorkspace={setSpace}
          onBack={() => setSession(undefined)}
          notice={notice}
        />
      ) : setup || !space ? (
        <Setup
          onOpen={(s) => {
            setSpace(s);
            setSetup(false);
          }}
          onCancel={space ? () => setSetup(false) : undefined}
          notice={notice}
        />
      ) : (
        <Library space={space} onSwitch={() => setSetup(true)} onBoard={open} notice={notice} />
      )}
      {message && (
        <div className="toast" role="status">
          <span>{message.text}</span>
          <button aria-label="Dispensar mensagem" onClick={() => setMessage(null)}>
            <X size={15} />
          </button>
        </div>
      )}
    </>
  );
}
const render = () => createRoot(document.getElementById('root')!).render(<App />);
void prepareBoardFonts().then(render, render);
