import type { CatalogItem, Category, CleanItem, CleanSummary, ScanItem, ScanStatus, SystemInfo } from "@/lib/cleaner-api";

/**
 * Synthetic data for looking at the interface without touching a real disk: open the app with
 * `?demo` (administrator) or `?demo=limited` (no administrator rights). Nothing is read or
 * deleted in this mode, and the header says so.
 */

const GIGABYTE = 1024 ** 3;

interface DemoTarget extends CatalogItem {
  /** Size in GB, or `null` when it cannot be known in advance. */
  gigabytes: number | null;
  appOpen?: boolean;
}

function target(
  id: string,
  category: Category,
  label: string,
  description: string,
  gigabytes: number | null,
  options: Partial<Pick<DemoTarget, "requiresAdmin" | "defaultSelected" | "appOpen">> = {},
): DemoTarget {
  return { id, category, label, description, gigabytes, requiresAdmin: false, defaultSelected: true, ...options };
}

const SHADERS = "Shaders que a placa de vídeo compilou. Os jogos refazem sozinhos; a primeira abertura de cada um demora mais.";
const BROWSER = "Cópias de páginas e imagens já visitadas. Senhas, histórico e favoritos ficam.";

const TARGETS: DemoTarget[] = [
  target("nvidia_shader_cache", "graphics", "Cache de shader da NVIDIA", SHADERS, 17.05),
  target("game_caches", "graphics", "Cache de jogos", "Shaders e dados temporários que alguns jogos guardam fora da pasta de instalação. O jogo refaz ao abrir.", 13.4),
  target("directx_shader_cache", "graphics", "Cache de shader do DirectX", "Cache de shader mantido pelo próprio Windows. É refeito sozinho pelos jogos e programas.", 0.7),
  target("nvidia_driver_downloads", "installers", "Instaladores de driver da NVIDIA", "Drivers que o app da NVIDIA baixou e já instalou. Se precisar, ele baixa de novo.", 7.6),
  target("ubisoft_patches", "installers", "Atualizações antigas do Ubisoft Connect", "Versões antigas do launcher que ficaram guardadas depois de atualizar. A mais nova é mantida.", 5.05),
  target("installer_leftovers", "installers", "Sobras de instaladores", "Arquivos que instaladores e atualizadores de programas deixaram para trás depois de terminar.", 1.3),
  target("chrome_cache", "browsers", "Cache do Chrome", BROWSER, 2.2),
  target("edge_cache", "browsers", "Cache do Edge", BROWSER, 3.9, { appOpen: true }),
  target("discord_cache", "apps", "Cache do Discord", "Imagens, vídeos e páginas que o Discord guardou. Ele baixa de novo conforme você usa.", 1.6, { appOpen: true }),
  target("spotify_cache", "apps", "Cache do Spotify", "Músicas já tocadas guardadas para abrir mais rápido.", 1.53),
  target("steam_web_cache", "apps", "Cache da loja da Steam", "Páginas da loja e da comunidade guardadas pela Steam. Jogos instalados e saves não são tocados.", 0.6),
  target("yarn_cache", "developer", "Cache do Yarn", "Pacotes já baixados. O próximo yarn install baixa de novo o que precisar.", 10.5),
  target("npm_cache", "developer", "Cache do npm", "Pacotes e execuções do npx já baixados. São baixados de novo quando forem usados.", 6.84),
  target("gradle_cache", "developer", "Cache do Gradle", "Dependências de builds Android e Java. O primeiro build depois da limpeza demora mais.", 5.03),
  target("test_browsers", "developer", "Navegadores de teste", "Navegadores baixados por Cypress, Playwright, Selenium e Puppeteer.", 4.9),
  target("user_temp", "system", "Arquivos temporários", "Arquivos que programas criaram para uso momentâneo e esqueceram. Só entra o que está parado há mais de 24 horas.", 2.9),
  target("setup_logs", "system", "Logs de instalação do Windows", "Registros que o Windows grava durante atualizações. Crescem todo mês e não são usados no dia a dia.", 13.5, { requiresAdmin: true }),
  target("system_crash_dumps", "system", "Despejos de erro do Windows", "Cópias da memória salvas quando o Windows travou. Só servem para investigar o travamento.", 6.6, { requiresAdmin: true }),
  target("recycle_bin", "system", "Lixeira", "Arquivos que você apagou e ainda podem ser restaurados. Depois de esvaziar não dá para recuperar.", 2.1, { defaultSelected: false }),
  target("component_store", "system", "Sobras de atualizações do Windows", "Versões antigas de componentes que o Windows substituiu. Pode levar até 30 minutos.", null, { requiresAdmin: true, defaultSelected: false }),
];

