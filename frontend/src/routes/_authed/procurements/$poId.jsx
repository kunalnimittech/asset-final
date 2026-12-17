import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Check, PackageCheck, Paperclip, Scissors, Send, Store, Truck } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { api } from "../../../lib/api";
import { formatDate, formatDateTime, formatINR, formatINRExact } from "../../../lib/format";
import { STAGES, STATUS, STATUS_TONE, TAX_MODE_LABEL, orderQuery, stageIndex } from "../../../queries/procurement";
import { StatusChip } from "../../../features/requests/StatusChip";
import { ApprovePanel } from "../../../features/procurement/ApprovePanel";
import { DispatchForm } from "../../../features/procurement/DispatchForm";
import { ReceivePanel } from "../../../features/procurement/ReceivePanel";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/bills/bills.css";
import "../../../features/procurement/procurement.css";

export const Route = createFileRoute("/_authed/procurements/$poId")({
  beforeLoad: guard("procurements"),
  loader: ({ context, params }) => context.queryClient.prefetchQuery(orderQuery(params.poId)),
  component: OrderPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

function OrderPage() {
  const { poId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const order = useQuery(orderQuery(poId));
  const [panel, setPanel] = useState(null);

  if (order.isPending) return <p className="panel panel__body">Loading…</p>;
  if (order.isError)
    return (
      <section className="panel">
        <div className="panel__body">
          <p className="form-error">{order.error.message}</p>
          <Link to="/procurements" className="back-link">
            <ArrowLeft {...ICON} />
            Back to purchase orders
          </Link>
        </div>
      </section>
    );

  const po = order.data;
  const at = stageIndex(po.status);
  const stopped = [STATUS.CANCELLED, STATUS.SHORT_CLOSED, STATUS.REJECTED].includes(po.status);

  return (
    <>
      <Link to="/procurements" className="back-link">
        <ArrowLeft {...ICON} />
        Back to purchase orders
      </Link>

      <div className="page-head page-head--action">
        <div className="req-title">
          <h1>{po.poNo}</h1>
          <p>
            {po.vendor.company ?? po.vendor.name} · {po.lines.length} line{po.lines.length === 1 ? "" : "s"} ·{" "}
            <strong className="mono-num">{formatINR(po.grandTotal)}</strong>
          </p>
          <StatusChip status={po.status} tone={STATUS_TONE[po.status]} />
        </div>
        <OrderActions po={po} panel={panel} setPanel={setPanel} />
      </div>

      {!stopped && (
        <ol className="stages stages--7" aria-label="Where this order has reached">
          {STAGES.map((s, i) => (
            <li key={s.status} data-state={i < at ? "done" : i === at ? "now" : "next"}>
              <span className="stages__dot" />
              <strong>{s.label}</strong>
              <span>{s.who}</span>
            </li>
          ))}
        </ol>
      )}

      {po.rejectReason && (
        <p className="banner banner--bad">
          <strong>Sent back:</strong> {po.rejectReason}
        </p>
      )}
      {po.overBudgetReason && (
        <p className="banner">
          <strong>Approved over budget:</strong> {po.overBudgetReason}
        </p>
      )}
      {po.proposedDate && (
        <p className="banner">
          <strong>{po.vendor.name} asked for {formatDate(po.proposedDate)} instead.</strong> {po.vendorNote ?? ""}
        </p>
      )}

      {panel === "approve" && po.can.approve && <ApprovePanel order={po} />}
      {panel === "dispatch" && po.can.recordDispatch && (
        <DispatchForm order={po} basePath="/procurements" onBehalf onDone={() => setPanel(null)} />
      )}
      {panel === "receive" && po.can.receive && <ReceivePanel order={po} onDone={() => setPanel(null)} />}

      <div className="split split--order">
        <div className="order-main">
          <section className="panel">
            <header className="panel__head">
              <h2>What we ordered</h2>
              <p>Rates are what the vendor quoted, not the catalogue price.</p>
            </header>
            <div className="table-wrap table-wrap--flush">
              <table className="table table--rows table--po-lines">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="fit num">Qty</th>
                    <th className="fit num">In</th>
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
                            {l.demands.length > 0 && ` · for ${l.demands.length} request${l.demands.length === 1 ? "" : "s"}`}
                          </span>
                        </span>
                        {l.demands.length > 0 && (
                          <ul className="po-line__people">
                            {l.demands.map((d) => (
                              <li key={d.id}>
                                <Link to="/requests/$requestId" params={{ requestId: String(d.requestId) }} className="req-no">
                                  {d.requestNo}
                                </Link>
                                <span>
                                  {d.who} · {d.quantity}
                                </span>
                                <StatusChip status={d.itemStatus} tone={d.itemStatus === "Assigned" ? "ok" : "wait"} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="fit num mono-num">{l.quantity}</td>
                      <td className="fit num">
                        <span className="cell-2 cell-2--right">
                          <strong className="mono-num">{l.qtyReceived}</strong>
                          {l.qtyRejected > 0 && <span className="text-warn">{l.qtyRejected} rejected</span>}
                          {l.qtyRejected === 0 && l.due > 0 && <span>{l.due} due</span>}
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
              {po.taxMode === "none" && <p className="bill-totals__none">No GST — this vendor isn’t registered.</p>}
              <div className="bill-totals__grand">
                <span>Total</span>
                <strong className="mono-num">{formatINR(po.grandTotal)}</strong>
              </div>
            </div>
          </section>
          <section className="panel">
            <header className="panel__head">
              <h2>What has happened</h2>
            </header>
            <ol className="timeline panel__body">
              {po.timeline.map((t) => (
                <li key={t.id}>
                  <strong>{t.event}</strong>
                  <span>
                    {t.eventBy?.name ?? "System"} · {formatDateTime(t.eventTime)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="order-side">
          <section className="panel">
            <header className="panel__head">
              <h2>
                <Store {...ICON} />
                Vendor
              </h2>
            </header>
            <dl className="facts">
              <div>
                <dt>Who</dt>
                <dd>
                  <Link to="/vendors">{po.vendor.company ?? po.vendor.name}</Link>
                  <span className="facts__sub">{po.vendor.portalEnabled ? "Fills their own dispatches" : "Not on the portal — we fill it for them"}</span>
                </dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{po.vendor.phone}</dd>
              </div>
              <div>
                <dt>GSTIN</dt>
                <dd>{po.vendor.gstin ?? "Not registered"}</dd>
              </div>
              <div>
                <dt>Tax</dt>
                <dd>{TAX_MODE_LABEL[po.taxMode]}</dd>
              </div>
              <div>
                <dt>Terms</dt>
                <dd>
                  {po.vendor.paymentTerms}
                  <span className="facts__sub">{po.vendor.warrantyMonths} months warranty on what they send</span>
                </dd>
              </div>
              {po.budget && (
                <div>
                  <dt>Budget</dt>
                  <dd>
                    <Link to="/budgets">{po.budget.name}</Link>
                    <span className="facts__sub">Approved by {po.approvedBy?.name ?? "—"} on {formatDate(po.approvedAt)}</span>
                  </dd>
                </div>
              )}
              <div>
                <dt>Wanted by</dt>
                <dd>{formatDate(po.expectedDate)}</dd>
              </div>
              {po.deliverTo && (
                <div>
                  <dt>Deliver to</dt>
                  <dd>{po.deliverTo}</dd>
                </div>
              )}
              <div>
                <dt>Raised by</dt>
                <dd>
                  {po.raisedBy?.name ?? "—"}
                  <span className="facts__sub">{formatDate(po.createdAt)}</span>
                </dd>
              </div>
            </dl>
            {po.notes && <p className="panel__body">{po.notes}</p>}
          </section>

          {po.deliveries.length > 0 && (
            <section className="panel">
              <header className="panel__head">
                <h2>
                  <Truck {...ICON} />
                  Dispatches
                </h2>
              </header>
              <ul className="dispatch-list">
                {po.deliveries.map((d) => (
                  <li key={d.id}>
                    <div className="dispatch-list__head">
                      <strong>{d.vehicleNo ?? d.transporter ?? "Dispatch"}</strong>
                      <StatusChip status={d.status} tone={d.status === "Received" ? "ok" : d.status === "Partly received" ? "wait" : "busy"} />
                    </div>
                    <p>
                      {[d.transporter, d.lrNo && `LR ${d.lrNo}`, d.boxes && `${d.boxes} ${d.boxes === 1 ? "box" : "boxes"}`, d.challanNo && `challan ${d.challanNo}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p>
                      Sent {formatDate(d.dispatchedOn)}
                      {d.expectedOn ? ` · due ${formatDate(d.expectedOn)}` : ""}
                      {d.invoiceNo ? ` · invoice ${d.invoiceNo}` : ""}
                    </p>
                    <p className="dispatch-list__by">
                      {d.onBehalf ? `${d.filledBy?.name ?? "Somebody"} filled this in for them` : `${po.vendor.name} filled this in`}
                    </p>
                    {d.attachments.length > 0 && (
                      <ul className="invoice-list">
                        {d.attachments.map((a) => (
                          <li key={a.id} className="invoice-row">
                            <Paperclip size={14} strokeWidth={2} className="invoice-row__icon" />
                            <a href={a.url} target="_blank" rel="noreferrer" className="invoice-row__name">
                              {a.name}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {po.grns.length > 0 && (
            <section className="panel">
              <header className="panel__head">
                <h2>
                  <PackageCheck {...ICON} />
                  What came in
                </h2>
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
                            <strong className="mono-num">{l.qtyAccepted} good</strong>
                            {l.qtyRejected > 0 && <span className="text-warn">{l.qtyRejected} rejected: {l.rejectReason}</span>}
                            {l._count.assets > 0 && <span className="facts__sub">{l._count.assets} tagged</span>}
                          </li>
                        );
                      })}
                    </ul>
                    <p className="dispatch-list__by">Counted by {g.receivedBy?.name ?? "—"}</p>
                    {g.remarks && <p>{g.remarks}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {po.bills.length > 0 && (
            <section className="panel">
              <header className="panel__head">
                <h2>Bills</h2>
              </header>
              <ul className="dispatch-list">
                {po.bills.map((b) => (
                  <li key={b.id}>
                    <div className="dispatch-list__head">
                      <Link to="/bills/$billId" params={{ billId: String(b.id) }} className="req-no">
                        {b.billNo}
                      </Link>
                      <strong className="mono-num">{formatINR(b.grandTotal)}</strong>
                    </div>
                    <p>
                      {b.status}
                      {b.paidOn ? ` · paid ${formatDate(b.paidOn)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

        </div>
      </div>

      {po.openDemands.length > 0 && po.lines.some((l) => l.qtyReceived > 0) && (
        <section className="panel panel--queue">
          <header className="panel__head">
            <h2>Waiting to be handed over</h2>
            <p>The stock is in. Open each request and assign from stock — then this order can be closed.</p>
          </header>
          <ul className="queue-list">
            {po.openDemands.map((d) => (
              <li key={d.id} className="queue-row">
                <span className="cell-2">
                  <strong>{d.requestNo}</strong>
                  <span>
                    {d.who} · {d.quantity}
                  </span>
                </span>
                <StatusChip status={d.itemStatus} tone="wait" />
                <Link to="/requests/$requestId" params={{ requestId: String(d.requestId) }} className="btn btn--sm">
                  Open request
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {can(user, "po.create") && <CloseOut po={po} />}
    </>
  );
}




function OrderActions({ po, panel, setPanel }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");

  const act = useMutation({
    mutationFn: ({ what, body }) => api(`/procurements/${po.id}/${what}`, { method: "POST", body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["procurement"] });
      queryClient.invalidateQueries({ queryKey: ["counts"] });
      setError("");
    },
    onError: (err) => setError(err.message),
  });

  const toggle = (name) => setPanel(panel === name ? null : name);

  return (
    <div className="po-actions">
      {po.can.edit && (
        <Link to="/procurements/new" search={{ edit: String(po.id) }} className="btn btn--ghost btn--sm">
          Edit
        </Link>
      )}
      {po.can.submit && (
        <button type="button" className="btn" onClick={() => act.mutate({ what: "submit" })} disabled={act.isPending}>
          <Send {...ICON} />
          Send for approval
        </button>
      )}
      {po.can.approve && (
        <button type="button" className="btn" data-open={panel === "approve" || undefined} onClick={() => toggle("approve")}>
          <Check {...ICON} />
          Approve
        </button>
      )}
      {po.can.send && (
        <button type="button" className="btn" onClick={() => act.mutate({ what: "send" })} disabled={act.isPending}>
          <Send {...ICON} />
          Send to the vendor
        </button>
      )}
      {po.can.recordDispatch && !po.vendor.portalEnabled && (
        <button type="button" className="btn btn--ghost" data-open={panel === "dispatch" || undefined} onClick={() => toggle("dispatch")}>
          <Truck {...ICON} />
          Record dispatch
        </button>
      )}
      {po.can.receive && (
        <button type="button" className="btn" data-open={panel === "receive" || undefined} onClick={() => toggle("receive")}>
          <PackageCheck {...ICON} />
          Receive
        </button>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}




function CloseOut({ po }) {
  const queryClient = useQueryClient();
  const [why, setWhy] = useState("");
  const [asking, setAsking] = useState(null);
  const [error, setError] = useState("");

  const act = useMutation({
    mutationFn: ({ what, body }) => api(`/procurements/${po.id}/${what}`, { method: "POST", body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["procurement"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["counts"] });
      setAsking(null);
      setWhy("");
      setError("");
    },
    onError: (err) => setError(err.message),
  });

  if (!po.can.close && !po.can.shortClose && !po.can.cancel) return null;

  return (
    <section className="panel panel--closeout">
      <div className="panel__body po-closeout">
        {po.can.close && (
          <button type="button" className="btn" onClick={() => act.mutate({ what: "close" })} disabled={act.isPending}>
            <Check {...ICON} />
            Close this order
          </button>
        )}
        {po.can.shortClose && (
          <button type="button" className="btn btn--ghost" onClick={() => setAsking(asking === "short-close" ? null : "short-close")}>
            <Scissors {...ICON} />
            Give up on the rest
          </button>
        )}
        {po.can.cancel && (
          <button type="button" className="btn btn--ghost" onClick={() => setAsking(asking === "cancel" ? null : "cancel")}>
            <Ban {...ICON} />
            Cancel it
          </button>
        )}

        {asking && (
          <div className="po-closeout__why">
            <label className="form-field">
              <span>{asking === "cancel" ? "Why you are cancelling it" : `Why you are giving up on the rest`}</span>
              <input type="text" maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} />
            </label>
            <button
              type="button"
              className="btn btn--danger btn--sm"
              onClick={() => act.mutate({ what: asking, body: { reason: why } })}
              disabled={act.isPending}
            >
              {asking === "cancel" ? "Cancel the order" : "Short close it"}
            </button>
          </div>
        )}

        {error && <p className="form-error">{error}</p>}
      </div>
    </section>
  );
}
