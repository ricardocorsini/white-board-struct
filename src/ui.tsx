import { useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { FolderOpen, Upload, X } from 'lucide-react';

export function Mark() {
  return <img className="mark" src="/socrates-icone.png" width="37" height="37" alt="" />;
}
export function Brand() {
  return (
    <div className="brand">
      <Mark />
      <span>
        Whiteboard<strong>Struct</strong>
      </span>
    </div>
  );
}
export function IconButton({
  label,
  children,
  active,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={'icon-button ' + (active ? 'active ' : '') + (props.className ?? '')}
      aria-label={label}
      aria-pressed={active}
      title={props.title ?? label}
    >
      {children}
    </button>
  );
}
export function OpenFileButton({
  onFile,
  compact = false,
  disabled = false,
}: {
  onFile: (file: File) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const choose = () => input.current?.click();
  return (
    <>
      {compact ? (
        <IconButton label="Abrir arquivo" onClick={choose} disabled={disabled}>
          <FolderOpen size={18} />
        </IconButton>
      ) : (
        <button className="btn outline" onClick={choose} disabled={disabled}>
          <Upload size={17} /> Abrir arquivo
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept=".wbs,application/zip"
        hidden
        aria-label="Abrir arquivo de quadro"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) onFile(file);
        }}
      />
    </>
  );
}
export function Modal({
  title,
  descriptionId,
  className,
  onClose,
  children,
}: {
  title: string;
  descriptionId?: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={className}
      aria-label={title}
      aria-describedby={descriptionId}
      aria-modal="true"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <IconButton label="Fechar" onClick={onClose}>
          <X size={19} />
        </IconButton>
      </div>
      {children}
    </dialog>
  );
}
export function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
