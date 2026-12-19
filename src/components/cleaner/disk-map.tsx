"use client";

import { useMemo } from "react";
import { LockIcon } from "lucide-react";

import { Hint } from "@/components/hint";
import { useElementSize } from "@/hooks/use-element-size";
import type { TargetView } from "@/hooks/use-cleaner";
import { targetAction, targetAppearance, targetSize } from "@/lib/target-status";
import { layoutTiles, type MapRect, type MapTile } from "@/lib/treemap";

/** Share of the drive the whole map stands for when little was found. */
const FULL_MAP_SHARE = 0.04;
/** However little was found, it takes at least this much of the map, so it stays readable. */
const SMALLEST_FOUND_SHARE = 0.36;

/** Text sizes by field size: the bigger the field, the bigger its figure. Widths are average glyph advances. */
interface Tier {
  name: "large" | "medium" | "small";
  labelLine: number;
  labelGlyph: number;
  sizeLine: number;
  sizeGlyph: number;
}
const LARGE: Tier = { name: "large", labelLine: 19, labelGlyph: 8.9, sizeLine: 30, sizeGlyph: 12.6 };
const MEDIUM: Tier = { name: "medium", labelLine: 17, labelGlyph: 7.9, sizeLine: 21, sizeGlyph: 8.4 };
const SMALL: Tier = { name: "small", labelLine: 15, labelGlyph: 7.4, sizeLine: 17, sizeGlyph: 6.7 };

/** Vertical padding plus border, horizontal padding plus border, and the room a lock icon takes. */
const INSET_Y = 18;
const INSET_X = 22;
const LOCK_INSET = 22;

function tierOf(tile: MapTile): Tier {
  if (tile.width >= 230 && tile.height >= 150) return LARGE;
  if (tile.width >= 150 && tile.height >= 92) return MEDIUM;
  return SMALL;
}

/** Lines the text takes when wrapped at whole words, or `null` when a word alone is too long. */
function wrappedLines(text: string, charsPerLine: number): number | null {
  let lines = 1;
  let used = 0;
  for (const word of text.split(" ")) {
    if (word.length > charsPerLine) return null;
    const needed = used === 0 ? word.length : used + 1 + word.length;
    if (needed > charsPerLine) {
      lines += 1;
      used = word.length;
    } else {
      used = needed;
    }
  }
  return lines;
}

interface DiskMapProps {
  targets: TargetView[];
  /** Capacity of the drive, to give small results their true scale. */
  driveBytes: number;
  /** Tiles can be marked and unmarked. False while scanning or cleaning. */
  interactive: boolean;
  scanning: boolean;
  /** The map is filling from nothing: fields snap instead of gliding. */
  firstScan: boolean;
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
  onToggle: (id: string) => void;
}

/** The disk map: every cleanable item is a rectangle as big as the space it takes. */
export function DiskMap({ targets, driveBytes, interactive, scanning, firstScan, highlightedId, onHighlight, onToggle }: DiskMapProps) {
  const [ref, size] = useElementSize<HTMLDivElement>();

  const entries = useMemo(
    () =>
      targets
        .filter((target) => (target.bytes ?? 0) > 0)
        .map((target) => ({ id: target.id, category: target.category, bytes: target.bytes ?? 0 })),
    [targets],
  );
  const layout = useMemo(() => {
    const found = entries.reduce((sum, entry) => sum + entry.bytes, 0);
    return layoutTiles(entries, size.width, size.height, Math.min(driveBytes * FULL_MAP_SHARE, found / SMALLEST_FOUND_SHARE));
  }, [entries, size.width, size.height, driveBytes]);
  const targetsById = useMemo(() => new Map(targets.map((target) => [target.id, target])), [targets]);

  return (
    <div ref={ref} role="group" aria-label="Mapa do que pode ser limpo" data-first-scan={firstScan} className="disk-map relative h-full w-full overflow-hidden">
      {layout.ground && !scanning ? <Ground rect={layout.ground} /> : null}
      {layout.tiles.map((tile) => {
        const target = targetsById.get(tile.id);
        if (!target) return null;
        return (
          <Tile
            key={tile.id}
            tile={tile}
            target={target}
            interactive={interactive}
            highlighted={highlightedId === tile.id}
            onHighlight={onHighlight}
            onToggle={onToggle}
          />
        );
      })}
      {layout.tiles.length === 0 && size.width > 0 ? <EmptyMap scanning={scanning} /> : null}
    </div>
  );
}

