import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

// Work orders (backend/src/modules/work-orders): the job, not the complaint.
// A complaint is what somebody reported; a work order is what somebody was
// told to do about it. The server only ever sends back what the viewer may
// see, so these need no filtering of their own.

export const workOrdersQuery = () => queryOptions({ queryKey: ["work-orders"], queryFn: () => api("/work-orders"), staleTime: 30_000 });

export const workOrderQuery = (id) => queryOptions({ queryKey: ["work-orders", String(id)], queryFn: () => api(`/work-orders/${id}`), staleTime: 30_000 });

// Mirrors work-order.service.js.
export const STATUSES = ["Open", "In progress", "On hold", "Done", "Cancelled"];
/** Still somebody's problem. */
export const LIVE = ["Open", "In progress", "On hold"];
// Tones the app already uses (lib/format.js statusTone): wait, busy, ok, bad, muted.
export const STATUS_TONE = { Open: "wait", "In progress": "busy", "On hold": "muted", Done: "ok", Cancelled: "muted" };
export const KIND_LABEL = { repair: "Repair", maintenance: "Servicing" };
export const ROUTE_LABEL = {
  internal: "In-house",
  warranty: "Brand service",
  official: "Authorised centre",
  unofficial: "Local shop",
};
/** The longer form, for a sentence. */
export const ROUTE_SENTENCE = {
  internal: "someone in-house",
  warranty: "the brand's service, under warranty",
  official: "an authorised service centre",
  unofficial: "a local repair shop",
};
/** Which kind of repair contact each route needs (matches the backend). */
export const ROUTE_KIND = { warranty: "company", official: "official", unofficial: "unofficial" };
