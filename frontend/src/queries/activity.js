import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

/**
 * "Your recent activity" on the dashboard: strictly this person's own —
 * what they asked for, what they reported, the jobs handed to them, and the
 * things handed over to them, newest first (backend/src/modules/activity).
 */
export const activityQuery = () => queryOptions({ queryKey: ["activity"], queryFn: () => api("/activity"), staleTime: 30_000 });
