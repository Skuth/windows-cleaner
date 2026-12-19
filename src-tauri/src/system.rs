//! Thin wrappers over the Windows APIs the app needs.

use std::collections::HashSet;
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Command, Output};
use std::{io, mem, ptr};

use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, INVALID_HANDLE_VALUE};
use windows_sys::Win32::Security::{GetTokenInformation, TOKEN_ELEVATION, TOKEN_QUERY, TokenElevation};
use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
};
use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
use windows_sys::Win32::UI::Shell::{
    SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI, SHERB_NOSOUND, SHEmptyRecycleBinW, SHQUERYRBINFO, SHQueryRecycleBinW, ShellExecuteW,
};
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn wide(text: impl AsRef<OsStr>) -> Vec<u16> {
    text.as_ref().encode_wide().chain(Some(0)).collect()
}

/// Whether this process runs with administrator rights.
pub fn is_elevated() -> bool {
    unsafe {
        let mut token: HANDLE = ptr::null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return false;
        }
        let mut elevation = TOKEN_ELEVATION { TokenIsElevated: 0 };
        let mut returned = 0u32;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            (&raw mut elevation).cast(),
            mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut returned,
        );
        CloseHandle(token);
        ok != 0 && elevation.TokenIsElevated != 0
    }
}

/// Starts `exe` again asking Windows for administrator rights (UAC prompt).
pub fn relaunch_elevated(exe: &Path, arguments: &str) -> io::Result<()> {
    let (verb, file, parameters) = (wide("runas"), wide(exe), wide(arguments));
    let result = unsafe { ShellExecuteW(ptr::null_mut(), verb.as_ptr(), file.as_ptr(), parameters.as_ptr(), ptr::null(), SW_SHOWNORMAL) };
    // ShellExecute reports success with any value above 32.
    if result as isize > 32 { Ok(()) } else { Err(io::Error::other("administrator rights were refused")) }
}

/// Total and free bytes of the drive that holds `path`.
pub fn disk_space(path: &Path) -> Option<(u64, u64)> {
    let root = wide(path);
    let (mut free, mut total) = (0u64, 0u64);
    let ok = unsafe { GetDiskFreeSpaceExW(root.as_ptr(), &mut free, &mut total, ptr::null_mut()) };
    (ok != 0).then_some((total, free))
}

/// Lowercase names, without `.exe`, of every running process.
pub fn running_processes() -> HashSet<String> {
    let mut names = HashSet::new();
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snapshot == INVALID_HANDLE_VALUE {
            return names;
        }
        let mut entry: PROCESSENTRY32W = mem::zeroed();
        entry.dwSize = mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut more = Process32FirstW(snapshot, &mut entry);
        while more != 0 {
            let length = entry.szExeFile.iter().position(|&unit| unit == 0).unwrap_or(entry.szExeFile.len());
            let name = String::from_utf16_lossy(&entry.szExeFile[..length]).to_lowercase();
            names.insert(name.strip_suffix(".exe").unwrap_or(&name).to_string());
            more = Process32NextW(snapshot, &mut entry);
        }
        CloseHandle(snapshot);
    }
    names
}

/// Bytes and item count sitting in the Recycle Bin of `drive`.
pub fn recycle_bin(drive: &Path) -> (u64, u64) {
    let root = wide(drive);
    let mut info: SHQUERYRBINFO = unsafe { mem::zeroed() };
    info.cbSize = mem::size_of::<SHQUERYRBINFO>() as u32;
    if unsafe { SHQueryRecycleBinW(root.as_ptr(), &mut info) } != 0 {
        return (0, 0);
    }
    let (bytes, items) = (info.i64Size, info.i64NumItems);
    (bytes.max(0) as u64, items.max(0) as u64)
}

pub fn empty_recycle_bin(drive: &Path) -> bool {
    let root = wide(drive);
    unsafe { SHEmptyRecycleBinW(ptr::null_mut(), root.as_ptr(), SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND) == 0 }
}

/// Runs a Windows tool by its full path under System32, without flashing a console window.
fn run_system_tool(windows: &Path, relative: &str, arguments: &[&str]) -> io::Result<Output> {
    Command::new(windows.join("System32").join(relative)).args(arguments).creation_flags(CREATE_NO_WINDOW).output()
}

/// Asks Windows whether removing superseded update components is worth it.
pub fn component_cleanup_recommended(windows: &Path) -> bool {
    run_system_tool(windows, "dism.exe", &["/English", "/Online", "/Cleanup-Image", "/AnalyzeComponentStore"])
        .map(|output| reports_cleanup_recommended(&String::from_utf8_lossy(&output.stdout)))
        .unwrap_or(false)
}

fn reports_cleanup_recommended(dism_output: &str) -> bool {
    dism_output.lines().any(|line| line.contains("Cleanup Recommended") && line.trim_end().ends_with("Yes"))
}

pub fn run_component_cleanup(windows: &Path) -> bool {
    run_system_tool(windows, "dism.exe", &["/Online", "/Cleanup-Image", "/StartComponentCleanup"])
        .map(|output| output.status.success())
        .unwrap_or(false)
}

pub fn clear_delivery_optimization_cache(windows: &Path) -> bool {
    run_system_tool(
        windows,
        "WindowsPowerShell\\v1.0\\powershell.exe",
        &["-NoProfile", "-NonInteractive", "-Command", "Delete-DeliveryOptimizationCache -Force"],
    )
    .map(|output| output.status.success())
    .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;
    use std::path::PathBuf;

    #[test]
    fn reads_the_dism_verdict() {
        let recommended = "Number of Reclaimable Packages : 12\r\nComponent Store Cleanup Recommended : Yes\r\n";
        let nothing = "Number of Reclaimable Packages : 0\r\nComponent Store Cleanup Recommended : No\r\n";
        assert!(reports_cleanup_recommended(recommended));
        assert!(!reports_cleanup_recommended(nothing));
        assert!(!reports_cleanup_recommended("Error: 740"));
    }

    #[test]
    fn sees_this_process_and_the_system_drive() {
        let running = running_processes();
        let own = env::current_exe().unwrap().file_stem().unwrap().to_string_lossy().to_lowercase();
        assert!(running.contains(&own), "{own} missing from the process list");

        let drive = PathBuf::from(format!("{}\\", env::var("SystemDrive").unwrap()));
        let (total, free) = disk_space(&drive).unwrap();
        assert!(total > 0 && free <= total);
    }
}
