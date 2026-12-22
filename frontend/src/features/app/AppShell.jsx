import { useEffect, useState } from "react";
import { Link, Outlet, useRouteContext, useRouter, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Menu, Settings, UserRound, X } from "lucide-react";
import { navFor, pageTitleFor } from "../../lib/access";
import { permissionsQuery, sessionQuery } from "../../queries/session";
import { countsQuery } from "../../queries/counts";
import { AccountMenu } from "../../components/AccountMenu";
import { ThemeToggle } from "../../components/ThemeToggle";
import { NotificationBell } from "../../components/NotificationBell";
import "./app-shell.css";

const ICON = { size: 16, strokeWidth: 1.75 };

const OPEN_KEY = "nav-open";

/* Which sections are expanded. Remembered between visits, so somebody who never
   touches Repairs stops seeing five rows of it. The section holding the page you
   are on is always open, whatever is remembered, so you can see where you are. */
function readOpen() {
  try {
    const saved = JSON.parse(localStorage.getItem(OPEN_KEY));
    return Array.isArray(saved) ? saved : null;
  } catch {
    return null;
  }
}

const ACCOUNT_NAV = [
  { to: "/profile", label: "Profile", Icon: UserRound },
  { to: "/settings", label: "Settings", Icon: Settings },
];


export function AppShell() {
  const context = useRouteContext({ from: "/_authed" });
  
  const { data: session } = useQuery(sessionQuery());
  
  
  const { data: livePermissions } = useQuery({ ...permissionsQuery(), refetchInterval: 30_000, refetchOnWindowFocus: true });
  const permissions = livePermissions ?? context.user.permissions;
  const user = { ...(session?.user ?? context.user), permissions };

  
  
  const router = useRouter();
  const changed = livePermissions && livePermissions.join() !== (context.user.permissions ?? []).join();
  useEffect(() => {
    if (changed) router.invalidate();
  }, [changed, router]);

  
  const { data: counts } = useQuery(countsQuery());

  
  
  
  const nav = [
    ...navFor(user).map((g) => ({
      label: g.label,
      items: g.items.map((m) => ({ to: m.path, label: m.label, Icon: m.Icon, count: counts?.[m.key] ?? 0 })),
    })),
    { label: "Account", items: ACCOUNT_NAV },
  ];

  const pathname = useRouterState({ select: (s) => s.location.pathname });
  
  
  
  const queryClient = useQueryClient();
  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ["counts"] });
  }, [pathname, queryClient]);
  
  
  const [drawerAt, setDrawerAt] = useState(null);
  const drawer = drawerAt === pathname;
  const setDrawer = (open) => setDrawerAt(open ? pathname : null);

  
  const here = nav.find((g) => g.items.some((i) => i.to === pathname || pathname.startsWith(`${i.to}/`)))?.label;
  const [opened, setOpened] = useState(readOpen);
  const shown = opened ?? (here ? [here] : [nav[0]?.label]);

  /* The section holding the page you are on opens by itself when you land there,
     but a click on its header still has to close it. The click is remembered
     against the page it happened on — the same trick the drawer uses — so the
     section opens again when you move somewhere else. */
  const [closedAt, setClosedAt] = useState(null);
  const hereClosed = closedAt === pathname;
  const isOpen = (label) => (label === here ? !hereClosed : shown.includes(label));
  const toggleGroup = (label) => {
    if (label === here) setClosedAt(hereClosed ? null : pathname);
    const next = isOpen(label) ? shown.filter((l) => l !== label) : [...shown, label];
    setOpened(next);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(next));
    } catch {
      /* a locked-down browser; the sections still open, just not next time */
    }
  };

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
          {nav.map((group) => {
            const open = isOpen(group.label);
            
            const waiting = group.items.reduce((n, i) => n + (i.count ?? 0), 0);
            return (
              <div key={group.label} className="app-nav-group" data-open={open || undefined}>
                <button type="button" className="app-nav-group__label" aria-expanded={open} onClick={() => toggleGroup(group.label)}>
                  <ChevronRight size={13} strokeWidth={2.25} />
                  {group.label}
                  {!open && waiting > 0 && (
                    <span className="app-nav-item__count" aria-label={`${waiting} waiting`}>
                      {waiting}
                    </span>
                  )}
                </button>
                {open && (
                  <div className="app-nav-group__items">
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
                )}
              </div>
            );
          })}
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
