"use client";

import { useState } from "react";
import {
  createColumnHelper,
  createSortedRowModel,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
  useTable,
  type SortDirection,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon, LoaderCircleIcon, LockIcon } from "lucide-react";

import { Hint } from "@/components/hint";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Selection, SelectionUpdater, TargetView } from "@/hooks/use-cleaner";
import { CATEGORY_COLOR, CATEGORY_LABEL } from "@/lib/categories";
import { targetAction, targetAppearance, targetNote, targetSize } from "@/lib/target-status";

const features = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text },
});

const helper = createColumnHelper<typeof features, TargetView>();

const columns = helper.columns([
  helper.display({
    id: "select",
    header: ({ table }) => {
      const allMarked = table.getIsAllRowsSelected();
      const someMarked = table.getIsSomeRowsSelected();
      const canMark = table.getRowModel().rows.some((row) => row.getCanSelect());
      return (
        <Hint label={!canMark ? "Nada que possa ser marcado agora" : allMarked ? "Tirar todos os itens da limpeza" : "Marcar todos os itens para limpar"}>
          <Checkbox
            aria-label="Marcar todos os itens"
            disabled={!canMark}
            checked={allMarked ? true : someMarked ? "indeterminate" : false}
            onCheckedChange={(checked) => table.toggleAllRowsSelected(checked === true)}
          />
        </Hint>
      );
    },
    cell: ({ row }) => {
      const target = row.original;
      if (target.cleaning || target.analyzing) {
        return <LoaderCircleIcon aria-label="Em andamento" className="size-[1.125rem] animate-spin text-muted-foreground" />;
      }
      if (!target.eligible) {
        return <LockIcon aria-label="Não pode ser limpo agora" className="size-[1.125rem] p-px text-muted-foreground" />;
      }
      return (
        <Hint label={targetAction(target, row.getCanSelect())} side="left">
          <Checkbox
            aria-label={`Marcar ${target.label} para limpar`}
            disabled={!row.getCanSelect()}
            checked={row.getIsSelected()}
            onCheckedChange={(checked) => row.toggleSelected(checked === true)}
            onClick={(event) => event.stopPropagation()}
          />
        </Hint>
      );
    },
  }),
  helper.accessor("label", {
    id: "label",
    sortFn: "text",
    header: ({ column }) => (
      <SortButton sorted={column.getIsSorted()} onSort={(descending) => column.toggleSorting(descending)} label="Item" ascending="de A a Z" descending="de Z a A" />
    ),
    cell: ({ row }) => {
      const target = row.original;
      const note = targetNote(target);
      return (
        <div className="flex min-w-0 items-start gap-2.5">
          <Hint label={`Categoria: ${CATEGORY_LABEL[target.category]}`} side="left">
            <span tabIndex={-1} className="mt-[0.3125rem] size-2.5 shrink-0" style={{ background: CATEGORY_COLOR[target.category] }} />
          </Hint>
          <div className="min-w-0">
            <p className={`truncate font-medium ${targetAppearance(target) === "cleaned" ? "text-muted-foreground line-through" : ""}`}>{target.label}</p>
            {note ? <p className="truncate text-xs text-muted-foreground">{note}</p> : null}
          </div>
        </div>
      );
    },
  }),
  helper.accessor((target) => target.bytes ?? -1, {
    id: "bytes",
    header: ({ column }) => (
      <div className="flex justify-end">
        <SortButton
          sorted={column.getIsSorted()}
          onSort={(descending) => column.toggleSorting(descending)}
          label="Tamanho"
          ascending="do menor para o maior"
          descending="do maior para o menor"
        />
      </div>
    ),
    cell: ({ row }) => (
      <div className="text-right">
        <p className="whitespace-nowrap text-muted-foreground">{targetSize(row.original)}</p>
        <div aria-hidden className="mt-1.5 ml-auto h-0.5 w-full max-w-[6.5rem] bg-muted">
          <div
            className="ml-auto h-full transition-[width] duration-300 ease-out-expo"
            style={{ width: `${Math.max(row.original.share * 100, row.original.bytes ? 2 : 0)}%`, background: CATEGORY_COLOR[row.original.category] }}
          />
        </div>
      </div>
    ),
  }),
]);

interface SortButtonProps {
  sorted: false | SortDirection;
  /** Sorts by this column; `true` means descending. */
  onSort: (descending: boolean) => void;
  label: string;
  ascending: string;
  descending: string;
}

function SortButton({ sorted, onSort, label, ascending, descending }: SortButtonProps) {
  // Clicking flips the current direction, or starts descending on a column that is not sorted yet.
  const next = sorted === "desc" ? ascending : descending;
  const Icon = sorted === "asc" ? ArrowUpIcon : sorted === "desc" ? ArrowDownIcon : ArrowUpDownIcon;
  return (
    <Hint label={`Ordenar por ${label.toLowerCase()}, ${next}`}>
      <button
        type="button"
        onClick={() => onSort(sorted !== "desc")}
        className="-mx-1.5 flex items-center gap-1 rounded-[2px] px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[sorted=true]:text-foreground"
        data-sorted={sorted !== false}
      >
        {label}
        <Icon aria-hidden className="size-3.5" />
      </button>
    </Hint>
  );
}

interface TargetsTableProps {
  targets: TargetView[];
  selection: Selection;
  /** Rows can be marked and unmarked. False while scanning or cleaning. */
  interactive: boolean;
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
  onSelectionChange: (updater: SelectionUpdater) => void;
}

/** The precise list behind the map: same items, sortable, with the reason an item is locked. */
export function TargetsTable({ targets, selection, interactive, highlightedId, onHighlight, onSelectionChange }: TargetsTableProps) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "bytes", desc: true }]);

  const table = useTable({
    features,
    columns,
    data: targets,
    getRowId: (target) => target.id,
    state: { sorting, rowSelection: selection },
    onSortingChange: setSorting,
    onRowSelectionChange: onSelectionChange,
    enableRowSelection: (row) => interactive && row.original.eligible,
    enableSortingRemoval: false,
    enableMultiSort: false,
  });

  return (
    <Table className="table-fixed">
      <colgroup>
        <col className="w-11" />
        <col />
        <col className="w-[9rem]" />
      </colgroup>
      <TableHeader className="sticky top-0 z-10 bg-background">
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="border-b hover:bg-transparent">
            {group.headers.map((header) => (
              <TableHead key={header.id} className="h-9 px-0 first:pl-5 last:pr-5">
                <table.FlexRender header={header} />
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow
            key={row.id}
            data-highlighted={highlightedId === row.id}
            className="border-b border-border/60 transition-colors hover:bg-muted/60 data-[highlighted=true]:bg-muted"
            onPointerEnter={() => onHighlight(row.id)}
            onPointerLeave={() => onHighlight(null)}
            onClick={() => {
              if (row.getCanSelect()) row.toggleSelected();
            }}
          >
            {row.getAllCells().map((cell) => (
              <TableCell key={cell.id} className="px-0 py-2.5 align-top first:pl-5 last:pr-5">
                <table.FlexRender cell={cell} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
