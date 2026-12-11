import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Send, UserPlus, Users, X } from "lucide-react";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { roleLabel } from "../../lib/access";
import { invitableQuery, myInvitesQuery, sentInvitesQuery } from "../../queries/team";
import { UserAvatar } from "../../components/UserAvatar";
import "./team.css";

// Invitations, both ends of them.
//
//   InvitePanel     a manager asks somebody to join (the My team page)
//   TeamInviteCard  the person answers (their dashboard, whatever their role)
//
// An admin setting the manager in Setup → Users is untouched. This is the
// other direction, and the person themselves says yes, because accepting
// changes where their own requests and complaints go.

const ICON = { size: 16, strokeWidth: 1.75 };
const NOTE_MAX = 300;

// ---------------------------------------------------------------- the manager

/** Ask somebody to join, and see what you have already asked. */
export function InvitePanel({ open, onClose }) {
  const invites = useQuery(sentInvitesQuery());
  const rows = invites.data ?? [];
  const pending = rows.filter((i) => i.status === "Pending");

  if (!open && pending.length === 0) return null;

  return (
    <>
      {open && <InviteForm onClose={onClose} />}
      {pending.length > 0 && (
        <section className="panel team-panel">
          <div className="panel__head">
            <h2>Waiting on an answer</h2>
            <p className="muted">
              Nothing changes for {pending.length === 1 ? "them" : "any of them"} until they accept. You can take an invitation back until they do.
            </p>
          </div>
          <ul className="inv-list">
            {pending.map((i) => (
              <SentInvite key={i.id} invite={i} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function SentInvite({ invite }) {
  const queryClient = useQueryClient();
  const withdraw = useMutation({
    mutationFn: () => api(`/team/invites/${invite.id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["team"] }),
  });

  return (
    <li className="inv-row">
      <UserAvatar user={invite.user} size={32} />
      <span className="cell-2 inv-row__who">
        <strong>{invite.user.name}</strong>
        <span>
          {roleLabel(invite.user.role)} · asked {formatDate(invite.createdAt)}
        </span>
      </span>
      {invite.note && <span className="inv-row__note">“{invite.note}”</span>}
      <button type="button" className="btn btn--ghost" onClick={() => withdraw.mutate()} disabled={withdraw.isPending}>
        {withdraw.isPending ? "Taking it back…" : "Take it back"}
      </button>
      {withdraw.isError && <span className="form-error inv-row__error">{withdraw.error.message}</span>}
    </li>
  );
}

/** Pick a person, add a line, send it. Only people with no manager are offered. */
function InviteForm({ onClose }) {
  const people = useQuery(invitableQuery());
  const [userId, setUserId] = useState("");
  const [note, setNote] = useState("");
  const queryClient = useQueryClient();

  const send = useMutation({
    mutationFn: () => api("/team/invites", { method: "POST", body: { userId, note } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["team"] });
      onClose();
    },
  });

  const list = people.data ?? [];
  const chosen = list.find((p) => p.id === userId);

  return (
    <section className="panel team-panel inv-form">
      <div className="panel__head panel__head--row">
        <div>
          <h2>Invite someone to your team</h2>
          <p className="muted">They say yes themselves. Once they do, their requests come to you to review and their complaints are yours to follow.</p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Close" onClick={onClose}>
          <X {...ICON} />
        </button>
      </div>
      <form
        className="form panel__body"
        onSubmit={(e) => {
          e.preventDefault();
          if (userId) send.mutate();
        }}
      >
        <label className="form-field">
          <span>Who</span>
          <select className="select select--field" value={userId} onChange={(e) => setUserId(e.target.value)} required disabled={people.isPending}>
            <option value="">{people.isPending ? "Loading…" : "Choose somebody"}</option>
            {list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {roleLabel(p.role)}
              </option>
            ))}
          </select>
          <small className="form-hint">
            Only people with no manager yet are listed. Moving somebody off another manager&apos;s team is an admin&apos;s call, in Setup → Users.
          </small>
        </label>

        <label className="form-field">
          <span>
            A line to go with it <span className="muted">(optional)</span>
          </span>
          <textarea
            rows={2}
            maxLength={NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={chosen ? `Why you'd like ${chosen.name.split(" ")[0]} on your team` : "Why you'd like them on your team"}
          />
        </label>

        {send.isError && <p className="form-error">{send.error.message}</p>}
        {people.isError && <p className="form-error">{people.error.message}</p>}
        {people.data && list.length === 0 && <p className="muted">Everybody already has a manager, so there is nobody to ask right now.</p>}

        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={!userId || send.isPending}>
            <Send {...ICON} />
            {send.isPending ? "Sending…" : "Send invitation"}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

/** The button that opens the form, for the My team page's head. */
export function InviteButton({ onClick }) {
  return (
    <button type="button" className="btn btn--primary" onClick={onClick}>
      <UserPlus {...ICON} />
      Invite someone
    </button>
  );
}

// ---------------------------------------------------------------- the person

/**
 * "Manoj invited you to join their team." Shown on the dashboard to whoever
 * was asked, whatever their role. Nothing about them changes until they press
 * Accept, so Decline is a plain button, not a scary one.
 */
export function TeamInviteCard() {
  const invites = useQuery(myInvitesQuery());
  const rows = invites.data ?? [];
  if (rows.length === 0) return null;

  return (
    <section className="panel inv-card" aria-label="Team invitations">
      <div className="panel__head">
        <h2>
          <Users {...ICON} aria-hidden />
          {rows.length === 1 ? "An invitation for you" : `${rows.length} invitations for you`}
        </h2>
      </div>
      <ul className="inv-list">
        {rows.map((i) => (
          <Invitation key={i.id} invite={i} />
        ))}
      </ul>
    </section>
  );
}

function Invitation({ invite }) {
  const queryClient = useQueryClient();
  // Accepting rewrites who their manager is, and that decides what the whole
  // app shows them, so this one answer takes every list with it.
  const refresh = () => queryClient.invalidateQueries();
  const accept = useMutation({ mutationFn: () => api(`/team/invites/${invite.id}/accept`, { method: "POST" }), onSuccess: refresh });
  const decline = useMutation({ mutationFn: () => api(`/team/invites/${invite.id}/decline`, { method: "POST" }), onSuccess: refresh });
  const busy = accept.isPending || decline.isPending;
  const error = accept.error ?? decline.error;

  return (
    <li className="inv-row inv-row--card">
      <UserAvatar user={invite.manager} size={36} />
      <div className="inv-row__body">
        <strong>{invite.manager.name} invited you to join their team</strong>
        {invite.note ? (
          <p className="inv-row__note">“{invite.note}”</p>
        ) : (
          <p className="muted">Accept and your requests go to them to review, and your complaints become theirs to follow.</p>
        )}
        {error && <p className="form-error">{error.message}</p>}
      </div>
      <div className="inv-row__actions">
        <button type="button" className="btn btn--primary" onClick={() => accept.mutate()} disabled={busy}>
          <Check {...ICON} />
          {accept.isPending ? "Joining…" : "Accept"}
        </button>
        <button type="button" className="btn" onClick={() => decline.mutate()} disabled={busy}>
          {decline.isPending ? "Declining…" : "No thanks"}
        </button>
      </div>
    </li>
  );
}
