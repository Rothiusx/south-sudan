/** For comparing names: ignores case, extra spaces and how accents are typed. */
export const toNameKey = (name: string) =>
  name.trim().replaceAll(/\s+/gu, " ").normalize("NFC").toLowerCase();
