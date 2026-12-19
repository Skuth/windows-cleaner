"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";

import {
  cleanerApi,
  isInsideApp,
  type CatalogItem,
  type Category,
  type CleanItem,
  type CleanSummary,
  type ScanItem,
  type ScanStatus,
  type SystemInfo,
} from "@/lib/cleaner-api";

export type Phase = "loading" | "scanning" | "ready" | "cleaning" | "error";

/** What Windows answered about its own update leftovers. */
export type ComponentStoreVerdict = "unknown" | "analyzing" | "recommended" | "not_needed";

/** Ids marked for cleaning. An unmarked id is simply absent. */
export type Selection = Record<string, true>;
export type SelectionUpdater = Selection | ((current: Selection) => Selection);

/** One cleanable item as the interface shows it: catalog text, measured size and current state. */
export interface TargetView {
  id: string;
  category: Category;
  label: string;
  description: string;
  status: ScanStatus;
  /** `null` when the size cannot be known in advance. */
  bytes: number | null;
  /** Windows is still being asked whether this item is worth cleaning. */
  analyzing: boolean;
  /** Nothing stands in the way of cleaning it. */
  eligible: boolean;
  selected: boolean;
  cleaning: boolean;
  result: CleanItem | null;
}

interface State {
  phase: Phase;
  system: SystemInfo | null;
  catalog: CatalogItem[];
  scans: Record<string, ScanItem>;
  /** Results received in the scan under way. */
  scanned: number;
  /** Scans finished since the app opened. */
  scansCompleted: number;
  selection: Selection;
  componentStore: ComponentStoreVerdict;
  cleanQueue: string[];
  cleaningId: string | null;
  cleanResults: Record<string, CleanItem>;
  summary: CleanSummary | null;
  error: string | null;
}

type Action =
  | { type: "booted"; system: SystemInfo; catalog: CatalogItem[] }
  | { type: "scan_started" }
  | { type: "scan_item"; item: ScanItem }
  | { type: "scan_finished"; items: ScanItem[]; system: SystemInfo }
  | { type: "component_store"; verdict: ComponentStoreVerdict }
  | { type: "selection"; updater: SelectionUpdater }
  | { type: "clean_started"; ids: string[] }
  | { type: "clean_item_started"; id: string }
  | { type: "clean_item_finished"; item: CleanItem }
  | { type: "clean_finished"; summary: CleanSummary }
  | { type: "summary_dismissed" }
  | { type: "failed"; message: string };

const INITIAL_STATE: State = {
  phase: "loading",
  system: null,
  catalog: [],
  scans: {},
  scanned: 0,
  scansCompleted: 0,
  selection: {},
  componentStore: "unknown",
  cleanQueue: [],
  cleaningId: null,
  cleanResults: {},
  summary: null,
  error: null,
};

/** How long a cleaned field takes to drain on the map. Matches `tile-drain` in globals.css. */
const DRAIN_MILLISECONDS = 620;

function selectedByDefault(catalog: CatalogItem[], scans: Record<string, ScanItem>): Selection {
  return Object.fromEntries(
    catalog.filter((entry) => entry.defaultSelected && scans[entry.id]?.status === "ready").map((entry) => [entry.id, true as const]),
  );
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "booted":
      return { ...state, system: action.system, catalog: action.catalog };
    case "scan_started":
      // The previous measurements, and what was just cleaned, stay on screen until each new measurement
      // replaces them: a rescan never blanks the map, and a cleaned item never flashes back to full.
      return { ...state, phase: "scanning", scanned: 0, componentStore: "unknown", cleanQueue: [], cleaningId: null, error: null };
    case "scan_item": {
      // Results arrive one by one, so the map and the total fill in while the disk is measured.
      const scans = { ...state.scans, [action.item.id]: action.item };
      const cleanResults = { ...state.cleanResults };
      delete cleanResults[action.item.id];
      return { ...state, scans, cleanResults, scanned: state.scanned + 1, selection: selectedByDefault(state.catalog, scans) };
    }
    case "scan_finished": {
      const scans = Object.fromEntries(action.items.map((item) => [item.id, item]));
      return {
        ...state,
        phase: "ready",
        system: action.system,
        scans,
        cleanResults: {},
        scansCompleted: state.scansCompleted + 1,
        selection: selectedByDefault(state.catalog, scans),
      };
    }
    case "component_store":
      return { ...state, componentStore: action.verdict };
    case "selection":
      if (state.phase !== "ready") return state;
      return { ...state, selection: typeof action.updater === "function" ? action.updater(state.selection) : action.updater };
    case "clean_started":
      return { ...state, phase: "cleaning", cleanQueue: action.ids, cleaningId: null, cleanResults: {}, summary: null };
    case "clean_item_started":
      return { ...state, cleaningId: action.id };
    case "clean_item_finished":
      return { ...state, cleaningId: null, cleanResults: { ...state.cleanResults, [action.item.id]: action.item } };
    case "clean_finished":
      return { ...state, summary: action.summary };
    case "summary_dismissed":
      return { ...state, summary: null };
    case "failed":
      return { ...state, phase: "error", error: action.message };
  }
}

