/** Something is wrong with the pasted text. The message is shown to the user. */
export class ImportTextError extends Error {
  override name = "ImportTextError";
}
