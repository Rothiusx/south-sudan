import { useId } from "react";

import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { NativeSelect } from "#/components/ui/native-select";
import type { LootSearch } from "#/lib/loot/filter";
import { getItemType } from "#/lib/loot/filter";
import type { Loot } from "#/lib/loot/loot.server";
import { formatClass } from "#/lib/player-class";

interface Option {
  label: string;
  value: string;
}

const toOptions = (
  values: (string | null)[],
  getLabel = (value: string) => value
): Option[] =>
  [...new Set(values)]
    .filter((value) => value !== null)
    .map((value) => ({ label: getLabel(value), value }))
    .toSorted((a, b) => a.label.localeCompare(b.label));

const FilterSelect = ({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: string | undefined) => void;
  options: Option[];
  value: string | undefined;
}) => {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id}>{label}</label>
      <NativeSelect
        id={id}
        onChange={(event) => {
          onChange(event.target.value || undefined);
        }}
        value={value ?? ""}
      >
        <option value="">All</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
};

export const LootFilters = ({
  canShowHidden,
  loot: { awards, characters },
  onChange,
  onClear,
  search,
}: {
  canShowHidden: boolean;
  loot: Loot;
  onChange: (changes: LootSearch) => void;
  onClear: () => void;
  search: LootSearch;
}) => {
  const id = useId();
  const playerNames = new Map(
    characters.map(({ player, playerId }) => [String(playerId), player])
  );

  return (
    <div className="panel grid grid-cols-2 items-end gap-3 p-4 text-sm backdrop-blur-sm sm:grid-cols-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-item`}>Item</label>
        <Input
          id={`${id}-item`}
          onChange={(event) => {
            onChange({ item: event.target.value || undefined });
          }}
          placeholder="Part of the name"
          type="search"
          value={search.item ?? ""}
        />
      </div>
      <FilterSelect
        label="Player"
        onChange={(value) => {
          onChange({ player: value === undefined ? undefined : Number(value) });
        }}
        options={toOptions(
          [...playerNames.keys()],
          (value) => playerNames.get(value) ?? value
        )}
        value={search.player === undefined ? undefined : String(search.player)}
      />
      <FilterSelect
        label="Class"
        onChange={(playerClass) => {
          onChange({ playerClass });
        }}
        options={toOptions(
          awards.map(({ character }) => character.playerClass),
          formatClass
        )}
        value={search.playerClass}
      />
      <FilterSelect
        label="Response"
        onChange={(response) => {
          onChange({ response });
        }}
        options={toOptions(
          awards
            .filter(({ isHidden }) => !isHidden || search.showHidden === true)
            .map(({ response }) => response)
        )}
        value={search.response}
      />
      <FilterSelect
        label="Item type"
        onChange={(type) => {
          onChange({ type });
        }}
        options={toOptions(awards.map(getItemType))}
        value={search.type}
      />
      <FilterSelect
        label="Instance"
        onChange={(instance) => {
          onChange({ instance });
        }}
        options={toOptions(awards.map(({ instance }) => instance))}
        value={search.instance}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-from`}>From</label>
        <Input
          id={`${id}-from`}
          onChange={(event) => {
            onChange({ from: event.target.value || undefined });
          }}
          type="date"
          value={search.from ?? ""}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-to`}>To</label>
        <Input
          id={`${id}-to`}
          onChange={(event) => {
            onChange({ to: event.target.value || undefined });
          }}
          type="date"
          value={search.to ?? ""}
        />
      </div>
      <div className="col-span-full flex flex-wrap items-center gap-4">
        {canShowHidden ? (
          <label className="flex items-center gap-2">
            <input
              checked={search.showHidden === true}
              onChange={(event) => {
                onChange({ showHidden: event.target.checked || undefined });
              }}
              type="checkbox"
            />
            Show disenchants and awards without a request
          </label>
        ) : null}
        {Object.values(search).some((value) => value !== undefined) ? (
          <Button onClick={onClear} size="sm" type="button" variant="outline">
            Clear filters
          </Button>
        ) : null}
      </div>
    </div>
  );
};
