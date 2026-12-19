import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";


export const calendarQuery = (from, to) =>
  queryOptions({
    queryKey: ["maintenance", "calendar", from, to],
    queryFn: () => api(`/maintenance/calendar?from=${from}&to=${to}`),
    staleTime: 30_000,
  });


export const pmOverviewQuery = () =>
  queryOptions({ queryKey: ["maintenance", "overview"], queryFn: () => api("/maintenance/overview"), staleTime: 30_000 });


export const pmPlansQuery = () =>
  queryOptions({ queryKey: ["maintenance", "plans"], queryFn: () => api("/maintenance"), staleTime: 30_000 });


export const pmPlanQuery = (id) =>
  queryOptions({ queryKey: ["maintenance", "plan", String(id)], queryFn: () => api(`/maintenance/${id}`), staleTime: 30_000 });


export const pmExpiringQuery = () =>
  queryOptions({ queryKey: ["maintenance", "expiring"], queryFn: () => api("/maintenance/expiring"), staleTime: 60_000 });


export const pmForAssetQuery = (assetId) =>
  queryOptions({ queryKey: ["maintenance", "asset", String(assetId)], queryFn: () => api(`/maintenance/asset/${assetId}`), staleTime: 30_000 });
