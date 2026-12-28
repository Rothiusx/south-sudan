import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { CharacterLink } from "#/components/loot/character-link";
import { CorrectionForm } from "#/components/loot/correction-form";
import { ItemLink } from "#/components/loot/item-link";
import { ResponseLabel } from "#/components/loot/response-label";
import { getAwardDetails } from "#/lib/loot/loot.functions";
import type { AwardDetails, LootAward } from "#/lib/loot/loot.server";

const describeContenders = ({
  contenderCount,
  contenderState,
}: Pick<LootAward, "contenderCount" | "contenderState">) => {
  if (contenderState === "hidden") {
    return "Details";
  }
  if (contenderState === "not-recorded") {
    return "Not recorded who else wanted this";
  }
  if (contenderCount === 0) {
    return "Nobody else wanted this";
  }
  return `${contenderCount} ${contenderCount === 1 ? "other" : "others"} wanted this`;
};

const formatVotes = (votes: number) =>
  `${votes} ${votes === 1 ? "vote" : "votes"}`;

/** Votes are only worth showing when there are any. */
const OfficerNotes = ({
  note,
  votes,
}: {
  note: string | null;
  votes: number | null;
}) => (
  <>
    {votes === null || votes === 0 ? null : (
      <span className="text-muted-foreground">{formatVotes(votes)}</span>
    )}
    {note === null || note === "" ? null : (
      <span className="text-muted-foreground w-full break-words">“{note}”</span>
    )}
  </>
);

const DetailsContent = ({
  award,
  details,
}: {
  award: LootAward;
  details: AwardDetails;
}) => {
  const { contenders, officer, recordedBoss } = details;
  return (
    <>
      {contenders.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {contenders.map(({ character, ilvl, roll, ...response }) => {
            const extra = officer?.contenders.find(
              ({ characterId }) => characterId === character.id
            );
            return (
              <li
                className="flex flex-wrap items-center gap-x-4 gap-y-1"
                key={character.id}
              >
                <CharacterLink character={character} />
                <ResponseLabel {...response} />
                {ilvl === null ? null : (
                  <span className="text-muted-foreground tabular-nums">
                    Item level {ilvl}
                  </span>
                )}
                {roll === null ? null : (
                  <span className="text-muted-foreground tabular-nums">
                    Roll {roll}
                  </span>
                )}
                {extra ? <OfficerNotes {...extra} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {award.replaced.length > 0 ? (
        <p>
          <span className="text-muted-foreground">Replaced: </span>
          {award.replaced.map((item, index) => (
            <span key={item.name}>
              {index > 0 ? ", " : null}
              <ItemLink item={item} />
            </span>
          ))}
        </p>
      ) : null}
      {recordedBoss === null ? null : (
        <p>
          <span className="text-muted-foreground">Recorded boss: </span>
          {recordedBoss}
        </p>
      )}
      {officer ? (
        <>
          <div className="flex flex-wrap gap-x-2 empty:hidden">
            <OfficerNotes note={officer.note} votes={officer.votes} />
          </div>
          <CorrectionForm awardId={award.id} details={officer} />
        </>
      ) : null}
    </>
  );
};

/** "Who else wanted it", loaded when it's opened. */
export const AwardAccordion = ({ award }: { award: LootAward }) => {
  const [isOpen, setIsOpen] = useState(false);
  const details = useQuery({
    enabled: isOpen,
    queryFn: async () => await getAwardDetails({ data: award.id }),
    queryKey: ["award", award.id],
    staleTime: 60_000,
  });

  return (
    <details
      className="text-sm"
      onToggle={(event) => {
        setIsOpen(event.currentTarget.open);
      }}
    >
      <summary className="text-muted-foreground hover:text-foreground w-fit cursor-pointer py-1">
        {describeContenders(award)}
      </summary>
      <div className="mt-1 mb-2 flex flex-col gap-3 border-l-2 pl-3">
        {details.isPending ? <p>Loading…</p> : null}
        {details.isError ? (
          <p className="text-destructive-foreground" role="alert">
            Not loaded. {details.error.message}
          </p>
        ) : null}
        {details.data === null ? (
          <p>This award doesn’t exist anymore.</p>
        ) : null}
        {details.data ? (
          <DetailsContent award={award} details={details.data} />
        ) : null}
      </div>
    </details>
  );
};
