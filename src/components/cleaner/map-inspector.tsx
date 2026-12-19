"use client";

import { Hint } from "@/components/hint";
import type { TargetView } from "@/hooks/use-cleaner";
import { CATEGORY_COLOR, CATEGORY_LABEL, CATEGORY_ORDER } from "@/lib/categories";
import type { Category } from "@/lib/cleaner-api";
import { formatBytes } from "@/lib/format";
import { targetNote, targetSize } from "@/lib/target-status";

interface MapInspectorProps {
  targets: TargetView[];
  /** The item under the pointer or the keyboard focus, if any. */
  highlighted: TargetView | null;
  interactive: boolean;
  onToggleCategory: (category: Category) => void;
}

/** The strip under the map: explains the item being pointed at, or works as the map legend. */
export function MapInspector({ targets, highlighted, interactive, onToggleCategory }: MapInspectorProps) {
  return (
    <div className="@container flex h-[5.5rem] shrink-0 items-center border-t px-5">
      {highlighted ? (
        <ItemDetails key={highlighted.id} target={highlighted} />
      ) : (
        <Legend targets={targets} interactive={interactive} onToggleCategory={onToggleCategory} />
      )}
    </div>
  );
}

function ItemDetails({ target }: { target: TargetView }) {
  const note = targetNote(target);
  return (
    <div className="flex min-w-0 animate-in items-start gap-3 duration-200 fade-in motion-reduce:animate-none">
      <span aria-hidden className="mt-1 size-3 shrink-0" style={{ background: CATEGORY_COLOR[target.category] }} />
      <div className="min-w-0">
        <p className="flex items-baseline gap-2">
          <span className="truncate font-semibold">{target.label}</span>
          <span className="shrink-0 text-muted-foreground">{targetSize(target)}</span>
          {note ? <span className="truncate text-muted-foreground">· {note}</span> : null}
        </p>
        <p className="mt-0.5 line-clamp-2 max-w-[78ch] text-[0.8125rem] leading-snug text-pretty text-muted-foreground">
          {target.description}
        </p>
      </div>
    </div>
  );
}

interface LegendProps {
  targets: TargetView[];
  interactive: boolean;
  onToggleCategory: (category: Category) => void;
}

function Legend({ targets, interactive, onToggleCategory }: LegendProps) {
  const categories = CATEGORY_ORDER.map((category) => {
    const items = targets.filter((target) => target.category === category);
    const eligible = items.filter((target) => target.eligible);
    return {
      category,
      bytes: items.reduce((sum, target) => sum + (target.bytes ?? 0), 0),
      count: items.length,
      canToggle: interactive && eligible.length > 0,
      allMarked: eligible.length > 0 && eligible.every((target) => target.selected),
    };
  }).filter((entry) => entry.count > 0);

  if (categories.length === 0) {
    return <p className="text-sm text-muted-foreground">As categorias encontradas aparecem aqui, com o espaço que cada uma ocupa.</p>;
  }

  return (
    <ul className="grid w-full max-w-[44rem] animate-in grid-cols-3 gap-x-1 duration-200 fade-in motion-reduce:animate-none">
      {categories.map(({ category, bytes, canToggle, allMarked }) => {
        const name = CATEGORY_LABEL[category];
        const hint = !canToggle
          ? `${name}: nada que possa ser marcado agora`
          : allMarked
            ? `Tirar da limpeza tudo de ${name}`
            : `Marcar para limpar tudo de ${name}`;
        return (
          <li key={category}>
            <Hint label={hint}>
              <button
                type="button"
                aria-disabled={!canToggle}
                onClick={() => {
                  if (canToggle) onToggleCategory(category);
                }}
                className="flex w-full min-w-0 items-center gap-2 rounded-[2px] px-2 py-1.5 text-left text-[0.8125rem] transition-colors hover:bg-muted aria-disabled:cursor-default aria-disabled:hover:bg-transparent"
              >
                <span aria-hidden className="size-3 shrink-0" style={{ background: CATEGORY_COLOR[category] }} />
                <span className="truncate font-medium">{name}</span>
                <span className="hidden shrink-0 text-muted-foreground @[36rem]:inline">{formatBytes(bytes)}</span>
              </button>
            </Hint>
          </li>
        );
      })}
    </ul>
  );
}
