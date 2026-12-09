import { useEffect, useState } from "react";
import { Link, Outlet, useRouteContext, useRouter, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Menu, Settings, UserRound, X } from "lucide-react";
import { modulesFor, pageTitleFor, roleLabel } from "../../lib/access";
import { permissionsQuery, sessionQuery } from "../../queries/session";
import { countsQuery } from "../../queries/counts";
import { AccountMenu } from "../../components/AccountMenu";
import { ThemeToggle } from "../../components/ThemeToggle";
import { NotificationBell } from "../../components/NotificationBell";
import "./app-shell.css";

const ICON = { size: 16, strokeWidth: 1.75 };

const ACCOUNT_NAV = [
  { to: "/profile", label: "Profile", Icon: UserRound },
  { to: "/settings", label: "Settings", Icon: Settings },
];

/** The signed-in app: a sidebar of sections, a top bar, and the page. */
export function AppShell() {
  const context = useRouteContext({ from: "/_authed" });
  // Prefer the live session so a renamed user shows up at once.
  const { data: session } = useQuery(sessionQuery());
  // Permissions an admin changes in Setup arrive here (every 30 s, and when
  // the tab is focused), so the menu updates without signing out.
  const { data: livePermissions } = useQuery({ ...permissionsQuery(), refetchInterval: 30_000, refetchOnWindowFocus: true });
  const permissions = livePermissions ?? context.user.permissions;
  const user = { ...(session?.user ?? context.user), permissions };

  // Changed? Re-run the page guards and contexts: a page they lost sends them
  // to the dashboard, and pages read the new list.
  const router = useRouter();
  const changed = livePermissions && livePermissions.join() !== (context.user.permissions ?? []).join();
  useEffect(() => {
    if (changed) router.invalidate();
  }, [changed, router]);

  // The number beside a menu item: how many things are waiting on them.
  const { data: counts } = useQuery(countsQuery());

  // The menu is built from what they may do (permissions, see lib/access.js).
  const nav = [
    {
      label: roleLabel(user.role),
      items: modulesFor(user).map((m) => ({ to: m.path, label: m.label, Icon: m.Icon, count: counts?.[m.key] ?? 0 })),
    },
    { label: "Account", items: ACCOUNT_NAV },
  ];

  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Opening a page is a good moment to re-check what's waiting: the numbers
  // beside the menu are "still on your plate", not "unread", so they only
  // move when something really changes — but they should move at once.
  const queryClient = useQueryClient();
  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ["counts"] });
  }, [pathname, queryClient]);
  // The phone drawer remembers the page it was opened on, so moving to
  // another page closes it without an effect.
  const [drawerAt, setDrawerAt] = useState(null);
  const drawer = drawerAt === pathname;
  const setDrawer = (open) => setDrawerAt(open ? pathname : null);

  return (
    <div className="app" data-drawer={drawer || undefined}>
      <aside className="app-side" aria-label="Main navigation">
        <div className="app-side__top">
          <Link to="/" className="brand">
            NimitTech <span>Assets</span>
          </Link>
          <button type="button" className="btn btn--icon btn--ghost app-side__close" onClick={() => setDrawer(false)} aria-label="Close menu">
            <X {...ICON} />
          </button>
        </div>

        <nav className="app-nav-list">
          {nav.map((group) => (
            <div key={group.label} className="app-nav-group">
              <p className="app-nav-group__label">{group.label}</p>
              {group.items.map(({ to, label, Icon, count }) => (
                <Link key={to} to={to} className="app-nav-item" activeProps={{ "data-active": "" }}>
                  <Icon {...ICON} />
                  {label}
                  {count > 0 && (
                    <span className="app-nav-item__count" aria-label={`${count} waiting`}>
                      {count}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="app-side__foot">
          <AccountMenu user={user} variant="card" />
        </div>
      </aside>

      <button type="button" className="app-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setDrawer(false)} />

      <div className="app-main-col">
        <header className="app-top">
          <button type="button" className="btn btn--icon btn--ghost app-top__menu" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Menu {...ICON} />
          </button>
          <p className="app-top__title">{pageTitleFor(pathname)}</p>
          <div className="app-top__end">
            <NotificationBell user={user} />
            <ThemeToggle />
          </div>
        </header>
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
