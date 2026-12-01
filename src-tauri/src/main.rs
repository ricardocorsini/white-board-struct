#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use percent_encoding::percent_decode_str;
use serde::Serialize;
use std::{
    fs::{self, File, Metadata},
    io::{Read, Write},
    path::{Component, Path, PathBuf},
    sync::Mutex,
    time::UNIX_EPOCH,
};
use tauri::{ipc::{InvokeBody, Request, Response}, AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tempfile::NamedTempFile;
mod activation;
mod boards;
#[cfg(target_os = "linux")]
mod desktop_integration;
mod recovery;

const MAX_FILE: u64 = 128 * 1024 * 1024;
const PREFIX: u64 = 65536;
type Result<T> = std::result::Result<T, String>;
#[derive(Default)]
struct Workspace(Mutex<Vec<Grant>>);
#[derive(Clone)]
struct Grant { root: PathBuf, chosen: PathBuf }
impl Workspace {
    fn folder(&self, id: &str) -> Result<Grant> {
        self.0.lock().map_err(message)?.iter().find(|g| g.root.to_string_lossy() == id)
            .cloned().ok_or_else(|| "Selecione a pasta dos quadros novamente.".into())
    }
}

#[derive(Serialize)]
struct Options { default: String, recent: Option<PathBuf> }
#[derive(Serialize)]
struct ActiveFolder { label: String, id: String }
#[derive(Serialize)]
struct Entry { name: String, modified: u64, size: u64, revision: String }

fn message(e: impl std::fmt::Display) -> String { e.to_string() }
fn settings(app: &AppHandle) -> Result<PathBuf> {
    Ok(app.path().app_config_dir().map_err(message)?.join("workspace.json"))
}
fn default_folder(app: &AppHandle) -> Result<PathBuf> {
    Ok(app.path().document_dir().or_else(|_| app.path().home_dir()).map_err(message)?.join("WhiteboardStruct"))
}
fn recent_folder(app: &AppHandle) -> Option<PathBuf> {
    fs::read(settings(app).ok()?).ok().and_then(|b| serde_json::from_slice::<PathBuf>(&b).ok()).filter(|p| p.is_absolute())
}
#[tauri::command]
fn workspace_options(app: AppHandle) -> Result<Options> {
    Ok(Options { default: default_folder(&app)?.display().to_string(), recent: recent_folder(&app) })
}
fn atomic_write(path: &Path, bytes: &[u8], replace: bool) -> Result<()> {
    atomic_write_io(path, bytes, replace).map_err(message)
}
fn atomic_write_io(path: &Path, bytes: &[u8], replace: bool) -> std::io::Result<()> {
    let parent = path.parent().ok_or_else(|| std::io::Error::other("Diretório inválido."))?;
    let mut temp = NamedTempFile::new_in(parent)?;
    temp.write_all(bytes)?;
    temp.as_file().sync_all()?;
    if replace { temp.persist(path) } else { temp.persist_noclobber(path) }.map_err(|e| e.error)?;
    Ok(())
}
fn remember_folder(app: &AppHandle, path: &Path) -> Result<()> {
    let config = settings(app)?;
    fs::create_dir_all(config.parent().ok_or("Configuração inválida.")?).map_err(message)?;
    atomic_write(&config, &serde_json::to_vec(path).map_err(message)?, true)
}
#[tauri::command]
fn remember_workspace(app: AppHandle, state: State<'_, Workspace>, workspace: String) -> Result<()> {
    remember_folder(&app, &state.folder(&workspace)?.chosen)
}
#[tauri::command]
async fn open_workspace(app: AppHandle, state: State<'_, Workspace>, mode: String, defer_remember: Option<bool>) -> Result<Option<ActiveFolder>> {
    let dir = match mode.as_str() {
        "default" => {
            let p = default_folder(&app)?;
            fs::create_dir_all(&p).map_err(message)?;
            p
        }
        "recent" => recent_folder(&app).ok_or("A pasta anterior está indisponível.")?,
        "choose" => match app.dialog().file().set_title("Escolher pasta de quadros").blocking_pick_folder() {
            Some(p) => p.into_path().map_err(message)?,
            None => return Ok(None),
        },
        _ => return Err("Escolha de pasta inválida.".into()),
    };
    let root = fs::canonicalize(&dir).map_err(message)?;
    fs::read_dir(&root).map_err(message)?;
    if !defer_remember.unwrap_or(false) { remember_folder(&app, &dir)?; }
    let folder = ActiveFolder { label: dir.display().to_string(), id: root.display().to_string() };
    let mut grants = state.0.lock().map_err(message)?;
    grants.retain(|g| g.root != root);
    grants.push(Grant { root, chosen: dir });
    Ok(Some(folder))
}
fn board_name(root: &Path, name: &str) -> Result<PathBuf> {
    let p = Path::new(name);
    if !matches!((p.components().next(), p.components().nth(1)), (Some(Component::Normal(_)), None))
        || name.contains(['/', '\\', ':']) || !name.to_ascii_lowercase().ends_with(".wbs") {
        return Err("Nome de arquivo inválido.".into());
    }
    Ok(root.join(name))
}
fn entry_path(root: &Path, name: &str) -> Result<PathBuf> {
    let path = board_name(root, name)?;
    if let Ok(m) = fs::symlink_metadata(&path) {
        if !m.is_file() { return Err("O item precisa ser um arquivo regular.".into()); }
    }
    Ok(path)
}
fn entry(name: String, m: Metadata) -> Result<Entry> {
    let time = m.modified().map_err(message)?.duration_since(UNIX_EPOCH).unwrap_or_default();
    Ok(Entry { name, size: m.len(), modified: time.as_millis() as u64, revision: format!("{}-{}", time.as_nanos(), m.len()) })
}
fn raw<'a>(request: &'a Request<'_>) -> Result<&'a [u8]> {
    match request.body() {
        InvokeBody::Raw(bytes) if bytes.len() as u64 <= MAX_FILE => Ok(bytes),
        _ => Err("Pacote inválido ou maior que 128 MiB.".into()),
    }
}
fn header<'a>(request: &'a Request<'_>, key: &str) -> Result<&'a str> {
    request.headers().get(key).ok_or("Cabeçalho ausente.")?.to_str().map_err(message)
}
enum ExportFormat { Board, Png, Svg }

fn export_file(app: &AppHandle, request: &Request<'_>, format: ExportFormat) -> Result<bool> {
    let name = percent_decode_str(header(request, "x-board-name")?).decode_utf8().map_err(message)?;
    let bytes = raw(request)?;
    let (extension, label, title) = match format {
        ExportFormat::Board => ("wbs", "Quadro WhiteboardStruct", "Exportar quadro"),
        ExportFormat::Png if bytes.starts_with(b"\x89PNG\r\n\x1a\n") => ("png", "Imagem PNG", "Exportar imagem"),
        ExportFormat::Png => return Err("Imagem PNG inválida.".into()),
        ExportFormat::Svg if std::str::from_utf8(bytes).is_ok_and(|s| s.starts_with("<svg ") && s.contains("xmlns=\"http://www.w3.org/2000/svg\"") && s.ends_with("</svg>")) => ("svg", "Imagem vetorial SVG", "Exportar SVG"),
        ExportFormat::Svg => return Err("Imagem SVG inválida.".into()),
    };
    let choice = app.dialog().file().set_title(title).set_file_name(name.as_ref())
        .add_filter(label, &[extension]).blocking_save_file();
    if let Some(choice) = choice {
        let mut path = choice.into_path().map_err(message)?;
        let has_extension = path.extension().is_some_and(|s| s.eq_ignore_ascii_case(extension));
        if !has_extension { path.set_extension(extension); }
        // The dialog only confirmed replacement of the exact selected filename.
        let replace = has_extension && path.exists();
        atomic_write(&path, bytes, replace)?;
        return Ok(true);
    }
    Ok(false)
}
#[tauri::command]
async fn export_board(app: AppHandle, request: Request<'_>) -> Result<bool> {
    export_file(&app, &request, ExportFormat::Board)
}
#[tauri::command]
async fn export_png(app: AppHandle, request: Request<'_>) -> Result<bool> {
    export_file(&app, &request, ExportFormat::Png)
}
#[tauri::command]
async fn export_svg(app: AppHandle, request: Request<'_>) -> Result<bool> {
    export_file(&app, &request, ExportFormat::Svg)
}
fn main() {
    #[cfg(target_os = "linux")]
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--integrar")) {
        if let Err(error) = desktop_integration::install() {
            eprintln!("Falha ao integrar o AppImage: {error}");
            std::process::exit(1);
        }
        return;
    }
    tauri::Builder::default()
        .manage(activation::Inbox::startup())
        .manage(Workspace::default())
        .plugin(tauri_plugin_single_instance::init(activation::activate))
        .plugin(tauri_plugin_dialog::init())
        .on_window_event(|window, event| {
            let inbox = window.state::<activation::Inbox>();
            match event {
                tauri::WindowEvent::Focused(true) => inbox.focused(window.label()),
                tauri::WindowEvent::Destroyed => inbox.closed(window.label()),
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![workspace_options, open_workspace, remember_workspace, boards::list_boards, boards::read_board,
            boards::load_board, boards::write_board, export_board, export_png, export_svg,
            activation::next_open_request, activation::read_open_request, activation::finish_open_request,
            recovery::list_drafts, recovery::read_draft, recovery::write_draft, recovery::remove_draft])
        .run(tauri::generate_context!()).expect("Falha ao iniciar WhiteboardStruct");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_replaces_and_protects_existing_packages() {
        let dir = tempfile::tempdir().unwrap();
        let path = entry_path(dir.path(), "Aula ção.wbs").unwrap();
        atomic_write(&path, b"primeira", false).unwrap();
        assert!(atomic_write(&path, b"conflito", false).is_err());
        assert_eq!(fs::read(&path).unwrap(), b"primeira");
        atomic_write(&path, b"segunda", true).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"segunda");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn only_regular_board_files_can_be_addressed_in_the_active_folder() {
        let dir = tempfile::tempdir().unwrap();
        for name in ["../externo.wbs", "/externo.wbs", "sub/p.wbs", "sub\\p.wbs", "a.txt"] {
            assert!(entry_path(dir.path(), name).is_err());
        }
        fs::create_dir(dir.path().join("pasta.wbs")).unwrap();
        assert!(entry_path(dir.path(), "pasta.wbs").is_err());
        #[cfg(unix)]
        {
            let target = dir.path().join("outro.wbs");
            fs::write(&target, b"dados").unwrap();
            std::os::unix::fs::symlink(&target, dir.path().join("link.wbs")).unwrap();
            assert!(entry_path(dir.path(), "link.wbs").is_err());
        }
    }
}
