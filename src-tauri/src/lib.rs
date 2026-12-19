mod catalog;
mod engine;
mod fs_ops;
mod system;

use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::{env, thread};

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use catalog::{Category, TARGETS};
use engine::{CleanItem, Context, ScanItem};
use fs_ops::Roots;

const SCAN_WORKERS: usize = 8;

struct AppState {
    roots: Roots,
    /// A scan and a clean must never overlap.
    busy: AtomicBool,
}

/// Marks the app busy until dropped.
struct BusyGuard<'a>(&'a AtomicBool);

impl<'a> BusyGuard<'a> {
    fn acquire(flag: &'a AtomicBool) -> Result<Self, String> {
        if flag.swap(true, Ordering::SeqCst) {
            return Err("Já existe uma análise ou limpeza em andamento.".into());
        }
        Ok(Self(flag))
    }
}

impl Drop for BusyGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemInfo {
    is_admin: bool,
    drive: String,
    total_bytes: u64,
    free_bytes: u64,
    version: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CatalogItem {
    id: &'static str,
    category: Category,
    label: &'static str,
    description: &'static str,
    requires_admin: bool,
    default_selected: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CleanSummary {
    items: Vec<CleanItem>,
    free_before: u64,
    free_after: u64,
}

fn free_bytes(roots: &Roots) -> u64 {
    system::disk_space(&roots.drive).map_or(0, |(_, free)| free)
}

#[tauri::command]
fn system_info(app: AppHandle, state: State<AppState>) -> SystemInfo {
    let (total_bytes, free_bytes) = system::disk_space(&state.roots.drive).unwrap_or((0, 0));
    SystemInfo {
        is_admin: system::is_elevated(),
        drive: state.roots.drive.display().to_string().trim_end_matches('\\').to_string(),
        total_bytes,
        free_bytes,
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
fn catalog() -> Vec<CatalogItem> {
    TARGETS
        .iter()
        .map(|target| CatalogItem {
            id: target.id,
            category: target.category,
            label: target.label,
            description: target.description,
            requires_admin: target.requires_admin,
            default_selected: target.default_selected,
        })
        .collect()
}

/// Measures every target. Each result is also emitted as `scan-item` the moment it is ready.
#[tauri::command(async)]
fn scan(app: AppHandle, state: State<AppState>) -> Result<Vec<ScanItem>, String> {
    let _busy = BusyGuard::acquire(&state.busy)?;
    let context = Context::capture(state.roots.clone());
    let (next, results) = (AtomicUsize::new(0), Mutex::new(Vec::with_capacity(TARGETS.len())));
    thread::scope(|scope| {
        for _ in 0..SCAN_WORKERS {
            scope.spawn(|| {
                while let Some(target) = TARGETS.get(next.fetch_add(1, Ordering::Relaxed)) {
                    let item = engine::scan_target(target, &context);
                    let _ = app.emit("scan-item", &item);
                    results.lock().unwrap().push(item);
                }
            });
        }
    });
    Ok(results.into_inner().unwrap())
}

/// Asks Windows whether the component cleanup is worth running. Takes a minute or two.
#[tauri::command(async)]
fn analyze_component_store(state: State<AppState>) -> bool {
    system::is_elevated() && system::component_cleanup_recommended(&state.roots.windows)
}

/// Cleans the chosen targets one after the other, in catalog order. Emits `clean-start` with the
/// id before each target and `clean-item` with its result after.
#[tauri::command(async)]
fn clean(app: AppHandle, state: State<AppState>, ids: Vec<String>) -> Result<CleanSummary, String> {
    let _busy = BusyGuard::acquire(&state.busy)?;
    let context = Context::capture(state.roots.clone());
    let free_before = free_bytes(&state.roots);
    let mut items = Vec::new();
    for target in TARGETS.iter().filter(|target| ids.iter().any(|id| id == target.id)) {
        let _ = app.emit("clean-start", target.id);
        let item = engine::clean_target(target, &context);
        let _ = app.emit("clean-item", &item);
        items.push(item);
    }
    Ok(CleanSummary { items, free_before, free_after: free_bytes(&state.roots) })
}

/// Opens the app again with administrator rights (Windows asks for permission) and closes this one.
#[tauri::command]
fn restart_as_admin(app: AppHandle, state: State<AppState>) -> Result<(), String> {
    relaunch_as_admin(&state.roots).map_err(|_| "A permissão de administrador foi recusada.".to_string())?;
    app.exit(0);
    Ok(())
}

/// Starts this app again elevated, handing over the profile of whoever opened it.
fn relaunch_as_admin(roots: &Roots) -> std::io::Result<()> {
    let exe = env::current_exe()?;
    system::relaunch_elevated(&exe, &format!("--profile \"{}\"", roots.profile.display()))
}

/// The profile handed over by a non-elevated instance: `--profile <path>`.
fn profile_argument() -> Option<PathBuf> {
    let mut arguments = env::args().skip(1);
    arguments.find(|argument| argument == "--profile")?;
    arguments.next().map(PathBuf::from)
}

/// The app asks for administrator rights as soon as it opens, so every item can be measured and
/// cleaned in one go. Not while developing, and not when opened with `--no-elevate`.
fn should_ask_for_admin() -> bool {
    !cfg!(debug_assertions) && !system::is_elevated() && !env::args().any(|argument| argument == "--no-elevate")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let roots = Roots::detect(profile_argument()).expect("Windows did not report its base folders");
    // Accepted: the elevated copy takes over and this one ends. Refused: carry on with what works
    // without administrator rights; the header still offers to restart elevated.
    if should_ask_for_admin() && relaunch_as_admin(&roots).is_ok() {
        return;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState { roots, busy: AtomicBool::new(false) })
        .invoke_handler(tauri::generate_handler![system_info, catalog, scan, analyze_component_store, clean, restart_as_admin])
        .run(tauri::generate_context!())
        .expect("error while running the application");
}
