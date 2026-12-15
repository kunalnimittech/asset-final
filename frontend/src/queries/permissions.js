import { api } from "../lib/api";




export const permissionCatalogQuery = { queryKey: ["permissions", "catalog"], queryFn: () => api("/permissions"), staleTime: 60 * 60_000 };


export const userPermissionsQuery = (id) => ({ queryKey: ["permissions", "user", id], queryFn: () => api(`/permissions/users/${id}`) });


export function overrideCounts(person) {
  const now = Date.now();
  const live = (person.permissions ?? []).filter((o) => !o.expiresAt || new Date(o.expiresAt).getTime() > now);
  return { added: live.filter((o) => o.effect === "grant").length, removed: live.filter((o) => o.effect === "revoke").length };
}
