import { createFileRoute } from "@tanstack/react-router";

import { AwardList } from "#/components/loot/award-list";
import { ItemSlot } from "#/components/loot/item-link";
import { MissedList } from "#/components/loot/missed-list";
import { PageHeader } from "#/components/page-header";
import { getItem } from "#/lib/loot/loot.functions";
import { orNotFound } from "#/lib/or-not-found";
import { getScene, rankInstances } from "#/lib/raid-scene";

const ItemPage = () => {
  const { awards, item, missed } = Route.useLoaderData();
  return (
    <>
      <PageHeader
        scene={getScene(rankInstances(awards)[0])}
        title={
          <ItemSlot className="[--slot:3.5rem]" item={item}>
            <span className="text-foreground font-sans text-sm font-normal [font-variation-settings:normal]">
              {[...new Set([item.type, item.slot])]
                .filter((part) => part !== null && part !== "")
                .join(", ")}
            </span>
          </ItemSlot>
        }
      />
      <section className="panel">
        <h2 className="border-b px-4 py-3 text-lg">Who got it</h2>
        <AwardList awards={awards} subject="item" />
      </section>
      <section className="panel mt-6 p-4">
        <h2 className="mb-1 text-lg">Wanted it and still hasn’t</h2>
        <MissedList missed={missed} show="character" />
      </section>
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
