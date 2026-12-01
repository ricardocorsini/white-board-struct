import { cardFromPrefix, EXT, HEADER_SIZE, MAX_ARCHIVE, unpack } from './archive.ts';
import type { Card } from './archive.ts';
import { uid } from './model.ts';
import type { BoardDocument } from './model.ts';
import type { DraftMeta, DraftStore } from './recovery.ts';
import { FileProblem, nativeFileError } from './file-conflicts.ts';

export type Entry = { name: string; modified: number; size: number; revision: string };
export type OpenBoard = BoardDocument & {
  entry?: Entry; imported?: boolean; libraryId?: string; recovery?: DraftMeta; origin?: string;
};
export type LibraryEntry = Entry & { card?: Card; readError?:string };
export type Workspace = {
  id: string;
  label: string;
  drafts: DraftStore;
  entries(): Promise<Entry[]>;
  load(name: string): Promise<OpenBoard>;
  read(name: string, prefix?: boolean): Promise<Uint8Array<ArrayBuffer>>;
  write(name: string, bytes: Uint8Array<ArrayBuffer>, revision?: string): Promise<Entry>;
  remember(): Promise<void>;
};
type FileRef = {
  getFile(): Promise<File>;
  isSameEntry(other: FileRef): Promise<boolean>;
  createWritable(options?: { mode: 'exclusive' }): Promise<{
    write(data: Blob): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
};
type Directory = {
  name: string;
  kind: 'directory';
  values(): AsyncIterable<{ kind: string; name: string }>;
  getFileHandle(name: string, options?: { create: boolean }): Promise<FileRef>;
  removeEntry(name: string): Promise<void>;
  requestPermission(arg: { mode: 'readwrite' }): Promise<string>;
  isSameEntry(other: Directory): Promise<boolean>;
};
type DesktopWindow = {
  listen(event: string, handler: () => void): Promise<() => void>;
  onCloseRequested(handler: (event: { preventDefault(): void }) => void): Promise<() => void>;
  destroy(): Promise<void>;
};
declare global {
  interface Window {
    __TAURI__?: {
      core: {
        invoke<T>(name: string, args?: unknown, opts?: { headers: Record<string, string> }): Promise<T>;
      };
      window: { getCurrentWindow(): DesktopWindow };
    };
    showDirectoryPicker?: (options: { mode: 'readwrite'; id: string }) => Promise<Directory>;
  }
}
const call = <T>(name: string, args?: unknown, headers?: Record<string, string>) =>
  window.__TAURI__!.core.invoke<T>(name, args, headers ? { headers } : undefined);
export const native = () => !!window.__TAURI__;
export const canPick = () => native() || !!window.showDirectoryPicker;
export type Mode = 'default' | 'recent' | 'choose';
type BrowserRow = Entry & { data: Blob };
type Recent = { handle?: Directory; label: string };
const browserLabel = 'Neste navegador';

let database: Promise<IDBDatabase> | undefined;
function db() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('whiteboardstruct-library', 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'name' });
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
      db.createObjectStore('drafts', { keyPath: 'id' }).createIndex('workspace', 'workspace');
    };
    let blocked = false;
    req.onblocked = () => {
      blocked = true;
      reject(new Error('Feche as outras abas do WhiteboardStruct e tente novamente.'));
    };
    req.onsuccess = () => {
      const connection = req.result;
      if (blocked) { connection.close(); return; }
      connection.onversionchange = () => { connection.close(); database = undefined; };
      resolve(connection);
    };
    req.onerror = () => reject(req.error);
  }).catch((error) => { database = undefined; throw error; }));
}
async function transaction<T>(
  store: string,
  mode: IDBTransactionMode,
  action: (s: IDBObjectStore, done: (v: T) => void) => void,
): Promise<T> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(store, mode);
    let result: T;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error || new Error('A gravação local foi interrompida.'));
    tx.onerror = () => reject(tx.error || new Error('Falha no armazenamento do navegador.'));
    action(tx.objectStore(store), (v) => {
      result = v;
    });
  });
}
export const readLocalSetting=(key:string)=>transaction<unknown>('settings','readonly',(s,done)=>{
  const request=s.get(key);request.onsuccess=()=>done(request.result);
});
export const writeLocalSetting=(key:string,value:unknown)=>transaction<void>('settings','readwrite',s=>{s.put(value,key);});
const recent = () =>
  transaction<Recent | undefined>('settings', 'readonly', (s, done) => {
    const r = s.get('recent');
    r.onsuccess = () => done(r.result);
  });
const remember = (v: Recent) =>
  transaction<void>('settings', 'readwrite', (s) => {
    s.put(v, 'recent');
  });
