import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";




export const productsQuery = () =>
  queryOptions({ queryKey: ["products"], queryFn: () => api("/products"), staleTime: 10 * 60_000 });

export const requestsQuery = () =>
  queryOptions({ queryKey: ["requests"], queryFn: () => api("/requests"), staleTime: 30_000 });

export const requestQuery = (id) =>
  queryOptions({ queryKey: ["requests", String(id)], queryFn: () => api(`/requests/${id}`), staleTime: 30_000 });


export const reviewQuery = () =>
  queryOptions({ queryKey: ["requests", "review"], queryFn: () => api("/requests/review"), staleTime: 30_000 });


export const stockQueueQuery = () =>
  queryOptions({ queryKey: ["requests", "stock-queue"], queryFn: () => api("/requests/stock-queue"), staleTime: 30_000 });


export const categoriesQuery = () =>
  queryOptions({ queryKey: ["products", "categories"], queryFn: () => api("/products/categories"), staleTime: 10 * 60_000 });
