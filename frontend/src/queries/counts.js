import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";


export const countsQuery = () =>
  queryOptions({
    queryKey: ["counts"],
    queryFn: () => api("/counts"),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
