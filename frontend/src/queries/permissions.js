import { api } from "../lib/api";

// Setup → Users → a person's permissions (backend: /api/permissions).

/** Every permission and each role's defaults. Changes only with a deploy. */
export const permissionCatalogQuery = { queryKey: ["permissions", "catalog"], queryFn: () => api("/permissions"), staleTime: 60 * 60_000 };

/** One person: what they have, where it comes from, recent changes. */
export const userPermissionsQuery = (id) => ({ queryKey: ["permissions", "user", id], queryFn: () => api(`/permissions/users/${id}`) });

/** "+2 −1": what an admin changed for this person (from the users list), ignoring expired changes. */
export function overrideCounts(person) {
  const now = Date.now();
  const live = (person.permissions ?? []).filter((o) => !o.expiresAt || new Date(o.expiresAt).getTime() > now);
  return { added: live.filter((o) => o.effect === "grant").length, removed: live.filter((o) => o.effect === "revoke").length };
}
