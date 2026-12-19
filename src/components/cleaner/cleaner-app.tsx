"use client";

import { useState, useSyncExternalStore } from "react";

import { AppHeader } from "@/components/cleaner/app-header";
import { CleanConfirmDialog } from "@/components/cleaner/clean-confirm-dialog";
import { DiskMap } from "@/components/cleaner/disk-map";
import { MapInspector } from "@/components/cleaner/map-inspector";
import { SelectionPanel } from "@/components/cleaner/selection-panel";
import { UpdateBanner } from "@/components/cleaner/update-banner";
import { useCleaner } from "@/hooks/use-cleaner";
import { isDemo } from "@/lib/cleaner-api";

/** The address never changes while the app is open, so there is nothing to subscribe to. */
const subscribeToNothing = () => () => undefined;

export function CleanerApp() {
  const cleaner = useCleaner();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const demo = useSyncExternalStore(subscribeToNothing, isDemo, () => false);

  const interactive = cleaner.phase === "ready";
  const scanning = cleaner.phase === "loading" || cleaner.phase === "scanning";
  const highlighted = cleaner.targets.find((target) => target.id === highlightedId) ?? null;

  return (
    <div className="flex h-screen flex-col">
      <UpdateBanner />
      <AppHeader
        system={cleaner.system}
        selectedBytes={cleaner.selectedBytes}
        canScan={interactive || cleaner.phase === "error"}
        scanning={scanning}
        demo={demo}
        onScan={() => void cleaner.scan()}
        onRestartAsAdmin={() => void cleaner.restartAsAdmin()}
      />
      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(26rem,30rem)]">
        <section aria-label="Mapa do disco" className="flex min-h-0 min-w-0 flex-col">
          <div className="min-h-0 flex-1">
            <DiskMap
              targets={cleaner.targets}
              interactive={interactive}
              scanning={scanning}
              firstScan={scanning && cleaner.firstScan}
              highlightedId={highlightedId}
              onHighlight={setHighlightedId}
              onToggle={cleaner.toggle}
            />
          </div>
          <MapInspector
            targets={cleaner.targets}
            highlighted={highlighted}
            interactive={interactive}
            onToggleCategory={cleaner.toggleCategory}
          />
        </section>
        <SelectionPanel
          cleaner={cleaner}
          highlightedId={highlightedId}
          onHighlight={setHighlightedId}
          onRequestClean={() => setConfirming(true)}
        />
      </main>
      <CleanConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        targets={cleaner.targets.filter((target) => target.selected)}
        drive={cleaner.system?.drive ?? "C:"}
        onConfirm={() => void cleaner.clean()}
      />
    </div>
  );
}
