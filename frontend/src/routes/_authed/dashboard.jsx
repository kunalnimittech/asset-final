import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CheckCircle2, ClipboardList, Hourglass, History, Loader, Package, UserCheck, Wrench } from "lucide-react";
import { UserAvatar } from "../../components/UserAvatar";
import { sessionQuery } from "../../queries/session";
import { requestsQuery } from "../../queries/requests";
import { guard } from "../../lib/guard";
import { accessFor, canRaiseRequest, canSeePrices, roleLabel } from "../../lib/access";
import { formatDate, formatINR } from "../../lib/format";
import { StatusChip } from "../../features/requests/StatusChip";
import "../../features/requests/requests.css";
import { BlueprintList } from "../../components/Blueprint";

export const Route = createFileRoute("/_authed/dashboard")({
  beforeLoad: guard("dashboard"),
  loader: ({ context }) => {
    // Only roles that can open Requests ask the server for them.
    if (accessFor(context.user.role, "requests")) context.queryClient.prefetchQuery(requestsQuery());
  },
  component: DashboardPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

// Roles without request access yet: asset data isn't wired up, so the figures
// show a dash, not a made-up number.
const ASSET_STATS = [
  { label: "Total assets", Icon: Package },
  { label: "Assigned to you", Icon: UserCheck },
  { label: "In repair", Icon: Wrench },
  { label: "Due for service", Icon: CalendarClock },
];

function DashboardPage() {
  const { user: contextUser } = Route.useRouteContext();
  const { data: session } = useQuery(sessionQuery());
  const user = session?.user ?? contextUser;
  const first = (user.name || "").split(" ")[0] || "there";
  const requestAccess = accessFor(user.role, "requests");

  return (
    <>
      <div className="page-head">
        <h1>Welcome back, {first}</h1>
        <p>{requestAccess === "own" ? "Your requests at a glance." : "Here's what's happening with NimitTech's assets."}</p>
      </div>

      {requestAccess ? <RequestStats own={requestAccess === "own"} /> : <PlaceholderStats />}

      <div className="split">
        {requestAccess ? <RecentRequests own={requestAccess === "own"} canRaise={canRaiseRequest(user.role)} prices={canSeePrices(user.role)} /> : <NoActivity />}

        <section className="panel">
          <div className="panel__head">
            <h2>Your account</h2>
          </div>
          <div className="panel__body">
            <div className="me">
              <UserAvatar user={user} size={44} />
              <div className="me__who">
                <strong>{user.name}</strong>
                <span>{user.email}</span>
              </div>
            </div>
            <p style={{ marginTop: 14, fontSize: 14 }}>
              Role <span className="role-chip">{roleLabel(user.role)}</span>
            </p>
            <div className="me__links">
              <Link to="/profile" className="btn">
                Edit profile
              </Link>
              <Link to="/settings" className="btn">
                Settings
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function RequestStats({ own }) {
  const { data, isPending } = useQuery(requestsQuery());
  const list = data ?? [];
  const count = (pred) => (isPending ? "—" : list.filter(pred).length);
  const stats = [
    { label: own ? "Your requests" : "All requests", Icon: ClipboardList, value: isPending ? "—" : list.length, hint: "Raised so far" },
    { label: "Being reviewed", Icon: Hourglass, value: count((r) => r.status === "Submitted" || r.status === "In review"), hint: "With the admin or a manager" },
    { label: "Awaiting stock", Icon: Loader, value: count((r) => r.status === "Awaiting stock"), hint: "With the asset manager" },
    { label: "Fulfilled", Icon: CheckCircle2, value: count((r) => r.status === "Fulfilled"), hint: "Everything handed over" },
  ];
  return (
    <section className="stats" aria-label="Requests summary">
      {stats.map(({ label, Icon, value, hint }) => (
        <div key={label} className="stat">
          <span className="stat__label">
            <Icon {...ICON} />
            {label}
          </span>
          <div className="stat__value">{value}</div>
          <div className="stat__hint">{hint}</div>
        </div>
      ))}
    </section>
  );
}

function RecentRequests({ own, canRaise, prices }) {
  const { data, isPending, isError, error } = useQuery(requestsQuery());
  const recent = (data ?? []).slice(0, 5);
  return (
    <section className="panel">
      <div className="panel__head panel__head--row">
        <div>
          <h2>Recent requests</h2>
          <p>{own ? "Your latest five." : "The latest five from everyone."}</p>
        </div>
        <Link to="/requests" className="btn">
          View all
        </Link>
      </div>
      {isPending && <BlueprintList what="requests" rows={5} />}
      {isError && (
        <div className="panel__body">
          <p className="form-error">{error.message}</p>
        </div>
      )}
      {data && recent.length === 0 && (
        <div className="empty">
          <span className="empty__icon">
            <ClipboardList size={20} strokeWidth={1.75} />
          </span>
          <strong>No requests yet</strong>
          <span>{canRaise ? "Need a laptop or a headset? Raise a request." : "Requests will show up here once people raise them."}</span>
          {canRaise && (
            <Link to="/requests/new" className="btn btn--primary" style={{ marginTop: 12 }}>
              New request
            </Link>
          )}
        </div>
      )}
      {recent.length > 0 && (
        <ul className="recent arrive" data-no-price={!prices || undefined}>
          {recent.map((r) => (
            <li key={r.id}>
              <Link to="/requests/$requestId" params={{ requestId: String(r.id) }}>
                <span className="cell-2">
                  <strong>{r.requestNo}</strong>
                  <span>
                    {own ? formatDate(r.requestedDate) : `${r.requestedBy.name} · ${formatDate(r.requestedDate)}`} · {r.itemCount}{" "}
                    {r.itemCount === 1 ? "item" : "items"}
                  </span>
                </span>
                {prices && <span className="recent__amt">{formatINR(r.total)}</span>}
                <StatusChip status={r.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PlaceholderStats() {
  return (
    <section className="stats" aria-label="Summary">
      {ASSET_STATS.map(({ label, Icon }) => (
        <div key={label} className="stat">
          <span className="stat__label">
            <Icon {...ICON} />
            {label}
          </span>
          <div className="stat__value">—</div>
          <div className="stat__hint">No data yet</div>
        </div>
      ))}
    </section>
  );
}

function NoActivity() {
  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Recent activity</h2>
        <p>Purchases, handovers and repairs, newest first.</p>
      </div>
      <div className="empty">
        <span className="empty__icon">
          <History size={20} strokeWidth={1.75} />
        </span>
        <strong>No activity yet</strong>
        <span>When assets are added or change hands, they'll show up here.</span>
      </div>
    </section>
  );
}
