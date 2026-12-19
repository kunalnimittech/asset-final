import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, CalendarPlus } from "lucide-react";
import { api } from "../../lib/api";
import { pmForAssetQuery } from "../../queries/maintenance";
import "./maintenance.css";

const ICON = { size: 16, strokeWidth: 1.75 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pretty = (d) => {
  const x = new Date(d);
  return `${x.getDate()} ${MONTHS[x.getMonth()]} ${x.getFullYear()}`;
};

const KINDS = [
  ["amc", "AMC"],
  ["warranty", "Warranty service"],
  ["vendor", "Vendor visit"],
  ["inhouse", "We do it ourselves"],
];

const today = () => new Date().toISOString().slice(0, 10);

/* The only place a schedule can be started by hand: on the asset it is for. */
export function ServiceSchedule({ assetId }) {
  const qc = useQueryClient();
  const ask = useQuery(pmForAssetQuery(assetId));
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ kind: "amc", startsOn: today(), months: 24, intervalMonths: 3 });

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const create = useMutation({
    mutationFn: () =>
      api("/maintenance", {
        method: "POST",
        body: { assetId, kind: form.kind, startsOn: form.startsOn, months: Number(form.months), intervalMonths: Number(form.intervalMonths) },
      }),
    onSuccess: () => {
      setOpen(false);
      setError("");
      qc.invalidateQueries({ queryKey: ["maintenance"] });
    },
    onError: (err) => setError(err.message),
  });

  if (!ask.data) return null;
  const { plans, can } = ask.data;
  const live = plans.filter((p) => p.status === "Active");

  return (
    <section className="panel">
      <div className="panel__head panel__head--row">
        <div>
          <h2>Service schedule</h2>
          <p>When this one is due for service, and who does it.</p>
        </div>
        {can.add && live.length === 0 && !open && (
          <button type="button" className="btn btn--compact" onClick={() => setOpen(true)}>
            <CalendarPlus {...ICON} />
            Put it on a schedule
          </button>
        )}
      </div>

      {plans.length > 0 && (
        <div className="pm-rows">
          {plans.map((p) => (
            <div className="pm-row pm-row--narrow" key={p.id}>
              <span className="pm-row__what">
                <strong>
                  {p.planNo} · {p.kindLabel}
                </strong>
                <span>
                  {`every ${p.intervalMonths} month${p.intervalMonths === 1 ? "" : "s"}, ${pretty(p.startsOn)} to ${pretty(p.endsOn)}`}
                </span>
                {p.vendor && <span>{p.vendor.name}</span>}
              </span>
              <span className="pm-row__end">
                <span className="pm-state" data-state={p.late ? "Late" : p.status === "Active" ? "Due" : "Skipped"}>
                  {p.status === "Active" ? `${p.done} of ${p.total} done` : p.status}
                </span>
                <Link to="/maintenance/$planId" params={{ planId: String(p.id) }} className="btn btn--compact">
                  Open
                </Link>
              </span>
            </div>
          ))}
        </div>
      )}

      {plans.length === 0 && !open && (
        <div className="panel__body">
          <p className="muted">
            <CalendarClock {...ICON} /> Nobody services this one on a schedule yet.
          </p>
        </div>
      )}

      {open && (
        <div className="panel__body pm-new">
          <label className="form-field">
            <span>What kind</span>
            <select className="select select--field" value={form.kind} onChange={set("kind")}>
              {KINDS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Starts on</span>
            <input type="date" value={form.startsOn} onChange={set("startsOn")} />
          </label>
          <label className="form-field">
            <span>Runs for (months)</span>
            <input type="number" min="1" max="120" value={form.months} onChange={set("months")} />
          </label>
          <label className="form-field">
            <span>Service every (months)</span>
            <input type="number" min="1" max="60" value={form.intervalMonths} onChange={set("intervalMonths")} />
          </label>
          {error && <p className="form-error">{error}</p>}
          <div className="pm-new__act">
            <button type="button" className="btn btn--primary btn--compact" disabled={create.isPending} onClick={() => create.mutate()}>
              {create.isPending ? "Saving…" : "Start the schedule"}
            </button>
            <button type="button" className="btn btn--compact" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
