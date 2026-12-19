//! File system primitives: where the catalog patterns point, what is safe to delete, how big it
//! is, and deleting it without ever following a folder shortcut or forcing a file in use.

use std::fs::{self, Metadata};
use std::os::windows::fs::MetadataExt;
use std::path::{Component, Path, PathBuf, Prefix};
use std::{env, io};

const FILE_ATTRIBUTE_READONLY: u32 = 0x1;
const FILE_ATTRIBUTE_DIRECTORY: u32 = 0x10;
const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;

/// Base folders every catalog pattern is anchored to.
#[derive(Clone, Debug)]
pub struct Roots {
    pub drive: PathBuf,
    pub profile: PathBuf,
    pub local: PathBuf,
    pub locallow: PathBuf,
    pub roaming: PathBuf,
    pub programdata: PathBuf,
    pub windows: PathBuf,
}

impl Roots {
    /// `profile_override` is the profile of the user who opened the app. It is passed along when
    /// the app relaunches itself elevated, so cleaning under another administrator account still
    /// targets the right person.
    pub fn detect(profile_override: Option<PathBuf>) -> Option<Self> {
        let windows = PathBuf::from(env::var_os("SystemRoot")?);
        let drive = PathBuf::from(format!("{}\\", env::var("SystemDrive").ok()?));
        let programdata = PathBuf::from(env::var_os("ProgramData")?);
        let profile = profile_override
            .filter(|path| path.is_dir())
            .or_else(|| env::var_os("USERPROFILE").map(PathBuf::from))?;
        Some(Self::from_profile(drive, profile, programdata, windows))
    }

    pub fn from_profile(drive: PathBuf, profile: PathBuf, programdata: PathBuf, windows: PathBuf) -> Self {
        Self {
            local: profile.join("AppData\\Local"),
            locallow: profile.join("AppData\\LocalLow"),
            roaming: profile.join("AppData\\Roaming"),
            drive,
            profile,
            programdata,
            windows,
        }
    }

    fn placeholder(&self, name: &str) -> Option<&Path> {
        Some(match name {
            "drive" => &self.drive,
            "profile" => &self.profile,
            "local" => &self.local,
            "locallow" => &self.locallow,
            "roaming" => &self.roaming,
            "programdata" => &self.programdata,
            "windows" => &self.windows,
            _ => return None,
        })
    }

    /// Folders that must never be deleted, nor any folder that contains one of them.
    fn protected(&self) -> Vec<PathBuf> {
        let mut folders = vec![
            self.profile.clone(),
            self.local.clone(),
            self.locallow.clone(),
            self.roaming.clone(),
            self.programdata.clone(),
            self.windows.clone(),
            self.windows.join("System32"),
            self.drive.join("Users"),
        ];
        folders.extend(["ProgramFiles", "ProgramFiles(x86)"].iter().filter_map(env::var_os).map(PathBuf::from));
        folders
    }

    /// Personal folders: nothing at or below them is ever deleted, whatever the catalog says.
    fn personal(&self) -> Vec<PathBuf> {
        ["Documents", "Desktop", "Downloads", "Pictures", "Videos", "Music", "Saved Games", "Favorites", "OneDrive"]
            .iter()
            .map(|name| self.profile.join(name))
            .collect()
    }
}

