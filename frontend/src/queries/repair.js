import { api } from "../lib/api";



export const repairContactsQuery = { queryKey: ["repair-contacts"], queryFn: () => api("/repair-contacts"), staleTime: 5 * 60_000 };


export const KINDS = [
  { id: "company", label: "Brand service", hint: "The maker's own service — used while the item is under warranty" },
  { id: "official", label: "Authorised centre", hint: "An approved service centre, once the warranty has ended" },
  { id: "unofficial", label: "Local shop", hint: "A local repair shop, once the warranty has ended" },
];

export const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));


export const ROUTE_LABEL = {
  internal: "In-house",
  warranty: "Brand service (warranty)",
  official: "Authorised centre",
  unofficial: "Local shop",
};
