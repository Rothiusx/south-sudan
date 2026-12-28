import { notFound } from "@tanstack/react-router";

/** For loaders: shows the "Not found" page instead of `null`. */
export const orNotFound = <T>(value: T | null): T => {
  if (value === null) {
    notFound({ throw: true });
    // `notFound` always throws here, but its type doesn't say so.
    throw new Error("Unreachable");
  }
  return value;
};
