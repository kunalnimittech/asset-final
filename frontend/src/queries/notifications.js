import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";


export const notificationsQuery = () =>
  queryOptions({
    queryKey: ["notifications"],
    queryFn: () => api("/notifications"),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
