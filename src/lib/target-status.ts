import type { TargetView } from "@/hooks/use-cleaner";
import { formatBytes, formatCount } from "@/lib/format";

/** How a target is drawn on the map and in the table. */
export type TargetAppearance = "selected" | "unselected" | "locked" | "cleaned";

export function targetAppearance(target: TargetView): TargetAppearance {
  if (target.result?.outcome === "cleaned" || target.result?.outcome === "partial") return "cleaned";
  if (!target.eligible) return "locked";
  return target.selected ? "selected" : "unselected";
}

export function targetSize(target: TargetView): string {
  return target.bytes === null ? "tamanho variável" : formatBytes(target.bytes);
}

/** A short line that says why an item is in its current state, or `null` when it is simply ready. */
export function targetNote(target: TargetView): string | null {
  if (target.result) {
    switch (target.result.outcome) {
      case "cleaned":
        return `Limpo: ${formatBytes(target.result.freedBytes)} liberados`;
      case "partial":
        return `Limpo em parte: ${formatCount(target.result.skippedFiles, "arquivo em uso ficou", "arquivos em uso ficaram")}`;
      case "skipped_app_running":
        return "Pulado: o programa foi aberto";
      case "skipped_needs_admin":
        return "Pulado: precisa de administrador";
      case "failed":
        return "O Windows não deixou limpar este item";
    }
  }
  if (target.cleaning) return "Limpando agora";
  if (target.analyzing) return "Perguntando ao Windows se vale a pena limpar";
  switch (target.status) {
    case "app_running":
      return "O programa está aberto: feche para poder limpar";
    case "needs_admin":
      return "Precisa de administrador";
    case "needs_analysis":
      return "Recomendado pelo Windows";
    default:
      return null;
  }
}

/** What clicking the item does right now, for tooltips. */
export function targetAction(target: TargetView, interactive: boolean): string {
  if (!interactive) return `${target.label}: ${targetNote(target) ?? targetSize(target)}`;
  if (!target.eligible) return `${target.label}: ${targetNote(target) ?? "não pode ser limpo agora"}`;
  return target.selected ? `Tirar ${target.label} da limpeza` : `Marcar ${target.label} para limpar`;
}