const blobBytes = async (blob: Blob, prefix = false) => {
  if (!prefix && blob.size > MAX_ARCHIVE) throw new Error('O arquivo excede 128 MiB.');
  return new Uint8Array(await (prefix ? blob.slice(0, HEADER_SIZE) : blob).arrayBuffer());
};
type DraftRow = DraftMeta & { data: Blob };
const staleDraft = () => new Error('O rascunho mudou em outra janela. Atualize a lista.');
const browserDrafts: DraftStore = {
  list: (workspace) => transaction('drafts', 'readonly', (s, done) => {
    const req = s.index('workspace').getAll(workspace);
    req.onsuccess = () => done((req.result as DraftRow[]).map(({ data: _, ...meta }) => meta));
  }),
  async read(meta) {
    const row = await transaction<DraftRow | undefined>('drafts', 'readonly', (s, done) => {
      const req = s.get(meta.id);
      req.onsuccess = () => done(req.result);
    });
    if (!row || row.version !== meta.version || row.workspace !== meta.workspace) throw staleDraft();
    return blobBytes(row.data);
  },
  write: (meta, bytes, expected) => transaction('drafts', 'readwrite', (s, done) => {
    const req = s.get(meta.id);
    req.onsuccess = () => {
      if (req.result?.version !== expected) return done(false);
      s.put({ ...meta, data: new Blob([bytes]) });
      done(true);
    };
  }),
  remove: (meta) => transaction('drafts', 'readwrite', (s, done) => {
    const req = s.get(meta.id);
    req.onsuccess = () => {
      if (!req.result) return done(true);
      if (req.result.version !== meta.version) return done(false);
      s.delete(meta.id);
      done(true);
    };
  }),
};
const nativeDrafts: DraftStore = {
  list: (workspace) => call('list_drafts', { workspace }),
  read: async ({ id, version }) => new Uint8Array(await call<ArrayBuffer>('read_draft', { id, version })),
  write(meta, bytes, expected) {
    const header = new TextEncoder().encode(JSON.stringify(meta));
    if (header.length > HEADER_SIZE) throw new Error('A identificação do rascunho é longa demais.');
    const body = new Uint8Array(4 + header.length + bytes.length);
    new DataView(body.buffer).setUint32(0, header.length, true);
    body.set(header, 4);
    body.set(bytes, 4 + header.length);
    return call('write_draft', body, { 'x-draft-previous': expected ?? 'new' });
  },
  remove: ({ id, version }) => call('remove_draft', { id, version }),
};
function browserLibrary(): Workspace {
  const readRow = async (name: string) => {
    const row = await transaction<BrowserRow | undefined>('files', 'readonly', (s, done) => {
      const r = s.get(name);
      r.onsuccess = () => done(r.result);
    });
    if (!row) throw new FileProblem('missing');
    return row;
  };
  return {
    id: 'browser', drafts: browserDrafts,
    label: browserLabel,
    remember: () => remember({ label: browserLabel }),
    entries: () =>
      transaction<Entry[]>('files', 'readonly', (s, done) => {
        const entries: Entry[] = [];
        const req = s.openCursor();
        req.onsuccess = () => {
          const c = req.result;
          if (c) {
            const { data: _, ...meta } = c.value as BrowserRow;
            entries.push(meta);
            c.continue();
          } else done(entries);
        };
      }),
    async read(name, prefix = false) {
      return blobBytes((await readRow(name)).data, prefix);
    },
    async load(name) {
      const { data, ...entry } = await readRow(name);
      return { ...unpack(await blobBytes(data)), entry };
    },
    async write(name, bytes, revision) {
      const result = await transaction<Entry | 'changed' | 'exists' | 'missing'>('files', 'readwrite', (s, done) => {
        const read = s.get(name);
        read.onsuccess = () => {
          if ((read.result as BrowserRow | undefined)?.revision !== revision) {
            done(!read.result ? 'missing' : revision === undefined ? 'exists' : 'changed');
            return;
          }
          const entry = {
            name,
            modified: Date.now(),
            size: bytes.length,
            revision: crypto.randomUUID(),
          };
          s.put({ ...entry, data: new Blob([bytes]) });
          done(entry);
        };
      });
      if (typeof result === 'string') throw new FileProblem(result);
      return result;
    },
  };
}
function fileEntry(f: File): Entry {
  return {
    name: f.name,
    size: f.size,
    modified: f.lastModified,
    revision: `${f.lastModified}-${f.size}`,
  };
}
async function contentRevision(bytes: Uint8Array<ArrayBuffer>) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return 'sha256:' + Array.from(hash, (v) => v.toString(16).padStart(2, '0')).join('');
}

