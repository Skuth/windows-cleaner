//! Everything the app knows how to clean. A target only shows up when it exists on the machine.

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Category {
    Graphics,
    System,
    Installers,
    Browsers,
    Apps,
    Developer,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Method {
    /// Delete the files matched by `patterns`.
    DeletePaths,
    /// Empty the Recycle Bin of the system drive.
    RecycleBin,
    /// Ask Windows to drop its update delivery cache.
    DeliveryOptimization,
    /// Ask Windows to remove superseded update components (DISM).
    ComponentCleanup,
}

pub struct Target {
    pub id: &'static str,
    pub category: Category,
    pub label: &'static str,
    /// What it is and what changes once it is gone, in plain words.
    pub description: &'static str,
    pub patterns: &'static [&'static str],
    /// Matched paths whose name contains one of these (lowercase) are left alone.
    pub exclude_names: &'static [&'static str],
    /// The target is skipped while any of these programs is open.
    pub blocking_processes: &'static [&'static str],
    pub requires_admin: bool,
    /// When above zero, only what sits directly inside the matched folders and has been
    /// untouched for this long is deleted.
    pub min_age_hours: u64,
    /// Matched folders are numbered versions: keep the highest one.
    pub keep_newest: bool,
    pub method: Method,
    pub default_selected: bool,
}

const fn paths(
    id: &'static str,
    category: Category,
    label: &'static str,
    description: &'static str,
    patterns: &'static [&'static str],
) -> Target {
    Target {
        id,
        category,
        label,
        description,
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

const fn chromium(id: &'static str, label: &'static str, patterns: &'static [&'static str], process: &'static [&'static str]) -> Target {
    Target {
        blocking_processes: process,
        ..paths(
            id,
            Category::Browsers,
            label,
            "Cópias de páginas e imagens já visitadas. Senhas, histórico e favoritos ficam. Os sites carregam um pouco mais devagar na primeira visita.",
            patterns,
        )
    }
}

