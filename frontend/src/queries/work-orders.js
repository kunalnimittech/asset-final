import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";






export const workOrdersQuery = () => queryOptions({ queryKey: ["work-orders"], queryFn: () => api("/work-orders"), staleTime: 30_000 });

export const workOrderQuery = (id) => queryOptions({ queryKey: ["work-orders", String(id)], queryFn: () => api(`/work-orders/${id}`), staleTime: 30_000 });


export const STATUSES = ["Open", "In progress", "On hold", "Done", "Cancelled"];

export const LIVE = ["Open", "In progress", "On hold"];

export const STATUS_TONE = { Open: "wait", "In progress": "busy", "On hold": "muted", Done: "ok", Cancelled: "muted" };
export const KIND_LABEL = { repair: "Repair", maintenance: "Servicing" };
export const ROUTE_LABEL = {
  internal: "In-house",
  warranty: "Brand service",
  official: "Authorised centre",
  unofficial: "Local shop",
};

export const ROUTE_SENTENCE = {
  internal: "someone in-house",
  warranty: "the brand's service, under warranty",
  official: "an authorised service centre",
  unofficial: "a local repair shop",
};

export const ROUTE_KIND = { warranty: "company", official: "official", unofficial: "unofficial" };
