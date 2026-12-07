import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppWindow, Laptop, MessageSquareWarning, Paperclip, Plus, Search } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { formatDate } from "../../../lib/format";
import { complaintsQuery, PRIORITY_TONE } from "../../../queries/complaints";
import { StatusChip } from "../../../features/requests/StatusChip";
import { UserAvatar } from "../../../components/UserAvatar";
import { Pager } from "../../../components/Pager";
import { SkeletonTable } from "../../../components/Skeleton";
import { usePage } from "../../../lib/use-page";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/complaints/complaints.css";

export const Route = createFileRoute("/_authed/complaints/")({
  beforeLoad: guard("complaints"),
  loader: ({ context }) => context.queryClient.prefetchQuery(complaintsQuery()),
  component: ComplaintsPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const STATES = [
  { id: "active", label: "Open", test: (c) => c.status === "Open" || c.status === "In progress" },
  { id: "resolved", label: "Resolved", test: (c) => c.status === "Resolved" },
  { id: "closed", label: "Closed", test: (c) => c.status === "Closed" },
  { id: "all", label: "All", test: () => true },
];
const KINDS = [
  { id: "", label: "Hardware and software" },
  { id: "HARDWARE", label: "Hardware" },
  { id: "SOFTWARE", label: "Software" },
];

function ComplaintsPage() {
  const { user } = Route.useRouteContext();
  const complaints = useQuery(complaintsQuery());
  // Sees everyone's (admin, or given "see all" / "handle complaints").
  const isAdmin = can(user, "complaints.view_all") || can(user, "complaints.manage");
  const isManager = !isAdmin && user.role === "manager";
  const canRaise = can(user, "complaints.create");

  // Manager: their own, or the people who report to them.
  const [scope, setScope] = useState(isManager ? "team" : "mine");
  const [state, setState] = useState("active");
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");

  const all = useMemo(() => complaints.data ?? [], [complaints.data]);
  const inScope = useMemo(
    () => (isManager ? all.filter((c) => (scope === "mine") === (c.raisedBy.id === user.id)) : all).filter((c) => !kind || c.kind === kind),
    [all, isManager, scope, kind, user.id],
  );
  const counts = Object.fromEntries(STATES.map((s) => [s.id, inScope.filter(s.test).length]));
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const test = STATES.find((s) => s.id === state).test;
    return inScope.filter((c) => test(c) && (!q || `${c.complaintNo} ${c.title} ${c.itemLabel} ${c.raisedBy.name}`.toLowerCase().includes(q)));
  }, [inScope, state, search]);
  const page = usePage(shown, { reset: `${scope}|${state}|${kind}|${search}` });

  const showWho = isAdmin || (isManager && scope === "team");

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Complaints</h1>
          <p>
            {isAdmin
              ? "Every problem people have reported with their hardware or software. Open one to move it along."
              : isManager
                ? "Problems reported by the people who report to you, and your own."
                : "Something wrong with your laptop or software? Report it here, with photos, and follow it until it's fixed."}
          </p>
        </div>
        {canRaise && (
          <Link to="/complaints/new" className={isAdmin ? "btn" : "btn btn--primary"}>
            <Plus {...ICON} />
            New complaint
          </Link>
        )}
      </div>

      <section className="panel">
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Filter complaints">
              {isManager &&
                [
                  { id: "team", label: "My team" },
                  { id: "mine", label: "Mine" },
                ].map((s) => (
                  <button key={s.id} type="button" role="tab" aria-selected={scope === s.id} className="chip" onClick={() => setScope(s.id)}>
                    {s.label}
                  </button>
                ))}
              {isManager && <span className="chips__rule" aria-hidden />}
              {STATES.map((s) => (
                <button key={s.id} type="button" role="tab" aria-selected={state === s.id} className="chip" onClick={() => setState(s.id)}>
                  {s.label}
                  <span className="chip__count">{counts[s.id]}</span>
                </button>
              ))}
            </div>
            <div className="picker-bar__tools">
              <select className="select" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Hardware or software">
                {KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </select>
              {(isAdmin || isManager) && (
                <label className="search">
                  <Search {...ICON} />
                  <input type="search" placeholder="CMP no., person, item" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search complaints" />
                </label>
              )}
            </div>
          </div>
        )}

        {complaints.isPending && (
          <SkeletonTable
            what="complaints"
            className="table table--rows table--requests"
            cols={[
              { label: "Complaint", className: "fit", kind: "two" },
              (isAdmin || isManager) && { label: "Raised by", kind: "who" },
              { label: "Problem", kind: "two" },
              { label: "Priority", className: "fit", kind: "chip" },
              { label: "Status", className: "fit", kind: "chip" },
            ].filter(Boolean)}
          />
        )}
        {complaints.isError && (
          <div className="panel__body">
            <p className="form-error">{complaints.error.message}</p>
          </div>
        )}

        {complaints.data && all.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <MessageSquareWarning size={20} strokeWidth={1.75} />
            </span>
            <strong>No complaints yet</strong>
            <span>{isAdmin ? "When someone reports a problem with their laptop or software, it shows up here." : "Laptop running hot, software not opening? Report it and attach a photo."}</span>
          </div>
        )}
        {all.length > 0 && shown.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Search size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing here</strong>
            <span>No complaints match this filter{search ? " and search" : ""}.</span>
          </div>
        )}

        {shown.length > 0 && (
          <>
            <ComplaintTable rows={page.rows} who={showWho} />
            <Pager page={page} noun="complaints" />
          </>
        )}
      </section>
    </>
  );
}

function ComplaintTable({ rows, who }) {
  const navigate = useNavigate();
  const open = (c) => navigate({ to: "/complaints/$complaintId", params: { complaintId: String(c.id) } });
  return (
    <div className="table-wrap table-wrap--flush">
      <table className="table table--rows table--requests arrive">
        <thead>
          <tr>
            <th className="fit">Complaint</th>
            {who && <th>Raised by</th>}
            <th>Problem</th>
            <th className="fit">Priority</th>
            <th className="fit">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} onClick={() => open(c)}>
              <td className="fit">
                <span className="cell-2">
                  <Link to="/complaints/$complaintId" params={{ complaintId: String(c.id) }} className="req-no" onClick={(e) => e.stopPropagation()}>
                    {c.complaintNo}
                  </Link>
                  <span>{formatDate(c.createdAt)}</span>
                </span>
              </td>
              {who && (
                <td>
                  <span className="table__who">
                    <UserAvatar user={c.raisedBy} size={28} />
                    <span className="cell-2">
                      <strong>{c.raisedBy.name}</strong>
                      <span>{c.raisedBy.email}</span>
                    </span>
                  </span>
                </td>
              )}
              <td className="cell-items">
                <span className="item-cell">
                  {c.kind === "SOFTWARE" ? <AppWindow {...ICON} className="item-cell__icon" aria-label="Software" /> : <Laptop {...ICON} className="item-cell__icon" aria-label="Hardware" />}
                  <span className="cell-2">
                    <strong className="cell-items__text">{c.title}</strong>
                    <span>
                      {c.itemLabel}
                      {c.attachmentCount > 0 && (
                        <span className="cmp-clip" title={`${c.attachmentCount} attached`}>
                          <Paperclip size={12} strokeWidth={2} />
                          {c.attachmentCount}
                        </span>
                      )}
                    </span>
                  </span>
                </span>
              </td>
              <td className="fit">
                <StatusChip status={c.priority} tone={PRIORITY_TONE[c.priority]} />
              </td>
              <td className="fit">
                <StatusChip status={c.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
