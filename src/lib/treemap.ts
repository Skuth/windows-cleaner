import { hierarchy, treemap, treemapBinary, treemapDice, treemapSquarify, type HierarchyRectangularNode } from "d3-hierarchy";

import { CATEGORY_ORDER } from "@/lib/categories";
import type { Category } from "@/lib/cleaner-api";

export interface MapEntry {
  id: string;
  category: Category;
  bytes: number;
}

export interface MapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MapTile extends MapRect {
  id: string;
}

export interface MapLayout {
  tiles: MapTile[];
  /** The part of the map left empty because there is little to clean, or `null` when the map is full. */
  ground: MapRect | null;
}

interface MapNode {
  id?: string;
  value?: number;
  ground?: boolean;
  children?: MapNode[];
}

/** Gap between tiles of one category, and the wider gap that separates categories. */
const ITEM_GAP = 2;
const CATEGORY_GAP = 6;
/** The smallest share of the map a tile may take, so a 5 MB item next to a 17 GB one can still be clicked. */
const MINIMUM_SHARE = 0.012;

function rectOf(node: HierarchyRectangularNode<MapNode>): MapRect {
  return { x: node.x0, y: node.y0, width: node.x1 - node.x0, height: node.y1 - node.y0 };
}

/**
 * Packs every entry into a `width` by `height` rectangle, area proportional to bytes, grouped by
 * category. The whole map stands for `fullMapBytes`: when less than that was found, the rest of
 * the map stays empty ground instead of small results being blown up to fill it.
 */
export function layoutTiles(entries: MapEntry[], width: number, height: number, fullMapBytes = 0): MapLayout {
  const found = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  if (found <= 0 || width <= 0 || height <= 0) return { tiles: [], ground: null };

  const floor = Math.max(found, fullMapBytes) * MINIMUM_SHARE;
  const groups: MapNode[] = CATEGORY_ORDER.map((category) => ({
    children: entries
      .filter((entry) => entry.category === category)
      .map((entry) => ({ id: entry.id, value: Math.max(entry.bytes, floor) })),
  })).filter((group) => group.children.length > 0);

  const drawn = groups.reduce((sum, group) => sum + (group.children ?? []).reduce((inner, child) => inner + (child.value ?? 0), 0), 0);
  const emptyBytes = fullMapBytes - drawn;
  // Everything found sits in one block on the left; whatever the map has to spare is one block of ground on the right.
  const everythingFound: MapNode = { children: groups };
  const children = emptyBytes > 0 ? [everythingFound, { ground: true, value: emptyBytes }] : [everythingFound];

  const root = hierarchy<MapNode>({ children })
    .sum((node) => node.value ?? 0)
    // Largest first, and the empty ground always last.
    .sort((a, b) => Number(a.data.ground ?? false) - Number(b.data.ground ?? false) || (b.value ?? 0) - (a.value ?? 0));

  const packed = treemap<MapNode>()
    // The map is split side by side into found and ground. Categories are squarified. Inside a
    // category a balanced split keeps a small item from becoming a sliver as tall as its group.
    .tile((node, x0, y0, x1, y1) => {
      const tile = node.depth === 0 ? treemapDice : node.depth === 1 ? treemapSquarify.ratio(1.35) : treemapBinary;
      tile(node, x0, y0, x1, y1);
    })
    .size([width, height])
    .paddingInner((node) => (node.depth <= 1 ? CATEGORY_GAP : ITEM_GAP))
    .round(true)(root);

  const ground = packed.children?.find((child) => child.data.ground);
  return {
    tiles: packed.leaves().filter((leaf) => !leaf.data.ground).map((leaf) => ({ id: leaf.data.id ?? "", ...rectOf(leaf) })),
    ground: ground ? rectOf(ground) : null,
  };
}