const TOTAL_BYTES = 476 * GIGABYTE;
const mode = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("demo");
const isAdmin = mode !== "limited";
const cleaned = new Set<string>();
let freeBytes = 18.6 * GIGABYTE;

const listeners = {
  scanItem: new Set<(item: ScanItem) => void>(),
  cleanStart: new Set<(id: string) => void>(),
  cleanItem: new Set<(item: CleanItem) => void>(),
};

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function subscribe<T>(handlers: Set<T>, handler: T) {
  handlers.add(handler);
  return Promise.resolve(() => void handlers.delete(handler));
}

function bytesOf(entry: DemoTarget): number {
  return Math.round((entry.gigabytes ?? 0) * GIGABYTE);
}

function scanOf(entry: DemoTarget): ScanItem {
  const missingRights = entry.requiresAdmin && !isAdmin;
  let status: ScanStatus = "ready";
  if (missingRights) status = "needs_admin";
  else if (entry.gigabytes === null) status = "needs_analysis";
  else if (cleaned.has(entry.id)) status = "empty";
  else if (entry.appOpen) status = "app_running";
  const bytes = entry.gigabytes === null ? null : cleaned.has(entry.id) ? 0 : bytesOf(entry);
  return { id: entry.id, status, bytes, files: bytes ? Math.round(bytes / 180_000) : 0, openApps: entry.appOpen ? ["demo"] : [] };
}

export const demoApi = {
  systemInfo: async (): Promise<SystemInfo> => ({ isAdmin, drive: "C:", totalBytes: TOTAL_BYTES, freeBytes, version: "0.1.1" }),

  catalog: async (): Promise<CatalogItem[]> =>
    TARGETS.map(({ id, category, label, description, requiresAdmin, defaultSelected }) => ({ id, category, label, description, requiresAdmin, defaultSelected })),

  scan: async (): Promise<ScanItem[]> => {
    const items: ScanItem[] = [];
    for (const entry of TARGETS) {
      await pause(70);
      const item = scanOf(entry);
      items.push(item);
      for (const handler of listeners.scanItem) handler(item);
    }
    return items;
  },

  analyzeComponentStore: async (): Promise<boolean> => {
    await pause(2500);
    return !cleaned.has("component_store");
  },

  clean: async (ids: string[]): Promise<CleanSummary> => {
    const freeBefore = freeBytes;
    const items: CleanItem[] = [];
    for (const entry of TARGETS.filter((candidate) => ids.includes(candidate.id))) {
      for (const handler of listeners.cleanStart) handler(entry.id);
      await pause(650);
      // One item keeps a few files in use, to show what a partial clean looks like.
      const partial = entry.id === "user_temp";
      const freedBytes = entry.gigabytes === null ? 11 * GIGABYTE : Math.round(bytesOf(entry) * (partial ? 0.95 : 1));
      const item: CleanItem = { id: entry.id, outcome: partial ? "partial" : "cleaned", freedBytes, skippedFiles: partial ? 3 : 0 };
      cleaned.add(entry.id);
      freeBytes += freedBytes;
      items.push(item);
      for (const handler of listeners.cleanItem) handler(item);
    }
    return { items, freeBefore, freeAfter: freeBytes };
  },

  restartAsAdmin: async (): Promise<void> => {
    window.location.search = "?demo";
  },

  onScanItem: (handler: (item: ScanItem) => void) => subscribe(listeners.scanItem, handler),
  onCleanStart: (handler: (id: string) => void) => subscribe(listeners.cleanStart, handler),
  onCleanItem: (handler: (item: CleanItem) => void) => subscribe(listeners.cleanItem, handler),
};
