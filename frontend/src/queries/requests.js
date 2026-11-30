import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

// Server data for the request flow. The backend caches these in Redis; here
// React Query keeps them for the session so moving between pages is instant.

export const productsQuery = () =>
  queryOptions({ queryKey: ["products"], queryFn: () => api("/products"), staleTime: 10 * 60_000 });

export const requestsQuery = () =>
  queryOptions({ queryKey: ["requests"], queryFn: () => api("/requests"), staleTime: 30_000 });

export const requestQuery = (id) =>
  queryOptions({ queryKey: ["requests", String(id)], queryFn: () => api(`/requests/${id}`), staleTime: 30_000 });

/** Requests an admin sent to me to review (I'm their manager). */
export const reviewQuery = () =>
  queryOptions({ queryKey: ["requests", "review"], queryFn: () => api("/requests/review"), staleTime: 30_000 });

/** Lines a manager asked the asset manager to get stock for. */
export const stockQueueQuery = () =>
  queryOptions({ queryKey: ["requests", "stock-queue"], queryFn: () => api("/requests/stock-queue"), staleTime: 30_000 });