async function folderOperation<T>(dir: Directory, operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (e) {
    if (e instanceof DOMException) {
      if (e.name === 'NotFoundError') {
        // The same DOM error is used for an unplugged volume and a missing child.
        try { for await (const _ of dir.values()) break; }
        catch { throw new FileProblem('unavailable'); }
        throw new FileProblem('missing');
      }
      if (['NotAllowedError', 'SecurityError', 'NotReadableError', 'NoModificationAllowedError'].includes(e.name))
        throw new FileProblem('unavailable');
    }
    throw e;
  }
}
async function folderId(dir: Directory): Promise<string> {
  type Folder = { id: string; handle: Directory };
  const resolve = async () => {
    const known = await transaction<Folder[]>('settings', 'readonly', (s, done) => {
      const req = s.get('folderIds');
      req.onsuccess = () => done(req.result ?? []);
    });
    for (const folder of known) if (await dir.isSameEntry(folder.handle)) return folder.id;
    const id = 'folder:' + uid();
    await transaction<void>('settings', 'readwrite', (s) => {
      s.put([...known, { id, handle: dir }], 'folderIds');
    });
    return id;
  };
  return navigator.locks ? navigator.locks.request('whiteboardstruct:folder-ids', resolve) : resolve();
}
function folderLibrary(dir: Directory, id: string): Workspace {
  const save = async (name: string, bytes: Uint8Array<ArrayBuffer>, revision?: string) => {
    let handle: FileRef | undefined;
    try {
      handle = await dir.getFileHandle(name);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'TypeMismatchError')
        throw new FileProblem(revision === undefined ? 'exists' : 'changed');
      if (revision !== undefined || !(e instanceof DOMException) || e.name !== 'NotFoundError') throw e;
    }
    if (handle && revision === undefined) throw new FileProblem('exists');
    const fresh = !handle;
    const nextRevision = await contentRevision(bytes);
    handle ??= await dir.getFileHandle(name, { create: true });
    const placeholder = fresh ? await handle.getFile() : undefined;
    let writer: Awaited<ReturnType<FileRef['createWritable']>> | undefined;
    try {
      writer = await handle.createWritable({ mode: 'exclusive' });
      const current = await handle.getFile();
      if (fresh && current.size) throw new FileProblem('exists');
      if (revision !== undefined) {
        if (current.size > MAX_ARCHIVE) throw new FileProblem('changed');
        // Older recovery drafts carry the original timestamp/size revision.
        const version = revision.startsWith('sha256:')
          ? await contentRevision(await blobBytes(current)) : fileEntry(current).revision;
        if (version !== revision) throw new FileProblem('changed');
      }
      await writer.write(new Blob([bytes]));
      await writer.close();
    } catch (e) {
      await writer?.abort().catch(() => {});
      if (placeholder?.size === 0) {
        try {
          const currentHandle = await dir.getFileHandle(name);
          const current = await currentHandle.getFile();
          if (await handle.isSameEntry(currentHandle) && current.size === 0 && current.lastModified === placeholder.lastModified)
            await dir.removeEntry(name);
        } catch { /* The folder may already be disconnected. */ }
      }
      throw e;
    }
    return { name, size: bytes.length, modified: Date.now(), revision: nextRevision };
  };
  return {
    id, drafts: browserDrafts,
    label: dir.name,
    remember: () => remember({ label: dir.name, handle: dir }),
    entries: () => folderOperation(dir, async () => {
      const files: Entry[] = [];
      for await (const f of dir.values())
        if (f.kind === 'file' && f.name.toLowerCase().endsWith(EXT))
          files.push(fileEntry(await (await dir.getFileHandle(f.name)).getFile()));
      return files;
    }),
    read: (name, prefix = false) => folderOperation(dir, async () => {
      return blobBytes(await (await dir.getFileHandle(name)).getFile(), prefix);
    }),
    load: (name) => folderOperation(dir, async () => {
      const file = await (await dir.getFileHandle(name)).getFile();
      const bytes = await blobBytes(file);
      return { ...unpack(bytes), entry: { ...fileEntry(file), revision: await contentRevision(bytes) } };
    }),
    write: (name, bytes, rev) => folderOperation(dir, async () =>
      navigator.locks
        ? navigator.locks.request('whiteboardstruct:' + dir.name + ':' + name, () =>
            save(name, bytes, rev),
          )
        : save(name, bytes, rev)),
  };
}
export async function workspaceOptions(): Promise<{ default: string; recent?: string | null }> {
  if (native()) return call('workspace_options');
  return { default: browserLabel, recent: (await recent())?.label };
}
function unpackFrame<T>(raw: ArrayBuffer) {
  const len = new DataView(raw).getUint32(0, true);
  const meta: T = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len)));
  return { meta, bytes: new Uint8Array(raw, 4 + len) };
}

