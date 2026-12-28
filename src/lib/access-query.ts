import { queryOptions } from "@tanstack/react-query";

import { getAccess } from "./access.functions";

export const accessQuery = queryOptions({
  queryFn: async () => await getAccess(),
  queryKey: ["access"],
  staleTime: 60_000,
});