interface TileProps {
  tile: MapTile;
  target: TargetView;
  interactive: boolean;
  highlighted: boolean;
  onHighlight: (id: string | null) => void;
  onToggle: (id: string) => void;
}

function Tile({ tile, target, interactive, highlighted, onHighlight, onToggle }: TileProps) {
  const appearance = targetAppearance(target);
  const canToggle = interactive && target.eligible;
  const tier = tierOf(tile);
  const size = targetSize(target);

  // Text is shown whole or not at all: a name that would be cut gives way to the size, and a
  // size that would be cut is left to the list and the strip under the map.
  const showLock = appearance === "locked" && tile.width >= 40 && tile.height >= 28;
  const textWidth = tile.width - INSET_X - (showLock ? LOCK_INSET : 0);
  const textHeight = tile.height - INSET_Y;
  const labelLines = wrappedLines(target.label, Math.floor(textWidth / tier.labelGlyph));
  const labelHeight = labelLines === null ? Infinity : labelLines * tier.labelLine;
  const sizeFits = size.length * tier.sizeGlyph <= textWidth && tier.sizeLine <= textHeight;
  const showLabel = labelHeight <= textHeight;
  const showSize = sizeFits && (!showLabel || labelHeight + tier.sizeLine <= textHeight);

  return (
    <Hint label={targetAction(target, interactive)}>
      <button
        type="button"
        className="map-tile"
        data-category={target.category}
        data-state={appearance}
        data-tier={tier.name}
        data-highlighted={highlighted}
        data-cleaning={target.cleaning}
        style={{ left: tile.x, top: tile.y, width: tile.width, height: tile.height }}
        aria-label={`${target.label}, ${size}`}
        aria-pressed={target.eligible ? target.selected : undefined}
        aria-disabled={!canToggle}
        onClick={() => {
          if (canToggle) onToggle(target.id);
        }}
        onPointerEnter={() => onHighlight(target.id)}
        onPointerLeave={() => onHighlight(null)}
        onFocus={() => onHighlight(target.id)}
        onBlur={() => onHighlight(null)}
      >
        {showLabel ? <span className={`map-tile-label ${showLock ? "pr-5" : ""}`}>{target.label}</span> : null}
        {showSize ? <span className="map-tile-size">{size}</span> : null}
        {showLock ? <LockIcon aria-hidden className="absolute top-2 right-2 size-3.5" /> : null}
      </button>
    </Hint>
  );
}

/** The part of the map nothing occupies: there was little to clean, and the ground says so. */
function Ground({ rect }: { rect: MapRect }) {
  if (rect.width < 240 || rect.height < 90) return null;
  return (
    <p
      className="absolute grid animate-in place-content-center px-8 text-center text-sm text-pretty text-muted-foreground duration-500 fade-in motion-reduce:animate-none"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      O resto do mapa está vazio porque há pouco para limpar.
    </p>
  );
}

function EmptyMap({ scanning }: { scanning: boolean }) {
  return (
    <div className="absolute inset-0 grid place-content-center px-10 text-center">
      <p className="font-heading text-xl font-semibold text-balance">
        {scanning ? "Medindo o que pode ser limpo" : "Nada para limpar agora"}
      </p>
      <p className="mx-auto mt-2 max-w-[44ch] text-sm text-pretty text-muted-foreground">
        {scanning
          ? "Cada item encontrado aparece aqui como um retângulo do tamanho que ocupa no disco."
          : "O que o Windows e os programas guardam de sobra já está zerado. Quando o disco encher de novo, os itens voltam a aparecer neste mapa."}
      </p>
    </div>
  );
}
