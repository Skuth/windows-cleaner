"use client";

import { useMemo } from "react";
import { LockIcon } from "lucide-react";

import { Hint } from "@/components/hint";
import { useElementSize } from "@/hooks/use-element-size";
import type { TargetView } from "@/hooks/use-cleaner";
import { targetAction, targetAppearance, targetSize } from "@/lib/target-status";
import { layoutTiles, type MapTile } from "@/lib/treemap";

/** Tile text metrics, in pixels: vertical padding, one label line, and the size line with its gap. */
const TILE_PADDING = 16;
const LABEL_LINE = 15;
const SIZE_LINE = 18;
/** Horizontal padding plus border, and the average width of a label glyph. */
const TILE_INSET = 22;
const GLYPH_WIDTH = 7.4;
/** Room the lock icon takes from the label of a locked tile. */
const LOCK_INSET = 20;

interface DiskMapProps {
  targets: TargetView[];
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
export function DiskMap({ targets, interactive, scanning, firstScan, highlightedId, onHighlight, onToggle }: DiskMapProps) {
  const [ref, size] = useElementSize<HTMLDivElement>();

  const entries = useMemo(
    () =>
      targets
        .filter((target) => (target.bytes ?? 0) > 0)
        .map((target) => ({ id: target.id, category: target.category, bytes: target.bytes ?? 0 })),
    [targets],
  );
  const tiles = useMemo(() => layoutTiles(entries, size.width, size.height), [entries, size.width, size.height]);
  const targetsById = useMemo(() => new Map(targets.map((target) => [target.id, target])), [targets]);

  return (
    <div ref={ref} role="group" aria-label="Mapa do que pode ser limpo" data-first-scan={firstScan} className="disk-map relative h-full w-full overflow-hidden">
      {tiles.map((tile) => {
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
      {tiles.length === 0 && size.width > 0 ? <EmptyMap scanning={scanning} /> : null}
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
  const locked = appearance === "locked";

  // What fits: the label wraps over as many lines as the tile is tall, then the size if there is room left.
  // A label that would break a word, or that a single line would cut short, gives way to the size alone.
  const showLock = locked && tile.width >= 40 && tile.height >= 28;
  const textWidth = tile.width - TILE_INSET - (showLock ? LOCK_INSET : 0);
  const longestWord = Math.max(...target.label.split(" ").map((word) => word.length));
  const tallEnough = tile.height >= TILE_PADDING + LABEL_LINE + 6;
  const oneLine = tile.height < TILE_PADDING + LABEL_LINE * 2;
  const showLabel = tallEnough && (oneLine ? target.label.length : longestWord) * GLYPH_WIDTH <= textWidth;
  const showSize = tile.width >= 56 && tile.height >= TILE_PADDING + SIZE_LINE + (showLabel ? LABEL_LINE : 0);
  const labelLines = Math.max(1, Math.min(4, Math.floor((tile.height - TILE_PADDING - (showSize ? SIZE_LINE : 0)) / LABEL_LINE)));

  return (
    <Hint label={targetAction(target, interactive)}>
      <button
        type="button"
        className="map-tile"
        data-category={target.category}
        data-state={appearance}
        data-highlighted={highlighted}
        data-cleaning={target.cleaning}
        style={{ left: tile.x, top: tile.y, width: tile.width, height: tile.height }}
        aria-label={`${target.label}, ${targetSize(target)}`}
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
        {showLabel ? (
          <span
            className={`map-tile-label text-[0.8125rem] leading-[15px] font-semibold ${showLock ? "pr-5" : ""}`}
            style={{ WebkitLineClamp: labelLines }}
          >
            {target.label}
          </span>
        ) : null}
        {showSize ? <span className="mt-0.5 block truncate text-xs leading-4 opacity-85">{targetSize(target)}</span> : null}
        {showLock ? <LockIcon aria-hidden className="absolute top-2 right-2 size-3.5" /> : null}
      </button>
    </Hint>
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
