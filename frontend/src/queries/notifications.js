import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

/**
 * The bell: this person's recent notifications and how many are unread.
 * Asked again every minute and whenever the tab comes back, so something
 * raised on another screen shows up without a reload.
 */
export const notificationsQuery = () =>
  queryOptions({
    queryKey: ["notifications"],
    queryFn: () => api("/notifications"),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
