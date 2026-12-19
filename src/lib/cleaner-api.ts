import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import { demoApi } from "@/lib/demo-api";

export type Category = "graphics" | "system" | "installers" | "browsers" | "apps" | "developer";

export type ScanStatus = "ready" | "empty" | "app_running" | "needs_admin" | "needs_analysis";

export type CleanOutcome = "cleaned" | "partial" | "skipped_app_running" | "skipped_needs_admin" | "failed";

export interface SystemInfo {
  isAdmin: boolean;
  drive: string;
  totalBytes: number;
  freeBytes: number;
  version: string;
}

export interface CatalogItem {
  id: string;
  category: Category;
  label: string;
  description: string;
  requiresAdmin: boolean;
  defaultSelected: boolean;
}

export interface ScanItem {
  id: string;
  status: ScanStatus;
  /** `null` when the size cannot be known in advance. */
  bytes: number | null;
  files: number;
  openApps: string[];
}

export interface CleanItem {
  id: string;
  outcome: CleanOutcome;
  freedBytes: number;
  skippedFiles: number;
}

export interface CleanSummary {
  items: CleanItem[];
  freeBefore: number;
  freeAfter: number;
}

/** `?demo` in the address shows synthetic data instead of reading the disk. See `demo-api.ts`. */
export function isDemo(): boolean {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
}

/** The app only works inside its own window: a plain browser has no core to talk to. */
export function isInsideApp(): boolean {
  return isDemo() || (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window);
}

const coreApi = {
  systemInfo: () => invoke<SystemInfo>("system_info"),
  catalog: () => invoke<CatalogItem[]>("catalog"),
  scan: () => invoke<ScanItem[]>("scan"),
  analyzeComponentStore: () => invoke<boolean>("analyze_component_store"),
  clean: (ids: string[]) => invoke<CleanSummary>("clean", { ids }),
  restartAsAdmin: () => invoke<void>("restart_as_admin"),
  onScanItem: (handler: (item: ScanItem) => void): Promise<UnlistenFn> =>
    listen<ScanItem>("scan-item", (event) => handler(event.payload)),
  onCleanStart: (handler: (id: string) => void): Promise<UnlistenFn> =>
    listen<string>("clean-start", (event) => handler(event.payload)),
  onCleanItem: (handler: (item: CleanItem) => void): Promise<UnlistenFn> =>
    listen<CleanItem>("clean-item", (event) => handler(event.payload)),
};

export const cleanerApi: typeof coreApi = isDemo() ? demoApi : coreApi;
