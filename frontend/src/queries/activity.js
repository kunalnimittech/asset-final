import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";


export const activityQuery = () => queryOptions({ queryKey: ["activity"], queryFn: () => api("/activity"), staleTime: 30_000 });
