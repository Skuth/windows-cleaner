"use client";

import { RefreshCwIcon, ShieldCheckIcon } from "lucide-react";

import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import type { SystemInfo } from "@/lib/cleaner-api";
import { formatBytes } from "@/lib/format";

interface AppHeaderProps {
  system: SystemInfo | null;
  /** Space the marked items would give back, drawn on the disk bar. */
  selectedBytes: number;
  canScan: boolean;
  scanning: boolean;
  /** Synthetic data is on screen: say so. */
  demo: boolean;
  onScan: () => void;
  onRestartAsAdmin: () => void;
}

export function AppHeader({ system, selectedBytes, canScan, scanning, demo, onScan, onRestartAsAdmin }: AppHeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-6 border-b px-5">
      <div className="flex shrink-0 items-center gap-2.5">
        <AppMark />
        <span className="font-heading text-[0.9375rem] font-semibold">Windows Cleaner</span>
        {system ? <span className="text-xs text-muted-foreground">v{system.version}</span> : null}
        {demo ? <span className="border px-1.5 py-0.5 text-xs text-muted-foreground">Demonstração: dados de exemplo</span> : null}
      </div>

      {system ? <DiskUsage system={system} selectedBytes={selectedBytes} /> : <div className="flex-1" />}

      <div className="flex shrink-0 items-center gap-2">
        {system && !system.isAdmin ? (
          <Hint label="Reabrir com permissão de administrador para medir e limpar também os itens do Windows">
            <Button variant="outline" size="sm" onClick={onRestartAsAdmin}>
              Reiniciar como administrador
            </Button>
          </Hint>
        ) : null}
        {system?.isAdmin ? (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheckIcon aria-hidden className="size-4" />
            Administrador
          </span>
        ) : null}
        <Hint label="Medir o disco de novo">
          <Button variant="ghost" size="icon" aria-label="Analisar de novo" disabled={!canScan} onClick={onScan}>
            <RefreshCwIcon className={scanning ? "animate-spin [animation-duration:1.4s] motion-reduce:animate-none" : undefined} />
          </Button>
        </Hint>
      </div>
    </header>
  );
}

/** The product mark: a tiny disk map with one field opened, the same drawing as the app icon. */
function AppMark() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-5">
      <rect x="0" y="0" width="12" height="12" fill="var(--tile-system)" />
      <rect x="13" y="0" width="7" height="12" fill="var(--tile-graphics)" />
      <rect x="0" y="13" width="8" height="7" fill="var(--tile-installers)" />
      <rect x="9.6" y="13.6" width="9.8" height="5.8" fill="none" stroke="var(--tile-apps)" strokeWidth="1.2" strokeDasharray="1.7 1.25" />
    </svg>
  );
}

function DiskUsage({ system, selectedBytes }: { system: SystemInfo; selectedBytes: number }) {
  const used = system.totalBytes - system.freeBytes;
  const share = (bytes: number) => (system.totalBytes > 0 ? (bytes / system.totalBytes) * 100 : 0);
  const marked = Math.min(selectedBytes, used);
  const summary = `${formatBytes(system.freeBytes)} livres de ${formatBytes(system.totalBytes)}`;

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div role="img" aria-label={`Disco ${system.drive}: ${summary}`} className="flex h-2 w-52 shrink-0 bg-muted">
        <span className="h-full bg-input transition-[width] duration-700 ease-out-expo" style={{ width: `${share(used - marked)}%` }} />
        <span className="h-full bg-foreground transition-[width] duration-300 ease-out-expo" style={{ width: `${share(marked)}%` }} />
      </div>
      <p className="truncate text-[0.8125rem] text-muted-foreground">
        <span className="font-medium text-foreground">{system.drive}</span> {summary}
      </p>
    </div>
  );
}
