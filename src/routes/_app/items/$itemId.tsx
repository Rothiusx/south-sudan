import { createFileRoute } from "@tanstack/react-router";

import { AwardList } from "#/components/loot/award-list";
import { ItemLink } from "#/components/loot/item-link";
import { MissedList } from "#/components/loot/missed-list";
import { getItem } from "#/lib/loot/loot.functions";
import { orNotFound } from "#/lib/or-not-found";

const ItemPage = () => {
  const { awards, item, missed } = Route.useLoaderData();
  return (
    <>
      <h1 className="text-xl font-semibold">
        <ItemLink item={item} />
      </h1>
      <p className="text-muted-foreground mt-1 text-sm">
        {[...new Set([item.type, item.slot])]
          .filter((part) => part !== null)
          .join(" · ")}
      </p>
      <h2 className="mt-6 border-b pb-2 font-semibold">Who got it</h2>
      <AwardList awards={awards} showDate />
      <h2 className="mt-8 mb-1 font-semibold">Wanted it and still hasn’t</h2>
      <MissedList missed={missed} show="character" />
    </>
  );
};

export const Route = createFileRoute("/_app/items/$itemId")({
  component: ItemPage,
  loader: async ({ params }) => {
    const id = Number(params.itemId);
    const item = Number.isSafeInteger(id) ? await getItem({ data: id }) : null;
    return orNotFound(item);
  },
});
