import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ClipboardList, History, Hourglass, Loader, MessageSquareWarning, Package, PackageCheck, UserCheck, Wrench } from "lucide-react";
import { UserAvatar } from "../../components/UserAvatar";
import { sessionQuery } from "../../queries/session";
import { requestsQuery } from "../../queries/requests";
import { activityQuery } from "../../queries/activity";
import { myInvitesQuery } from "../../queries/team";
import { hardwareQuery } from "../../queries/assets";
import { guard } from "../../lib/guard";
import { accessFor, canRaiseRequest, canSeePrices, roleLabel } from "../../lib/access";
import { formatDate, formatINR } from "../../lib/format";
import { StatusChip } from "../../features/requests/StatusChip";
import { TeamInviteCard } from "../../features/team/TeamInvites";
import "../../features/requests/requests.css";
import { SkeletonList } from "../../components/Skeleton";

export const Route = createFileRoute("/_authed/dashboard")({
  beforeLoad: guard("dashboard"),
  loader: ({ context }) => {
    // Only ask for what this person is allowed to open.
    if (accessFor(context.user, "requests")) context.queryClient.prefetchQuery(requestsQuery());
    if (accessFor(context.user, "assets")) context.queryClient.prefetchQuery(hardwareQuery());
    // Everyone has their own activity, whatever their role.
    context.queryClient.prefetchQuery(activityQuery());
    // A manager may have asked them to join their team. Usually empty.
    context.queryClient.prefetchQuery(myInvitesQuery());
  },
  component: DashboardPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

function DashboardPage() {
  const { user: contextUser } = Route.useRouteContext();
  const { data: session } = useQuery(sessionQuery());
  const user = session?.user ?? contextUser;
  const first = (user.name || "").split(" ")[0] || "there";
  const requestAccess = accessFor(user, "requests");
  const assetAccess = accessFor(user, "assets");
  const seesAllAssets = assetAccess === "full" || assetAccess === "view";
  // Whoever looks after everyone's requests gets the org list; everybody else
  // gets their own activity, which is the only thing that means much to them.
  const orgRequests = requestAccess === "full" || requestAccess === "view";

  return (
    <>
      <div className="page-head">
        <h1>Welcome back, {first}</h1>
        <p>{requestAccess === "own" ? "Your requests at a glance." : "Here's what's happening with NimitTech's assets."}</p>
      </div>

      {/* Somebody asked them to join their team: it is waiting on them, so it
          sits above everything else until they answer. */}
      <TeamInviteCard />

      {requestAccess ? <RequestStats own={requestAccess === "own"} /> : seesAllAssets ? <AssetStats /> : <PlaceholderStats />}

      <div className="split">
        {orgRequests ? <RecentRequests canRaise={canRaiseRequest(user)} prices={canSeePrices(user)} /> : <RecentActivity canRaise={canRaiseRequest(user)} />}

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
    {
      label: "Being reviewed",
      Icon: Hourglass,
      value: count((r) => r.status === "Submitted" || r.status === "In review"),
      hint: "With the admin or a manager",
    },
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

/** Every laptop, for the roles that look after them. */
function AssetStats() {
  const { data, isPending } = useQuery(hardwareQuery());
  const list = data ?? [];
  const count = (pred) => (isPending ? "—" : list.filter(pred).length);
  const stats = [
    { label: "Total assets", Icon: Package, value: isPending ? "—" : list.length, hint: "Laptops and devices on the register" },
    { label: "In stock", Icon: PackageCheck, value: count((a) => a.status === "In stock"), hint: "Ready to hand out" },
    { label: "With people", Icon: UserCheck, value: count((a) => a.status === "Assigned"), hint: "Out with someone" },
    { label: "In repair", Icon: Wrench, value: count((a) => a.status === "In repair"), hint: "Away being fixed" },
  ];
  return (
    <section className="stats" aria-label="Assets summary">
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

/** Everyone's latest five, for whoever looks after requests. */
function RecentRequests({ canRaise, prices }) {
  const { data, isPending, isError, error } = useQuery(requestsQuery());
  const recent = (data ?? []).slice(0, 5);
  return (
    <section className="panel">
      <div className="panel__head panel__head--row">
        <div>
          <h2>Recent requests</h2>
          <p>The latest five from everyone.</p>
        </div>
        <Link to="/requests" className="btn">
          View all
        </Link>
      </div>
      {isPending && <SkeletonList what="requests" rows={5} />}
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
                    {r.requestedBy.name} · {formatDate(r.requestedDate)} · {r.itemCount} {r.itemCount === 1 ? "item" : "items"}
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

// Someone with neither requests nor assets (a vendor, for now): four dashes
// said nothing, so the row is left out entirely.
const PlaceholderStats = () => null;

// What this person has been up to: what they asked for, what they reported,
// the jobs handed to them, and the things handed over to them. Everyone has
// some of it, which is why this is what a technician or a vendor sees here.
const ACTIVITY = {
  request: { Icon: ClipboardList, what: "Request" },
  complaint: { Icon: MessageSquareWarning, what: "Complaint" },
  work_order: { Icon: Wrench, what: "Work order" },
  asset: { Icon: Package, what: "Handed to you" },
};
// Work order statuses the rest of the app doesn't know a tone for.
const TONE = { "On hold": "muted", Done: "ok", Cancelled: "muted", Yours: "ok", Returned: "muted" };

function RecentActivity({ canRaise }) {
  const { data, isPending, isError, error } = useQuery(activityQuery());
  const rows = data ?? [];
  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Recent activity</h2>
        <p>Yours only: what you asked for, what you reported, and what came your way.</p>
      </div>
      {isPending && <SkeletonList what="activity" rows={5} />}
      {isError && (
        <div className="panel__body">
          <p className="form-error">{error.message}</p>
        </div>
      )}
      {data && rows.length === 0 && (
        <div className="empty">
          <span className="empty__icon">
            <History size={20} strokeWidth={1.75} />
          </span>
          <strong>Nothing yet</strong>
          <span>Ask for something, report a problem, or wait for a laptop to come your way — it all shows up here.</span>
          {canRaise && (
            <Link to="/requests/new" className="btn btn--primary" style={{ marginTop: 12 }}>
              New request
            </Link>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <ul className="recent recent--activity arrive">
          {rows.map((a) => (
            <li key={`${a.kind}-${a.id}`}>
              <ActivityRow item={a} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One line. A handover with no label code has nowhere to go, so it isn't a link. */
function ActivityRow({ item: a }) {
  const { Icon, what } = ACTIVITY[a.kind] ?? ACTIVITY.request;
  const body = (
    <>
      <span className="recent__icon" aria-hidden>
        <Icon {...ICON} />
      </span>
      <span className="cell-2">
        <strong>{a.title}</strong>
        <span>
          {a.sub} · <span className="recent__when">{formatDate(a.at)}</span>
        </span>
      </span>
      <StatusChip status={a.status} tone={TONE[a.status]} />
    </>
  );
  if (!a.link) {
    return (
      <div className="recent__flat" title={what}>
        {body}
      </div>
    );
  }
  return (
    <Link to={a.link} title={what}>
      {body}
    </Link>
  );
}
