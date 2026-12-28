import { Link } from "@tanstack/react-router";
import type { Row } from "@tanstack/react-table";
import {
  createColumnHelper,
  createExpandedRowModel,
  createSortedRowModel,
  flexRender,
  rowExpandingFeature,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { cn } from "cn";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight } from "lucide-react";
import { useMemo } from "react";

import { ClassIcon } from "#/components/class-icon";
import { Button } from "#/components/ui/button";
import type { Loot } from "#/lib/loot/loot.server";
import type { TotalsRow } from "#/lib/loot/totals";
import { getPlayerTotals } from "#/lib/loot/totals";
import { getClassColor } from "#/lib/player-class";
import { formatRaidDate } from "#/lib/raid-date";

const features = tableFeatures({
  expandedRowModel: createExpandedRowModel(),
  rowExpandingFeature,
  rowSortingFeature,
  sortFns: { text: sortFn_text },
  sortedRowModel: createSortedRowModel(),
});

const helper = createColumnHelper<typeof features, TotalsRow>();
const initialState = { sorting: [{ desc: true, id: "total" }] };

const createColumns = (values: Loot["values"]) => {
  const bigUpgrades = values
    .filter(({ isBigUpgrade }) => isBigUpgrade)
    .map(({ name }) => name);
  return helper.columns([
    helper.accessor("name", {
      cell: ({ row }) => (
        <span className="flex items-center gap-2">
          <ClassIcon
            className={row.depth > 0 ? "ml-6" : undefined}
            playerClass={row.original.playerClass}
          />
          <Link
            className="font-medium underline-offset-4 hover:underline"
            params={{ playerId: String(row.original.playerId) }}
            style={{ color: getClassColor(row.original.playerClass) }}
            to="/players/$playerId"
          >
            {row.original.name}
          </Link>
          {row.getCanExpand() ? (
            <Button
              aria-expanded={row.getIsExpanded()}
              aria-label={`Characters of ${row.original.name}`}
              onClick={row.getToggleExpandedHandler()}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              {row.getIsExpanded() ? <ChevronDown /> : <ChevronRight />}
            </Button>
          ) : null}
        </span>
      ),
      header: "Player",
      sortFn: "text",
    }),
    helper.accessor("total", { header: "Total", sortDescFirst: true }),
    ...values
      .filter(({ countsAsLoot }) => countsAsLoot)
      .map(({ color, name }) =>
        helper.accessor(({ counts }) => counts.get(name) ?? 0, {
          header: () => (
            <span className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-2 rounded-full"
                style={{ backgroundColor: color }}
              />
              {name}
            </span>
          ),
          id: `count-${name}`,
          sortDescFirst: true,
        })
      ),
    helper.accessor("attended", {
      cell: ({ getValue }) => getValue() ?? "Not recorded",
      header: "Raids",
      sortDescFirst: true,
      sortUndefined: "last",
    }),
    helper.accessor("bigUpgradesPerRaid", {
      cell: ({ getValue }) => getValue()?.toFixed(1) ?? "–",
      header: `${bigUpgrades.join(" + ")} per raid`,
      sortDescFirst: true,
      sortUndefined: "last",
    }),
    helper.accessor("lastBigUpgrade", {
      cell: ({ getValue }) => {
        const date = getValue();
        return date === undefined ? "Never" : formatRaidDate(date);
      },
      header: `Last ${bigUpgrades.join(" or ")}`,
      sortDescFirst: true,
      sortFn: "text",
      sortUndefined: "last",
    }),
  ]);
};

const columnsWithoutLength = new Set(["name", "lastBigUpgrade"]);

/** How long a row's bar is. Names and dates have no length, so the total is. */
const getAmount = (row: Row<typeof features, TotalsRow>, columnId: string) => {
  if (columnsWithoutLength.has(columnId)) {
    return row.original.total;
  }
  const value = row.getValue(columnId);
  return typeof value === "number" ? value : 0;
};

const getBarStyle = (playerClass: string | null, share: number) => {
  const color = getClassColor(playerClass) ?? "var(--muted-foreground)";
  return {
    background: `linear-gradient(to right, color-mix(in oklab, ${color} 12%, transparent), color-mix(in oklab, ${color} 34%, transparent))`,
    borderColor: color,
    // On a phone the table is wider than what's visible (100cqw).
    width: share > 0 ? `min(${share * 100}%, ${share * 100}cqw)` : 0,
  };
};

const ariaSort = { asc: "ascending", desc: "descending" } as const;

export const TotalsTable = ({ loot }: { loot: Loot }) => {
  const columns = useMemo(() => createColumns(loot.values), [loot.values]);
  const data = useMemo(() => getPlayerTotals(loot), [loot]);
  const table = useTable({
    columns,
    data,
    enableSortingRemoval: false,
    features,
    getRowId: ({ id }) => id,
    getSubRows: ({ characters }) => characters,
    initialState,
  });

  const { rows } = table.getRowModel();
  const sortedBy = table.state.sorting[0]?.id ?? "total";
  const most = Math.max(...rows.map((row) => getAmount(row, sortedBy)));

  return (
    <div className="panel @container mt-4 overflow-x-auto">
      <table className="w-full text-sm whitespace-nowrap tabular-nums">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr className="border-b" key={group.id}>
              {group.headers.map((header, index) => {
                const sorted = header.column.getIsSorted();
                return (
                  <th
                    aria-sort={sorted === false ? undefined : ariaSort[sorted]}
                    className={
                      index === 0 ? "px-1 py-1 text-left" : "py-1 text-right"
                    }
                    key={header.id}
                    scope="col"
                  >
                    <Button
                      className={
                        sorted === false
                          ? "text-muted-foreground px-2"
                          : "text-gold px-2"
                      }
                      onClick={header.column.getToggleSortingHandler()}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <table.FlexRender header={header} />
                      {sorted === "asc" ? <ArrowUp /> : null}
                      {sorted === "desc" ? <ArrowDown /> : null}
                    </Button>
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              className="border-border/50 relative isolate border-b last:border-b-0"
              key={row.id}
            >
              {row.getAllCells().map((cell, index) => (
                <td
                  className={cn(
                    "px-3 py-2",
                    index > 0 && "text-right",
                    cell.getValue() === 0 && "text-muted-foreground/60"
                  )}
                  key={cell.id}
                >
                  {index === 0 ? (
                    <span
                      aria-hidden
                      className="absolute inset-y-0.5 left-0 -z-10 rounded-r-sm border-r-2 transition-[width] duration-500 ease-out motion-reduce:transition-none"
                      style={getBarStyle(
                        row.original.playerClass,
                        getAmount(row, sortedBy) / most
                      )}
                    />
                  ) : null}
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
