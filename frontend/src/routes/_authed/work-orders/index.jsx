import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppWindow, Building2, CalendarClock, Laptop, Search, Store, UserRound, Wrench } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { formatDate } from "../../../lib/format";
import { workOrdersQuery, KIND_LABEL, LIVE, ROUTE_LABEL, STATUS_TONE } from "../../../queries/work-orders";
import { PRIORITY_TONE } from "../../../queries/complaints";
import { StatusChip } from "../../../features/requests/StatusChip";
import { Pager } from "../../../components/Pager";
import { SkeletonTable } from "../../../components/Skeleton";
import { usePage } from "../../../lib/use-page";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/complaints/complaints.css";

export const Route = createFileRoute("/_authed/work-orders/")({
  beforeLoad: guard("work-orders"),
  loader: ({ context }) => context.queryClient.prefetchQuery(workOrdersQuery()),
  component: WorkOrdersPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const STATES = [
  { id: "live", label: "Open", test: (w) => LIVE.includes(w.status) },
  { id: "done", label: "Done", test: (w) => w.status === "Done" },
  { id: "cancelled", label: "Cancelled", test: (w) => w.status === "Cancelled" },
  { id: "all", label: "All", test: () => true },
];
const WHERE = [
  { id: "", label: "Everywhere" },
  { id: "internal", label: "In-house" },
  { id: "warranty", label: "Brand service" },
  { id: "official", label: "Authorised centre" },
  { id: "unofficial", label: "Local shop" },
];

/** Which route sent it out. */
const RouteIcon = ({ route, ...rest }) =>
  route === "internal" ? <UserRound {...rest} /> : route === "unofficial" ? <Store {...rest} /> : <Building2 {...rest} />;

function WorkOrdersPage() {
  const { user } = Route.useRouteContext();
  const jobs = useQuery(workOrdersQuery());
  const runs = can(user, "workorders.manage");
  const seesAll = runs || can(user, "workorders.view_all");

  const [state, setState] = useState("live");
  const [where, setWhere] = useState("");
  const [search, setSearch] = useState("");

  const all = useMemo(() => jobs.data ?? [], [jobs.data]);
  const inScope = useMemo(() => all.filter((w) => !where || w.route === where), [all, where]);
  const counts = Object.fromEntries(STATES.map((s) => [s.id, inScope.filter(s.test).length]));
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const test = STATES.find((s) => s.id === state).test;
    return inScope.filter((w) => {
      if (!test(w)) return false;
      if (!q) return true;
      const who = `${w.assignee?.name ?? ""} ${w.repairContact?.name ?? ""} ${w.repairContact?.company ?? ""}`;
      return `${w.workOrderNo} ${w.title} ${w.itemLabel} ${who} ${w.complaint?.complaintNo ?? ""}`.toLowerCase().includes(q);
    });
  }, [inScope, state, search]);
  const page = usePage(shown, { reset: `${state}|${where}|${search}` });

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Work orders</h1>
          <p>
            {seesAll
              ? "Every job: who is fixing what, how far along it is, and what it cost. A job marked done resolves the complaint it came from."
              : user.role === "manager"
                ? "The jobs running on your team's complaints. Read only — whoever runs work orders moves them along."
                : "The jobs given to you. Open one to read the problem, see the photos, and say what you did."}
          </p>
        </div>
        {runs && (
          <Link to="/work-orders/new" className="btn">
            <Wrench {...ICON} />
            New work order
          </Link>
        )}
      </div>

      <section className="panel">
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Filter work orders">
              {STATES.map((s) => (
                <button key={s.id} type="button" role="tab" aria-selected={state === s.id} className="chip" onClick={() => setState(s.id)}>
                  {s.label}
                  <span className="chip__count">{counts[s.id]}</span>
                </button>
              ))}
            </div>
            <div className="picker-bar__tools">
              <select className="select" value={where} onChange={(e) => setWhere(e.target.value)} aria-label="Where it went">
                {WHERE.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
              {seesAll && (
                <label className="search">
                  <Search {...ICON} />
                  <input
                    type="search"
                    placeholder="WO no., item, who has it"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Search work orders"
                  />
                </label>
              )}
            </div>
          </div>
        )}

        {jobs.isPending && (
          <SkeletonTable
            what="work orders"
            className="table table--rows table--requests"
            cols={[
              { label: "Job", className: "fit", kind: "two" },
              { label: "What", kind: "two" },
              { label: "With", kind: "two" },
              { label: "Priority", className: "fit", kind: "chip" },
              { label: "Status", className: "fit", kind: "chip" },
            ]}
          />
        )}
        {jobs.isError && (
          <div className="panel__body">
            <p className="form-error">{jobs.error.message}</p>
          </div>
        )}

        {jobs.data && all.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Wrench size={20} strokeWidth={1.75} />
            </span>
            <strong>{seesAll ? "No work orders yet" : "Nothing on your plate"}</strong>
            <span>
              {seesAll
                ? "Open a complaint and raise a work order on it, or raise one on its own for servicing."
                : "When somebody hands you a job, it shows up here with the problem and the photos."}
            </span>
          </div>
        )}
        {all.length > 0 && shown.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Search size={20} strokeWidth={1.75} />
            </span>
            <strong>Nothing here</strong>
            <span>No work orders match this filter{search ? " and search" : ""}.</span>
          </div>
        )}

        {shown.length > 0 && (
          <>
            <JobTable rows={page.rows} />
            <Pager page={page} noun="work orders" />
          </>
        )}
      </section>
    </>
  );
}