export async function readDesktopOpen(space: Workspace, id: number): Promise<OpenBoard> {
  const raw = await call<ArrayBuffer>('read_open_request', { id, workspace: space.id });
  const { meta, bytes } = unpackFrame<{ name: string; member: boolean }>(raw);
  return meta.member ? space.load(meta.name) : importBytes(meta.name, bytes);
}

export async function openWorkspace(mode: Mode, deferRemember = false): Promise<Workspace | undefined> {
  if (native()) {
    const folder = await call<{ label: string; id: string } | null>('open_workspace', { mode, deferRemember });
    const fileCall = <T>(command: string, args?: unknown, headers?: Record<string, string>) =>
      call<T>(command, args, headers).catch((e) => { throw nativeFileError(e); });
    if (folder)
      return {
        ...folder, drafts: nativeDrafts,
        remember: () => call('remember_workspace', { workspace: folder.id }),
        entries: () => fileCall<Entry[]>('list_boards', { workspace: folder.id }),
        read: async (name, prefix = false) =>
          new Uint8Array(await fileCall<ArrayBuffer>('read_board', { name, prefix, workspace: folder.id })),
        async load(name) {
          const raw = await fileCall<ArrayBuffer>('load_board', { name, workspace: folder.id });
          const { meta: entry, bytes } = unpackFrame<Entry>(raw);
          return { ...unpack(bytes), entry };
        },
        write: (name, bytes, rev) =>
          fileCall<Entry>('write_board', bytes, {
            'x-board-workspace': encodeURIComponent(folder.id),
            'x-board-name': encodeURIComponent(name),
            'x-board-revision': rev ?? 'new',
          }),
      };
    return;
  }
  let handle: Directory | undefined;
  if (mode === 'choose') {
    if (!window.showDirectoryPicker)
      throw new Error(
        'Este navegador permite usar a biblioteca local e exportar quadros. O aplicativo desktop também permite escolher pastas do computador.',
      );
    try {
      handle = await window.showDirectoryPicker({ mode: 'readwrite', id: 'whiteboardstruct' });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      throw e;
    }
  } else if (mode === 'recent') {
    const last = await recent();
    if (!last) throw new Error('Selecione a pasta novamente.');
    handle = last.handle;
    if (handle && (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted')
      throw new Error('Acesso à pasta não concedido.');
  }
  const library = handle ? folderLibrary(handle, await folderId(handle)) : browserLibrary();
  if (!deferRemember) await library.remember();
  return library;
}
export async function listCards(space: Workspace): Promise<LibraryEntry[]> {
  const entries = (await space.entries()).sort((a, b) => b.modified - a.modified);
  const cards: LibraryEntry[] = [];
  for (let n = 0; n < entries.length; n += 8) {
    const batch = await Promise.all(
      entries.slice(n, n + 8).map(async (e) => {
        try {
          return { ...e, card: cardFromPrefix(await space.read(e.name, true)) };
        } catch {
          return {...e,readError:'Não foi possível ler este arquivo. Atualize a lista ou tente abri-lo para conferir o motivo.'};
        }
      }),
    );
    cards.push(...batch);
  }
  return cards;
}
function importBytes(name: string, bytes: Uint8Array<ArrayBuffer>): OpenBoard {
  return { ...unpack(bytes), imported: true, origin: name, libraryId: uid() };
}

export async function importPackage(file: File): Promise<OpenBoard> {
  return importBytes(file.name, await blobBytes(file));
}

export async function restoreDraft(space: Workspace, meta: DraftMeta): Promise<OpenBoard> {
  if (meta.workspace !== space.id) throw staleDraft();
  const doc = unpack(await space.drafts.read(meta));
  if (doc.board.id !== meta.boardId) throw new Error('O quadro do rascunho é inválido.');
  return { ...doc, recovery: meta, entry: meta.entry, libraryId: meta.libraryId, origin: meta.origin };
}

function download(name: string, data: Blob) {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}

export async function exportPackage(name: string, bytes: Uint8Array<ArrayBuffer>) {
  if (native())
    return call<boolean>('export_board', bytes, { 'x-board-name': encodeURIComponent(name) });
  return download(name, new Blob([bytes], { type: 'application/octet-stream' }));
}

export async function exportPng(name: string, image: Blob) {
  if (native())
    return call<boolean>('export_png', new Uint8Array(await image.arrayBuffer()), { 'x-board-name': encodeURIComponent(name) });
  return download(name, image);
}
export async function exportSvg(name:string,image:Blob){
  if(native())return call<boolean>('export_svg',new Uint8Array(await image.arrayBuffer()),{'x-board-name':encodeURIComponent(name)});
  return download(name,image);
}
