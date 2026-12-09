import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppWindow, ArrowLeft, History, Laptop, PackageCheck, PackagePlus, Send, X } from "lucide-react";
import { api } from "../../../lib/api";
import { useSeen } from "../../../lib/use-seen";
import { requestQuery } from "../../../queries/requests";
import { accessFor, isManager } from "../../../lib/access";
import { peopleQuery } from "../../../queries/assets";
import { formatDate, formatDateTime, formatINR, itemTone } from "../../../lib/format";
import { StatusChip } from "../../../features/requests/StatusChip";
import "../../../features/requests/requests.css";

export const Route = createFileRoute("/_authed/requests/$requestId")({
  // No role guard: the requester, the manager it was sent to (who may not have
  // the Requests menu at all) and staff all open it. The API decides; someone
  // else's request comes back "not found".
  loader: ({ context, params }) => context.queryClient.prefetchQuery(requestQuery(params.requestId)),
  component: RequestPage,
});
const ICON = { size: 16, strokeWidth: 1.75 };

// Where a request is: admin -> manager -> asset manager -> handed over.
const STEPS = ["Sent to admin", "Manager review", "Asset manager", "Handed over"];
const STEP_OF = { Submitted: 0, "In review": 1, "Awaiting stock": 2, Fulfilled: 4 };

