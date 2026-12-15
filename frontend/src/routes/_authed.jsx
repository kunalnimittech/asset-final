import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSessionSafe, permissionsQuery } from "../queries/session";
import { AppShell } from "../features/app/AppShell";
import { pageTitleFor } from "../lib/access";
import { pageHead } from "../lib/seo";



export const Route = createFileRoute("/_authed")({
  
  head: ({ matches }) => pageHead({ title: pageTitleFor(matches.at(-1)?.pathname ?? ""), index: false }),
  beforeLoad: async ({ context, location }) => {
    const session = await getSessionSafe(context.queryClient);
    if (!session) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
    
    
    
    const permissions = await context.queryClient
      .fetchQuery(permissionsQuery())
      .catch(() => context.queryClient.getQueryData(permissionsQuery().queryKey) ?? []);
    return { user: { ...session.user, permissions } };
  },
  component: AppShell,
});
