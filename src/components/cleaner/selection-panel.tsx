"use client";

import { ArrowRightIcon, LoaderCircleIcon } from "lucide-react";

import { TargetsTable } from "@/components/cleaner/targets-table";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { useAnimatedNumber } from "@/hooks/use-animated-number";
import type { Cleaner } from "@/hooks/use-cleaner";
import { formatBytes, formatCount } from "@/lib/format";

interface SelectionPanelProps {
  cleaner: Cleaner;
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
  onRequestClean: () => void;
}

/** The right rail: how much is marked, the precise list, and the one action. */
export function SelectionPanel({ cleaner, highlightedId, onHighlight, onRequestClean }: SelectionPanelProps) {
  const { phase, targets } = cleaner;
  return (
    <aside aria-label="Itens para limpar" className="flex min-h-0 flex-col border-l">
      <div className="shrink-0 px-5 pt-6 pb-5">
        <Headline cleaner={cleaner} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto border-t">
        {targets.length > 0 ? (
          <TargetsTable
            targets={targets}
            selection={cleaner.selection}
            interactive={phase === "ready" && !cleaner.summary}
            highlightedId={highlightedId}
            onHighlight={onHighlight}
            onSelectionChange={cleaner.setSelection}
          />
        ) : (
          <p className="px-5 py-6 text-sm text-pretty text-muted-foreground">
            {phase === "ready"
              ? "Nenhum item para listar. Quando houver o que limpar, cada item aparece aqui com o tamanho e o motivo de estar bloqueado, se estiver."
              : "A lista se preenche conforme cada item é medido."}
          </p>
        )}
      </div>
      {phase !== "error" ? (
        <div className="shrink-0 border-t p-5">
          <CleanButton cleaner={cleaner} onRequestClean={onRequestClean} />
        </div>
      ) : null}
    </aside>
  );
}

/** A size that counts towards its value instead of jumping to it. */
function AnimatedBytes({ bytes, from, duration }: { bytes: number; from?: number; duration?: number }) {
  return <>{formatBytes(useAnimatedNumber(bytes, { from, duration }), bytes)}</>;
}

/** Each headline state fades in, so a change of phase reads as a change and not as a flicker. */
const HEADLINE = "animate-in fade-in duration-300 motion-reduce:animate-none";

