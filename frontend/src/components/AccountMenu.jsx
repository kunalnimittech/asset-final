import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronsUpDown, LayoutDashboard, LogOut, Settings, UserPlus, UserRound } from "lucide-react";
import { UserAvatar } from "./UserAvatar";
import { useSignOut } from "../lib/use-sign-out";
import { roleLabel } from "../lib/access";
import "./account-menu.css";

const ICON = { size: 16, strokeWidth: 1.75 };

/**
 * The signed-in user's menu: who you are, where to go, and Sign out.
 * `variant="avatar"` is a round trigger for a header; `variant="card"` is the
 * full-width name-and-email trigger at the foot of the app sidebar.
 */
export function AccountMenu({ user, variant = "avatar", showDashboard = false }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const signOut = useSignOut();

  // The other accounts signed in on this device (better-auth multi-session).
  // Only asked for once the menu is open: nobody needs it before that.
  const { data: devices } = useQuery({
    queryKey: ["device-sessions"],
    enabled: open,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const { authClient } = await import("../lib/auth-client");
      const { data, error } = await authClient.multiSession.listDeviceSessions();
      return error ? [] : (data ?? []);
    },
  });
  const others = (devices ?? []).filter((d) => d.user?.id && d.user.id !== user.id);

  // Switching reloads the page on purpose: every cached list, count and
  // notification belongs to the account being left behind.
  const switchTo = useMutation({
    mutationFn: async (sessionToken) => {
      const { authClient } = await import("../lib/auth-client");
      const { error } = await authClient.multiSession.setActive({ sessionToken });
      if (error) throw new Error(error.message || "Could not switch account");
    },
    onSuccess: () => {
      window.location.assign("/dashboard");
    },
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="acct" data-variant={variant} ref={root}>
      <button
        type="button"
        className="acct__trigger"
        data-open={open || undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
      >
        <UserAvatar user={user} size={variant === "card" ? 32 : 30} />
        {variant === "card" && (
          <>
            <span className="acct__who">
              <span className="acct__name">{user.name}</span>
              <span className="acct__email">{user.email}</span>
            </span>
            <ChevronsUpDown {...ICON} className="acct__chev" />
          </>
        )}
      </button>

      {open && (
        <div className="acct__menu" role="menu">
          <div className="acct__head">
            <span className="acct__name">{user.name}</span>
            <span className="acct__email">{user.email}</span>
            {user.role && <span className="access-chip acct__role">{roleLabel(user.role)}</span>}
          </div>
          <div className="acct__sep" />
          {showDashboard && (
            <Link to="/dashboard" className="acct__item" role="menuitem" onClick={close}>
              <LayoutDashboard {...ICON} />
              Dashboard
            </Link>
          )}
          <Link to="/profile" className="acct__item" role="menuitem" onClick={close}>
            <UserRound {...ICON} />
            Profile
          </Link>
          <Link to="/settings" className="acct__item" role="menuitem" onClick={close}>
            <Settings {...ICON} />
            Settings
          </Link>
          <div className="acct__sep" />
          {others.map((d) => (
            <button
              key={d.session.token}
              type="button"
              className="acct__item acct__switch"
              role="menuitem"
              disabled={switchTo.isPending}
              onClick={() => switchTo.mutate(d.session.token)}
            >
              <UserAvatar user={d.user} size={24} />
              <span className="acct__who acct__who--small">
                <span className="acct__name">{d.user.name}</span>
                <span className="acct__email">{d.user.email}</span>
              </span>
            </button>
          ))}
          <Link to="/login" search={{ redirect: "/dashboard", add: "1" }} className="acct__item" role="menuitem" onClick={close}>
            <UserPlus {...ICON} />
            Add another account
          </Link>
          {switchTo.isError && <p className="acct__error">{switchTo.error.message}</p>}
          <div className="acct__sep" />
          <button
            type="button"
            className="acct__item acct__item--danger"
            role="menuitem"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
          >
            <LogOut {...ICON} />
            {signOut.isPending ? "Signing out…" : "Sign out"}
          </button>
          {signOut.isError && <p className="acct__error">{signOut.error.message}</p>}
        </div>
      )}
    </div>
  );
}
