import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSessionSafe, permissionsQuery } from "../queries/session";
import { AppShell } from "../features/app/AppShell";
import { pageTitleFor } from "../lib/access";
import { pageHead } from "../lib/seo";

// Pathless layout: every route inside src/routes/_authed/ requires sign-in and
// renders inside the app shell (sidebar + top bar), not the marketing site.
export const Route = createFileRoute("/_authed")({
  // The signed-in app is private: titled per page for the browser tab, never indexed.
  head: ({ matches }) => pageHead({ title: pageTitleFor(matches.at(-1)?.pathname ?? ""), index: false }),
  beforeLoad: async ({ context, location }) => {
    const session = await getSessionSafe(context.queryClient);
    if (!session) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
    // What they may do (lib/access.js reads user.permissions). If it can't be
    // loaded, they get no extra access, only their own things.
    // fetchQuery (not ensureQueryData) so a stale list is asked for again.
    const permissions = await context.queryClient
      .fetchQuery(permissionsQuery())
      .catch(() => context.queryClient.getQueryData(permissionsQuery().queryKey) ?? []);
    return { user: { ...session.user, permissions } };
  },
  component: AppShell,
});