pub static TARGETS: &[Target] = &[
    // ------------------------------------------------------------------ video and games
    paths(
        "nvidia_shader_cache",
        Category::Graphics,
        "Cache de shader da NVIDIA",
        "Shaders que a placa de vídeo compilou. Os jogos refazem sozinhos; a primeira abertura de cada um demora mais.",
        &[
            "{local}\\NVIDIA\\DXCache",
            "{local}\\NVIDIA\\GLCache",
            "{locallow}\\NVIDIA\\PerDriverVersion\\DXCache",
            "{locallow}\\NVIDIA\\PerDriverVersion\\GLCache",
        ],
    ),
    paths(
        "amd_shader_cache",
        Category::Graphics,
        "Cache de shader da AMD",
        "Shaders que a placa de vídeo compilou. Os jogos refazem sozinhos; a primeira abertura de cada um demora mais.",
        &[
            "{local}\\AMD\\DxCache",
            "{local}\\AMD\\DxcCache",
            "{local}\\AMD\\Dx9Cache",
            "{local}\\AMD\\VkCache",
            "{local}\\AMD\\GLCache",
            "{local}\\AMD\\OglCache",
        ],
    ),
    paths(
        "intel_shader_cache",
        Category::Graphics,
        "Cache de shader da Intel",
        "Shaders que o vídeo integrado compilou. São refeitos sozinhos na próxima vez que forem necessários.",
        &["{locallow}\\Intel\\ShaderCache"],
    ),
    paths(
        "directx_shader_cache",
        Category::Graphics,
        "Cache de shader do DirectX",
        "Cache de shader mantido pelo próprio Windows. É refeito sozinho pelos jogos e programas.",
        &["{local}\\D3DSCache"],
    ),
    paths(
        "game_caches",
        Category::Graphics,
        "Cache de jogos",
        "Shaders e dados temporários que alguns jogos guardam fora da pasta de instalação. O jogo refaz ao abrir.",
        &["{local}\\larp\\cache", "{local}\\Leila\\cache", "{local}\\ForzaHorizon4\\scratch\\GraphicsCache"],
    ),
    // ------------------------------------------------------------------ installers and leftovers
    paths(
        "nvidia_driver_downloads",
        Category::Installers,
        "Instaladores de driver da NVIDIA",
        "Drivers que o app da NVIDIA baixou e já instalou (ou guardou para depois). Se precisar, ele baixa de novo.",
        &["{programdata}\\NVIDIA Corporation\\NVIDIA App\\UpdateFramework\\ota-artifacts\\grd"],
    ),
    Target {
        exclude_names: &["chipset"],
        blocking_processes: &["AMDSoftwareInstaller", "InstallManagerApp", "ATISetup", "RadeonInstaller"],
        ..paths(
            "amd_driver_installers",
            Category::Installers,
            "Instaladores de driver da AMD",
            "Pastas onde o instalador do driver de vídeo foi extraído. O driver continua instalado; as pastas de chipset não são tocadas.",
            &[
                "{drive}\\AMD\\*Adrenalin*",
                "{drive}\\AMD\\*Radeon*",
                "{drive}\\AMD\\*AMD-Software*",
                "{drive}\\AMD\\*WHQL*",
                "{drive}\\AMD\\*Catalyst*",
                "{drive}\\AMD\\*Crimson*",
            ],
        )
    },
    Target {
        blocking_processes: &["upc", "UbisoftConnect"],
        keep_newest: true,
        ..paths(
            "ubisoft_patches",
            Category::Installers,
            "Atualizações antigas do Ubisoft Connect",
            "Versões antigas do launcher que ficaram guardadas depois de atualizar. A mais nova é mantida.",
            &["{programdata}\\Ubisoft\\Ubisoft Game Launcher\\patch\\*"],
        )
    },
    paths(
        "mta_update_cache",
        Category::Installers,
        "Cache de atualização do MTA",
        "Arquivos de atualização que o MTA San Andreas já aplicou.",
        &["{programdata}\\MTA San Andreas All\\*\\upcache"],
    ),
    paths(
        "installer_leftovers",
        Category::Installers,
        "Sobras de instaladores",
        "Arquivos que instaladores e atualizadores de programas deixaram para trás depois de terminar.",
        &["{local}\\SquirrelTemp"],
    ),
    // ------------------------------------------------------------------ browsers (cache only)
    chromium(
        "chrome_cache",
        "Cache do Chrome",
        &[
            "{local}\\Google\\Chrome\\User Data\\*\\Cache",
            "{local}\\Google\\Chrome\\User Data\\*\\Code Cache",
            "{local}\\Google\\Chrome\\User Data\\*\\GPUCache",
            "{local}\\Google\\Chrome\\User Data\\ShaderCache",
            "{local}\\Google\\Chrome\\User Data\\GrShaderCache",
        ],
        &["chrome"],
    ),
    chromium(
        "edge_cache",
        "Cache do Edge",
        &[
            "{local}\\Microsoft\\Edge\\User Data\\*\\Cache",
            "{local}\\Microsoft\\Edge\\User Data\\*\\Code Cache",
            "{local}\\Microsoft\\Edge\\User Data\\*\\GPUCache",
            "{local}\\Microsoft\\Edge\\User Data\\ShaderCache",
            "{local}\\Microsoft\\Edge\\User Data\\GrShaderCache",
        ],
        &["msedge"],
    ),
    chromium(
        "brave_cache",
        "Cache do Brave",
        &[
            "{local}\\BraveSoftware\\Brave-Browser\\User Data\\*\\Cache",
            "{local}\\BraveSoftware\\Brave-Browser\\User Data\\*\\Code Cache",
            "{local}\\BraveSoftware\\Brave-Browser\\User Data\\*\\GPUCache",
            "{local}\\BraveSoftware\\Brave-Browser\\User Data\\ShaderCache",
            "{local}\\BraveSoftware\\Brave-Browser\\User Data\\GrShaderCache",
        ],
        &["brave"],
    ),
    chromium(
        "opera_cache",
        "Cache do Opera",
        &[
            "{local}\\Opera Software\\Opera Stable\\Cache",
            "{local}\\Opera Software\\Opera Stable\\*\\Cache",
            "{local}\\Opera Software\\Opera GX Stable\\Cache",
            "{local}\\Opera Software\\Opera GX Stable\\*\\Cache",
        ],
        &["opera"],
    ),
    chromium("firefox_cache", "Cache do Firefox", &["{local}\\Mozilla\\Firefox\\Profiles\\*\\cache2"], &["firefox"]),
    // ------------------------------------------------------------------ apps
    Target {
        blocking_processes: &["Discord"],
        ..paths(
            "discord_cache",
            Category::Apps,
            "Cache do Discord",
            "Imagens, vídeos e páginas que o Discord guardou. Ele baixa de novo conforme você usa.",
            &["{roaming}\\discord\\Cache", "{roaming}\\discord\\Code Cache", "{roaming}\\discord\\GPUCache"],
        )
    },
    Target {
        blocking_processes: &["Spotify"],
        ..paths(
            "spotify_cache",
            Category::Apps,
            "Cache do Spotify",
            "Músicas já tocadas guardadas para abrir mais rápido. Músicas baixadas para ouvir offline são baixadas de novo pelo app.",
            &[
                "{local}\\Packages\\SpotifyAB.SpotifyMusic_*\\LocalCache\\Spotify\\Data",
                "{local}\\Spotify\\Data",
                "{local}\\Spotify\\Storage",
            ],
        )
    },
    Target {
        blocking_processes: &["steam"],
        ..paths(
            "steam_web_cache",
            Category::Apps,
            "Cache da loja da Steam",
            "Páginas da loja e da comunidade guardadas pela Steam. Jogos instalados e saves não são tocados.",
            &["{local}\\Steam\\htmlcache"],
        )
    },
    Target {
        blocking_processes: &["EpicGamesLauncher"],
        ..paths(
            "epic_cache",
            Category::Apps,
            "Cache do Epic Games Launcher",
            "Páginas da loja guardadas pelo launcher. Jogos instalados não são tocados.",
            &["{local}\\EpicGamesLauncher\\Saved\\webcache*"],
        )
    },
    Target {
        blocking_processes: &["RiotClientServices", "RiotClientUx", "Riot Client"],
        ..paths(
            "riot_cache",
            Category::Apps,
            "Cache do Riot Client",
            "Páginas guardadas pelo launcher da Riot. Jogos instalados não são tocados.",
            &["{roaming}\\riot-client-ux\\Cache", "{roaming}\\Riot Client\\Cache"],
        )
    },
    Target {
        blocking_processes: &["Overwolf"],
        ..paths(
            "overwolf_cache",
            Category::Apps,
            "Cache do Overwolf",
            "Páginas guardadas pelo Overwolf. Os apps instalados nele continuam lá.",
            &["{local}\\Overwolf\\CefBrowserCache"],
        )
    },
    // ------------------------------------------------------------------ developer (hidden unless present)
    paths(
        "yarn_cache",
        Category::Developer,
        "Cache do Yarn",
        "Pacotes já baixados. O próximo yarn install baixa de novo o que precisar.",
        &["{local}\\Yarn\\Cache"],
    ),
    paths(
        "npm_cache",
        Category::Developer,
        "Cache do npm",
        "Pacotes e execuções do npx já baixados. São baixados de novo quando forem usados.",
        &["{local}\\npm-cache"],
    ),
    paths(
        "pnpm_store",
        Category::Developer,
        "Store do pnpm",
        "Pacotes guardados pelo pnpm. Os node_modules existentes continuam funcionando.",
        &["{local}\\pnpm\\store", "{local}\\pnpm-cache"],
    ),
    paths(
        "python_cache",
        Category::Developer,
        "Cache do pip e do uv",
        "Pacotes Python já baixados. A próxima instalação baixa de novo.",
        &["{local}\\pip\\cache", "{local}\\uv\\cache"],
    ),
    paths(
        "gradle_cache",
        Category::Developer,
        "Cache do Gradle",
        "Dependências de builds Android e Java. O primeiro build depois da limpeza demora mais.",
        &["{profile}\\.gradle\\caches"],
    ),
    paths(
        "nuget_packages",
        Category::Developer,
        "Pacotes do NuGet",
        "Pacotes .NET já baixados. O próximo restore baixa de novo.",
        &["{profile}\\.nuget\\packages"],
    ),
    paths(
        "go_build_cache",
        Category::Developer,
        "Cache de build do Go",
        "Resultados de compilação do Go. O próximo build recompila.",
        &["{local}\\go-build"],
    ),
    paths(
        "test_browsers",
        Category::Developer,
        "Navegadores de teste",
        "Navegadores baixados por Cypress, Playwright, Selenium e Puppeteer. O comando de instalação de cada um baixa de novo.",
        &[
            "{local}\\Cypress\\Cache",
            "{local}\\ms-playwright",
            "{profile}\\.cache\\selenium",
            "{profile}\\.cache\\puppeteer",
        ],
    ),
    paths(
        "electron_cache",
        Category::Developer,
        "Cache do Electron",
        "Binários do Electron e do electron-builder já baixados. O próximo build baixa de novo.",
        &["{local}\\electron\\Cache", "{local}\\electron-builder\\Cache", "{local}\\dotslash"],
    ),
    Target {
        blocking_processes: &["Code", "Cursor"],
        ..paths(
            "editor_caches",
            Category::Developer,
            "Caches do VS Code e do Cursor",
            "Cache interno, logs e tipos baixados pelos editores. Extensões e configurações ficam.",
            &[
                "{roaming}\\Code\\CachedExtensionVSIXs",
                "{roaming}\\Code\\CachedData",
                "{roaming}\\Code\\Cache",
                "{roaming}\\Code\\Code Cache",
                "{roaming}\\Code\\GPUCache",
                "{roaming}\\Code\\Crashpad",
                "{roaming}\\Code\\logs",
                "{roaming}\\Cursor\\CachedExtensionVSIXs",
                "{roaming}\\Cursor\\CachedData",
                "{roaming}\\Cursor\\Cache",
                "{roaming}\\Cursor\\Code Cache",
                "{roaming}\\Cursor\\GPUCache",
                "{roaming}\\Cursor\\Crashpad",
                "{roaming}\\Cursor\\logs",
                "{local}\\Microsoft\\TypeScript",
                "{local}\\Microsoft\\vscode-cpptools",
            ],
        )
    },
    // ------------------------------------------------------------------ Windows
    Target {
        min_age_hours: 24,
        ..paths(
            "user_temp",
            Category::System,
            "Arquivos temporários",
            "Arquivos que programas criaram para uso momentâneo e esqueceram. Só entra o que está parado há mais de 24 horas.",
            &["{local}\\Temp"],
        )
    },
    paths(
        "app_crash_reports",
        Category::System,
        "Relatórios de erro de programas",
        "Registros gerados quando um programa travou. Só servem para investigar o travamento.",
        &[
            "{local}\\CrashDumps",
            "{local}\\Microsoft\\Windows\\WER\\ReportQueue",
            "{local}\\Microsoft\\Windows\\WER\\ReportArchive",
        ],
    ),
    Target {
        requires_admin: true,
        min_age_hours: 24,
        ..paths(
            "windows_temp",
            Category::System,
            "Temporários do Windows",
            "Arquivos temporários do próprio sistema. Só entra o que está parado há mais de 24 horas.",
            &["{windows}\\Temp"],
        )
    },
    Target {
        requires_admin: true,
        ..paths(
            "setup_logs",
            Category::System,
            "Logs de instalação do Windows",
            "Registros que o Windows grava durante atualizações. Crescem todo mês e não são usados no dia a dia.",
            &["{windows}\\Panther\\monitor\\WinSetupMon_*.log"],
        )
    },
    Target {
        requires_admin: true,
        ..paths(
            "system_crash_dumps",
            Category::System,
            "Despejos de erro do Windows",
            "Cópias da memória salvas quando o Windows travou (tela azul). Só servem para investigar o travamento.",
            &[
                "{windows}\\MEMORY.DMP",
                "{windows}\\Minidump\\*",
                "{windows}\\LiveKernelReports\\*.dmp",
                "{windows}\\LiveKernelReports\\*\\*.dmp",
                "{programdata}\\Microsoft\\Windows\\WER\\ReportQueue\\*",
                "{programdata}\\Microsoft\\Windows\\WER\\ReportArchive\\*",
                "{programdata}\\Microsoft\\Windows\\WER\\Temp\\*",
            ],
        )
    },
    Target {
        requires_admin: true,
        ..paths(
            "update_logs",
            Category::System,
            "Logs antigos de atualização",
            "Registros arquivados de atualizações que já terminaram.",
            &["{windows}\\Logs\\CBS\\CbsPersist_*"],
        )
    },
    Target {
        requires_admin: true,
        method: Method::DeliveryOptimization,
        ..paths(
            "delivery_optimization",
            Category::System,
            "Cache do Windows Update",
            "Pedaços de atualização que o Windows guarda para compartilhar com outros PCs. Ele baixa de novo se precisar.",
            &["{windows}\\ServiceProfiles\\NetworkService\\AppData\\Local\\Microsoft\\Windows\\DeliveryOptimization\\Cache"],
        )
    },
    Target {
        method: Method::RecycleBin,
        default_selected: false,
        ..paths(
            "recycle_bin",
            Category::System,
            "Lixeira",
            "Arquivos que você apagou e ainda podem ser restaurados. Depois de esvaziar não dá para recuperar.",
            &[],
        )
    },
    Target {
        requires_admin: true,
        method: Method::ComponentCleanup,
        default_selected: false,
        ..paths(
            "component_store",
            Category::System,
            "Sobras de atualizações do Windows",
            "Versões antigas de componentes que o Windows substituiu. Depois de remover não dá para desinstalar atualizações já aplicadas. Pode levar até 30 minutos.",
            &[],
        )
    },
];

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn ids_are_unique() {
        let ids: HashSet<&str> = TARGETS.iter().map(|target| target.id).collect();
        assert_eq!(ids.len(), TARGETS.len());
    }

    #[test]
    fn every_pattern_is_anchored_and_deep_enough() {
        for target in TARGETS {
            assert_eq!(target.patterns.is_empty(), !matches!(target.method, Method::DeletePaths | Method::DeliveryOptimization), "{}", target.id);
            for pattern in target.patterns {
                let (root, rest) = pattern.strip_prefix('{').and_then(|text| text.split_once('}')).expect(pattern);
                let folders = rest.split('\\').filter(|part| !part.is_empty()).count();
                // Below the drive root two folders are required; every other base folder is itself protected.
                let minimum = if root == "drive" { 2 } else { 1 };
                assert!(folders >= minimum, "{pattern} points too close to a root folder");
                assert!(!rest.contains(".."), "{pattern}");
            }
        }
    }

    #[test]
    fn the_longest_step_runs_last() {
        assert_eq!(TARGETS.last().unwrap().method, Method::ComponentCleanup);
    }
}
