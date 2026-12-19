"use client";

import { Hint } from "@/components/hint";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { TargetView } from "@/hooks/use-cleaner";
import { formatBytes, formatCount } from "@/lib/format";

/** Items whose removal cannot be undone or takes long get their own line in the confirmation. */
const WARNINGS: Record<string, string> = {
  recycle_bin: "A Lixeira será esvaziada: o que está nela não poderá mais ser restaurado.",
  component_store:
    "As sobras de atualizações do Windows podem levar até 30 minutos, e depois não dá para desinstalar atualizações já aplicadas.",
};

interface CleanConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The items marked for cleaning. */
  targets: TargetView[];
  drive: string;
  onConfirm: () => void;
}

export function CleanConfirmDialog({ open, onOpenChange, targets, drive, onConfirm }: CleanConfirmDialogProps) {
  const bytes = targets.reduce((sum, target) => sum + (target.bytes ?? 0), 0);
  const warnings = targets.flatMap((target) => WARNINGS[target.id] ?? []);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>
            Limpar {bytes > 0 ? formatBytes(bytes) : formatCount(targets.length, "item", "itens")}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {formatCount(targets.length, "item será apagado", "itens serão apagados")} do disco {drive}, todos arquivos que o Windows e os
            programas refazem sozinhos. O que estiver em uso é pulado, e nenhum programa é fechado.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {warnings.length > 0 ? (
          <ul className="space-y-2 text-sm text-pretty">
            {warnings.map((warning) => (
              <li key={warning} className="border-l border-destructive pl-3 text-destructive">
                {warning}
              </li>
            ))}
          </ul>
        ) : null}
        <AlertDialogFooter>
          <Hint label="Fechar sem apagar nada" side="bottom">
            <AlertDialogCancel>Voltar</AlertDialogCancel>
          </Hint>
          <Hint label="Apagar agora os itens marcados" side="bottom">
            <AlertDialogAction onClick={onConfirm}>Limpar agora</AlertDialogAction>
          </Hint>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