function RequestPage() {
  const { requestId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const request = useQuery(requestQuery(requestId));
  // Opening it clears its notification from the bell and the menu count.
  useSeen(`/requests/${requestId}`);
  const queryClient = useQueryClient();
  // Every action changes the request, the lists and (often) stock.
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["requests"] }), queryClient.invalidateQueries({ queryKey: ["assets"] })]);

  // Back to where they came from: a manager's list, or Requests.
  const fromReview = request.data?.reportingTo?.id === user.id && request.data?.requestedBy.id !== user.id;
  const back = (
    <Link to={fromReview ? "/review" : "/requests"} className="back-link">
      <ArrowLeft {...ICON} />
      {fromReview ? "To review" : "Requests"}
    </Link>
  );

  if (request.isPending) {
    return (
      <div className="page-head">
        {back}
        <p>Loading request…</p>
      </div>
    );
  }
  if (request.isError) {
    return (
      <div className="page-head">
        {back}
        <h1>Request not found</h1>
        <p>{request.error.message}</p>
      </div>
    );
  }

  const r = request.data;
  const step = STEP_OF[r.status];
  const holder = r.status === "In review" && r.reportingTo ? `With ${r.reportingTo.name}` : r.stage;
  // A manager's own request: the admin reviews it, no manager step.
  const steps = r.adminHandles ? ["Raised", "Admin review", "Asset manager", "Handed over"] : STEPS;
  const stepAt = r.adminHandles && r.status === "Submitted" ? 1 : step;

  return (
    <>
      <div className="page-head">
        {back}
        <div className="req-title">
          <h1>{r.requestNo}</h1>
          <StatusChip status={r.status} />
        </div>
        <p>
          Raised {formatDate(r.requestedDate)} by {r.requestedBy.name} · {holder}
        </p>
      </div>

      {r.status === "Rejected" ? (
        <div className="banner banner--bad" role="status">
          <X {...ICON} />
          <p>
            <strong>Rejected.</strong> {r.rejectReason}
          </p>
        </div>
      ) : (
        <ol className="stages stages--4" aria-label="Progress">
          {steps.map((s, i) => (
            <li key={s} data-state={i < stepAt ? "done" : i === stepAt ? "now" : "next"}>
              <span className="stages__dot" />
              {s}
            </li>
          ))}
        </ol>
      )}

      {r.can.route && <RoutePanel request={r} onDone={refresh} />}

      <div className="split">
        <section className="panel">
          <div className="panel__head">
            <h2>Items</h2>
            {r.can.review && <p>Assign what's in stock. For the rest, ask the asset manager with a note.</p>}
            {!r.can.review && r.can.restock && <p>Lines waiting on you: add the stock and it goes straight to {r.requestedBy.name}.</p>}
          </div>
          <ul className="lines">
            {r.items.map((item) => (
              <Line key={item.id} item={item} request={r} onDone={refresh} canScan={Boolean(accessFor(user, "scan"))} />
            ))}
          </ul>
          {r.total !== undefined && (
            <div className="lines__total">
              <span>Estimated total</span>
              <strong>{formatINR(r.total)}</strong>
            </div>
          )}
        </section>

        <div className="stack">
          <section className="panel">
            <div className="panel__head">
              <h2>Details</h2>
            </div>
            <dl className="facts panel__body">
              <dt>Requested by</dt>
              <dd>
                {r.requestedBy.name}
                <span className="facts__sub">{r.requestedBy.email}</span>
              </dd>
              <dt>Manager</dt>
              <dd>
                {r.reportingTo ? (
                  r.reportingTo.name
                ) : r.adminHandles ? (
                  <span className="muted">None, the admin reviews it</span>
                ) : (
                  <span className="text-warn">Not picked yet</span>
                )}
              </dd>
              <dt>Needed by</dt>
              <dd>{formatDate(r.expectedDate)}</dd>
              <dt>Remarks</dt>
              <dd>{r.remarks || "—"}</dd>
            </dl>
            {r.can.reject && <RejectAction request={r} onDone={refresh} />}
          </section>

          <section className="panel">
            <div className="panel__head">
              <h2>Timeline</h2>
            </div>
            <ol className="timeline panel__body">
              {r.timeline.map((t) => (
                <li key={t.id}>
                  <strong>{t.event}</strong>
                  <span>
                    {formatDateTime(t.eventTime)}
                    {t.eventBy && ` · ${t.eventBy.name}`}
                  </span>
                </li>
              ))}
              {r.status === "Submitted" && !r.adminHandles && (
                <li data-pending>
                  <strong>Waiting for an admin to pick a manager</strong>
                </li>
              )}
              {(r.status === "In review" || (r.status === "Submitted" && r.adminHandles)) && (
                <li data-pending>
                  <strong>Waiting for {r.reportingTo?.name ?? "the admin"}</strong>
                </li>
              )}
              {r.status === "Awaiting stock" && (
                <li data-pending>
                  <strong>Waiting for the asset manager to get stock</strong>
                </li>
              )}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}

/** Admin: send the request to a manager (suggests the requester's own manager). */
function RoutePanel({ request: r, onDone }) {
  const people = useQuery(peopleQuery());
  const [managerId, setManagerId] = useState(r.reportingTo?.id ?? r.requestedBy.reportingTo?.id ?? "");
  const send = useMutation({
    mutationFn: () => api(`/requests/${r.id}/route`, { method: "POST", body: { managerId } }),
    onSuccess: onDone,
  });
  const choices = (people.data ?? []).filter((p) => isManager(p) && p.id !== r.requestedBy.id);
  const changing = Boolean(r.reportingTo);

  return (
    <section className="panel route-panel">
      <div className="route-panel__text">
        <strong>{changing ? "Hand it to a different manager?" : "Who should review this?"}</strong>
        <span>
          {changing
            ? `${r.reportingTo.name} has it now.`
            : r.requestedBy.reportingTo
              ? `${r.requestedBy.name} reports to ${r.requestedBy.reportingTo.name}.`
              : `${r.requestedBy.name} has no manager set in Setup.`}
        </span>
      </div>
      <form
        className="route-panel__form"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
      >
        <select className="select" value={managerId} onChange={(e) => setManagerId(e.target.value)} aria-label="Manager" disabled={!people.data}>
          <option value="">Choose a manager…</option>
          {choices.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn--primary btn--compact" disabled={!managerId || managerId === r.reportingTo?.id || send.isPending}>
          <Send {...ICON} />
          {send.isPending ? "Sending…" : changing ? "Hand over" : "Send to manager"}
        </button>
      </form>
      {send.isError && <p className="form-error route-panel__error">{send.error.message}</p>}
    </section>
  );
}

/** One requested product, with what the viewer can do about it. */
function Line({ item, request: r, onDone, canScan }) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [restocking, setRestocking] = useState(false);
  const still = item.quantity - item.given;
  const [serials, setSerials] = useState(() => Array(Math.max(still, 0)).fill(""));
  const software = item.product.category.kind === "SOFTWARE";
  // Hardware: which shelf units to hand over (first ones pre-picked).
  const units = item.units ?? [];
  const [picked, setPicked] = useState(() => units.slice(0, Math.max(still, 0)).map((u) => u.id));
  const pickedNow = picked.filter((id) => units.some((u) => u.id === id));
  const togglePick = (id) =>
    setPicked((p) => {
      if (p.includes(id)) return p.filter((x) => x !== id);
      if (p.length < still) return [...p, id];
      // Already holding as many as the line needs: the one just clicked takes
      // the place of the oldest pick, so no row is ever dead to a click. With
      // one needed, that makes the list behave like a set of radio buttons.
      return [...p.slice(1), id];
    });
  const name = `${item.product.brand} ${item.product.productName}`;

  const assign = useMutation({
    mutationFn: () => api(`/requests/items/${item.id}/assign`, { method: "POST", body: !software && pickedNow.length ? { assetIds: pickedNow } : {} }),
    onSuccess: onDone,
  });
  const ask = useMutation({
    mutationFn: () => api(`/requests/items/${item.id}/ask-stock`, { method: "POST", body: { note } }),
    onSuccess: () => {
      setAsking(false);
      return onDone();
    },
  });
  const restock = useMutation({
    mutationFn: () => api(`/requests/items/${item.id}/restock`, { method: "POST", body: software ? {} : { serialNumbers: serials } }),
    onSuccess: () => {
      setRestocking(false);
      return onDone();
    },
  });
  const error = assign.error || ask.error || restock.error;

  const open = still > 0;
  const managerCan = r.can.review && open;
  const stockCan = r.can.restock && open && item.itemStatus === "Awaiting stock";
  const hasStock = (item.available ?? 0) > 0;

  return (
    <li className="line">
      <div className="line__head">
        <span className="line__icon" aria-hidden>
          {software ? <AppWindow {...ICON} /> : <Laptop {...ICON} />}
        </span>
        <span className="cell-2 line__name">
          <strong>
            {item.quantity} × {name}
          </strong>
          <span>
            {item.product.subcategory.name}
            {item.price !== undefined && ` · ${formatINR(item.price)} each`}
          </span>
        </span>
        <span className="line__status">
          <StatusChip status={item.itemStatus} tone={itemTone(item.itemStatus)} />
          {item.quantity > 1 && item.given > 0 && open && <span className="muted">{item.given} of {item.quantity} handed over</span>}
        </span>
      </div>

      {(item.assets.length > 0 || item.seats.length > 0) && (
        <p className="line__given">
          <PackageCheck {...ICON} />
          {software
            ? "Seat given"
            : item.assets.map((a, i) => (
                <span key={a.id}>
                  {i > 0 && ", "}
                  {canScan && a.barcode ? (
                    <Link to="/asset/$code" params={{ code: a.barcode }} className="mono-num asset-link" title="Asset details and history">
                      {a.assetNo}
                    </Link>
                  ) : (
                    a.assetNo
                  )}
                  {a.serialNumber && ` (${a.serialNumber})`}
                </span>
              ))}
        </p>
      )}

      {item.forwardNote && (
        <blockquote className="line__note">
          “{item.forwardNote}”
          <cite>
            {item.forwardedBy?.name ?? "Manager"} to the asset manager · {formatDate(item.forwardedAt)}
          </cite>
        </blockquote>
      )}

      {(managerCan || stockCan) && (
        <div className="line__actions">
          {item.available !== undefined && (
            <span className="avail" data-none={!hasStock || undefined}>
              {stockLabel(item.available, software)}
            </span>
          )}
          {hasStock && (
            <button type="button" className="btn btn--compact btn--primary" disabled={assign.isPending || (!software && units.length > 0 && pickedNow.length === 0)} onClick={() => assign.mutate()}>
              {assign.isPending
                ? "Assigning…"
                : software
                  ? `Give ${r.requestedBy.name} a seat`
                  : `Assign ${pickedNow.length || Math.min(still, item.available)} ${units.length ? "picked" : "from stock"}`}
            </button>
          )}
          {managerCan && item.itemStatus !== "Awaiting stock" && !asking && (
            <button type="button" className="btn btn--compact" onClick={() => setAsking(true)}>
              Ask asset manager
            </button>
          )}
          {stockCan && !restocking && (
            <button type="button" className="btn btn--compact" onClick={() => setRestocking(true)}>
              <PackagePlus {...ICON} />
              Add stock &amp; assign
            </button>
          )}
        </div>
      )}

      {(managerCan || stockCan) && !software && units.length > 0 && (
        <div className="units">
          <p className="units__head muted">
            On the shelf — pick {still === 1 ? "the one" : `${still}`} to hand over; picking another swaps it. Open one to see its history first.
          </p>
          <ul className="units__list">
            {units.map((u) => {
              const on = pickedNow.includes(u.id);
              const warrantyOver = u.warrantyTill && new Date(u.warrantyTill) < new Date();
              return (
                <li key={u.id} className="unit" data-on={on || undefined}>
                  <label className="unit__pick">
                    <input type="checkbox" checked={on} onChange={() => togglePick(u.id)} aria-label={`Hand over ${u.assetNo}`} />
                    <strong className="mono-num">{u.assetNo}</strong>
                    <span className="muted">{u.serialNumber ?? "No serial"}</span>
                    <span className={warrantyOver ? "unit__warn" : "muted"}>
                      {u.warrantyTill ? `${warrantyOver ? "Warranty ended" : "Warranty till"} ${formatDate(u.warrantyTill)}` : "No warranty"}
                    </span>
                  </label>
                  {canScan && u.barcode && (
                    <Link to="/asset/$code" params={{ code: u.barcode }} className="btn btn--compact unit__open" title="Details, warranty and history">
                      <History {...ICON} />
                      History
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          {item.available > units.length && <p className="muted units__more">Showing the first {units.length} of {item.available}.</p>}
        </div>
      )}

      {asking && (
        <form
          className="line__form"
          onSubmit={(e) => {
            e.preventDefault();
            ask.mutate();
          }}
        >
          <label className="form-field">
            <span>Note for the asset manager</span>
            <textarea rows={2} maxLength={500} autoFocus placeholder={`e.g. Need ${still} more ${name} for ${r.requestedBy.name}`} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="form-actions">
            <button type="button" className="btn btn--compact" onClick={() => setAsking(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn--compact btn--primary" disabled={note.trim().length < 3 || ask.isPending}>
              {ask.isPending ? "Sending…" : "Send to asset manager"}
            </button>
          </div>
        </form>
      )}

      {restocking && (
        <form
          className="line__form"
          onSubmit={(e) => {
            e.preventDefault();
            restock.mutate();
          }}
        >
          {software ? (
            <p className="muted">
              Adds {still} seat{still === 1 ? "" : "s"} to the {name} licence and gives it to {r.requestedBy.name}.
            </p>
          ) : (
            <div className="serials">
              {serials.map((value, i) => (
                <label key={i} className="form-field">
                  <span>Serial number {serials.length > 1 ? i + 1 : ""} (optional)</span>
                  <input value={value} onChange={(e) => setSerials((s) => s.map((v, j) => (j === i ? e.target.value : v)))} placeholder="From the box or invoice" />
                </label>
              ))}
            </div>
          )}
          <div className="form-actions">
            <button type="button" className="btn btn--compact" onClick={() => setRestocking(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn--compact btn--primary" disabled={restock.isPending}>
              {restock.isPending ? "Saving…" : `Add & assign to ${r.requestedBy.name}`}
            </button>
          </div>
        </form>
      )}

      {error && <p className="form-error">{error.message}</p>}
    </li>
  );
}

/** Manager or admin: reject, with a reason the employee will see. */
function RejectAction({ request: r, onDone }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const reject = useMutation({ mutationFn: () => api(`/requests/${r.id}/reject`, { method: "POST", body: { reason } }), onSuccess: onDone });

  if (!open) {
    return (
      <div className="panel__foot">
        <button type="button" className="btn btn--compact btn--danger" onClick={() => setOpen(true)}>
          Reject request
        </button>
      </div>
    );
  }
  return (
    <form
      className="panel__body reject-form"
      onSubmit={(e) => {
        e.preventDefault();
        reject.mutate();
      }}
    >
      <label className="form-field">
        <span>Why? {r.requestedBy.name} will see this.</span>
        <textarea rows={2} maxLength={500} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {reject.isError && <p className="form-error">{reject.error.message}</p>}
      <div className="form-actions">
        <button type="button" className="btn btn--compact" onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button type="submit" className="btn btn--compact btn--danger" disabled={reason.trim().length < 3 || reject.isPending}>
          {reject.isPending ? "Rejecting…" : "Reject"}
        </button>
      </div>
    </form>
  );
}

/** "3 in stock" / "None in stock" / "2 free seats" / "No free seats". */
function stockLabel(n, software) {
  if (software) return n > 0 ? `${n} free seat${n === 1 ? "" : "s"}` : "No free seats";
  return n > 0 ? `${n} in stock` : "None in stock";
}
