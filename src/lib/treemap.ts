import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";

import { CATEGORY_ORDER } from "@/lib/categories";
import type { Category } from "@/lib/cleaner-api";

export interface MapEntry {
  id: string;
  category: Category;
  bytes: number;
}

export interface MapTile {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface MapNode {
  id?: string;
  value?: number;
  children?: MapNode[];
}

/** Gap between tiles of one category, and the wider gap that separates categories. */
const ITEM_GAP = 2;
const CATEGORY_GAP = 6;
/** The smallest share a tile may take, so a 5 MB item next to a 17 GB one can still be clicked. */
const MINIMUM_SHARE = 0.012;

/** Packs every entry into a `width` by `height` rectangle, area proportional to bytes, grouped by category. */
export function layoutTiles(entries: MapEntry[], width: number, height: number): MapTile[] {
  const total = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  if (total <= 0 || width <= 0 || height <= 0) return [];

  const floor = total * MINIMUM_SHARE;
  const groups: MapNode[] = CATEGORY_ORDER.map((category) => ({
    children: entries
      .filter((entry) => entry.category === category)
      .map((entry) => ({ id: entry.id, value: Math.max(entry.bytes, floor) })),
  })).filter((group) => group.children.length > 0);

  const root = hierarchy<MapNode>({ children: groups })
    .sum((node) => node.value ?? 0)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  const packed = treemap<MapNode>()
    .tile(treemapSquarify.ratio(1.35))
    .size([width, height])
    .paddingInner((node) => (node.depth === 0 ? CATEGORY_GAP : ITEM_GAP))
    .round(true)(root);

  return packed.leaves().map((leaf) => ({
    id: leaf.data.id ?? "",
    x: leaf.x0,
    y: leaf.y0,
    width: leaf.x1 - leaf.x0,
    height: leaf.y1 - leaf.y0,
  }));
}