pub fn is_reparse_point(meta: &Metadata) -> bool {
    meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

fn is_directory(meta: &Metadata) -> bool {
    meta.file_attributes() & FILE_ATTRIBUTE_DIRECTORY != 0
}

/// `*` matches any run of characters. Case is ignored, like the Windows file system does.
pub fn wildcard_match(name: &str, pattern: &str) -> bool {
    let (name, pattern) = (name.to_lowercase(), pattern.to_lowercase());
    let mut parts = pattern.split('*');
    let Some(mut rest) = name.strip_prefix(parts.next().unwrap_or("")) else { return false };
    let mut parts: Vec<&str> = parts.collect();
    let Some(last) = parts.pop() else { return rest.is_empty() };
    for part in parts {
        match rest.find(part) {
            Some(index) => rest = &rest[index + part.len()..],
            None => return false,
        }
    }
    rest.ends_with(last)
}

/// Turns a catalog pattern such as `{local}\Mozilla\Firefox\Profiles\*\cache2` into the paths
/// that exist on this machine.
pub fn expand(pattern: &str, roots: &Roots) -> Vec<PathBuf> {
    let Some((name, rest)) = pattern.strip_prefix('{').and_then(|text| text.split_once('}')) else { return vec![] };
    let Some(root) = roots.placeholder(name) else { return vec![] };
    let mut found = vec![root.to_path_buf()];
    for part in rest.split('\\').filter(|part| !part.is_empty()) {
        found = if part.contains('*') {
            found.iter().flat_map(|folder| matching_children(folder, part)).collect()
        } else {
            found.into_iter().map(|folder| folder.join(part)).collect()
        };
    }
    found.retain(|path| path.symlink_metadata().is_ok());
    found
}

fn matching_children(folder: &Path, pattern: &str) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(folder) else { return vec![] };
    entries
        .flatten()
        .filter(|entry| wildcard_match(&entry.file_name().to_string_lossy(), pattern))
        .map(|entry| entry.path())
        .collect()
}

/// A path may be deleted only when it is on a local drive, at least two folders below the drive
/// root, is neither a protected folder nor a parent of one, and is outside every personal folder.
pub fn is_safe_target(path: &Path, roots: &Roots) -> bool {
    let mut components = path.components();
    let on_local_drive = matches!(components.next(), Some(Component::Prefix(prefix)) if matches!(prefix.kind(), Prefix::Disk(_)))
        && matches!(components.next(), Some(Component::RootDir));
    let below_root: Vec<Component> = components.collect();
    if !on_local_drive || below_root.len() < 2 || below_root.iter().any(|part| !matches!(part, Component::Normal(_))) {
        return false;
    }
    let candidate = lowercase(path);
    !roots.protected().iter().any(|folder| lowercase(folder).starts_with(&candidate))
        && !roots.personal().iter().any(|folder| candidate.starts_with(lowercase(folder)))
}

fn lowercase(path: &Path) -> PathBuf {
    PathBuf::from(path.to_string_lossy().to_lowercase())
}

#[derive(Default, Clone, Copy, Debug, PartialEq)]
pub struct Size {
    pub bytes: u64,
    pub files: u64,
}

impl Size {
    pub fn plus(self, other: Size) -> Size {
        Size { bytes: self.bytes + other.bytes, files: self.files + other.files }
    }
}

/// Size of a file or folder. Folder shortcuts are not entered.
pub fn measure(path: &Path) -> Size {
    let mut size = Size::default();
    let Ok(meta) = path.symlink_metadata() else { return size };
    if is_reparse_point(&meta) {
        return size;
    }
    if !is_directory(&meta) {
        return Size { bytes: meta.len(), files: 1 };
    }
    let mut pending = vec![path.to_path_buf()];
    while let Some(folder) = pending.pop() {
        let Ok(entries) = fs::read_dir(&folder) else { continue };
        for entry in entries.flatten() {
            let Ok(meta) = entry.metadata() else { continue };
            if is_reparse_point(&meta) {
                continue;
            }
            if is_directory(&meta) {
                pending.push(entry.path());
            } else {
                size.bytes += meta.len();
                size.files += 1;
            }
        }
    }
    size
}

#[derive(Default, Clone, Copy, Debug, PartialEq)]
pub struct Removal {
    pub freed_bytes: u64,
    pub skipped_files: u64,
}

impl Removal {
    pub fn plus(self, other: Removal) -> Removal {
        Removal { freed_bytes: self.freed_bytes + other.freed_bytes, skipped_files: self.skipped_files + other.skipped_files }
    }
}

/// Deletes a file or a whole folder. A file in use is skipped and counted, never forced. A folder
/// shortcut found inside is removed as a shortcut: what it points to is left alone.
pub fn delete_tree(path: &Path) -> Removal {
    let mut removal = Removal::default();
    match path.symlink_metadata() {
        Ok(meta) => delete_entry(path, &meta, &mut removal),
        Err(_) => removal.skipped_files += 1,
    }
    removal
}

