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
