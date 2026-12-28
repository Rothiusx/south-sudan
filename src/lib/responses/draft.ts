import { z } from "zod";

import { defaultResponses } from "#/config/responses";
import { toNameKey } from "#/lib/name-key";

import type { ResponseValue } from "./resolve";

export const buttonNameSchema = z.string().trim().min(1).max(100);

const hasDuplicates = (names: string[]) =>
  new Set(names.map(toNameKey)).size !== names.length;

/** All values as they should be after saving, in order. */
export const responseDraftSchema = z.object({
  /** Values that were merged, by ID, into the value with this name. */
  merged: z.array(z.object({ from: z.number().int(), into: z.string() })),
  values: z
    .array(
      z.object({
        color: z.string().regex(/^#[\da-f]{6}$/iu),
        countsAsLoot: z.boolean(),
        /** Null for a new value. */
        id: z.number().int().nullable(),
        name: z.string().trim().min(1, "Every value needs a name.").max(50),
        names: z.array(buttonNameSchema).max(100),
        visibleTo: z.enum(["members", "officers"]),
      })
    )
    .min(1, "Keep at least one value.")
    .max(30)
    .refine((values) => !hasDuplicates(values.map(({ name }) => name)), {
      error: "Two values have the same name.",
    })
    .refine((values) => !hasDuplicates(values.flatMap(({ names }) => names)), {
      error: "A button name can only belong to one value.",
    }),
});

export type ResponseDraft = z.infer<typeof responseDraftSchema>;

/** A value while it's being edited. New ones don't have an ID yet. */
export interface DraftValue extends Omit<ResponseValue, "id"> {
  id: number | null;
  key: string;
}

export interface EditedResponses {
  /** Keys of merged values, and the key they were merged into. */
  merged: ReadonlyMap<string, string>;
  values: DraftValue[];
}

/** How often names and corrections are used by awards. */
export interface ResponseUsage {
  corrected: { count: number; valueId: number }[];
  names: { count: number; name: string }[];
}

const toKey = (id: number) => `value-${id}`;

export const startEditing = (values: ResponseValue[]): EditedResponses => ({
  merged: new Map(),
  values: values.map((value) => ({ ...value, key: toKey(value.id) })),
});

/** The values from the config file. Keeps the ID of values that still exist. */
export const getDefaultDraft = (current: ResponseValue[]): EditedResponses => {
  const ids = new Map(current.map(({ id, name }) => [toNameKey(name), id]));
  return {
    merged: new Map(),
    values: defaultResponses.map((value) => {
      const id = ids.get(toNameKey(value.name)) ?? null;
      return { ...value, id, key: id === null ? value.name : toKey(id) };
    }),
  };
};

export const toDraft = ({ merged, values }: EditedResponses): ResponseDraft => {
  const byKey = new Map(values.map((value) => [value.key, value]));
  return {
    merged: [...merged].flatMap(([from, into]) => {
      const target = byKey.get(into);
      return target
        ? [{ from: Number(from.replace("value-", "")), into: target.name }]
        : [];
    }),
    values: values.map(({ key: _key, ...value }) => value),
  };
};

export const updateValue = (
  edited: EditedResponses,
  key: string,
  changes: Partial<Omit<DraftValue, "id" | "key">>
): EditedResponses => ({
  ...edited,
  values: edited.values.map((value) =>
    value.key === key ? { ...value, ...changes } : value
  ),
});

export const findOwner = ({ values }: EditedResponses, name: string) =>
  values.find(({ names }) =>
    names.some((owned) => toNameKey(owned) === toNameKey(name))
  );

export const removeName = (
  edited: EditedResponses,
  name: string
): EditedResponses => ({
  ...edited,
  values: edited.values.map((value) => ({
    ...value,
    names: value.names.filter((owned) => toNameKey(owned) !== toNameKey(name)),
  })),
});

/** Adds a name to a value, and takes it away from the one that had it. */
export const assignName = (
  edited: EditedResponses,
  key: string,
  name: string
) => {
  const without = removeName(edited, name);
  const target = without.values.find((value) => value.key === key);
  return target
    ? updateValue(without, key, { names: [...target.names, name.trim()] })
    : edited;
};

export const addValue = (
  edited: EditedResponses,
  name: string
): EditedResponses => {
  const key = `new-${crypto.randomUUID()}`;
  const value: DraftValue = {
    color: "#f472b6",
    countsAsLoot: true,
    id: null,
    key,
    name: name.trim(),
    names: [],
    visibleTo: "members",
  };
  const added = { ...edited, values: [...edited.values, value] };
  return findOwner(edited, name) ? added : assignName(added, key, name);
};

export const removeValue = (
  edited: EditedResponses,
  key: string
): EditedResponses => ({
  ...edited,
  values: edited.values.filter((value) => value.key !== key),
});

export const mergeValue = (
  edited: EditedResponses,
  from: string,
  into: string
): EditedResponses => {
  const source = edited.values.find(({ key }) => key === from);
  const target = edited.values.find(({ key }) => key === into);
  if (!source || !target || source === target) {
    return edited;
  }
  const { values } = updateValue(removeValue(edited, from), into, {
    names: [...target.names, ...source.names],
  });
  const merged = new Map(
    [...edited.merged].map(([key, old]) => [key, old === from ? into : old])
  );
  if (source.id !== null) {
    merged.set(from, into);
  }
  return { merged, values };
};

export const moveValue = (
  edited: EditedResponses,
  key: string,
  offset: -1 | 1
): EditedResponses => {
  const from = edited.values.findIndex((value) => value.key === key);
  const value = edited.values[from];
  const to = from + offset;
  if (!value || to < 0 || to >= edited.values.length) {
    return edited;
  }
  return {
    ...edited,
    values: edited.values.toSpliced(from, 1).toSpliced(to, 0, value),
  };
};

/** How many awards have each value, by its ID. */
export const countUses = (values: ResponseValue[], usage: ResponseUsage) => {
  const edited = startEditing(values);
  return new Map(
    values.map(({ id }) => {
      const byName = usage.names
        .filter(({ name }) => findOwner(edited, name)?.id === id)
        .map(({ count }) => count);
      const byCorrection = usage.corrected
        .filter(({ valueId }) => valueId === id)
        .map(({ count }) => count);
      return [
        id,
        [...byName, ...byCorrection].reduce((sum, count) => sum + count, 0),
      ];
    })
  );
};

/** How awards with this value show up. Unknown ones are visible, but don't count. */
const describeOutcome = (value: DraftValue | undefined) => ({
  isCounted: value?.countsAsLoot ?? false,
  isVisible: value?.visibleTo !== "officers",
  key: value?.key,
  name: value?.name ?? "Unknown",
});

/** What saving does to awards, such as "9 awards change from Unknown to OS". */
export const describeEffects = (
  current: ResponseValue[],
  edited: EditedResponses,
  usage: ResponseUsage
): string[] => {
  const started = startEditing(current);
  const byKey = new Map(edited.values.map((value) => [value.key, value]));
  const uses = [
    ...usage.names.map(({ count, name }) => ({
      count,
      from: findOwner(started, name),
      to: findOwner(edited, name),
    })),
    ...usage.corrected.map(({ count, valueId }) => {
      const key = toKey(valueId);
      return {
        count,
        from: started.values.find(({ id }) => id === valueId),
        to: byKey.get(edited.merged.get(key) ?? key),
      };
    }),
  ];

  // Counted per sentence, split after the verb because "1 award" needs an s.
  const effects = new Map<
    string,
    { count: number; rest: string; verb: string }
  >();
  const add = (count: number, verb: string, rest: string) => {
    const key = `${verb} ${rest}`;
    const total = (effects.get(key)?.count ?? 0) + count;
    effects.set(key, { count: total, rest, verb });
  };
  for (const { count, from, to } of uses) {
    const [before, after] = [describeOutcome(from), describeOutcome(to)];
    if (before.key !== after.key) {
      add(count, "change", `from ${before.name} to ${after.name}`);
    }
    if (before.isVisible !== after.isVisible) {
      add(
        count,
        after.isVisible ? "start" : "stop",
        "being visible to members"
      );
    }
    if (before.isCounted !== after.isCounted) {
      add(count, after.isCounted ? "start" : "stop", "counting as loot");
    }
  }
  return [...effects.values()].map(({ count, rest, verb }) =>
    count === 1 ? `1 award ${verb}s ${rest}` : `${count} awards ${verb} ${rest}`
  );
};
