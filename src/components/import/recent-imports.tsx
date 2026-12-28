import { useMutation } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "#/components/ui/button";
import type { getRecentImports } from "#/lib/import/import.functions";
import { revertImport } from "#/lib/import/import.functions";
import { formatDateTime } from "#/lib/raid-date";

type RecentImport = Awaited<ReturnType<typeof getRecentImports>>[number];

const formatNames = { json: "JSON", player_export: "Player Export" };
const statusNames = {
  completed: null,
  pending: "Not finished",
  undone: "Undone",
};

export const describeCounts = (counts: Record<string, number>) => {
  const parts = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([name, count]) => `${count} ${name}`);
  return parts.length > 0 ? parts.join(", ") : "nothing changed";
};

const UndoButton = ({ importId }: { importId: number }) => {
  const [isAsking, setIsAsking] = useState(false);
  const router = useRouter();
  const undo = useMutation({
    mutationFn: async () => {
      await revertImport({ data: importId });
      await router.invalidate({ sync: true });
    },
  });

  if (!isAsking) {
    return (
      <Button
        onClick={() => {
          setIsAsking(true);
        }}
        size="sm"
        variant="outline"
      >
        Undo
      </Button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-sm">
        {undo.isError
          ? undo.error.message
          : "Remove the awards it added and bring back the ones it removed?"}
      </span>
      <Button
        disabled={undo.isPending}
        onClick={() => {
          undo.mutate();
        }}
        size="sm"
        variant="destructive"
      >
        Undo import
      </Button>
      <Button
        disabled={undo.isPending}
        onClick={() => {
          setIsAsking(false);
        }}
        size="sm"
        variant="outline"
      >
        Keep
      </Button>
    </span>
  );
};

export const RecentImports = ({
  canUndo,
  imports,
}: {
  canUndo: boolean;
  imports: RecentImport[];
}) => (
  <section className="mt-10">
    <h2 className="text-2xl">Recent imports</h2>
    {imports.length === 0 ? (
      <p className="text-muted-foreground mt-2">None yet.</p>
    ) : null}
    <ul className="panel divide-border/60 mt-3 divide-y empty:hidden">
      {imports.map(({ counts, createdAt, createdBy, format, id, status }) => (
        <li
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
          key={id}
        >
          <span>
            {formatDateTime(createdAt)}, {createdBy ?? "deleted user"}
            <span className="text-muted-foreground block text-sm">
              {[
                formatNames[format],
                describeCounts(counts),
                statusNames[status],
              ]
                .filter((part) => part !== null)
                .join(" · ")}
            </span>
          </span>
          {canUndo && status !== "undone" ? <UndoButton importId={id} /> : null}
        </li>
      ))}
    </ul>
  </section>
);
