"""Exercita o NSIS instalado ou o AppImage integrado, pelo abridor real do sistema."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
from zipfile import ZipFile

from pdf_fixture import class_pdf

FIXTURE = Path(__file__).parent / "fixtures" / "whiteboardstruct-0.1.0.wbs"
MIME = "application/vnd.openstruct.whiteboard"
APP_ID = "br.com.openstruct.whiteboardstruct"
WINDOWS = sys.platform == "win32"
# Only the disposable Windows runner opts in to the local WebView2 inspector.
WINDOWS_CDP_PORT = 9467
PDF_BOOKMARK = "PDFs de teste do WhiteboardStruct"


def until(probe, description, seconds=55):
    limit = time.monotonic() + seconds
    last = None
    while time.monotonic() < limit:
        try:
            result = probe()
            if result is not None and result is not False:
                return result
        except Exception as exc:  # A janela e a árvore acessível mudam durante a abertura.
            last = exc
        time.sleep(.25)
    raise AssertionError(f"Tempo esgotado aguardando {description}. Último erro: {last}")


class LinuxWindow:
    def __init__(self):
        import pyatspi
        self.desktop = pyatspi.Registry.getDesktop(0)

    def elements(self):
        todo = list(self.desktop)
        while todo:
            item = todo.pop()
            try:
                todo.extend(child for child in item if child is not None)
                yield item
            except Exception:
                continue

    def find(self, name, contains=False):
        for item in self.elements():
            try:
                if not contains:
                    if item.name == name:
                        return item
                else:
                    # WebKit may expose a message through its accessible description
                    # or Text interface instead of the name of a static element.
                    if name in (item.name or "") or name in (item.description or ""):
                        return item
                    if name in item.queryText().getText(0, -1):
                        return item
            except Exception:
                continue
        return None

    def diagnostics(self):
        for item in self.elements():
            try:
                name = item.name or ""
                description = item.description or ""
                if name or description:
                    print(item.getRoleName(), name[:160], description[:220], flush=True)
            except Exception:
                continue

    def click(self, name):
        item = until(lambda: self.find(name), name)
        assert item.queryAction().doAction(0), name

    def title(self):
        text = self.find("Título do quadro")
        return text.queryText().getText(0, -1) if text is not None else None

    def choose_file(self, path):
        import ctypes as c
        import pyatspi

        self.click("Importar páginas de PDF")
        def picker():
            for item in self.elements():
                role, name = item.getRoleName(), (item.name or "").lower()
                if (role in ("file chooser", "dialog") and name.startswith(("open", "abrir", "select file"))
                        and item.getState().contains(pyatspi.STATE_SHOWING)):
                    return item
            return None

        chooser = until(picker, "seletor nativo de PDF")
        # The Linux package test runs inside xvfb with the X11 GTK backend.
        x11, xtst = c.CDLL("libX11.so.6"), c.CDLL("libXtst.so.6")
        x11.XOpenDisplay.argtypes = [c.c_char_p]
        x11.XOpenDisplay.restype = c.c_void_p
        xtst.XTestFakeMotionEvent.argtypes = [c.c_void_p, c.c_int, c.c_int, c.c_int, c.c_ulong]
        xtst.XTestFakeButtonEvent.argtypes = [c.c_void_p, c.c_uint, c.c_int, c.c_ulong]
        x11.XSync.argtypes = [c.c_void_p, c.c_int]
        x11.XCloseDisplay.argtypes = [c.c_void_p]
        display = x11.XOpenDisplay(None)
        assert display, "display X11 indisponível"

        def point(names):
            todo = list(chooser)
            while todo:
                item = todo.pop()
                if item is None:
                    continue
                todo.extend(item)
                if item.name not in names or not item.getState().contains(pyatspi.STATE_SHOWING):
                    continue
                rect = item.queryComponent().getExtents(pyatspi.DESKTOP_COORDS)
                if rect.width > 0 and rect.height > 0 and rect.x >= 0 and rect.y >= 0:
                    return rect.x + rect.width // 2, rect.y + rect.height // 2
            return None

        def click(names):
            x, y = until(lambda: point(names), " / ".join(names))
            xtst.XTestFakeMotionEvent(display, -1, x, y, 0)
            xtst.XTestFakeButtonEvent(display, 1, 1, 0)
            xtst.XTestFakeButtonEvent(display, 1, 0, 0)
            x11.XSync(display, 0)

        try:
            click((PDF_BOOKMARK,))
            click((path.name, path.stem))
            click(("Open", "Abrir"))
        finally:
            x11.XCloseDisplay(display)


class WindowsWindow:
    def __init__(self):
        from pywinauto import Desktop
        self.desktop = Desktop(backend="uia")

    def find(self, name, contains=False):
        for window in self.desktop.windows(title_re=".*WhiteboardStruct.*"):
            for item in window.descendants():
                label = item.element_info.name or ""
                if (name in label if contains else name == label):
                    return item
        return None

    def click(self, name):
        until(lambda: self.find(name), name).invoke()

    def title(self):
        item = self.find("Título do quadro")
        return item.get_value() if item is not None else None

    def choose_file(self, path):
        subprocess.run(["node", "--input-type=module", "-e", r"""