fn delete_entry(path: &Path, meta: &Metadata, removal: &mut Removal) {
    if is_reparse_point(meta) {
        let removed = if is_directory(meta) { fs::remove_dir(path) } else { fs::remove_file(path) };
        if removed.is_err() {
            removal.skipped_files += 1;
        }
        return;
    }
    if !is_directory(meta) {
        match delete_file(path, meta) {
            Ok(()) => removal.freed_bytes += meta.len(),
            Err(_) => removal.skipped_files += 1,
        }
        return;
    }
    match fs::read_dir(path) {
        Ok(entries) => {
            for entry in entries.flatten() {
                match entry.metadata() {
                    Ok(meta) => delete_entry(&entry.path(), &meta, removal),
                    Err(_) => removal.skipped_files += 1,
                }
            }
        }
        Err(_) => removal.skipped_files += 1,
    }
    // Fails when a file in use was left inside, which is the intended result.
    let _ = fs::remove_dir(path);
}

fn delete_file(path: &Path, meta: &Metadata) -> io::Result<()> {
    let Err(error) = fs::remove_file(path) else { return Ok(()) };
    if meta.file_attributes() & FILE_ATTRIBUTE_READONLY == 0 {
        return Err(error);
    }
    let mut permissions = meta.permissions();
    #[allow(clippy::permissions_set_readonly_false)]
    permissions.set_readonly(false);
    fs::set_permissions(path, permissions)?;
    fs::remove_file(path)
}

#[cfg(test)]
pub mod test_support {
    use super::*;
    use std::process::Command;

    /// A fresh folder under the system temp directory, removed when dropped.
    pub struct Sandbox(pub PathBuf);

    impl Sandbox {
        pub fn new(name: &str) -> Self {
            let path = env::temp_dir().join(format!("windows-cleaner-test-{}-{name}", std::process::id()));
            let _ = fs::remove_dir_all(&path);
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }

        pub fn file(&self, relative: &str, bytes: usize) -> PathBuf {
            let path = self.0.join(relative);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(&path, vec![b'x'; bytes]).unwrap();
            path
        }

        pub fn junction(&self, link: &str, target: &Path) -> PathBuf {
            let link = self.0.join(link);
            let status = Command::new("cmd").args(["/d", "/c", "mklink", "/J"]).arg(&link).arg(target).output().unwrap().status;
            assert!(status.success(), "could not create the junction");
            link
        }

        /// Roots whose every base folder lives inside the sandbox.
        pub fn roots(&self) -> Roots {
            let drive = PathBuf::from(format!("{}\\", env::var("SystemDrive").unwrap()));
            Roots::from_profile(drive, self.0.join("profile"), self.0.join("programdata"), self.0.join("windows"))
        }
    }

    impl Drop for Sandbox {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::test_support::Sandbox;
    use super::*;
    use std::os::windows::fs::OpenOptionsExt;

    #[test]
    fn wildcard_matches_like_windows() {
        assert!(wildcard_match("WinSetupMon_2026.log", "winsetupmon_*.log"));
        assert!(wildcard_match("WHQL-AMD-Software-Adrenalin-25.1", "*adrenalin*"));
        assert!(wildcard_match("webcache_4147", "webcache*"));
        assert!(wildcard_match("anything", "*"));
        assert!(wildcard_match("Cache", "cache"));
        assert!(!wildcard_match("Cache2", "cache"));
        assert!(!wildcard_match("a", "a*a"));
        assert!(!wildcard_match("setup.txt", "winsetupmon_*.log"));
    }

    #[test]
    fn expand_resolves_placeholders_and_wildcards() {
        let sandbox = Sandbox::new("expand");
        let roots = sandbox.roots();
        sandbox.file("profile\\AppData\\Local\\Browser\\Default\\Cache\\a.bin", 10);
        sandbox.file("profile\\AppData\\Local\\Browser\\Profile 1\\Cache\\b.bin", 10);
        sandbox.file("profile\\AppData\\Local\\Browser\\Default\\History", 10);

        let mut found = expand("{local}\\Browser\\*\\Cache", &roots);
        found.sort();
        assert_eq!(found, vec![roots.local.join("Browser\\Default\\Cache"), roots.local.join("Browser\\Profile 1\\Cache")]);
        assert!(expand("{local}\\Missing\\Cache", &roots).is_empty());
        assert!(expand("{unknown}\\Cache", &roots).is_empty());
        assert!(expand("C:\\Windows", &roots).is_empty(), "a pattern must start with a placeholder");
    }

