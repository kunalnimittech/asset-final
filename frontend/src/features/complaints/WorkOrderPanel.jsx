import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CalendarClock, Phone, ShieldCheck, ShieldOff, Store, UserRound, Wrench } from "lucide-react";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { peopleQuery } from "../../queries/assets";
import { repairContactsQuery, KIND_LABEL } from "../../queries/repair";
import { LIVE, ROUTE_LABEL, ROUTE_KIND, STATUS_TONE } from "../../queries/work-orders";
import { StatusChip } from "../requests/StatusChip";

const ICON = { size: 16, strokeWidth: 1.75 };

/**
 * The jobs on this complaint, and the form that raises the next one.
 *
 * The complaint is what the employee reported; a WORK ORDER is what somebody
 * was told to do about it. Raising one is two questions, in order:
 *
 *   1. in-house, or an outside repair contact?
 *   2. outside: in warranty -> the brand's service;
 *               out of warranty -> an authorised centre or a local shop.
 *
 * The warranty is read from the asset, so step 2 only ever offers what is
 * actually allowed.
 */
export function WorkOrderPanel({ complaint: c, onDone }) {
  const jobs = c.workOrders ?? [];
  const live = jobs.some((w) => LIVE.includes(w.status));
  // A manager reading their team's complaint sees the jobs but raises nothing.
  const mayRaise = Boolean(c.can?.assign);
  const [raising, setRaising] = useState(mayRaise && jobs.length === 0);

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>{jobs.length === 0 ? "Send for repair" : "Work orders"}</h2>
        <p>
          {jobs.length === 0
            ? "Raise a work order and hand it to whoever fixes it. They see the job, not the complaint."
            : live
              ? "Somebody is on it. This complaint resolves itself when the job is marked done — open the job to hand it to someone else."
              : mayRaise
                ? "Every job on this one has finished. Raise another if it needs a second go."
                : "Every job on this one has finished."}
        </p>
      </div>

      {jobs.length > 0 && (
        <ul className="wo-list panel__body">
          {jobs.map((w) => (
            <JobRow key={w.id} job={w} />
          ))}
        </ul>
      )}

      {raising ? (
        <RaiseForm
          complaint={c}
          onCancel={jobs.length ? () => setRaising(false) : null}
          onDone={async () => {
            setRaising(false);
            await onDone();
          }}
        />
      ) : (
        mayRaise &&
        !live && (
          <div className="panel__body">
            <button type="button" className="btn btn--compact" onClick={() => setRaising(true)}>
              <Wrench {...ICON} />
              Raise another work order
            </button>
          </div>
        )
      )}
    </section>
  );
}

/** Who the route sends it to. */
const RouteIcon = ({ route, ...rest }) =>
  route === "internal" ? <UserRound {...rest} /> : route === "unofficial" ? <Store {...rest} /> : <Building2 {...rest} />;

/** One job: its number, where it went, who has it, how far along. */
function JobRow({ job: w }) {
  const who = w.repairContact?.name ?? w.assignee?.name ?? "Nobody yet";
  return (
    <li className="wo-row">
      <span className="rep__icon" aria-hidden>
        <RouteIcon route={w.route} {...ICON} />
      </span>
      <span className="cell-2">
        <Link to="/work-orders/$workOrderId" params={{ workOrderId: String(w.id) }} className="req-no">
          {w.workOrderNo}
        </Link>
        <span>
          {ROUTE_LABEL[w.route]} · {who}
        </span>
      </span>
      <StatusChip status={w.status} tone={STATUS_TONE[w.status]} />
    </li>
  );
}

