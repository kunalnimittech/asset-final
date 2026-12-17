import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Truck, X } from "lucide-react";
import { guard } from "../../../lib/guard";
import { api } from "../../../lib/api";
import { formatDate, formatINR, formatINRExact } from "../../../lib/format";
import { STATUS_TONE, myOrderQuery } from "../../../queries/procurement";
import { StatusChip } from "../../../features/requests/StatusChip";
import { DispatchForm } from "../../../features/procurement/DispatchForm";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/bills/bills.css";
import "../../../features/procurement/procurement.css";

export const Route = createFileRoute("/_authed/my-orders/$poId")({
  beforeLoad: guard("my-orders"),
  loader: ({ context, params }) => context.queryClient.prefetchQuery(myOrderQuery(params.poId)),
  component: MyOrderPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

function MyOrderPage() {
  const { poId } = Route.useParams();
  const order = useQuery(myOrderQuery(poId));
  const [showDispatch, setShowDispatch] = useState(false);

  if (order.isPending) return <p className="panel panel__body">Loading…</p>;
  if (order.isError)
    return (
      <section className="panel">
        <div className="panel__body">
          <p className="form-error">{order.error.message}</p>
          <Link to="/my-orders" className="back-link">
            <ArrowLeft {...ICON} />
            Back to my orders
          </Link>
        </div>
      </section>
    );

  const po = order.data;
  const due = po.lines.reduce((n, l) => n + l.due, 0);

  return (
    <>
      <Link to="/my-orders" className="back-link">
        <ArrowLeft {...ICON} />
        Back to my orders
      </Link>

      <div className="page-head page-head--action">
        <div className="req-title">
          <h1>{po.poNo}</h1>
          <p>
            {po.lines.length} line{po.lines.length === 1 ? "" : "s"} · <strong className="mono-num">{formatINR(po.grandTotal)}</strong>
            {po.expectedDate ? ` · wanted by ${formatDate(po.expectedDate)}` : ""}
          </p>
          <StatusChip status={po.status} tone={STATUS_TONE[po.status]} />
        </div>
        {po.can.dispatch && due > 0 && (
          <button type="button" className="btn" data-open={showDispatch || undefined} onClick={() => setShowDispatch((v) => !v)}>
            <Truck {...ICON} />
            {po.deliveries.length ? "Add another dispatch" : "Tell us it has shipped"}
          </button>
        )}
      </div>

      {po.can.respond && <RespondPanel order={po} />}

      {showDispatch && po.can.dispatch && <DispatchForm order={po} basePath="/my-orders" onDone={() => setShowDispatch(false)} />}

      <div className="split split--order">
        <section className="panel">
          <header className="panel__head">
            <h2>What you are supplying</h2>
          </header>
          <div className="table-wrap table-wrap--flush">
            <table className="table table--rows table--po-lines">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="fit num">Ordered</th>
                  <th className="fit num">Accepted</th>
                  <th className="fit num">Rate</th>
                  <th className="fit num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {po.lines.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <span className="cell-2">
                        <strong>{l.label}</strong>
                        <span>
                          {l.hsnSac ? `HSN ${l.hsnSac} · ` : ""}
                          {l.gstRate}% GST
                        </span>
                      </span>
                    </td>
                    <td className="fit num mono-num">{l.quantity}</td>
                    <td className="fit num">
                      <span className="cell-2 cell-2--right">
                        <strong className="mono-num">{l.qtyReceived}</strong>
                        {l.qtyRejected > 0 && <span className="text-warn">{l.qtyRejected} rejected</span>}
                        {l.qtyRejected === 0 && l.due > 0 && <span>{l.due} to send</span>}
                      </span>
                    </td>
                    <td className="fit num mono-num">{formatINRExact(l.rate)}</td>
                    <td className="fit num mono-num">{formatINRExact(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bill-totals">
            <div>
              <span>Sub-total</span>
              <strong className="mono-num">{formatINRExact(po.subTotal)}</strong>
            </div>
            {po.cgst > 0 && (
              <>
                <div>
                  <span>CGST</span>
                  <strong className="mono-num">{formatINRExact(po.cgst)}</strong>
                </div>
                <div>
                  <span>SGST</span>
                  <strong className="mono-num">{formatINRExact(po.sgst)}</strong>
                </div>
              </>
            )}
            {po.igst > 0 && (
              <div>
                <span>IGST</span>
                <strong className="mono-num">{formatINRExact(po.igst)}</strong>
              </div>
            )}
            <div className="bill-totals__grand">
              <span>Total</span>
              <strong className="mono-num">{formatINR(po.grandTotal)}</strong>
            </div>
          </div>
        </section>

        <div className="order-side">
          <section className="panel">
            <header className="panel__head">
              <h2>Where to deliver</h2>
            </header>
            <dl className="facts">
              <div>
                <dt>Address</dt>
                <dd>{po.deliverTo ?? "Our usual office — call us if you need it in writing"}</dd>
              </div>
              <div>
                <dt>Wanted by</dt>
                <dd>{formatDate(po.expectedDate)}</dd>
              </div>
              {po.notes && (
                <div>
                  <dt>Note from us</dt>
                  <dd>{po.notes}</dd>
                </div>
              )}
            </dl>
          </section>

          {po.deliveries.length > 0 && (
            <section className="panel">
              <header className="panel__head">
                <h2>
                  <Truck {...ICON} />
                  Your dispatches
                </h2>
                <p>Whether we have counted it in yet.</p>
              </header>
              <ul className="dispatch-list">
                {po.deliveries.map((d) => (
                  <li key={d.id}>
                    <div className="dispatch-list__head">
                      <strong>{d.vehicleNo ?? d.transporter ?? "Dispatch"}</strong>
                      <StatusChip status={d.status} tone={d.status === "Received" ? "ok" : d.status === "Partly received" ? "wait" : "busy"} />
                    </div>
                    <p>
                      {[d.transporter, d.lrNo && `LR ${d.lrNo}`, d.boxes && `${d.boxes} ${d.boxes === 1 ? "box" : "boxes"}`, d.invoiceNo && `invoice ${d.invoiceNo}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p>
                      Sent {formatDate(d.dispatchedOn)}
                      {d.expectedOn ? ` · due ${formatDate(d.expectedOn)}` : ""}
                    </p>
                    {d.onBehalf && <p className="dispatch-list__by">We filled this in from what you told us on the phone.</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {po.grns.length > 0 && (
            <section className="panel">
              <header className="panel__head">
                <h2>What we counted</h2>
              </header>
              <ul className="dispatch-list">
                {po.grns.map((g) => (
                  <li key={g.id}>
                    <div className="dispatch-list__head">
                      <strong>{g.grnNo}</strong>
                      <span className="facts__sub">{formatDate(g.receivedOn)}</span>
                    </div>
                    <ul className="grn-lines">
                      {g.lines.map((l) => {
                        const line = po.lines.find((x) => x.id === l.poLineId);
                        return (
                          <li key={l.id}>
                            <span>{line?.label ?? "Line"}</span>
                            <strong className="mono-num">{l.qtyAccepted} accepted</strong>
                            {l.qtyRejected > 0 && (
                              <span className="text-warn">
                                {l.qtyRejected} rejected: {l.rejectReason}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}




function RespondPanel({ order }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [proposedDate, setProposedDate] = useState("");
  const [declining, setDeclining] = useState(false);
  const [error, setError] = useState("");

  const respond = useMutation({
    mutationFn: (body) => api(`/my-orders/${order.id}/respond`, { method: "POST", body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
      queryClient.invalidateQueries({ queryKey: ["counts"] });
      setError("");
    },
    onError: (err) => setError(err.message),
  });

  return (
    <section className="panel panel--act">
      <header className="panel__head">
        <h2>
          <Check {...ICON} />
          Can you take this order?
        </h2>
        <p>
          {order.expectedDate ? `We have asked for it by ${formatDate(order.expectedDate)}. ` : ""}
          If that date doesn’t work, accept it and tell us the date you can manage.
        </p>
      </header>

      <div className="panel__body po-approve">
        {!declining && (
          <>
            <div className="dispatch-form__grid">
              <label className="form-field">
                <span>A date that works for you</span>
                <input
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={proposedDate}
                  onChange={(e) => setProposedDate(e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Anything to tell us</span>
                <input type="text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
              </label>
            </div>
            {error && <p className="form-error">{error}</p>}
            <div className="po-approve__acts">
              <button
                type="button"
                className="btn"
                onClick={() => respond.mutate({ accept: true, note: note || undefined, proposedDate: proposedDate || undefined })}
                disabled={respond.isPending}
              >
                <Check {...ICON} />
                {respond.isPending ? "Sending…" : "Accept this order"}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setDeclining(true)} disabled={respond.isPending}>
                <X {...ICON} />
                I can’t take it
              </button>
            </div>
          </>
        )}

        {declining && (
          <>
            <label className="form-field">
              <span>Why you can’t take it</span>
              <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Out of stock, price has changed, too far…" />
            </label>
            {error && <p className="form-error">{error}</p>}
            <div className="po-approve__acts">
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => {
                  if (note.trim().length < 3) return setError("Tell us why, so we can find somebody else quickly.");
                  respond.mutate({ accept: false, note: note.trim() });
                }}
                disabled={respond.isPending}
              >
                {respond.isPending ? "Sending…" : "Decline it"}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setDeclining(false)} disabled={respond.isPending}>
                Go back
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
