import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

/**
 * The number beside each menu item: how many things are waiting on you.
 * Keyed by module key (approvals, review, complaints, inventory), so the
 * sidebar reads it straight off. Refreshed every minute and on tab focus.
 */
export const countsQuery = () =>
  queryOptions({
    queryKey: ["counts"],
    queryFn: () => api("/counts"),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
