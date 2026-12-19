"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";

import { isDemo, isInsideApp } from "@/lib/cleaner-api";

export type UpdaterState =
  | { status: "idle" }
  | { status: "available"; version: string }
  /** `progress` goes from 0 to 1, or stays `null` while the download size is unknown. */
  | { status: "installing"; version: string; progress: number | null }
  | { status: "failed"; version: string };

/** `?demo&update` shows the update strip with a made-up version and a pretend download. */
const DEMO_VERSION = "0.2.0";

function demoShowsUpdate(): boolean {
  return isDemo() && new URLSearchParams(window.location.search).has("update");
}

/** Looks for a newer release once, when the app opens, and installs it on request. */
export function useUpdater() {
  const [state, setState] = useState<UpdaterState>({ status: "idle" });
  const pending = useRef<Update | null>(null);

  useEffect(() => {
    if (!isInsideApp()) return;
    let cancelled = false;
    const found = isDemo()
      ? Promise.resolve(demoShowsUpdate() ? DEMO_VERSION : null)
      : check().then((update) => {
          pending.current = update;
          return update?.version ?? null;
        });
    found
      .then((version) => {
        if (version && !cancelled) setState({ status: "available", version });
      })
      // Offline, or the release server is unreachable: the app works the same without updating.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const install = useCallback(async () => {
    if (isDemo()) {
      for (let step = 0; step <= 10; step++) {
        setState({ status: "installing", version: DEMO_VERSION, progress: step / 10 });
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      setState({ status: "available", version: DEMO_VERSION });
      return;
    }
    const update = pending.current;
    if (!update) return;
    const version = update.version;
    let total = 0;
    let received = 0;
    setState({ status: "installing", version, progress: null });
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event === "Progress") {
          received += event.data.chunkLength;
          setState({ status: "installing", version, progress: total > 0 ? Math.min(received / total, 1) : null });
        }
      });
      await relaunch();
    } catch {
      setState({ status: "failed", version });
    }
  }, []);

  return { state, install };
}
