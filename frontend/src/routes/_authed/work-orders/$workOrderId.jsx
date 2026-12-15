import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CircleCheck,
  CircleSlash,
  Film,
  PauseCircle,
  Phone,
  PlayCircle,
  ReceiptIndianRupee,
  ShieldCheck,
  ShieldOff,
  Store,
  UserRound,
} from "lucide-react";
import { guard } from "../../../lib/guard";
import { useSeen } from "../../../lib/use-seen";
import { accessFor } from "../../../lib/access";
import { api } from "../../../lib/api";
import { formatDate, formatDateTime, formatINR } from "../../../lib/format";
import { workOrderQuery, KIND_LABEL, LIVE, ROUTE_SENTENCE, STATUS_TONE } from "../../../queries/work-orders";
import { PRIORITIES, PRIORITY_TONE } from "../../../queries/complaints";
import { StatusChip } from "../../../features/requests/StatusChip";
import { HandOver } from "../../../features/work-orders/HandOver";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/complaints/complaints.css";
import "../../../features/work-orders/work-orders.css";
import "../../../features/bills/bills.css";

export const Route = createFileRoute("/_authed/work-orders/$workOrderId")({
  beforeLoad: guard("work-orders"),
  loader: ({ context, params }) => context.queryClient.prefetchQuery(workOrderQuery(params.workOrderId)),
  component: WorkOrderPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

/** Which route sent it out. */
const RouteIcon = ({ route, ...rest }) =>
  route === "internal" ? <UserRound {...rest} /> : route === "unofficial" ? <Store {...rest} /> : <Building2 {...rest} />;

function WorkOrderPage() {
  const { workOrderId } = Route.useParams();
  const { user } = Route.useRouteContext();
  // Opening it clears its notification from the bell and the menu count.
  useSeen(`/work-orders/${workOrderId}`);
  const query = useQuery(workOrderQuery(workOrderId));
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["work-orders"] });

  const back = (
    <Link to="/work-orders" className="back-link">
      <ArrowLeft {...ICON} />
      Work orders
    </Link>
  );
  if (query.isPending) {
    return (
      <div className="page-head">
        {back}
        <p>Loading work order…</p>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="page-head">
        {back}
        <h1>Work order not found</h1>
        <p>{query.error.message}</p>
      </div>
    );
  }

  const w = query.data;
  const live = LIVE.includes(w.status);
  const today = new Date().setHours(0, 0, 0, 0);
  const late = w.dueOn && live && new Date(w.dueOn).setHours(0, 0, 0, 0) < today;
  // Whoever may read the complaint itself gets a link to it; a technician doesn't.
  const canOpenComplaint = Boolean(accessFor(user, "complaints")) && Boolean(w.complaint);
  // Who may be sent this job turns on the warranty, so it is a fact on the job.
  const inWarranty = Boolean(w.asset?.warrantyTill && new Date(w.asset.warrantyTill) > new Date());

  return (
    <>
      <div className="page-head">
        {back}
        <div className="req-title">
          <h1>{w.workOrderNo}</h1>
          <StatusChip status={w.status} tone={STATUS_TONE[w.status]} />
          <StatusChip status={`${w.priority} priority`} tone={PRIORITY_TONE[w.priority]} />
          {late && <StatusChip status="Late" tone="bad" />}
        </div>
        <p>
          {KIND_LABEL[w.kind]} · raised {formatDate(w.createdAt)}
          {w.openedBy ? ` by ${w.openedBy.id === user.id ? "you" : w.openedBy.name}` : ""}
        </p>
      </div>

      {w.status === "Done" && w.workNote && (
        <div className="banner banner--ok" role="status">
          <CircleCheck {...ICON} />
          <p>
            <strong>Done{w.closedAt ? ` on ${formatDate(w.closedAt)}` : ""}:</strong> {w.workNote}
          </p>
        </div>
      )}
      {w.status === "Cancelled" && (
        <div className="banner" role="status">
          <CircleSlash {...ICON} />
          <p>
            <strong>Cancelled.</strong> Nothing is running on this job. {w.complaint ? "Its complaint went back to whoever handles them." : ""}
          </p>
        </div>
      )}

      <div className="split">
        <div className="stack">
          <section className="panel">
            <div className="panel__head">
              <h2>{w.title}</h2>
              <p className="cmp-item">{w.itemLabel}</p>
            </div>
            {w.details && <p className="panel__body cmp-description">{w.details}</p>}
          </section>

          {/* The problem itself, carried over from the complaint. This is how
              somebody works the job without being able to open the complaint. */}
          {w.complaint && (
            <section className="panel">
              <div className="panel__head">
                <h2>What was reported</h2>
                <p>
                  {canOpenComplaint ? (
                    <Link to="/complaints/$complaintId" params={{ complaintId: String(w.complaint.id) }} className="req-no">
                      {w.complaint.complaintNo}
                    </Link>
                  ) : (
                    w.complaint.complaintNo
                  )}{" "}
                  · {w.complaint.raisedBy.name} · {formatDate(w.complaint.createdAt)}
                </p>
              </div>
              <div className="panel__body">
                <p className="cmp-description">{w.complaint.description}</p>
                {w.complaint.attachments.length > 0 && (
                  <ul className="media__grid media__grid--saved wo-media">
                    {w.complaint.attachments.map((a) => (
                      <li key={a.id} className="media__tile">
                        {a.fileType === "video" ? (
                          <video src={a.url} controls preload="metadata" />
                        ) : (
                          <a href={a.url} target="_blank" rel="noreferrer" title="Open full size">
                            {/* ImageKit resizes on the fly: ?tr=w-480 serves a small copy */}
                            <img src={`${a.url}?tr=w-480`} alt={a.name} loading="lazy" />
                          </a>
                        )}
                        {a.fileType === "video" && (
                          <span className="media__badge" aria-hidden>
                            <Film size={12} strokeWidth={2} />
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>

        <div className="stack">
          {w.can.work && <WorkPanel job={w} onDone={refresh} />}
          {w.can.manage && live && <HandOver job={w} onDone={refresh} />}
          {w.can.cancel && <CancelPanel job={w} onDone={refresh} />}
          {w.route !== "internal" && w.status !== "Cancelled" && <AccountsPanel job={w} onDone={refresh} />}

          <section className="panel">
            <div className="panel__head">
              <h2>Details</h2>
            </div>
            <dl className="facts panel__body">
              <dt>With</dt>
              <dd>
                <span className="wo-who">
                  <RouteIcon route={w.route} {...ICON} />
                  {w.repairContact?.name ?? w.assignee?.name ?? <span className="muted">Nobody yet</span>}
                </span>
                <span className="facts__sub">{ROUTE_SENTENCE[w.route]}</span>
              </dd>
              {w.repairContact && (
                <>
                  <dt>Phone</dt>
                  <dd>
                    <a className="rep__call" href={`tel:${w.repairContact.phone.replace(/\s/g, "")}`}>
                      <Phone {...ICON} />
                      {w.repairContact.phone}
                    </a>
                    {w.repairContact.company && <span className="facts__sub">{w.repairContact.company}</span>}
                  </dd>
                </>
              )}
              <dt>Item</dt>
              <dd>
                {w.asset?.serialNumber ? (
                  <>
                    {w.itemLabel}
                    <span className="facts__sub">Serial {w.asset.serialNumber}</span>
                  </>
                ) : (
                  w.itemLabel
                )}
              </dd>
              {w.asset && (
                <>
                  <dt>Warranty</dt>
                  <dd>
                    {w.asset.warrantyTill ? (
                      <>
                        <span className="wo-who" data-under={inWarranty || undefined}>
                          {inWarranty ? <ShieldCheck {...ICON} /> : <ShieldOff {...ICON} />}
                          {inWarranty ? "Under warranty" : "Out of warranty"}
                        </span>
                        <span className="facts__sub">
                          {inWarranty ? "Till" : "Ended"} {formatDate(w.asset.warrantyTill)}
                          {inWarranty && w.asset.product?.brand ? ` · ${w.asset.product.brand} covers it` : ""}
                        </span>
                      </>
                    ) : (
                      <span className="muted">Not on record</span>
                    )}
                  </dd>
                </>
              )}
              <dt>Due by</dt>
              <dd>{w.dueOn ? formatDate(w.dueOn) : <span className="muted">Not set</span>}</dd>
              <dt>Started</dt>
              <dd>{w.startedAt ? formatDate(w.startedAt) : <span className="muted">Not yet</span>}</dd>
              <dt>Cost</dt>
              <dd>{w.cost === null ? <span className="muted">—</span> : formatINR(w.cost)}</dd>
            </dl>
          </section>

          <section className="panel">
            <div className="panel__head">
              <h2>Timeline</h2>
            </div>
            <ol className="timeline panel__body">
              {w.timeline.map((t) => (
                <li key={t.id}>
                  <strong>{t.event}</strong>
                  <span>
                    {formatDateTime(t.eventTime)}
                    {t.eventBy && ` · ${t.eventBy.name}`}
                  </span>
                </li>
              ))}
              {live && (
                <li data-pending>
                  <strong>
                    {w.status === "Open" ? "Waiting to be started" : w.status === "On hold" ? "On hold — waiting on something" : "Being worked on"}
                  </strong>
                </li>
              )}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- doing the work

/**
 * The buttons on the job: start it, put it on hold, finish it with a note.
 * Whoever runs work orders also sets the priority, the due date and the cost,
 * because an outside shop has nobody here to press anything.
 */
function WorkPanel({ job: w, onDone }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState(w.workNote ?? "");
  const [cost, setCost] = useState(w.cost === null ? "" : String(w.cost));
  const [priority, setPriority] = useState(w.priority);
  const [dueOn, setDueOn] = useState(w.dueOn ? w.dueOn.slice(0, 10) : "");
  const [finishing, setFinishing] = useState(false);

  const save = useMutation({
    mutationFn: (body) => api(`/work-orders/${w.id}`, { method: "PATCH", body }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["work-orders", String(w.id)], updated);
      setFinishing(false);
      await onDone();
    },
  });
  const costValue = cost.trim() === "" ? null : Number(cost);
  const costBad = cost.trim() !== "" && !(Number.isFinite(costValue) && costValue >= 0);

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>{w.can.mine ? "Your job" : "Move it along"}</h2>
        <p>
          {w.can.mine ? "Say where you are with it. Marking it done resolves the complaint." : "Nobody outside can sign in, so keep this up to date for them."}
        </p>
      </div>
      <div className="panel__body wo-act">
        {!finishing && (
          <div className="wo-act__row">
            {w.status === "Open" && (
              <button type="button" className="btn btn--compact" disabled={save.isPending} onClick={() => save.mutate({ status: "In progress" })}>
                <PlayCircle {...ICON} />
                Started it
              </button>
            )}
            {w.status === "In progress" && (
              <button type="button" className="btn btn--compact" disabled={save.isPending} onClick={() => save.mutate({ status: "On hold" })}>
                <PauseCircle {...ICON} />
                Put on hold
              </button>
            )}
            {w.status === "On hold" && (
              <button type="button" className="btn btn--compact" disabled={save.isPending} onClick={() => save.mutate({ status: "In progress" })}>
                <PlayCircle {...ICON} />
                Back on it
              </button>
            )}
            <button type="button" className="btn btn--primary btn--compact" onClick={() => setFinishing(true)}>
              <CircleCheck {...ICON} />
              Mark it done
            </button>
          </div>
        )}

        {finishing && (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate({ status: "Done", workNote: note, ...(costValue !== null && { cost: costValue }) });
            }}
          >
            <label className="form-field">
              <span>What did you do?</span>
              <textarea
                rows={3}
                maxLength={1000}
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Replaced the feed roller, test page clean."
              />
              <span className="form-hint">This becomes the complaint's answer, so the person who reported it reads it.</span>
            </label>
            <label className="form-field">
              <span>What did it cost? (optional)</span>
              <input type="number" min="0" step="1" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="₹" />
            </label>
            {costBad && <p className="form-error">That cost doesn't look right.</p>}
            {save.isError && <p className="form-error">{save.error.message}</p>}
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setFinishing(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn--primary" disabled={!note.trim() || costBad || save.isPending}>
                {save.isPending ? "Saving…" : "Done"}
              </button>
            </div>
          </form>
        )}

        {!finishing && save.isError && <p className="form-error">{save.error.message}</p>}

        {w.can.manage && !finishing && (
          <div className="wo-act__admin">
            <label className="form-field">
              <span>Priority</span>
              <select
                className="select select--field"
                value={priority}
                onChange={(e) => {
                  setPriority(e.target.value);
                  save.mutate({ priority: e.target.value });
                }}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>
                <CalendarClock {...ICON} />
                Due by
              </span>
              <input
                type="date"

                value={dueOn}
                onChange={(e) => {
                  setDueOn(e.target.value);
                  save.mutate({ dueOn: e.target.value || null });
                }}
              />
            </label>
          </div>
        )}
      </div>
    </section>
  );
}

/** Give up on the job. The complaint goes back to whoever handles complaints. */
/**
 * Telling accounts a charge is coming. Can go across as soon as the visit is
 * arranged; it only reaches the accountant's billing queue once the work is
 * Done. An in-house job never gets here — our own people are on salary.
 */
function AccountsPanel({ job: w, onDone }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const send = useMutation({
    mutationFn: () => api(`/work-orders/${w.id}/send-to-accounts`, { method: "POST", body: { note } }),
    onSuccess: () => {
      setError("");
      setNote("");
      onDone();
    },
    onError: (err) => setError(err.message),
  });

  if (w.sentToAccountsAt) {
    return (
      <section className="panel">
        <div className="panel__head">
          <h2>Accounts</h2>
        </div>
        <div className="panel__body">
          <p className="form-hint">
            Sent to accounts on {formatDate(w.sentToAccountsAt)}.{" "}
            {w.status === "Done" ? "It is in the billing queue." : "It reaches the billing queue once this job is done."}
          </p>
          <Link to="/bills" className="btn btn--ghost btn--sm">
            Open bills
          </Link>
        </div>
      </section>
    );
  }
  if (!w.can.sendToAccounts) return null;

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Accounts</h2>
        <p>Tell the accountant a charge is coming for this job.</p>
      </div>
      <div className="panel__body bill-act">
        <label className="form-field">
          <span>Anything they should know (optional)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Invoice expected this week" maxLength={500} />
        </label>
        <button type="button" className="btn" onClick={() => send.mutate()} disabled={send.isPending}>
          <ReceiptIndianRupee {...ICON} />
          {send.isPending ? "Sending…" : "Send to accounts"}
        </button>
        {error && <p className="form-error">{error}</p>}
      </div>
    </section>
  );
}

function CancelPanel({ job: w, onDone }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const cancel = useMutation({
    mutationFn: () => api(`/work-orders/${w.id}/cancel`, { method: "POST", body: { reason } }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["work-orders", String(w.id)], updated);
      setOpen(false);
      await onDone();
    },
  });

  if (!open) {
    return (
      <div className="wo-danger">
        <button type="button" className="btn btn--compact" onClick={() => setOpen(true)}>
          <CircleSlash {...ICON} />
          Cancel this job
        </button>
      </div>
    );
  }
  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Cancel this job</h2>
        <p>The job stays on record. {w.complaint ? "Its complaint goes back to Open so somebody else can take it." : ""}</p>
      </div>
      <form
        className="form panel__body"
        onSubmit={(e) => {
          e.preventDefault();
          cancel.mutate();
        }}
      >
        <label className="form-field">
          <span>Why? (optional)</span>
          <input
            type="text"

            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Wrong person, this is a network job."
          />
        </label>
        {cancel.isError && <p className="form-error">{cancel.error.message}</p>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={() => setOpen(false)}>
            Keep it
          </button>
          <button type="submit" className="btn btn--danger" disabled={cancel.isPending}>
            {cancel.isPending ? "Cancelling…" : "Cancel the job"}
          </button>
        </div>
      </form>
    </section>
  );
}