const [port, path] = process.argv.slice(1);
const base = `http://127.0.0.1:${port}`;
const targets = await (await fetch(base + '/json/list')).json();
const candidates = targets.filter(target => target.type === 'page' && /^https?:\/\/tauri\.localhost(?:\/|$)/.test(target.url));
if (candidates.length !== 1) throw new Error('WebView de teste não encontrado');
const socket = new WebSocket(candidates[0].webSocketDebuggerUrl);
const watchdog = setTimeout(() => { console.error('Tempo esgotado ao preencher o arquivo de teste'); process.exit(1); }, 10000);
const ready = new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
let id = 0;
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const current = ++id;
    function answer({ data }) {
      const reply = JSON.parse(data);
      if (reply.id !== current) return;
      socket.removeEventListener('message', answer);
      if (reply.error) reject(new Error(reply.error.message));
      else resolve(reply.result);
    }
    socket.addEventListener('message', answer);
    socket.send(JSON.stringify({ id: current, method, params }));
  });
}
try {
  await ready;
  const { root } = await send('DOM.getDocument');
  const { nodeId } = await send('DOM.querySelector', {
    nodeId: root.nodeId, selector: 'input[type="file"][aria-label="Arquivo PDF para importação"]',
  });
  if (!nodeId) throw new Error('Campo de PDF não encontrado');
  await send('DOM.setFileInputFiles', { nodeId, files: [path] });
} finally { clearTimeout(watchdog); socket.close(); }
        """, str(WINDOWS_CDP_PORT), str(path)], check=True, timeout=20)

    def diagnostics(self):
        for window in self.desktop.windows(title_re=".*WhiteboardStruct.*"):
            for item in window.descendants():
                label = item.element_info.name or ""
                if label:
                    print(item.element_info.control_type, ascii(label[:180]), flush=True)


def make_lesson(path, title, version=1):
    with ZipFile(FIXTURE) as src, ZipFile(path, "w") as dest:
        for entry in src.infolist():
            data = src.read(entry)
            if entry.filename in ("board.json", "card.json"):
                obj = json.loads(data)
                if entry.filename == "board.json":
                    obj["board"]["title"] = title
                    obj["version"] = version
                else:
                    obj["title"] = title
                data = json.dumps(obj, ensure_ascii=False).encode()
            dest.writestr(entry, data)


def launch(path):
    if WINDOWS:
        os.startfile(str(path))  # ShellExecute, como no Explorador.
    else:
        subprocess.run(["gio", "open", str(path)], check=True)


def integrate(package, root, sample):
    if WINDOWS:
        import winreg
        os.environ["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = (
            f"--force-renderer-accessibility --remote-debugging-address=127.0.0.1 --remote-debugging-port={WINDOWS_CDP_PORT}"
        )
        subprocess.run([str(package), "/S"], check=True, timeout=150)
        with winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, ".wbs") as key:
            assert winreg.QueryValueEx(key, "")[0] == "WhiteboardStruct.Board"
            assert winreg.QueryValueEx(key, "Content Type")[0] == MIME
        return Path(os.environ["APPDATA"])
    app = root / "Quadro – 100% OpenStruct.AppImage"
    shutil.copy2(package, app)
    app.chmod(0o755)
    os.environ.update(XDG_DATA_HOME=str(root / "data"), XDG_CONFIG_HOME=str(root / "config"),
                      APPIMAGE_EXTRACT_AND_RUN="1", NO_AT_BRIDGE="0")
    bookmarks = root / "config" / "gtk-3.0" / "bookmarks"
    bookmarks.parent.mkdir(parents=True)
    bookmarks.write_text(f"{(root / 'pdfs').as_uri()} {PDF_BOOKMARK}\n", encoding="utf-8")
    subprocess.run([str(app), "--integrar"], check=True, timeout=120)
    assert MIME in subprocess.check_output(["gio", "info", "-a", "standard::content-type", str(sample)], text=True)
    assert APP_ID + ".desktop" in subprocess.check_output(["xdg-mime", "query", "default", MIME], text=True)
    return root / "config"


def check_pdf(ui, root, saved):
    folder = root / "pdfs"
    restricted, source = folder / "restrito.pdf", folder / "apostila-nativa.pdf"
    restricted.write_bytes(class_pdf(password="senha"))
    original = class_pdf(total=3)
    source.write_bytes(original)
    ui.choose_file(restricted)
    until(lambda: ui.find("PDF é protegido por senha", contains=True), "diagnóstico de senha do PDF local")
    print("Diagnóstico de senha confirmado no WebView instalado.", flush=True)
    ui.click("Cancelar")
    ui.choose_file(source)
    ui.click("Selecionar tudo")
    until(lambda: ui.find("3 páginas selecionadas", contains=True), "seleção atualizada no diálogo de PDF")
    ui.click("Importar páginas")
    until(lambda: ui.find("3 páginas importadas", contains=True), "importação offline no WebView instalado")
    ui.click("Salvar")

    def document():
        with ZipFile(saved) as archive:
            board = json.loads(archive.read("board.json"))["board"]
            pages = [item for item in board["items"] if item.get("backdrop")]
            if not pages:
                return None
            assert len(pages) == 3 and all(item.get("locked") for item in pages)
            assert pages[0]["h"] > pages[0]["w"] and pages[2]["w"] > pages[2]["h"]
            assert all(archive.read(f'assets/{item["asset"]}.png').startswith(b'\x89PNG') for item in pages)
            assert [scene["title"] for scene in board["scenes"][-3:]] == [f"apostila-nativa · página {n}" for n in (1, 2, 3)]
            return board

    until(document, "páginas incorporadas ao arquivo da biblioteca")
    assert source.read_bytes() == original
    source.unlink()
    ui.click("Voltar para Meus quadros")
    until(lambda: ui.find("Novo quadro"), "biblioteca após a importação")
    launch(saved)
    until(lambda: ui.title() == "Aula da biblioteca", "reabertura sem o PDF de origem")
    ui.click("Cenas")
    ui.click("Ir para cena apostila-nativa · página 3")
    until(lambda: ui.find("apostila-nativa · página 3", contains=True), "nome acessível de página reaberta")
    print("PDF local importado e quadro reaberto sem o arquivo de origem.", flush=True)


def check(package, root):
    library = root / "Biblioteca"
    library.mkdir()
    (root / "pdfs").mkdir()
    external = root / "Aula – seção 2.wbs"
    member = library / external.name
    invalid = root / "Versão futura.wbs"
    make_lesson(external, "Recebida de outra turma")
    make_lesson(member, "Aula da biblioteca")
    make_lesson(invalid, "Mais recente", 97)
    original = external.read_bytes()
    config = integrate(package, root, external) / APP_ID / "workspace.json"
    config.parent.mkdir(parents=True, exist_ok=True)
    old = config.read_bytes() if config.exists() else None
    config.write_text(json.dumps(str(library)), encoding="utf-8")
    ui = WindowsWindow() if WINDOWS else LinuxWindow()
    try:
        launch(external)
        ui.click("Abrir biblioteca")
        until(lambda: ui.title() == "Recebida de outra turma", "aula externa após escolher a pasta")
        launch(member)
        ui.click("Continuar editando")
        until(lambda: ui.title() == "Recebida de outra turma", "edição preservada após cancelar")
        assert list(library.glob("*.wbs")) == [member]
        launch(member)
        ui.click("Salvar e abrir")
        until(lambda: ui.title() == "Aula da biblioteca", "abertura da entrada da biblioteca")
        copies = [f for f in library.glob("*.wbs") if f != member]
        assert len(copies) == 1
        with ZipFile(copies[0]) as archive:
            assert json.loads(archive.read("board.json"))["board"]["title"] == "Recebida de outra turma"
        assert external.read_bytes() == original
        launch(invalid)
        until(lambda: ui.find("Fechar aviso"), "aviso ao abrir arquivo incompatível")
        until(lambda: ui.find("v97", contains=True), "motivo da incompatibilidade")
        ui.click("Fechar aviso")
        until(lambda: ui.title() == "Aula da biblioteca", "aula preservada após o aviso")
        launch(external)
        until(lambda: ui.title() == "Recebida de outra turma", "segundo arquivo externo")
        launch(member)
        ui.click("Descartar")
        until(lambda: ui.title() == "Aula da biblioteca", "retorno à aula original")
        check_pdf(ui, root, member)
        ui.click("Voltar para Meus quadros")
        until(lambda: ui.find("Novo quadro"), "biblioteca acessível")
        assert len(list(library.glob("*.wbs"))) == 2
        print("Pacote verificado com abertura inicial e segunda ativação, cancelamento, cópia, descarte e versão incompatível.")
    except Exception:
        ui.diagnostics()
        raise
    finally:
        if old is None:
            config.unlink(missing_ok=True)
        else:
            config.write_bytes(old)


if __name__ == "__main__":
    matches = list(Path("src-tauri/target/release/bundle").glob("nsis/*.exe" if WINDOWS else "appimage/*.AppImage"))
    assert len(matches) == 1, matches
    with tempfile.TemporaryDirectory(prefix="wbs-desktop-") as temp:
        check(matches[0].resolve(), Path(temp))
