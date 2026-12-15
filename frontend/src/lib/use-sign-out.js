import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { sessionQuery } from "../queries/session";


export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async () => {
      const { authClient } = await import("./auth-client");
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.message || "Could not sign out");
    },
    onSuccess: async () => {
      queryClient.setQueryData(sessionQuery().queryKey, null);
      
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
      await navigate({ to: "/login", search: { redirect: "/dashboard" }, replace: true });
    },
  });
}
