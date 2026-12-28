import { QueryClient } from "@tanstack/react-query";

export const getContext = () => ({ queryClient: new QueryClient() });