function Headline({ cleaner }: { cleaner: Cleaner }) {
  const { phase, summary, system } = cleaner;

  if (phase === "error") {
    return (
      <div key="error" className={HEADLINE}>
        <h1 className="font-heading text-xl font-semibold text-balance">Não deu para analisar o disco</h1>
        <p className="mt-2 text-sm text-pretty text-muted-foreground select-text">{cleaner.error}</p>
        <Hint label="Medir o disco de novo">
          <Button className="mt-4" onClick={() => void cleaner.scan()}>
            Tentar de novo
          </Button>
        </Hint>
      </div>
    );
  }

  if (phase === "cleaning") {
    const { done, total } = cleaner.cleanProgress;
    const current = cleaner.cleaningId ? cleaner.labels[cleaner.cleaningId] : null;
    return (
      <div key="cleaning" className={HEADLINE}>
        <h1 className="font-heading text-xl font-semibold">
          Limpando {Math.min(done + 1, total)} de {total}
        </h1>
        <p className="mt-1 truncate text-sm text-muted-foreground">{current ?? "Preparando"}</p>
        <ProgressLine value={done} max={total} label="Andamento da limpeza" />
      </div>
    );
  }

  if (summary) {
    const measured = summary.freeAfter - summary.freeBefore;
    const freed = measured > 0 ? measured : summary.items.reduce((sum, item) => sum + item.freedBytes, 0);
    const leftOut = summary.items.filter((item) => item.outcome !== "cleaned").length;
    return (
      <div key="summary" className={HEADLINE}>
        <h1>
          <span className="font-heading block text-[3.25rem] leading-none font-semibold tracking-[-0.03em]">
            <AnimatedBytes bytes={freed} from={0} duration={900} />
          </span>
          <span className="mt-2 block text-sm text-muted-foreground">liberados nesta limpeza</span>
        </h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-1.5 text-sm">
          Livre em {system?.drive ?? "C:"} {formatBytes(summary.freeBefore)}
          <ArrowRightIcon aria-hidden className="size-3.5" />
          <span className="sr-only">para</span>
          <span className="font-semibold">{formatBytes(summary.freeAfter)}</span>
        </p>
        {leftOut > 0 ? (
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            {formatCount(leftOut, "item ficou", "itens ficaram")} com sobra, por arquivo em uso ou programa aberto. Feche os programas e limpe de novo.
          </p>
        ) : null}
      </div>
    );
  }

  if (phase === "loading" || phase === "scanning") {
    const { done, total } = cleaner.scanProgress;
    return (
      <div key="scanning" className={HEADLINE}>
        <h1 className="font-heading text-xl font-semibold">Analisando o disco</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {total > 0 ? `${done} de ${total} itens medidos` : "Preparando a análise"}
          {cleaner.foundBytes > 0 ? (
            <>
              {" · "}
              <AnimatedBytes bytes={cleaner.foundBytes} duration={260} /> encontrados
            </>
          ) : null}
        </p>
        <ProgressLine value={done} max={total} label="Andamento da análise" />
      </div>
    );
  }

  return (
    <div key="ready" className={HEADLINE}>
      <h1>
        <span className="font-heading block text-[3.25rem] leading-none font-semibold tracking-[-0.03em]">
          <AnimatedBytes bytes={cleaner.selectedBytes} />
        </span>
        <span className="mt-2 block text-sm text-muted-foreground">marcados para limpar</span>
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {cleaner.targets.length > 0
          ? `${formatBytes(cleaner.foundBytes)} encontrados em ${formatCount(cleaner.targets.length, "item", "itens")}`
          : "Nada encontrado para limpar"}
      </p>
    </div>
  );
}

function ProgressLine({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-4 h-1 w-full bg-muted">
      <div className="h-full bg-foreground transition-[width] duration-200 ease-out" style={{ width: `${percent}%` }} />
    </div>
  );
}

function CleanButton({ cleaner, onRequestClean }: { cleaner: Cleaner; onRequestClean: () => void }) {
  const { phase, selectedCount, selectedBytes } = cleaner;
  const className = "h-11 w-full text-[0.9375rem] font-semibold";

  if (phase === "cleaning") {
    return (
      <Button disabled className={className}>
        <LoaderCircleIcon className="animate-spin" />
        Limpando
      </Button>
    );
  }

  // After a cleanup the map shows what was done. One step brings back what is still there to clean.
  if (cleaner.summary) {
    return (
      <Hint label="Fechar o resumo e ver o que ainda pode ser limpo">
        <Button className={className} onClick={cleaner.dismissSummary}>
          Ver o que sobrou
        </Button>
      </Hint>
    );
  }

  if (phase !== "ready") {
    return (
      <Button disabled className={className}>
        <LoaderCircleIcon className="animate-spin" />
        Analisando
      </Button>
    );
  }

  const canClean = selectedCount > 0;
  const label = selectedBytes > 0 ? `Limpar ${formatBytes(selectedBytes)}` : `Limpar ${formatCount(selectedCount, "item", "itens")}`;
  return (
    <Hint label={canClean ? "Apagar do disco os itens marcados, depois de confirmar" : "Marque pelo menos um item no mapa ou na lista"}>
      <Button
        aria-disabled={!canClean}
        className={`${className} aria-disabled:cursor-default aria-disabled:opacity-50`}
        onClick={() => {
          if (canClean) onRequestClean();
        }}
      >
        {canClean ? label : "Nada marcado"}
      </Button>
    </Hint>
  );
}
