import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, ClipboardList, Megaphone, MessageSquareWarning, ReceiptIndianRupee, Send, Users, Wrench } from "lucide-react";
import { api } from "../lib/api";
import { notificationsQuery } from "../queries/notifications";
import { can } from "../lib/access";
import "./notifications.css";

const ICON = { size: 16, strokeWidth: 1.75 };
const KIND_ICON = { request: ClipboardList, complaint: MessageSquareWarning, notice: Megaphone, work_order: Wrench, team: Users, bill: ReceiptIndianRupee };

/** "3 min ago", "2 h ago", "Tue" — short enough to sit beside the title. */
function ago(iso) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`;
  if (mins < 7 * 24 * 60) return new Date(iso).toLocaleDateString("en-IN", { weekday: "short" });
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** The bell in the top bar: a count, and a list that opens the thing it's about. */
export function NotificationBell({ user }) {
  const [open, setOpen] = useState(false);
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const root = useRef(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data } = useQuery(notificationsQuery());

  // An announcement goes to everybody at once, so it is kept behind its own
  // permission and asks before sending.
  const announce = useMutation({
    mutationFn: () => api("/notifications/announce", { method: "POST", body: { title, body: note } }),
    onSuccess: () => {
      setTitle("");
      setNote("");
      setWriting(false);
    },
  });

  const read = useMutation({
    mutationFn: (ids) => api("/notifications/read", { method: "POST", body: ids ? { ids } : {} }),
    onSuccess: (fresh) => queryClient.setQueryData(["notifications"], fresh),
  });

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !root.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const rows = data?.rows ?? [];
  const unread = data?.unread ?? 0;

  const openOne = (n) => {
    if (!n.readAt) read.mutate([n.id]);
    // An announcement has nowhere to go: reading it is the whole point.
    if (!n.link) return;
    setOpen(false);
    navigate({ to: n.link });
  };

  return (
    <div className="bell" ref={root}>
      <button
        type="button"
        className="btn btn--icon btn--ghost bell__trigger"
        data-open={open || undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell {...ICON} />
        {unread > 0 && (
          <span className="bell__dot" aria-hidden>
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="bell__panel" role="dialog" aria-label="Notifications">
          <div className="bell__head">
            <strong>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="bell__all" disabled={read.isPending} onClick={() => read.mutate(undefined)}>
                Mark all read
              </button>
            )}
          </div>

          {writing && (
            <form
              className="bell__write"
              onSubmit={(e) => {
                e.preventDefault();
                if (window.confirm(`Send "${title.trim()}" to everybody?`)) announce.mutate();
              }}
            >
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What do people need to know?"
                maxLength={120}
                aria-label="Announcement title"
                autoFocus
              />
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} placeholder="More detail (optional)" aria-label="Announcement message" />
              {announce.isError && <p className="form-error">{announce.error.message}</p>}
              <div className="bell__writeRow">
                <button type="button" className="btn btn--compact" onClick={() => setWriting(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn--compact btn--primary" disabled={title.trim().length < 3 || announce.isPending}>
                  <Send size={14} strokeWidth={1.75} />
                  {announce.isPending ? "Sending…" : "Send to everyone"}
                </button>
              </div>
            </form>
          )}

          {rows.length === 0 ? (
            <p className="bell__empty">Nothing yet. Requests and complaints that need you show up here.</p>
          ) : (
            <ul className="bell__list">
              {rows.map((n) => {
                const Icon = KIND_ICON[n.kind] ?? Bell;
                return (
                  <li key={n.id}>
                    <button type="button" className="bell__item" data-unread={!n.readAt || undefined} onClick={() => openOne(n)}>
                      <span className="bell__icon" aria-hidden>
                        <Icon size={14} strokeWidth={1.75} />
                      </span>
                      <span className="bell__text">
                        <strong>{n.title}</strong>
                        {n.body && <span>{n.body}</span>}
                        <span className="bell__when">{ago(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {can(user, "notices.send") && !writing && (
            <button type="button" className="bell__announce" onClick={() => setWriting(true)}>
              <Megaphone size={14} strokeWidth={1.75} />
              Send an announcement
            </button>
          )}
        </div>
      )}
    </div>
  );
}