    #[test]
    fn safe_target_rejects_roots_and_their_parents() {
        let sandbox = Sandbox::new("safe");
        let roots = sandbox.roots();
        assert!(is_safe_target(&roots.local.join("NVIDIA\\DXCache"), &roots));
        assert!(is_safe_target(&roots.windows.join("Temp\\old.tmp"), &roots));

        assert!(!is_safe_target(&roots.profile, &roots));
        assert!(!is_safe_target(&roots.local, &roots));
        assert!(!is_safe_target(&roots.profile.join("AppData"), &roots), "parent of a protected folder");
        assert!(!is_safe_target(&roots.windows, &roots));
        assert!(!is_safe_target(&roots.windows.join("System32"), &roots));
        assert!(!is_safe_target(&sandbox.0, &roots), "parent of every protected folder");
        assert!(!is_safe_target(Path::new("C:\\"), &roots));
        assert!(!is_safe_target(Path::new("C:\\AMD"), &roots), "one folder below the drive root");
        assert!(!is_safe_target(Path::new("relative\\path\\here"), &roots));
        assert!(!is_safe_target(Path::new("\\\\server\\share\\a\\b"), &roots));
        assert!(!is_safe_target(Path::new("C:\\a\\..\\b\\c"), &roots));
        assert!(!is_safe_target(&PathBuf::from(roots.local.to_string_lossy().to_uppercase()), &roots), "case is ignored");
        assert!(!is_safe_target(&roots.profile.join("Documents"), &roots));
        assert!(!is_safe_target(&roots.profile.join("documents\\work\\cache"), &roots), "nothing inside a personal folder");
        assert!(!is_safe_target(&roots.profile.join("OneDrive\\Pictures\\Cache"), &roots));
        assert!(is_safe_target(&roots.profile.join(".gradle\\caches"), &roots));
    }

    #[test]
    fn measure_counts_files_and_ignores_shortcuts() {
        let sandbox = Sandbox::new("measure");
        sandbox.file("cache\\a.bin", 100);
        sandbox.file("cache\\deep\\b.bin", 50);
        sandbox.file("outside\\big.bin", 1000);
        sandbox.junction("cache\\link", &sandbox.0.join("outside"));

        assert_eq!(measure(&sandbox.0.join("cache")), Size { bytes: 150, files: 2 });
        assert_eq!(measure(&sandbox.0.join("cache\\a.bin")), Size { bytes: 100, files: 1 });
        assert_eq!(measure(&sandbox.0.join("missing")), Size::default());
    }

    #[test]
    fn delete_tree_keeps_shortcut_targets_and_files_in_use() {
        let sandbox = Sandbox::new("delete");
        sandbox.file("cache\\a.bin", 100);
        sandbox.file("cache\\deep\\b.bin", 50);
        let readonly = sandbox.file("cache\\readonly.bin", 10);
        let mut permissions = fs::metadata(&readonly).unwrap().permissions();
        permissions.set_readonly(true);
        fs::set_permissions(&readonly, permissions).unwrap();
        let precious = sandbox.file("outside\\precious.txt", 1000);
        sandbox.junction("cache\\link", &sandbox.0.join("outside"));
        let locked = sandbox.file("cache\\locked.bin", 7);
        let handle = fs::OpenOptions::new().read(true).share_mode(0).open(&locked).unwrap();

        let removal = delete_tree(&sandbox.0.join("cache"));
        drop(handle);

        assert_eq!(removal, Removal { freed_bytes: 160, skipped_files: 1 });
        assert!(precious.exists(), "what a folder shortcut points to must survive");
        assert!(!sandbox.0.join("cache\\link").exists(), "the shortcut itself is removed");
        assert!(locked.exists(), "a file in use is skipped");
        assert!(!sandbox.0.join("cache\\deep").exists());
        assert!(!readonly.exists(), "read-only files are still junk");
    }

    #[test]
    fn delete_tree_removes_a_clean_folder_entirely() {
        let sandbox = Sandbox::new("delete-all");
        sandbox.file("cache\\a.bin", 5);
        assert_eq!(delete_tree(&sandbox.0.join("cache")), Removal { freed_bytes: 5, skipped_files: 0 });
        assert!(!sandbox.0.join("cache").exists());
    }
}
