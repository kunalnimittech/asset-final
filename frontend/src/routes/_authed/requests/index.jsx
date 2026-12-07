import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Plus, Search, TriangleAlert } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can, canRaiseRequest, canSeePrices } from "../../../lib/access";
import { requestsQuery } from "../../../queries/requests";
import { RequestTable, RequestTableSkeleton } from "../../../features/requests/RequestTable";
import { Pager } from "../../../components/Pager";
import { usePage } from "../../../lib/use-page";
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
  { id: "admin", label: "With admin", test: (r) => r.status === "Submitted" },
  { id: "review", label: "In review", test: (r) => r.status === "In review" },
  { id: "stock", label: "Awaiting stock", test: (r) => r.status === "Awaiting stock" },
  { id: "done", label: "Fulfilled", test: (r) => r.status === "Fulfilled" },
  { id: "rejected", label: "Rejected", test: (r) => r.status === "Rejected" },
];

function RequestsPage() {
  const { user, access } = Route.useRouteContext();
  const requests = useQuery(requestsQuery());
  const own = access === "own";
  const canRaise = canRaiseRequest(user);
  const isAdmin = can(user, "requests.route"); // sees the Approvals banner
  const prices = canSeePrices(user);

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

  const page = usePage(shown, { reset: `${tab}|${search}` });

  // Waiting on the admin: new requests that need a manager, and managers' own
  // requests (no one above them), which the admin reviews.
  const needManager = all.filter((r) => r.status === "Submitted" && !r.adminHandles).length;
  const fromManagers = all.filter((r) => r.adminHandles && (r.status === "Submitted" || (r.status === "In review" && !r.reportingTo))).length;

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

      {isAdmin && needManager + fromManagers > 0 && (
        <div className="banner" role="status">
          <TriangleAlert {...ICON} />
          <p>
            {needManager > 0 && (
              <>
                <strong>
                  {needManager} new {needManager === 1 ? "request needs" : "requests need"} a manager.
                </strong>{" "}
              </>
            )}
            {fromManagers > 0 && (
              <>
                <strong>
                  {fromManagers} {fromManagers === 1 ? "request" : "requests"} from managers to review yourself.
                </strong>{" "}
              </>
            )}
            Open them in Approvals.
          </p>
          <Link to="/approvals" className="btn btn--compact">
            Open Approvals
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

        {requests.isPending && <RequestTableSkeleton who={!own} prices={prices} />}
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
          <>
            <RequestTable rows={page.rows} who={!own} prices={prices} />
            <Pager page={page} noun="requests" />
          </>
        )}
      </section>
    </>
  );
}
