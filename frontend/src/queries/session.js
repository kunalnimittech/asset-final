import { queryOptions } from "@tanstack/react-query";

// The signed-in user lives in the React Query cache under ["session"].
// Value: { user, session } when signed in, null when signed out.
export const sessionQuery = () =>
  queryOptions({
    queryKey: ["session"],
    queryFn: async () => {
      // better-auth loads on first use, not with the page: it isn't needed to
      // paint anything, and leaving it out keeps the first download smaller.
      const { authClient } = await import("../lib/auth-client");
      const { data, error } = await authClient.getSession();
      if (error) throw new Error(authErrorMessage(error, "Could not check your session"));
      return data ?? null;
    },
    staleTime: 60_000,
    retry: false,
  });

/**
 * What the signed-in person may do: their role's permissions plus whatever an
 * admin gave or took away. Asked again on every page change (if older than
 * 10 s), every 30 s while the app is open and when the tab is focused (see
 * AppShell), so a change made in Setup shows up without signing out.
 */
export const permissionsQuery = () =>
  queryOptions({
    queryKey: ["session", "permissions"],
    queryFn: async () => {
      const { api } = await import("../lib/api");
      const me = await api("/users/me");
      return me?.permissions ?? [];
    },
    staleTime: 10_000,
    retry: false,
  });

/**
 * Read the session in a route guard. If the server can't be reached the
 * visitor is treated as signed out, so public pages (login, signup) still load
 * instead of crashing on a session error.
 */
export async function getSessionSafe(queryClient) {
  try {
    return await queryClient.ensureQueryData(sessionQuery());
  } catch {
    return null;
  }
}

/** A readable message for a better-auth error, including "server is down". */
export function authErrorMessage(error, fallback) {
  if (!error) return fallback;
  const status = error.status ?? 0;
  if (status === 0 || status >= 500) {
    return "Can't reach the server. Make sure the backend is running and try again.";
  }
  if (error.code === "INVALID_ORIGIN") {
    return "This address isn't allowed to sign in. Open the app at the URL set in CORS_ORIGIN.";
  }
  return error.message || fallback;
}
