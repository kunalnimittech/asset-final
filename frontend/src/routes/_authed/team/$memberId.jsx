import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  AppWindow,
  ArrowLeft,
  Building2,
  ClipboardList,
  Laptop,
  MessageSquareWarning,
  PackageOpen,
  ShieldCheck,
  ShieldOff,
  Store,
  UserRound,
  Wrench,
} from "lucide-react";
import { guard } from "../../../lib/guard";
import { roleLabel } from "../../../lib/access";
import { formatDate } from "../../../lib/format";
import { teamMemberQuery } from "../../../queries/team";
import { PRIORITY_TONE } from "../../../queries/complaints";
import { KIND_LABEL, ROUTE_LABEL, STATUS_TONE } from "../../../queries/work-orders";
import { StatusChip } from "../../../features/requests/StatusChip";
import { UserAvatar } from "../../../components/UserAvatar";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/team/team.css";

export const Route = createFileRoute("/_authed/team/$memberId")({
  beforeLoad: guard("team"),
  loader: ({ context, params }) => context.queryClient.prefetchQuery(teamMemberQuery(params.memberId)),
  component: MemberPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

/** Still somebody's problem — the same words the lists use. */
const COMPLAINT_OPEN = ["Open", "In progress"];
const JOB_LIVE = ["Open", "In progress", "On hold"];
const REQUEST_OPEN = ["Submitted", "In review", "Awaiting stock"];

/** One person on your team: what they hold, and every record of theirs. */
function MemberPage() {
  const { memberId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const query = useQuery(teamMemberQuery(memberId));

  const back = (
    <Link to="/team" className="back-link">
      <ArrowLeft {...ICON} />
      My team
    </Link>
  );
  if (query.isPending) {
    return (
      <div className="page-head">
        {back}
        <p>Loading…</p>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="page-head">
        {back}
        <h1>Not on your team</h1>
        <p>{query.error.message}</p>
      </div>
    );
  }

  const { person, items, complaints, jobs, requests } = query.data;
  const openComplaints = complaints.filter((c) => COMPLAINT_OPEN.includes(c.status)).length;
  const liveJobs = jobs.filter((j) => JOB_LIVE.includes(j.status)).length;
  const openRequests = requests.filter((r) => REQUEST_OPEN.includes(r.status)).length;

  return (
    <>
      <div className="page-head">
        {back}
        <div className="team-head">
          <UserAvatar user={person} size={44} />
          <div className="team-head__who">
            <h1>{person.name}</h1>
            <p>
              {person.email} · <span className="role-chip">{roleLabel(person.role)}</span>
              {person.status !== "Active" && <> · switched off</>}
            </p>
          </div>
        </div>
        <p>Reports to you. On the team since {formatDate(person.since)}.</p>
      </div>

      <section className="stats team-stats" aria-label={`${person.name}'s summary`}>
        <Stat label="Holding" Icon={PackageOpen} value={items.length} hint="Laptops and seats with them" />
        <Stat label="Open complaints" Icon={MessageSquareWarning} value={openComplaints} hint={`${complaints.length} raised in all`} />
        <Stat label="Jobs running" Icon={Wrench} value={liveJobs} hint="Somebody is fixing it" />
        <Stat label="Open requests" Icon={ClipboardList} value={openRequests} hint={`${requests.length} raised in all`} />
      </section>

      <Items items={items} />
      <Complaints rows={complaints} name={person.name} />
      <Jobs rows={jobs} name={person.name} />
      <Requests rows={requests} me={user.id} name={person.name} />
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

function Panel({ title, note, children }) {
  return (
    <section className="panel team-panel">
      <div className="panel__head">
        <h2>{title}</h2>
        {note && <p className="muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }) {
  return <p className="panel__body muted">{children}</p>;
}

/** Everything with them right now, newest first. Warranty included: it decides who fixes it. */
function Items({ items }) {
  return (
    <Panel title="What they hold" note="With them right now — hardware and software seats.">
      {items.length === 0 ? (
        <Empty>Nothing has been handed to them yet.</Empty>
      ) : (
        <div className="table-wrap table-wrap--flush">
          <table className="table table--assets arrive">
            <thead>
              <tr>
                <th className="fit">Asset ID</th>
                <th>Item</th>
                <th className="fit">Since</th>
                <th className="fit">Warranty</th>
                <th className="fit">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.key}>
                  <td className="fit">
                    {r.kind === "SOFTWARE" ? (
                      <span className="kind-tag">
                        <AppWindow {...ICON} />
                        Seat
                      </span>
                    ) : (
                      <strong className="mono-num">{r.assetNo}</strong>
                    )}
                  </td>
                  <td>
                    <span className="item-cell">
                      {r.kind === "SOFTWARE" ? (
                        <AppWindow {...ICON} className="item-cell__icon" aria-hidden />
                      ) : (
                        <Laptop {...ICON} className="item-cell__icon" aria-hidden />
                      )}
                      <span className="cell-2">
                        <strong>
                          {r.product.brand} {r.product.productName}
                        </strong>
                        <span>{r.kind === "SOFTWARE" ? (r.licenseType === "PERPETUAL" ? "Perpetual" : "Subscription") : (r.serialNumber ?? "No serial")}</span>
                      </span>
                    </span>
                  </td>
                  <td className="fit muted">{formatDate(r.since)}</td>
                  <td className="fit">
                    <Warranty row={r} />
                  </td>
                  <td className="fit">
                    <StatusChip status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/** Under warranty or not: what it changes is who may be sent to fix it. */
function Warranty({ row }) {
  const till = row.kind === "SOFTWARE" ? row.expiresOn : row.warrantyTill;
  if (!till) return <span className="muted">No record</span>;
  const live = new Date(till) > new Date();
  return (
    <span className="team-warranty" data-under={live || undefined}>
      {live ? <ShieldCheck {...ICON} /> : <ShieldOff {...ICON} />}
      {live ? `Till ${formatDate(till)}` : `Ended ${formatDate(till)}`}
    </span>
  );
}

/** Theirs to read: a manager already opens their team's complaints. */
function Complaints({ rows, name }) {
  return (
    <Panel title="Complaints" note="Problems they reported. Open one to follow it.">
      {rows.length === 0 ? (
        <Empty>{name} hasn&apos;t reported a problem yet.</Empty>
      ) : (
        <div className="table-wrap table-wrap--flush">
          <table className="table table--assets arrive">
            <thead>
              <tr>
                <th className="fit">Complaint</th>
                <th>What&apos;s wrong</th>
                <th className="fit">Priority</th>
                <th className="fit">Raised</th>
                <th className="fit">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="fit">
                    <Link to="/complaints/$complaintId" params={{ complaintId: String(c.id) }} className="mono-num asset-link">
                      {c.complaintNo}
                    </Link>
                  </td>
                  <td>
                    <span className="cell-2">
                      <strong>{c.title}</strong>
                      <span>{c.itemLabel}</span>
                    </span>
                  </td>
                  <td className="fit">
                    <StatusChip status={c.priority} tone={PRIORITY_TONE[c.priority]} />
                  </td>
                  <td className="fit muted">{formatDate(c.createdAt)}</td>
                  <td className="fit">
                    <StatusChip status={c.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/** Which route sent it out — the same marks the Work orders list uses. */
const RouteIcon = ({ route, ...rest }) =>
  route === "internal" ? <UserRound {...rest} /> : route === "unofficial" ? <Store {...rest} /> : <Building2 {...rest} />;

function Jobs({ rows, name }) {
  return (
    <Panel title="Work orders" note="The jobs raised off their complaints: who is fixing what.">
      {rows.length === 0 ? (
        <Empty>Nothing of {name}&apos;s has been sent out to be fixed.</Empty>
      ) : (
        <div className="table-wrap table-wrap--flush">
          <table className="table table--assets arrive">
            <thead>
              <tr>
                <th className="fit">Job</th>
                <th>What it is</th>
                <th className="col-holder">With</th>
                <th className="fit">Due</th>
                <th className="fit">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.id}>
                  <td className="fit">
                    <Link to="/work-orders/$workOrderId" params={{ workOrderId: String(w.id) }} className="mono-num asset-link">
                      {w.workOrderNo}
                    </Link>
                  </td>
                  <td>
                    <span className="cell-2">
                      <strong>{w.title}</strong>
                      <span>
                        {KIND_LABEL[w.kind] ?? w.kind} · {w.itemLabel}
                      </span>
                    </span>
                  </td>
                  <td className="col-holder">
                    <span className="team-route">
                      <RouteIcon route={w.route} {...ICON} />
                      <span className="cell-2">
                        <strong>{w.assignee?.name ?? w.repairContact?.name ?? "Nobody yet"}</strong>
                        <span>{w.repairContact?.company ?? ROUTE_LABEL[w.route] ?? "In-house"}</span>
                      </span>
                    </span>
                  </td>
                  <td className="fit muted">{w.dueOn ? formatDate(w.dueOn) : "—"}</td>
                  <td className="fit">
                    <StatusChip status={w.status} tone={STATUS_TONE[w.status]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/**
 * Their requests. A request opens only for the manager it was sent to, which
 * is how it has always worked — so one that went to somebody else is listed
 * with where it sits, and no link that would only 404.
 */
function Requests({ rows, me, name }) {
  return (
    <Panel title="Requests" note="What they asked for. The ones sent to you open from here.">
      {rows.length === 0 ? (
        <Empty>{name} hasn&apos;t asked for anything yet.</Empty>
      ) : (
        <div className="table-wrap table-wrap--flush">
          <table className="table table--assets arrive">
            <thead>
              <tr>
                <th className="fit">Request</th>
                <th>What they asked for</th>
                <th className="fit">Raised</th>
                <th className="fit">Sitting with</th>
                <th className="fit">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const mine = r.reportingTo?.id === me;
                return (
                  <tr key={r.id}>
                    <td className="fit">
                      {mine ? (
                        <Link to="/requests/$requestId" params={{ requestId: String(r.id) }} className="mono-num asset-link">
                          {r.requestNo}
                        </Link>
                      ) : (
                        <strong className="mono-num">{r.requestNo}</strong>
                      )}
                    </td>
                    <td>
                      <span className="cell-2">
                        <strong>{r.summary || "Nothing listed"}</strong>
                        <span>
                          {r.itemCount} {r.itemCount === 1 ? "item" : "items"}
                        </span>
                      </span>
                    </td>
                    <td className="fit muted">{formatDate(r.requestedDate)}</td>
                    <td className="fit muted">{mine ? "You" : (r.stage ?? "—")}</td>
                    <td className="fit">
                      <StatusChip status={r.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
