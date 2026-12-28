export interface ItemReference {
  /** Null when the export only had the name. */
  id: number | null;
  name: string;
}

/** Reads replaced gear, which is an item link or just "[Name]". */
export const parseItemReference = (text: string | null): ItemReference[] => {
  const name = /\[(?<name>[^\]]+)\]/u.exec(text ?? "")?.groups?.name;
  if (name === undefined) {
    return [];
  }
  const id = /Hitem:(?<id>\d+)/u.exec(text ?? "")?.groups?.id;
  return [{ id: id === undefined ? null : Number(id), name }];
};
