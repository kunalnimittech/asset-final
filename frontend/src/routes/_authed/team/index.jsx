import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppWindow, ChevronRight, ClipboardList, Laptop, MessageSquareWarning, Search, Users, Wrench } from "lucide-react";
import { guard } from "../../../lib/guard";
import { roleLabel } from "../../../lib/access";
import { sentInvitesQuery, teamQuery } from "../../../queries/team";
import { StatusChip } from "../../../features/requests/StatusChip";
import { UserAvatar } from "../../../components/UserAvatar";
import { Pager } from "../../../components/Pager";
import { SkeletonTable } from "../../../components/Skeleton";
import { usePage } from "../../../lib/use-page";
import { InviteButton, InvitePanel } from "../../../features/team/TeamInvites";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/team/team.css";

export const Route = createFileRoute("/_authed/team/")({
  beforeLoad: guard("team"),
  loader: ({ context }) => {
    context.queryClient.prefetchQuery(teamQuery());
    context.queryClient.prefetchQuery(sentInvitesQuery());
  },
  component: TeamPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

// Everyone first, because that is where the page opens: a manager wants the
// whole team, then narrows to whoever needs them.
const VIEWS = [
  { id: "all", label: "Everyone", test: () => true },
  { id: "attention", label: "Needs attention", test: (p) => p.toReview > 0 || p.openComplaints > 0 || p.liveJobs > 0 },
];

/** The people who report to you, each with what they hold and what's open. */
function TeamPage() {
  const team = useQuery(teamQuery());
  const [view, setView] = useState("all");
  const [search, setSearch] = useState("");
  const [inviting, setInviting] = useState(false);

  const all = useMemo(() => team.data ?? [], [team.data]);
  const counts = Object.fromEntries(VIEWS.map((v) => [v.id, all.filter(v.test).length]));
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const test = VIEWS.find((v) => v.id === view).test;
    return all.filter((p) => test(p) && (!q || `${p.name} ${p.email} ${roleLabel(p.role)}`.toLowerCase().includes(q)));
  }, [all, view, search]);
  const page = usePage(shown, { reset: `${view}|${search}` });

  const sum = (key) => all.reduce((n, p) => n + p[key], 0);

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>My team</h1>
          <p>The people who report to you. Open anyone to see what they hold and everything still open for them.</p>
        </div>
        {!inviting && <InviteButton onClick={() => setInviting(true)} />}
      </div>

      <InvitePanel open={inviting} onClose={() => setInviting(false)} />

      <section className="stats team-stats" aria-label="Team summary">
        <Stat label="People" Icon={Users} value={team.isPending ? "—" : all.length} hint="Reporting to you" />
        <Stat label="Waiting for you" Icon={ClipboardList} value={team.isPending ? "—" : sum("toReview")} hint="Requests in your queue" />
        <Stat label="Open complaints" Icon={MessageSquareWarning} value={team.isPending ? "—" : sum("openComplaints")} hint="Still being dealt with" />
        <Stat label="Jobs running" Icon={Wrench} value={team.isPending ? "—" : sum("liveJobs")} hint="Somebody is fixing it" />
      </section>

      <section className="panel">
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Filter people">
              {VIEWS.map((v) => (
                <button key={v.id} type="button" role="tab" aria-selected={view === v.id} className="chip" onClick={() => setView(v.id)}>
                  {v.label}
                  <span className="chip__count">{counts[v.id]}</span>
                </button>
              ))}
            </div>
            <label className="search">
              <Search {...ICON} />
              <input type="search" placeholder="Name, email, role" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search your team" />
            </label>
          </div>
        )}

        {team.isPending && (
          <SkeletonTable
            what="your team"
            className="table table--assets table--team"
            cols={[
              { label: "Person", className: "col-holder", kind: "who" },
              { label: "Role", className: "fit", kind: "one" },
              { label: "Holding", kind: "two" },
              { label: "Complaints", className: "fit num", kind: "num" },
              { label: "Being fixed", className: "fit num", kind: "num" },
              { label: "Requests", className: "fit", kind: "chip" },
              { label: "", className: "fit", kind: "num" },
            ]}
          />
        )}
        {team.isError && (
          <div className="panel__body">
            <p className="form-error">{team.error.message}</p>
          </div>
        )}
        {team.data && all.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Users size={20} strokeWidth={1.75} />
            </span>
            <strong>Nobody reports to you yet</strong>
            <span>Invite somebody above, or an admin can put you down as their manager in Setup → Users.</span>
          </div>
        )}
        {all.length > 0 && shown.length === 0 && (
          <p className="panel__body muted">{search.trim() ? "Nobody matches that search." : "Nothing needs you right now."}</p>
        )}

        {shown.length > 0 && (
          <div className="table-wrap table-wrap--flush">
            <table className="table table--assets table--team arrive">
              <thead>
                <tr>
                  <th className="col-holder">Person</th>
                  <th className="fit">Role</th>
                  <th>Holding</th>
                  <th className="fit num">Complaints</th>
                  <th className="fit num">Being fixed</th>
                  <th className="fit">Requests</th>
                  <th className="fit">
                    <span className="visually-hidden">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map((p) => (
                  <tr key={p.id}>
                    <td className="col-holder">
                      <Link to="/team/$memberId" params={{ memberId: p.id }} className="team-who">
                        <UserAvatar user={p} size={28} />
                        <span className="cell-2">
                          <strong>{p.name}</strong>
                          <span>{p.email}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="fit">
                      <span className="team-role">
                        <span className="muted">{roleLabel(p.role)}</span>
                        {p.status !== "Active" && <StatusChip status="Switched off" tone="muted" />}
                      </span>
                    </td>
                    <td>
                      <Holding person={p} />
                    </td>
                    <td className="fit num">
                      <Count n={p.openComplaints} />
                    </td>
                    <td className="fit num">
                      <Count n={p.liveJobs} />
                    </td>
                    <td className="fit">
                      {p.toReview > 0 ? (
                        <StatusChip status={`${p.toReview} with you`} tone="wait" />
                      ) : p.openRequests > 0 ? (
                        <span className="muted">{p.openRequests} open</span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="fit">
                      <Link to="/team/$memberId" params={{ memberId: p.id }} className="team-open" aria-label={`Open ${p.name}`}>
                        <ChevronRight {...ICON} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} noun="people" />
      </section>
    </>
  );
}

function Stat({ label, Icon, value, hint }) {
  return (
    <div className="stat">
      <span className="stat__label">
        <Icon {...ICON} />
        {label}
      </span>
      <div className="stat__value">{value}</div>
      <div className="stat__hint">{hint}</div>
    </div>
  );
}

/** Laptops and seats in one cell: the number that matters, then what it is. */
function Holding({ person }) {
  if (!person.hardware && !person.seats) return <span className="muted">Nothing yet</span>;
  const parts = [
    person.hardware > 0 && `${person.hardware} ${person.hardware === 1 ? "laptop or device" : "laptops and devices"}`,
    person.seats > 0 && `${person.seats} software ${person.seats === 1 ? "seat" : "seats"}`,
  ].filter(Boolean);
  return (
    <span className="item-cell">
      {person.hardware > 0 ? <Laptop {...ICON} className="item-cell__icon" aria-hidden /> : <AppWindow {...ICON} className="item-cell__icon" aria-hidden />}
      {/* One kind only? Then one line: a second line of filler under a real
          phrase reads as noise. */}
      <span className="cell-2">
        <strong>{parts[0]}</strong>
        {parts[1] && <span>{parts[1]}</span>}
      </span>
    </span>
  );
}

/** A zero is noise: a dash reads as nothing to do. */
const Count = ({ n }) => (n > 0 ? <strong className="mono-num">{n}</strong> : <span className="muted">—</span>);
