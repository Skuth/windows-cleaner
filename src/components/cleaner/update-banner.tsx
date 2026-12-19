"use client";

import { useState } from "react";
import { DownloadIcon } from "lucide-react";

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
import { Button } from "@/components/ui/button";
import { useUpdater, type UpdaterState } from "@/hooks/use-updater";

function describe(state: Exclude<UpdaterState, { status: "idle" }>): string {
  switch (state.status) {
    case "available":
      return `A versão ${state.version} do Windows Cleaner está disponível.`;
    case "installing":
      return state.progress === null
        ? `Baixando a versão ${state.version}`
        : `Baixando a versão ${state.version}: ${Math.round(state.progress * 100)}%. O app fecha e abre de novo sozinho.`;
    case "failed":
      return `Não deu para instalar a versão ${state.version}. Confira a internet e tente de novo.`;
  }
}

/** A slim strip above the header that appears only when a newer release exists. */
export function UpdateBanner() {
  const { state, install } = useUpdater();
  const [confirming, setConfirming] = useState(false);

  if (state.status === "idle") return null;

  return (
    <div role="status" className="flex h-11 shrink-0 items-center justify-between gap-4 border-b bg-muted px-5 text-[0.8125rem]">
      <p className="flex min-w-0 items-center gap-2">
        <DownloadIcon aria-hidden className="size-4 shrink-0" />
        <span className="truncate">{describe(state)}</span>
      </p>
      {state.status !== "installing" ? (
        <Hint label="Baixar e instalar a versão nova, depois de confirmar" side="bottom">
          <Button size="sm" onClick={() => setConfirming(true)}>
            Atualizar agora
          </Button>
        </Hint>
      ) : null}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent className="max-w-md sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Atualizar para a versão {state.version}?</AlertDialogTitle>
            <AlertDialogDescription>
              O Windows Cleaner baixa a versão nova, fecha e abre de novo sozinho. Leva menos de um minuto e nada do seu disco é apagado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Hint label="Continuar na versão atual por enquanto" side="bottom">
              <AlertDialogCancel>Depois</AlertDialogCancel>
            </Hint>
            <Hint label="Baixar, instalar e reabrir o app" side="bottom">
              <AlertDialogAction onClick={() => void install()}>Atualizar agora</AlertDialogAction>
            </Hint>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
