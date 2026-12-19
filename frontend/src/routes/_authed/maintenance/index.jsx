import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, List, Plus, Wrench } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { api } from "../../../lib/api";
import { calendarQuery, pmExpiringQuery, pmOverviewQuery } from "../../../queries/maintenance";
import "../../../features/requests/requests.css";
import "../../../features/maintenance/maintenance.css";

export const Route = createFileRoute("/_authed/maintenance/")({
  beforeLoad: guard("maintenance"),
  component: MaintenancePage,
});

const ICON = { size: 16, strokeWidth: 1.75 };
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];


const MAX_PER_DAY = 2;

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const sameDay = (a, b) => iso(a) === iso(b);
const pretty = (d) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;




function monthGrid(year, month) {
  const first = new Date(year, month, 1);

  const lead = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - lead);
  const weeks = [];
  for (let w = 0; w < 6; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) days.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d));
    weeks.push(days);

    const last = days[6];
    if (w >= 3 && last.getMonth() !== month && last > new Date(year, month + 1, 0)) break;
  }
  return weeks;
}




function groupForDay(visits) {
  const by = new Map();
  for (const v of visits) {
    const key = `${v.productId}|${v.kind}|${v.state}`;
    if (!by.has(key)) by.set(key, { ...v, count: 0 });
    by.get(key).count += 1;
  }
  return [...by.values()];
}