function JobTable({ rows }) {
  const navigate = useNavigate();
  const open = (w) => navigate({ to: "/work-orders/$workOrderId", params: { workOrderId: String(w.id) } });
  const today = new Date().setHours(0, 0, 0, 0);
  return (
    <div className="table-wrap table-wrap--flush">
      <table className="table table--rows table--requests arrive">
        <thead>
          <tr>
            <th className="fit">Job</th>
            <th>What</th>
            <th>With</th>
            <th className="fit">Priority</th>
            <th className="fit">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((w) => {
            const late = w.dueOn && LIVE.includes(w.status) && new Date(w.dueOn).setHours(0, 0, 0, 0) < today;
            return (
              <tr key={w.id} onClick={() => open(w)}>
                <td className="fit">
                  <span className="cell-2">
                    <Link to="/work-orders/$workOrderId" params={{ workOrderId: String(w.id) }} className="req-no" onClick={(e) => e.stopPropagation()}>
                      {w.workOrderNo}
                    </Link>
                    <span>
                      {KIND_LABEL[w.kind]} · {formatDate(w.createdAt)}
                    </span>
                  </span>
                </td>
                <td className="cell-items">
                  <span className="item-cell">
                    {w.licenseSeatId ? (
                      <AppWindow {...ICON} className="item-cell__icon" aria-label="Software" />
                    ) : (
                      <Laptop {...ICON} className="item-cell__icon" aria-label="Hardware" />
                    )}
                    <span className="cell-2">
                      <strong className="cell-items__text">{w.title}</strong>
                      <span>
                        {w.itemLabel}
                        {w.complaint && <span className="wo-from"> · {w.complaint.complaintNo}</span>}
                      </span>
                    </span>
                  </span>
                </td>
                <td>
                  <span className="item-cell">
                    <RouteIcon route={w.route} {...ICON} className="item-cell__icon" />
                    <span className="cell-2">
                      <strong className="cell-items__text">{w.repairContact?.name ?? w.assignee?.name ?? "Nobody yet"}</strong>
                      <span>
                        {ROUTE_LABEL[w.route]}
                        {late && (
                          <span className="wo-late" title={`Due ${formatDate(w.dueOn)}`}>
                            <CalendarClock size={12} strokeWidth={2} />
                            late
                          </span>
                        )}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="fit">
                  <StatusChip status={w.priority} tone={PRIORITY_TONE[w.priority]} />
                </td>
                <td className="fit">
                  <StatusChip status={w.status} tone={STATUS_TONE[w.status]} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
