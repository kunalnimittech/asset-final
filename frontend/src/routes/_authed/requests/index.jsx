import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Plus, Search, TriangleAlert } from "lucide-react";
import { guard } from "../../../lib/guard";
import { canRaiseRequest } from "../../../lib/access";
import { requestsQuery } from "../../../queries/requests";
import { formatDate, formatINR } from "../../../lib/format";
import { StatusChip } from "../../../features/requests/StatusChip";
import { UserAvatar } from "../../../components/UserAvatar";
import "../../../features/requests/requests.css";

export const Route = createFileRoute("/_authed/requests/")({
  beforeLoad: guard("requests"),
  loader: ({ context }) => context.queryClient.prefetchQuery(requestsQuery()),
  component: RequestsPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

// Filter tabs. Each one is a question the reader asks of the list.
const TABS = [
  { id: "all", label: "All", test: () => true },
  { id: "waiting", label: "Waiting for approval", test: (r) => r.stage === "Waiting for Approval" },
  { id: "progress", label: "In progress", test: (r) => r.status === "In Progress" },
  { id: "completed", label: "Completed", test: (r) => r.stage === "Completed" },
  { id: "rejected", label: "Rejected", test: (r) => r.status === "Rejected" },
];

function RequestsPage() {
  const { user, access } = Route.useRouteContext();
  const requests = useQuery(requestsQuery());
  const navigate = useNavigate();
  const own = access === "own";
  const canRaise = canRaiseRequest(user.role);
  const isAdmin = user.role === "admin";

  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");

  const all = useMemo(() => requests.data ?? [], [requests.data]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.id, all.filter(t.test).length])), [all]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const test = TABS.find((t) => t.id === tab).test;
    return all.filter(
      (r) => test(r) && (!q || `${r.requestNo} ${r.requestedBy.name} ${r.requestedBy.email ?? ""}`.toLowerCase().includes(q)),
    );
  }, [all, tab, search]);

  // Requests still waiting with nobody to approve them: the admin fixes this in Setup.
  const noApprover = all.filter((r) => r.status === "Requested" && !r.reportingTo).length;

  const open = (r) => navigate({ to: "/requests/$requestId", params: { requestId: String(r.id) } });

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Requests</h1>
          <p>{own ? "Electronics you've asked for, and where each request is." : "Every asset request across NimitTech, newest first."}</p>
        </div>
        {canRaise && (
          <Link to="/requests/new" className={own ? "btn btn--primary" : "btn"}>
            <Plus {...ICON} />
            New request
          </Link>
        )}
      </div>

      {isAdmin && noApprover > 0 && (
        <div className="banner" role="status">
          <TriangleAlert {...ICON} />
          <p>
            <strong>
              {noApprover} {noApprover === 1 ? "request has" : "requests have"} no approver.
            </strong>{" "}
            Set "Reports to" for {noApprover === 1 ? "that person" : "those people"} so a manager can approve.
          </p>
          <Link to="/setup" className="btn btn--compact">
            Open Setup
          </Link>
        </div>
      )}

      <section className="panel">
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Filter requests">
              {TABS.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="chip" onClick={() => setTab(t.id)}>
                  {t.label}
                  <span className="chip__count">{counts[t.id]}</span>
                </button>
              ))}
            </div>
            {!own && (
              <label className="search">
                <Search {...ICON} />
                <input type="search" placeholder="Request no. or person" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search requests" />
              </label>
            )}
          </div>
        )}

        {requests.isPending && <p className="panel__body muted">Loading requests…</p>}
        {requests.isError && (
          <div className="panel__body">
            <p className="form-error">{requests.error.message}</p>
          </div>
        )}

        {requests.data && all.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <ClipboardList size={20} strokeWidth={1.75} />
            </span>
            <strong>No requests yet</strong>
            <span>{own ? "Need a laptop, monitor or headset? Raise a request and your manager gets it to approve." : "Requests show up here as soon as people raise them."}</span>
            {own && canRaise && (
              <Link to="/requests/new" className="btn btn--primary" style={{ marginTop: 12 }}>
                New request
              </Link>
            )}
          </div>
        )}

        {all.length > 0 && shown.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Search size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing here</strong>
            <span>No requests match this filter{search ? " and search" : ""}.</span>
          </div>
        )}

        {shown.length > 0 && (
          <div className="table-wrap table-wrap--flush">
            <table className="table table--rows table--requests">
              <thead>
                <tr>
                  <th className="fit">Request</th>
                  {!own && <th>Requested by</th>}
                  {!own && <th className="col-approver">Approver</th>}
                  <th className="num fit">Items</th>
                  <th className="num fit">Total</th>
                  <th className="fit">Status</th>
                  {own && <th>Stage</th>}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} onClick={() => open(r)}>
                    <td className="fit">
                      <span className="cell-2">
                        {/* The link keeps each row reachable by keyboard. */}
                        <Link to="/requests/$requestId" params={{ requestId: String(r.id) }} className="req-no" onClick={(e) => e.stopPropagation()}>
                          {r.requestNo}
                        </Link>
                        <span>{formatDate(r.requestedDate)}</span>
                      </span>
                    </td>
                    {!own && (
                      <td>
                        <span className="table__who">
                          <UserAvatar user={r.requestedBy} size={28} />
                          <span className="cell-2">
                            <strong>{r.requestedBy.name}</strong>
                            <span>{r.requestedBy.email}</span>
                          </span>
                        </span>
                      </td>
                    )}
                    {!own && <td>{r.reportingTo ? r.reportingTo.name : <span className="text-warn">Not set</span>}</td>}
                    <td className="num fit">{r.itemCount}</td>
                    <td className="num fit">{formatINR(r.total)}</td>
                    <td className="fit">
                      <StatusChip status={r.status} />
                    </td>
                    {own && <td className="muted">{r.stage}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
