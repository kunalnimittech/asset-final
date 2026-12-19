import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CalendarClock, CalendarDays, CalendarPlus, CheckCircle2, CircleSlash, Wrench } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { api } from "../../../lib/api";
import { pmPlanQuery } from "../../../queries/maintenance";
import { peopleQuery } from "../../../queries/assets";
import "../../../features/requests/requests.css";
import "../../../features/maintenance/maintenance.css";

export const Route = createFileRoute("/_authed/maintenance/$planId")({
  beforeLoad: guard("maintenance"),
  loader: ({ context, params }) => context.queryClient.prefetchQuery(pmPlanQuery(params.planId)),
  component: PlanPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pretty = (d) => {
  const x = new Date(d);
  return `${x.getDate()} ${MONTHS[x.getMonth()]} ${x.getFullYear()}`;
};

function PlanPage() {
  const { planId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const plan = useQuery(pmPlanQuery(planId));
  const [error, setError] = useState("");
  const [extra, setExtra] = useState("");

  const refresh = () => qc.invalidateQueries({ queryKey: ["maintenance"] });
  const p = plan.data;

  const addVisit = useMutation({
    mutationFn: () => api(`/maintenance/${planId}/visits`, { method: "POST", body: { dueOn: extra } }),
    onSuccess: () => {
      setExtra("");
      setError("");
      refresh();
    },
    onError: (err) => setError(err.message),
  });

  const cancel = useMutation({
    mutationFn: (reason) => api(`/maintenance/${planId}/cancel`, { method: "POST", body: { reason } }),
    onSuccess: refresh,
    onError: (err) => setError(err.message),
  });

  if (plan.isPending) return <p className="muted">Loading…</p>;
  if (plan.isError) return <p className="form-error">{plan.error.message}</p>;

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <Link to="/maintenance" className="back-link">
            <ArrowLeft {...ICON} />
            Maintenance
          </Link>
          <h1>
            {p.planNo} · {p.kindLabel}
          </h1>
          <p>
            {p.asset.assetNo} · {p.label}
            {p.vendor ? ` · ${p.vendor.name}` : ""}
          </p>
        </div>
        {p.can.cancel && (
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => {
              const why = window.prompt("Why is this schedule being stopped?");
              if (why && why.trim()) cancel.mutate(why.trim());
            }}
          >
            <CircleSlash {...ICON} />
            Stop this schedule
          </button>
        )}
      </div>

      {error && <p className="form-error">{error}</p>}

      <section className="stats">
        <Stat label="Runs from" Icon={CalendarDays} value={pretty(p.startsOn)} hint={`until ${pretty(p.endsOn)}`} />
        <Stat label="Service every" Icon={CalendarClock} value={`${p.intervalMonths} mo`} hint={`${p.total} in all`} />
        <Stat label="Done so far" Icon={CheckCircle2} value={`${p.done} of ${p.total}`} hint={p.next ? `next ${pretty(p.next.dueOn)}` : "nothing left"} />
        <Stat label="Overdue" Icon={AlertTriangle} value={p.late} hint={p.late ? "needs attention" : "all on time"} />
      </section>

      <section className="panel">
        <header className="panel__head">
          <h2>Every service on this plan</h2>
          <p>A service becomes a work order when you raise one. Closing that work order ticks the service off here.</p>
        </header>
        <div className="pm-rows">
          {p.visits.map((v) => (
            <VisitRow key={v.id} v={v} plan={p} user={user} onDone={refresh} onError={setError} />
          ))}
        </div>
        {p.can.addVisit && (
          <div className="panel__foot">
            <div className="pm-add">
              <label className="form-field">
                <span>Add an extra service</span>
                <input type="date" value={extra} onChange={(e) => setExtra(e.target.value)} />
              </label>
              <button type="button" className="btn btn--compact" disabled={!extra || addVisit.isPending} onClick={() => addVisit.mutate()}>
                <CalendarPlus {...ICON} />
                {addVisit.isPending ? "Adding…" : "Add it"}
              </button>
            </div>
          </div>
        )}
      </section>

      {p.notes && (
        <section className="panel">
          <header className="panel__head">
            <h2>Notes</h2>
          </header>
          <div className="panel__body">
            <p>{p.notes}</p>
          </div>
        </section>
      )}
    </>
  );
}

function VisitRow({ v, plan, user, onDone, onError }) {
  const manages = can(user, "maintenance.manage");
  const internal = plan.kind === "inhouse";
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState("");
  const people = useQuery({ ...peopleQuery(), enabled: open && internal });

  const raise = useMutation({
    mutationFn: () => api(`/maintenance/visits/${v.id}/work-order`, { method: "POST", body: internal ? { assigneeId: who } : {} }),
    onSuccess: () => {
      setOpen(false);
      onDone();
    },
    onError: (err) => onError(err.message),
  });

  const done = useMutation({
    mutationFn: () => api(`/maintenance/visits/${v.id}/done`, { method: "POST", body: {} }),
    onSuccess: onDone,
    onError: (err) => onError(err.message),
  });

  const sub = [v.note, v.cost ? `\u20b9${v.cost}` : null, v.workOrder?.status && `job ${v.workOrder.status.toLowerCase()}`].filter(Boolean).join(" \u00b7 ");

  return (
    <div className="pm-row">
      <span className="pm-row__when">{pretty(v.dueOn)}</span>
      <span className="pm-row__what">
        <strong>{v.doneOn ? `Done ${pretty(v.doneOn)}` : "Scheduled service"}</strong>
        {sub && <span>{sub}</span>}
        {open && internal && (
          <select className="select pm-who" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Who is doing it?</option>
            {(people.data ?? []).map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        )}
      </span>
      <span className="pm-row__end">
        <span className="pm-state" data-state={v.state}>
          {v.state}
        </span>
        {v.workOrder && (
          <Link to="/work-orders/$workOrderId" params={{ workOrderId: String(v.workOrder.id) }} className="btn btn--compact">
            {v.workOrder.workOrderNo}
          </Link>
        )}
        {manages && v.status === "Due" && !v.workOrder && !internal && (
          <button type="button" className="btn btn--compact" disabled={raise.isPending} onClick={() => raise.mutate()}>
            <Wrench {...ICON} />
            {raise.isPending ? "…" : "Raise job"}
          </button>
        )}
        {manages && v.status === "Due" && !v.workOrder && internal && !open && (
          <button type="button" className="btn btn--compact" onClick={() => setOpen(true)}>
            <Wrench {...ICON} />
            Raise job
          </button>
        )}
        {manages && v.status === "Due" && !v.workOrder && internal && open && (
          <button type="button" className="btn btn--compact btn--primary" disabled={!who || raise.isPending} onClick={() => raise.mutate()}>
            {raise.isPending ? "…" : "Hand it over"}
          </button>
        )}
        {manages && v.status === "Due" && (
          <button type="button" className="btn btn--compact" disabled={done.isPending} onClick={() => done.mutate()}>
            {done.isPending ? "…" : "Mark done"}
          </button>
        )}
      </span>
    </div>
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
