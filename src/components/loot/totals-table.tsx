import { Link } from "@tanstack/react-router";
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
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight } from "lucide-react";
import { useMemo } from "react";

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
        <span className="flex items-center gap-1">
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
          <Link
            className={row.depth > 0 ? "pl-8" : undefined}
            params={{ playerId: String(row.original.playerId) }}
            style={{ color: getClassColor(row.original.playerClass) }}
            to="/players/$playerId"
          >
            {row.original.name}
          </Link>
        </span>
      ),
      header: "Player",
      sortFn: "text",
    }),
    ...values
      .filter(({ countsAsLoot }) => countsAsLoot)
      .map(({ name }) =>
        helper.accessor(({ counts }) => counts.get(name) ?? 0, {
          header: name,
          id: `count-${name}`,
          sortDescFirst: true,
        })
      ),
    helper.accessor("total", { header: "Total", sortDescFirst: true }),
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

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-sm whitespace-nowrap tabular-nums">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr className="border-b" key={group.id}>
              {group.headers.map((header, index) => {
                const sorted = header.column.getIsSorted();
                return (
                  <th
                    aria-sort={sorted === false ? undefined : ariaSort[sorted]}
                    className={index === 0 ? "text-left" : "text-right"}
                    key={header.id}
                    scope="col"
                  >
                    <Button
                      className="px-2"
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
          {table.getRowModel().rows.map((row) => (
            <tr className="border-b" key={row.id}>
              {row.getAllCells().map((cell, index) => (
                <td
                  className={index === 0 ? "px-2 py-2" : "px-2 py-2 text-right"}
                  key={cell.id}
                >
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
