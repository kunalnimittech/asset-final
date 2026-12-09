import { api } from "../lib/api";

// Who we call when something breaks (backend: /api/repair-contacts).

export const repairContactsQuery = { queryKey: ["repair-contacts"], queryFn: () => api("/repair-contacts"), staleTime: 5 * 60_000 };

/** The three kinds of outside repair contact, and what each one is for. */
export const KINDS = [
  { id: "company", label: "Brand service", hint: "The maker's own service — used while the item is under warranty" },
  { id: "official", label: "Authorised centre", hint: "An approved service centre, once the warranty has ended" },
  { id: "unofficial", label: "Local shop", hint: "A local repair shop, once the warranty has ended" },
];

export const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));

/** How a complaint is being fixed, as the repair panel and the timeline name it. */
export const ROUTE_LABEL = {
  internal: "In-house",
  warranty: "Brand service (warranty)",
  official: "Authorised centre",
  unofficial: "Local shop",
};