function RaiseForm({ complaint: c, onCancel, onDone }) {
  const queryClient = useQueryClient();
  const [outside, setOutside] = useState(false);
  const [kindRoute, setKindRoute] = useState("official");
  const [assigneeId, setAssigneeId] = useState("");
  const [contactId, setContactId] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [details, setDetails] = useState("");

  const contacts = useQuery({ ...repairContactsQuery, enabled: outside });
  const people = useQuery({ ...peopleQuery(), enabled: !outside });

  // In warranty, the brand covers it, so that is the only outside route.
  const inWarranty = Boolean(c.warranty?.under);
  const route = outside ? (inWarranty ? "warranty" : kindRoute) : "internal";
  const wanted = ROUTE_KIND[route];
  // The brand's own people first when we know the make.
  const list = (contacts.data ?? [])
    .filter((t) => t.kind === wanted && t.status === "Active")
    .sort((a, b) => Number(b.brand === c.warranty?.brand) - Number(a.brand === c.warranty?.brand) || a.name.localeCompare(b.name));
  const picked = list.find((t) => String(t.id) === contactId);
  const ready = outside ? Boolean(contactId) : Boolean(assigneeId);

  const send = useMutation({
    mutationFn: () =>
      api("/work-orders", {
        method: "POST",
        body: {
          complaintId: c.id,
          route,
          ...(outside ? { repairContactId: Number(contactId) } : { assigneeId }),
          ...(dueOn && { dueOn }),
          ...(details.trim() && { details }),
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      await onDone();
    },
  });

  return (
    <form
      className="form panel__body rep"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate();
      }}
    >
      <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="Who does the job">
        {[
          { id: "in", label: "Someone in-house", Icon: UserRound },
          { id: "out", label: "Outside contact", Icon: Wrench },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={outside === (id === "out")}
            aria-selected={outside === (id === "out")}
            onClick={() => setOutside(id === "out")}
          >
            <Icon {...ICON} />
            {label}
          </button>
        ))}
      </div>

      {!outside && (
        <label className="form-field">
          <span>Who does it</span>
          <select className="select select--field" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Pick a person…</option>
            {(people.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="form-hint">They'll see this job — the problem and the photos — but not the complaint itself.</span>
        </label>
      )}

      {outside && (
        <>
          {c.warranty ? (
            <p className="rep__warranty" data-under={inWarranty || undefined}>
              {inWarranty ? <ShieldCheck {...ICON} /> : <ShieldOff {...ICON} />}
              {inWarranty ? (
                <span>
                  <strong>Under warranty</strong> till {formatDate(c.warranty.till)} — {c.warranty.brand ?? "the maker"} covers this repair.
                </span>
              ) : (
                <span>
                  <strong>Out of warranty</strong>
                  {c.warranty.till ? ` since ${formatDate(c.warranty.till)}` : ""} — the company pays, so choose where it goes.
                </span>
              )}
            </p>
          ) : (
            <p className="form-hint">No warranty on record for this one, so choose where it goes.</p>
          )}

          {!inWarranty && (
            <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="Where it goes">
              {[
                { id: "official", label: "Authorised centre", Icon: Building2 },
                { id: "unofficial", label: "Local shop", Icon: Store },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={kindRoute === id}
                  aria-selected={kindRoute === id}
                  onClick={() => {
                    setKindRoute(id);
                    setContactId("");
                  }}
                >
                  <Icon {...ICON} />
                  {label}
                </button>
              ))}
            </div>
          )}

          <label className="form-field">
            <span>{KIND_LABEL[wanted]}</span>
            <select className="select select--field" value={contactId} onChange={(e) => setContactId(e.target.value)} disabled={list.length === 0}>
              <option value="">{list.length ? "Pick a contact…" : "Nobody on the list yet"}</option>
              {list.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.brand ? ` · ${t.brand}` : ""}
                  {t.company ? ` · ${t.company}` : ""}
                </option>
              ))}
            </select>
          </label>
          {picked && (
            <p className="rep__phone">
              <Phone {...ICON} />
              <a href={`tel:${picked.phone.replace(/\s/g, "")}`}>{picked.phone}</a>
              {picked.email && <span className="muted">· {picked.email}</span>}
            </p>
          )}
          {contacts.data && list.length === 0 && (
            <p className="form-hint">
              No {KIND_LABEL[wanted].toLowerCase()} on the list. Add one in <strong>Repair contacts</strong>.
            </p>
          )}
          <p className="form-hint">They can't sign in, so you'll keep this job's status up to date for them.</p>
        </>
      )}

      <label className="form-field">
        <span>What to do (optional)</span>
        <textarea rows={2} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Check the rollers first." />
      </label>

      <label className="form-field">
        <span>
          <CalendarClock {...ICON} />
          Due by (optional)
        </span>
        <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
      </label>

      {send.isError && <p className="form-error">{send.error.message}</p>}
      <div className="form-actions">
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn--primary" disabled={!ready || send.isPending}>
          {send.isPending ? "Raising…" : "Raise work order"}
        </button>
      </div>
    </form>
  );
}
