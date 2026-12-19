//! Scanning and cleaning one catalog target at a time.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use serde::Serialize;

use crate::catalog::{Method, Target};
use crate::fs_ops::{self, Removal, Roots, Size};
use crate::system;

/// What a scan or a clean needs to know about the machine at that moment.
pub struct Context {
    pub roots: Roots,
    pub is_admin: bool,
    pub running: HashSet<String>,
    pub now: SystemTime,
}

impl Context {
    pub fn capture(roots: Roots) -> Self {
        Self { roots, is_admin: system::is_elevated(), running: system::running_processes(), now: SystemTime::now() }
    }

    fn open_apps(&self, target: &Target) -> Vec<String> {
        target
            .blocking_processes
            .iter()
            .filter(|name| self.running.contains(&name.to_lowercase()))
            .map(|name| name.to_string())
            .collect()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ScanStatus {
    /// Has something to delete and nothing stands in the way.
    Ready,
    /// Does not exist on this machine, or is already clean.
    Empty,
    /// A program that uses these files is open.
    AppRunning,
    /// Needs administrator rights.
    NeedsAdmin,
    /// Windows has to be asked first (slow): see `component_cleanup_recommended`.
    NeedsAnalysis,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanItem {
    pub id: &'static str,
    pub status: ScanStatus,
    /// `None` when the size cannot be known in advance.
    pub bytes: Option<u64>,
    pub files: u64,
    pub open_apps: Vec<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CleanOutcome {
    Cleaned,
    /// Some files were in use and stayed.
    Partial,
    SkippedAppRunning,
    SkippedNeedsAdmin,
    Failed,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanItem {
    pub id: &'static str,
    pub outcome: CleanOutcome,
    pub freed_bytes: u64,
    pub skipped_files: u64,
}

/// The paths a target would delete right now, already filtered by every safety rule.
pub fn resolve(target: &Target, roots: &Roots, now: SystemTime) -> Vec<PathBuf> {
    let mut paths: Vec<PathBuf> = target.patterns.iter().flat_map(|pattern| fs_ops::expand(pattern, roots)).collect();
    paths.retain(|path| {
        let name = path.file_name().map(|name| name.to_string_lossy().to_lowercase()).unwrap_or_default();
        !target.exclude_names.iter().any(|excluded| name.contains(excluded))
    });
    if target.keep_newest {
        let mut versions: Vec<(u64, PathBuf)> =
            paths.into_iter().filter_map(|path| Some((path.file_name()?.to_str()?.parse().ok()?, path))).collect();
        versions.sort();
        versions.pop();
        paths = versions.into_iter().map(|(_, path)| path).collect();
    }
    if target.min_age_hours > 0 {
        let limit = now - Duration::from_secs(target.min_age_hours * 3600);
        paths = paths.iter().flat_map(|folder| untouched_children(folder, limit)).collect();
    }
    paths.sort();
    paths.dedup();
    paths.retain(|path| {
        fs_ops::is_safe_target(path, roots) && path.symlink_metadata().is_ok_and(|meta| !fs_ops::is_reparse_point(&meta))
    });
    paths
}

fn untouched_children(folder: &Path, limit: SystemTime) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(folder) else { return vec![] };
    entries
        .flatten()
        .filter(|entry| entry.metadata().and_then(|meta| meta.modified()).is_ok_and(|modified| modified < limit))
        .map(|entry| entry.path())
        .collect()
}

fn measure_all(paths: &[PathBuf]) -> Size {
    paths.iter().map(|path| fs_ops::measure(path)).fold(Size::default(), Size::plus)
}

pub fn scan_target(target: &Target, context: &Context) -> ScanItem {
    let open_apps = context.open_apps(target);
    let size = match target.method {
        Method::RecycleBin => {
            let (bytes, files) = system::recycle_bin(&context.roots.drive);
            Some(Size { bytes, files })
        }
        Method::ComponentCleanup => None,
        Method::DeletePaths | Method::DeliveryOptimization => Some(measure_all(&resolve(target, &context.roots, context.now))),
    };
    let missing_rights = target.requires_admin && !context.is_admin;
    let status = match size {
        _ if missing_rights => ScanStatus::NeedsAdmin,
        None => ScanStatus::NeedsAnalysis,
        Some(size) if size.bytes == 0 => ScanStatus::Empty,
        Some(_) if !open_apps.is_empty() => ScanStatus::AppRunning,
        Some(_) => ScanStatus::Ready,
    };
    // Without administrator rights a zero only means "could not look inside".
    let bytes = size.map(|size| size.bytes).filter(|&bytes| bytes > 0 || !missing_rights);
    ScanItem { id: target.id, status, bytes, files: size.map_or(0, |size| size.files), open_apps }
}

pub fn clean_target(target: &Target, context: &Context) -> CleanItem {
    let skipped = |outcome| CleanItem { id: target.id, outcome, freed_bytes: 0, skipped_files: 0 };
    if target.requires_admin && !context.is_admin {
        return skipped(CleanOutcome::SkippedNeedsAdmin);
    }
    if !context.open_apps(target).is_empty() {
        return skipped(CleanOutcome::SkippedAppRunning);
    }
    let roots = &context.roots;
    let (removal, succeeded) = match target.method {
        Method::DeletePaths => {
            let removal = resolve(target, roots, context.now).iter().map(|path| fs_ops::delete_tree(path)).fold(Removal::default(), Removal::plus);
            (removal, true)
        }
        Method::RecycleBin => {
            let (bytes, _) = system::recycle_bin(&roots.drive);
            let emptied = bytes == 0 || system::empty_recycle_bin(&roots.drive);
            (Removal { freed_bytes: if emptied { bytes } else { 0 }, skipped_files: 0 }, emptied)
        }
        Method::DeliveryOptimization => {
            let paths = resolve(target, roots, context.now);
            let before = measure_all(&paths).bytes;
            let succeeded = system::clear_delivery_optimization_cache(&roots.windows);
            (Removal { freed_bytes: before.saturating_sub(measure_all(&paths).bytes), skipped_files: 0 }, succeeded)
        }
        Method::ComponentCleanup => {
            let free_before = system::disk_space(&roots.drive).map_or(0, |(_, free)| free);
            let succeeded = system::run_component_cleanup(&roots.windows);
            let free_after = system::disk_space(&roots.drive).map_or(0, |(_, free)| free);
            (Removal { freed_bytes: free_after.saturating_sub(free_before), skipped_files: 0 }, succeeded)
        }
    };
    let outcome = match (succeeded, removal.skipped_files) {
        (false, _) => CleanOutcome::Failed,
        (true, 0) => CleanOutcome::Cleaned,
        (true, _) => CleanOutcome::Partial,
    };
    CleanItem { id: target.id, outcome, freed_bytes: removal.freed_bytes, skipped_files: removal.skipped_files }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::{Category, TARGETS};
    use crate::fs_ops::test_support::Sandbox;
    use std::fs::File;

    fn target(patterns: &'static [&'static str]) -> Target {
        Target {
            id: "test",
            category: Category::System,
            label: "",
            description: "",
            patterns,
            exclude_names: &[],
            blocking_processes: &[],
            requires_admin: false,
            min_age_hours: 0,
            keep_newest: false,
            method: Method::DeletePaths,
            default_selected: true,
        }
    }

    fn context(sandbox: &Sandbox, is_admin: bool, running: &[&str]) -> Context {
        Context { roots: sandbox.roots(), is_admin, running: running.iter().map(|name| name.to_string()).collect(), now: SystemTime::now() }
    }

    fn set_age(path: &PathBuf, hours: u64) {
        let modified = SystemTime::now() - Duration::from_secs(hours * 3600);
        File::options().write(true).open(path).unwrap().set_modified(modified).unwrap();
    }

    #[test]
    fn scan_then_clean_a_plain_target() {
        let sandbox = Sandbox::new("engine-plain");
        sandbox.file("profile\\AppData\\Local\\Game\\cache\\a.bin", 300);
        sandbox.file("profile\\AppData\\Local\\Game\\save\\slot1.sav", 40);
        let target = target(&["{local}\\Game\\cache"]);
        let context = context(&sandbox, false, &[]);

        let scan = scan_target(&target, &context);
        assert_eq!((scan.status, scan.bytes, scan.files), (ScanStatus::Ready, Some(300), 1));

        let clean = clean_target(&target, &context);
        assert_eq!((clean.outcome, clean.freed_bytes), (CleanOutcome::Cleaned, 300));
        assert!(sandbox.0.join("profile\\AppData\\Local\\Game\\save\\slot1.sav").exists());
        assert_eq!(scan_target(&target, &context).status, ScanStatus::Empty);
    }

    #[test]
    fn an_open_app_blocks_its_target() {
        let sandbox = Sandbox::new("engine-open");
        let cache = sandbox.file("profile\\AppData\\Roaming\\discord\\Cache\\a.bin", 10);
        let target = Target { blocking_processes: &["Discord"], ..target(&["{roaming}\\discord\\Cache"]) };
        let context = context(&sandbox, false, &["discord"]);

        let scan = scan_target(&target, &context);
        assert_eq!((scan.status, scan.open_apps), (ScanStatus::AppRunning, vec!["Discord".to_string()]));
        assert_eq!(clean_target(&target, &context).outcome, CleanOutcome::SkippedAppRunning);
        assert!(cache.exists());
    }

    #[test]
    fn admin_targets_wait_for_admin() {
        let sandbox = Sandbox::new("engine-admin");
        let log = sandbox.file("windows\\Panther\\monitor\\WinSetupMon_1.log", 10);
        let target = Target { requires_admin: true, ..target(&["{windows}\\Panther\\monitor\\WinSetupMon_*.log"]) };

        let limited = context(&sandbox, false, &[]);
        assert_eq!(scan_target(&target, &limited).status, ScanStatus::NeedsAdmin);
        assert_eq!(clean_target(&target, &limited).outcome, CleanOutcome::SkippedNeedsAdmin);
        assert!(log.exists());

        let elevated = context(&sandbox, true, &[]);
        assert_eq!(scan_target(&target, &elevated).status, ScanStatus::Ready);
        assert_eq!(clean_target(&target, &elevated).freed_bytes, 10);
        assert!(!log.exists());
    }

    #[test]
    fn age_filter_keeps_recent_files() {
        let sandbox = Sandbox::new("engine-age");
        let old = sandbox.file("profile\\AppData\\Local\\Temp\\old.tmp", 100);
        let recent = sandbox.file("profile\\AppData\\Local\\Temp\\recent.tmp", 7);
        set_age(&old, 48);
        let target = Target { min_age_hours: 24, ..target(&["{local}\\Temp"]) };
        let context = context(&sandbox, false, &[]);

        assert_eq!(scan_target(&target, &context).bytes, Some(100));
        assert_eq!(clean_target(&target, &context).freed_bytes, 100);
        assert!(recent.exists() && !old.exists());
        assert!(sandbox.0.join("profile\\AppData\\Local\\Temp").exists(), "the Temp folder itself stays");
    }

    #[test]
    fn numbered_versions_keep_the_newest() {
        let sandbox = Sandbox::new("engine-versions");
        for version in ["13247", "13423", "13459"] {
            sandbox.file(&format!("programdata\\Launcher\\patch\\{version}\\app.dll"), 10);
        }
        sandbox.file("programdata\\Launcher\\patch\\patch.txt", 1);
        let target = Target { keep_newest: true, ..target(&["{programdata}\\Launcher\\patch\\*"]) };
        let context = context(&sandbox, false, &[]);

        assert_eq!(clean_target(&target, &context).freed_bytes, 20);
        let patch = sandbox.0.join("programdata\\Launcher\\patch");
        assert!(patch.join("13459\\app.dll").exists() && patch.join("patch.txt").exists());
        assert!(!patch.join("13247").exists() && !patch.join("13423").exists());
    }

    #[test]
    fn excluded_names_and_shortcut_targets_are_left_alone() {
        let sandbox = Sandbox::new("engine-exclude");
        sandbox.file("profile\\AppData\\Local\\AMD\\WHQL-Adrenalin\\setup.exe", 10);
        let chipset = sandbox.file("profile\\AppData\\Local\\AMD\\AMD_Chipset_WHQL\\uninstall.exe", 10);
        let documents = sandbox.file("documents\\thesis.docx", 10);
        sandbox.junction("profile\\AppData\\Local\\AMD\\WHQL-link", &sandbox.0.join("documents"));
        let target = Target { exclude_names: &["chipset"], ..target(&["{local}\\AMD\\*WHQL*"]) };
        let context = context(&sandbox, false, &[]);

        assert_eq!(clean_target(&target, &context).freed_bytes, 10);
        assert!(chipset.exists(), "excluded by name");
        assert!(documents.exists(), "a matched folder shortcut is never entered");
        assert!(sandbox.0.join("profile\\AppData\\Local\\AMD\\WHQL-link").exists(), "nor removed");
    }

    #[test]
    fn a_pattern_can_never_reach_a_protected_folder() {
        let sandbox = Sandbox::new("engine-protected");
        let keep = sandbox.file("profile\\AppData\\Local\\keep.txt", 10);
        let thesis = sandbox.file("profile\\Documents\\cache\\thesis.docx", 10);
        let target = target(&["{profile}\\AppData", "{profile}\\*", "{local}", "{profile}\\Documents\\cache"]);
        let context = context(&sandbox, true, &[]);

        assert!(resolve(&target, &context.roots, context.now).is_empty());
        assert_eq!(clean_target(&target, &context).freed_bytes, 0);
        assert!(keep.exists() && thesis.exists());
    }

    /// Read-only pass over the real machine: `cargo test -- --ignored --nocapture real_machine`.
    #[test]
    #[ignore]
    fn real_machine_scan_completes() {
        let context = Context::capture(Roots::detect(None).unwrap());
        for target in TARGETS {
            let item = scan_target(target, &context);
            println!("{:<26} {:?} {:?} bytes, {} files {:?}", item.id, item.status, item.bytes, item.files, item.open_apps);
        }
    }
}