/** A copy of `selection` with `ids` marked or unmarked. */
function withMarked(selection: Selection, ids: string[], marked: boolean): Selection {
  const next = { ...selection };
  for (const id of ids) {
    if (marked) next[id] = true;
    else delete next[id];
  }
  return next;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function useCleaner() {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const booted = useRef(false);
  const analysisRunning = useRef(false);

  const runScan = useCallback(async () => {
    dispatch({ type: "scan_started" });
    try {
      const items = await cleanerApi.scan();
      const system = await cleanerApi.systemInfo();
      dispatch({ type: "scan_finished", items, system });

      const needsAnalysis = system.isAdmin && items.some((item) => item.status === "needs_analysis");
      if (!needsAnalysis || analysisRunning.current) return;
      // Asking Windows takes a minute or two, so it runs after the map is already usable.
      analysisRunning.current = true;
      dispatch({ type: "component_store", verdict: "analyzing" });
      try {
        const recommended = await cleanerApi.analyzeComponentStore();
        dispatch({ type: "component_store", verdict: recommended ? "recommended" : "not_needed" });
      } finally {
        analysisRunning.current = false;
      }
    } catch (error) {
      dispatch({ type: "failed", message: describeError(error) });
    }
  }, []);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    if (!isInsideApp()) {
      dispatch({ type: "failed", message: "Abra pelo aplicativo Windows Cleaner: esta tela não funciona direto no navegador." });
      return;
    }
    const listeners = [
      cleanerApi.onScanItem((item) => dispatch({ type: "scan_item", item })),
      cleanerApi.onCleanStart((id) => dispatch({ type: "clean_item_started", id })),
      cleanerApi.onCleanItem((item) => dispatch({ type: "clean_item_finished", item })),
    ];
    Promise.all([cleanerApi.systemInfo(), cleanerApi.catalog()])
      .then(([system, catalog]) => {
        dispatch({ type: "booted", system, catalog });
        return runScan();
      })
      .catch((error) => dispatch({ type: "failed", message: describeError(error) }));
    return () => {
      for (const listener of listeners) void listener.then((unlisten) => unlisten());
    };
  }, [runScan]);

  const targets = useMemo<TargetView[]>(() => {
    return state.catalog.flatMap((entry) => {
      const scan = state.scans[entry.id];
      if (!scan || scan.status === "empty") return [];
      const awaitsWindows = scan.status === "needs_analysis";
      if (awaitsWindows && state.componentStore !== "analyzing" && state.componentStore !== "recommended") return [];
      const eligible = scan.status === "ready" || (awaitsWindows && state.componentStore === "recommended");
      return [
        {
          id: entry.id,
          category: entry.category,
          label: entry.label,
          description: entry.description,
          status: scan.status,
          bytes: scan.bytes,
          analyzing: awaitsWindows && state.componentStore === "analyzing",
          eligible,
          selected: eligible && Boolean(state.selection[entry.id]),
          cleaning: state.cleaningId === entry.id,
          result: state.cleanResults[entry.id] ?? null,
        },
      ];
    });
  }, [state.catalog, state.scans, state.selection, state.componentStore, state.cleaningId, state.cleanResults]);

  const setSelection = useCallback((updater: SelectionUpdater) => dispatch({ type: "selection", updater }), []);

  const toggle = useCallback(
    (id: string) => setSelection((current) => withMarked(current, [id], !current[id])),
    [setSelection],
  );

  /** Marks every eligible item of a category, or clears them when all were already marked. */
  const toggleCategory = useCallback(
    (category: Category) => {
      const ids = targets.filter((target) => target.category === category && target.eligible).map((target) => target.id);
      setSelection((current) => withMarked(current, ids, !ids.every((id) => current[id])));
    },
    [targets, setSelection],
  );

  const clean = useCallback(async () => {
    const ids = targets.filter((target) => target.selected).map((target) => target.id);
    if (ids.length === 0) return;
    dispatch({ type: "clean_started", ids });
    try {
      const summary = await cleanerApi.clean(ids);
      dispatch({ type: "clean_finished", summary });
      // One beat for the last field to finish draining before the map is measured and re-packed.
      await new Promise((resolve) => setTimeout(resolve, DRAIN_MILLISECONDS));
      await runScan();
    } catch (error) {
      dispatch({ type: "failed", message: describeError(error) });
    }
  }, [targets, runScan]);

  const restartAsAdmin = useCallback(async () => {
    try {
      await cleanerApi.restartAsAdmin();
    } catch (error) {
      dispatch({ type: "failed", message: describeError(error) });
    }
  }, []);

  const dismissSummary = useCallback(() => dispatch({ type: "summary_dismissed" }), []);

  const selectedTargets = targets.filter((target) => target.selected);

  return {
    phase: state.phase,
    system: state.system,
    targets,
    selection: state.selection,
    selectedCount: selectedTargets.length,
    selectedBytes: selectedTargets.reduce((sum, target) => sum + (target.bytes ?? 0), 0),
    foundBytes: targets.reduce((sum, target) => sum + (target.bytes ?? 0), 0),
    scanProgress: { done: state.scanned, total: state.catalog.length },
    /** The very first measurement, when the map fills from nothing. */
    firstScan: state.scansCompleted === 0,
    cleanProgress: { done: Object.keys(state.cleanResults).length, total: state.cleanQueue.length },
    cleaningId: state.cleaningId,
    summary: state.summary,
    labels: useMemo(() => Object.fromEntries(state.catalog.map((entry) => [entry.id, entry.label])), [state.catalog]),
    error: state.error,
    setSelection,
    toggle,
    toggleCategory,
    scan: runScan,
    clean,
    restartAsAdmin,
    dismissSummary,
  };
}

export type Cleaner = ReturnType<typeof useCleaner>;
