import { queryOptions } from "@tanstack/react-query";



export const sessionQuery = () =>
  queryOptions({
    queryKey: ["session"],
    queryFn: async () => {
      
      
      const { authClient } = await import("../lib/auth-client");
      const { data, error } = await authClient.getSession();
      if (error) throw new Error(authErrorMessage(error, "Could not check your session"));
      return data ?? null;
    },
    staleTime: 60_000,
    retry: false,
  });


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


export async function getSessionSafe(queryClient) {
  try {
    return await queryClient.ensureQueryData(sessionQuery());
  } catch {
    return null;
  }
}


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
