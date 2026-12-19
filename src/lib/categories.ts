import type { Category } from "@/lib/cleaner-api";

/** Order used by the map, the legend and the table. */
export const CATEGORY_ORDER: Category[] = ["graphics", "system", "installers", "browsers", "apps", "developer"];

export const CATEGORY_LABEL: Record<Category, string> = {
  graphics: "Vídeo e jogos",
  system: "Windows",
  installers: "Instaladores",
  browsers: "Navegadores",
  apps: "Programas",
  developer: "Programação",
};

export const CATEGORY_COLOR: Record<Category, string> = {
  graphics: "var(--tile-graphics)",
  system: "var(--tile-system)",
  installers: "var(--tile-installers)",
  browsers: "var(--tile-browsers)",
  apps: "var(--tile-apps)",
  developer: "var(--tile-developer)",
};
