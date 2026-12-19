import type { Metadata } from "next";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";

export const metadata: Metadata = {
  title: "Windows Cleaner",
  description: "Libera espaço no disco do Windows apagando só o que se refaz sozinho.",
};

// The direction this interface was built to, kept in the shipped markup so it can be audited.
const DIRECTION_CONTRACT = `<!--
THESIS: the junk on the disk is drawn as the disk map power users know from WinDirStat: every cleanable item is a rectangle as big as its bytes. Refuses the cleaner default of sidebar, donut gauge and green button.
OWN-WORLD: near-black ground that stands for free space, six flat category fields at one lightness, square corners, hatching for locked tiles, struck labels for cleaned ones, Segoe UI Variable with tabular numerals.
STORY: the user sees what weighs most, trusts the plain description, adjusts by clicking tiles or rows, cleans, and watches the tiles open into free ground.
FIRST VIEWPORT: the map edge to edge on the left with an inspector strip beneath it; a right rail with the selected total set large, the sortable table, and the primary action at the bottom.
FORM: disk-usage treemap, candidate 5 of 7; seed 30b08475.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
-->`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="dark">
      <body>
        <template dangerouslySetInnerHTML={{ __html: DIRECTION_CONTRACT }} />
        <TooltipProvider delayDuration={350} skipDelayDuration={150} disableHoverableContent>
          {children}
        </TooltipProvider>
      </body>
    </html>
  );
}