function MaintenancePage() {
  const { user } = Route.useRouteContext();
  const manages = can(user, "maintenance.manage");

  const today = new Date();
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [view, setView] = useState("month");
  const [picked, setPicked] = useState(null);

  const from = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const to = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  const feed = useQuery(calendarQuery(iso(from), iso(to)));
  const overview = useQuery(pmOverviewQuery());
  const expiring = useQuery(pmExpiringQuery());

  const visits = useMemo(() => feed.data ?? [], [feed.data]);


  const byDay = useMemo(() => {
    const map = new Map();
    for (const v of visits) {
      const key = iso(new Date(v.dueOn));
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(v);
    }
    return map;
  }, [visits]);

  const weeks = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const dayList = picked ? (byDay.get(picked) ?? []) : [];


  const listRows = useMemo(() => [...visits].sort((a, b) => new Date(a.dueOn) - new Date(b.dueOn)), [visits]);

  function step(by) {
    setPicked(null);
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + by, 1));
  }

  const o = overview.data;

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Preventive maintenance</h1>
          <p>Which asset is due for service, and when. A service that falls due becomes a work order for whoever does the job.</p>
        </div>
        {manages && (
          <Link to="/assets" className="btn btn--primary">
            <Plus {...ICON} />
            Pick an asset to schedule
          </Link>
        )}
      </div>

      <section className="stats">
        <Stat label="Overdue" Icon={AlertTriangle} value={o ? o.late : "—"} hint="Should already have been done" />
        <Stat label="Due in 60 days" Icon={CalendarClock} value={o ? o.dueSoon : "—"} hint="Coming up" />
        <Stat label="Live schedules" Icon={ClipboardList} value={o ? o.plans : "—"} hint="Assets under a plan" />
        <Stat label="No schedule" Icon={Wrench} value={o ? o.noPlan : "—"} hint="Assets nobody services" />
      </section>

      <section className="panel">
        <div className="cal-bar">
          <div className="cal-nav">
            <button type="button" className="cal-step" onClick={() => step(-1)} aria-label="Previous month">
              <ChevronLeft size={16} strokeWidth={2} />
            </button>
            <h2>
              {MONTHS[cursor.getMonth()]} {cursor.getFullYear()}
            </h2>
            <button type="button" className="cal-step" onClick={() => step(1)} aria-label="Next month">
              <ChevronRight size={16} strokeWidth={2} />
            </button>
            <button
              type="button"
              className="btn btn--compact"
              onClick={() => {
                setPicked(null);
                setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
              }}
            >
              Today
            </button>
          </div>

          <div className="chips" role="tablist" aria-label="How to show it">
            <button type="button" role="tab" aria-selected={view === "month"} className="chip" onClick={() => setView("month")}>
              <CalendarDays {...ICON} />
              Month
            </button>
            <button type="button" role="tab" aria-selected={view === "list"} className="chip" onClick={() => setView("list")}>
              <List {...ICON} />
              List
              <span className="chip__count">{visits.length}</span>
            </button>
          </div>
        </div>

        {feed.isError && (
          <div className="panel__body">
            <p className="form-error">{feed.error.message}</p>
          </div>
        )}

        {view === "month" && (
          <>
            <div className="cal">
              <div className="cal__dow">
                {DOW.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              {weeks.map((week) => (
                <div className="cal__week" key={iso(week[0])}>
                  {week.map((day) => {
                    const key = iso(day);
                    const all = byDay.get(key) ?? [];
                    const groups = groupForDay(all);
                    return (
                      <button
                        type="button"
                        key={key}
                        className="cal__day"
                        data-muted={day.getMonth() !== cursor.getMonth()}
                        data-today={sameDay(day, today)}
                        aria-pressed={picked === key}
                        onClick={() => setPicked(picked === key ? null : key)}
                      >
                        <span className="cal__num">{day.getDate()}</span>
                        {groups.slice(0, MAX_PER_DAY).map((g) => (
                          <span className="cal__ev" data-state={g.state} key={`${g.productId}-${g.kind}-${g.state}`}>
                            {g.count > 1 ? `${g.count} × ` : ""}
                            {g.label} — {g.kindLabel}
                          </span>
                        ))}
                        {groups.length > MAX_PER_DAY && <span className="cal__more">+{groups.length - MAX_PER_DAY} more</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="cal__legend">
              <span>
                <i className="cal__dot" style={{ borderColor: "var(--accent)", background: "var(--accent-wash)" }} /> Due
              </span>
              <span>
                <i className="cal__dot" style={{ borderColor: "var(--danger)", background: "var(--danger-soft)" }} /> Overdue
              </span>
              <span>
                <i className="cal__dot" style={{ borderColor: "#15803d", background: "rgba(21,128,61,.1)" }} /> Done
              </span>
              <span>
                <i className="cal__dot" style={{ borderColor: "var(--line)", background: "var(--surface-2)" }} /> Skipped
              </span>
            </div>
          </>
        )}

        {view === "list" && (
          <>
            {listRows.length === 0 && !feed.isPending && (
              <div className="empty">
                <span className="empty__icon">
                  <CalendarClock size={20} strokeWidth={1.75} />
                </span>
                <strong>Nothing due this month</strong>
                <span>Move to another month, or put an asset on a schedule from its page.</span>
              </div>
            )}
            {listRows.length > 0 && (
              <div className="pm-rows">
                {listRows.map((v) => (
                  <VisitRow key={v.id} v={v} manages={manages} />
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {picked && (
        <section className="panel">
          <header className="panel__head">
            <h2>{pretty(new Date(`${picked}T00:00:00`))}</h2>
            <p>
              {dayList.length === 0
                ? "Nothing is due on this day."
                : `${dayList.length} service${dayList.length === 1 ? "" : "s"} on this day.`}
            </p>
          </header>
          {dayList.length > 0 && (
            <div className="pm-rows">
              {dayList.map((v) => (
                <VisitRow key={v.id} v={v} manages={manages} />
              ))}
            </div>
          )}
        </section>
      )}
      {expiring.data?.length > 0 && (
        <section className="panel">
          <header className="panel__head">
            <h2>Running out soon</h2>
            <p>
              {expiring.data.length} schedule{expiring.data.length === 1 ? "" : "s"} end within 60 days. Renew them before they lapse.
            </p>
          </header>
          <div className="pm-rows">
            {expiring.data.map((p) => (
              <div className="pm-row" key={p.id}>
                <span className="pm-row__when">{pretty(new Date(p.endsOn))}</span>
                <span className="pm-row__what">
                  <strong>
                    {p.asset.assetNo} · {p.label}
                  </strong>
                  <span>
                    {p.kindLabel}
                    {p.vendor ? ` · ${p.vendor.name}` : ""}
                  </span>
                </span>
                <span className="pm-row__end">
                  <span className="pm-state" data-state={p.endsInDays <= 14 ? "Late" : "Due"}>
                    {p.endsInDays === 0 ? "Ends today" : `${p.endsInDays} days left`}
                  </span>
                  <Link to="/maintenance/$planId" params={{ planId: String(p.id) }} className="btn btn--compact">
                    Open
                  </Link>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

    </>
  );
}


function VisitRow({ v, manages }) {
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["maintenance"] });

  const done = useMutation({
    mutationFn: () => api(`/maintenance/visits/${v.id}/done`, { method: "POST", body: {} }),
    onSuccess: refresh,
    onError: (err) => setError(err.message),
  });

  return (
    <div className="pm-row">
      <span className="pm-row__when">{pretty(new Date(v.dueOn))}</span>
      <span className="pm-row__what">
        <strong>
          {v.assetNo} · {v.label}
        </strong>
        <span>
          {[v.kindLabel, v.vendor, v.holder && `with ${v.holder}`, error].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="pm-row__end">
        <span className="pm-state" data-state={v.state}>
          {v.state === "Late" ? `${Math.abs(v.daysAway)} days late` : v.state === "Due" ? `in ${v.daysAway} days` : v.state}
        </span>
        {v.workOrder && (
          <Link to="/work-orders/$workOrderId" params={{ workOrderId: String(v.workOrder.id) }} className="btn btn--compact">
            {v.workOrder.workOrderNo}
          </Link>
        )}
        <Link to="/maintenance/$planId" params={{ planId: String(v.planId) }} className="btn btn--compact">
          Plan
        </Link>
        {manages && v.status === "Due" && !v.workOrder && (
          <button type="button" className="btn btn--compact" disabled={done.isPending} onClick={() => done.mutate()}>
            {done.isPending ? "Saving…" : "Mark done"}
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
