import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BadgeCheck,
  Banknote,
  Building2,
  CircleSlash,
  FileText,
  ImageIcon,
  Paperclip,
  Store,
  Trash2,
  Upload,
  Wrench,
} from "lucide-react";
import { guard } from "../../../lib/guard";
import { api, uploadFile } from "../../../lib/api";
import { formatDate, formatDateTime, formatINR, fileSize } from "../../../lib/format";
import { billQuery, INVOICE_ACCEPT, MAX_ATTACHMENTS, PAYMENT_MODES, STATUS_TONE, TAX_MODE_LABEL, UPLOAD_MAX_MB } from "../../../queries/bills";
import { ROUTE_LABEL } from "../../../queries/work-orders";
import { StatusChip } from "../../../features/requests/StatusChip";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/complaints/complaints.css";
import "../../../features/bills/bills.css";

export const Route = createFileRoute("/_authed/bills/$billId")({
  beforeLoad: guard("bills"),
  loader: ({ context, params }) => context.queryClient.prefetchQuery(billQuery(params.billId)),
  component: BillPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const PartyIcon = ({ kind, ...rest }) => (kind === "unofficial" ? <Store {...rest} /> : <Building2 {...rest} />);

function BillPage() {
  const { billId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const query = useQuery(billQuery(billId));

  const back = (
    <Link to="/bills" className="back-link">
      <ArrowLeft {...ICON} />
      Bills
    </Link>
  );
  if (query.isPending) {
    return (
      <div className="page-head">
        {back}
        <p>Loading bill…</p>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="page-head">
        {back}
        <h1>Bill not found</h1>
        <p>{query.error.message}</p>
      </div>
    );
  }

  const b = query.data;

  return (
    <>
      <div className="page-head">
        {back}
        <div className="req-title">
          <h1>{b.billNo}</h1>
          <StatusChip status={b.status} tone={STATUS_TONE[b.status]} />
          <StatusChip status={TAX_MODE_LABEL[b.taxMode]} tone="muted" />
        </div>
        <p>
          {b.partyName} · raised {formatDate(b.createdAt)}
          {b.raisedBy ? ` by ${b.raisedBy.id === user.id ? "you" : b.raisedBy.name}` : " (whoever raised it has left)"}
        </p>
      </div>

      {b.status === "Rejected" && b.rejectReason && (
        <div className="banner banner--bad" role="status">
          <CircleSlash {...ICON} />
          <p>
            <strong>Sent back:</strong> {b.rejectReason} — fix it and send it for approval again.
          </p>
        </div>
      )}
      {b.status === "Paid" && (
        <div className="banner banner--ok" role="status">
          <BadgeCheck {...ICON} />
          <p>
            <strong>Paid {formatDate(b.paidOn)}</strong> by {b.paymentMode}
            {b.paymentRef ? ` · ${b.paymentRef}` : ""}
            {b.approvedBy ? ` · approved by ${b.approvedBy.name}` : ""}
          </p>
        </div>
      )}
      {b.status === "Cancelled" && (
        <div className="banner" role="status">
          <CircleSlash {...ICON} />
          <p>
            <strong>Cancelled.</strong> Nothing is owed on this bill. The job it came from is back in the billing queue.
          </p>
        </div>
      )}
      {b.attachments.length === 0 && b.status !== "Cancelled" && (
        <div className="banner" role="status">
          <Paperclip {...ICON} />
          <p>
            <strong>No invoice copy yet.</strong> Attach {b.partyName}&apos;s invoice so the paperwork sits with the asset.
          </p>
        </div>
      )}

      <div className="split">
        <div className="stack">
          <Lines bill={b} />
          <Invoices bill={b} />
          <Timeline bill={b} />
        </div>

        <div className="stack">
          <Party bill={b} />
          {b.workOrder && <TheJob bill={b} />}
          <Actions bill={b} />
        </div>
      </div>
    </>
  );
}

function Lines({ bill: b }) {
  return (
    <section className="panel">
      <div className="panel__head">
        <h2>What they charged</h2>
        <p>
          {b.lines.length} {b.lines.length === 1 ? "line" : "lines"} · {TAX_MODE_LABEL[b.taxMode]}
        </p>
      </div>
      <div className="table-wrap table-wrap--flush">
        <table className="table table--bill-lines">
          <thead>
            <tr>
              <th>Charge</th>
              <th className="fit">HSN / SAC</th>
              <th className="fit num">Qty</th>
              <th className="fit num">Rate</th>
              <th className="fit num">GST</th>
              <th className="fit num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {b.lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <span className="cell-2">
                    <strong>{l.description}</strong>
                    <span>{l.kindLabel}</span>
                  </span>
                </td>
                <td className="fit">
                  <span className="mono-num bill-hsn">{l.hsnSac ?? "—"}</span>
                </td>
                <td className="fit num mono-num">{l.quantity}</td>
                <td className="fit num mono-num">{formatINR(l.rate)}</td>
                <td className="fit num mono-num">{l.gstRate}%</td>
                <td className="fit num mono-num">{formatINR(l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="bill-totals">
        <div>
          <dt>Sub-total</dt>
          <dd className="mono-num">{formatINR(b.subTotal)}</dd>
        </div>
        {b.taxMode === "intra" && (
          <>
            <div>
              <dt>CGST</dt>
              <dd className="mono-num">{formatINR(b.cgst)}</dd>
            </div>
            <div>
              <dt>SGST</dt>
              <dd className="mono-num">{formatINR(b.sgst)}</dd>
            </div>
          </>
        )}
        {b.taxMode === "inter" && (
          <div>
            <dt>IGST</dt>
            <dd className="mono-num">{formatINR(b.igst)}</dd>
          </div>
        )}
        {b.taxMode === "none" && (
          <div>
            <dt>GST</dt>
            <dd className="bill-totals__none">Not charged — they aren&apos;t GST registered</dd>
          </div>
        )}
        <div className="bill-totals__grand">
          <dt>Total payable</dt>
          <dd className="mono-num">{formatINR(b.grandTotal)}</dd>
        </div>
      </dl>
      {b.notes && <p className="panel__body cmp-description">{b.notes}</p>}
    </section>
  );
}

function Party({ bill: b }) {
  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Who it&apos;s from</h2>
      </div>
      <div className="panel__body">
        <p className="item-cell">
          <PartyIcon kind={b.partyKind} {...ICON} className="item-cell__icon" />
          <span className="cell-2">
            <strong>{b.partyName}</strong>
            <span>{ROUTE_LABEL[b.route]}</span>
          </span>
        </p>
        <dl className="facts">
          <dt>GSTIN</dt>
          <dd>{b.partyGstin ? <span className="mono-num">{b.partyGstin}</span> : "Not registered"}</dd>
          <dt>State</dt>
          <dd>{b.partyState ?? "—"}</dd>
          <dt>Phone</dt>
          <dd>{b.partyPhone ?? "—"}</dd>
          <dt>Their invoice</dt>
          <dd>
            {b.vendorInvoiceNo ? (
              <>
                <span className="mono-num">{b.vendorInvoiceNo}</span>
                {b.vendorInvoiceDate ? ` · ${formatDate(b.vendorInvoiceDate)}` : ""}
              </>
            ) : (
              "Not recorded"
            )}
          </dd>
        </dl>
        <p className="bill-billed-to">
          Billed to <strong>{b.billedTo.name}</strong>
          {b.billedTo.gstin ? (
            <>
              {" · "}
              <span className="mono-num">{b.billedTo.gstin}</span>
            </>
          ) : null}
          {b.billedTo.state ? ` · ${b.billedTo.state}` : ""}
        </p>
      </div>
    </section>
  );
}

function TheJob({ bill: b }) {
  const w = b.workOrder;
  return (
    <section className="panel">
      <div className="panel__head">
        <h2>The job</h2>
      </div>
      <div className="panel__body">
        <p className="item-cell">
          <Wrench {...ICON} className="item-cell__icon" />
          <span className="cell-2">
            <strong>{w.title}</strong>
            <span>
              <Link to="/work-orders/$workOrderId" params={{ workOrderId: String(w.id) }} className="req-no">
                {w.workOrderNo}
              </Link>
              {" · "}
              {w.itemLabel}
            </span>
          </span>
        </p>
        {w.workNote && <p className="cmp-description">{w.workNote}</p>}
        {b.asset && (
          <p className="bill-asset">
            <Link to="/asset/$code" params={{ code: b.asset.assetNo }} className="req-no">
              {b.asset.assetNo}
            </Link>{" "}
            · {b.asset.product.brand} {b.asset.product.productName}
            {b.asset.warrantyTill && <> · warranty to {formatDate(b.asset.warrantyTill)}</>}
          </p>
        )}
      </div>
    </section>
  );
}

function Invoices({ bill: b }) {
  const queryClient = useQueryClient();
  const input = useRef(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["bills"] });

  const remove = useMutation({
    mutationFn: (fileId) => api(`/bills/${b.id}/attachments/${fileId}`, { method: "DELETE" }),
    onSuccess: refresh,
    onError: (err) => setError(err.message),
  });

  async function pick(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    if (file.size > UPLOAD_MAX_MB * 1024 * 1024) {
      setError(`That file is over ${UPLOAD_MAX_MB} MB. Scan it smaller, or photograph it instead.`);
      return;
    }
    setBusy(true);
    try {
      await uploadFile(`/bills/${b.id}/attachments`, file);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const full = b.attachments.length >= MAX_ATTACHMENTS;

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Their invoice</h2>
        <p>The copy they gave us, filed against this bill and its asset. A PDF, or a photo of the paper one.</p>
      </div>
      <div className="panel__body">
        {b.attachments.length > 0 && (
          <ul className="invoice-list">
            {b.attachments.map((f) => (
              <li key={f.id} className="invoice-row">
                <span className="invoice-row__icon">{f.fileType === "document" ? <FileText {...ICON} /> : <ImageIcon {...ICON} />}</span>
                <span className="cell-2">
                  <a href={f.url} target="_blank" rel="noreferrer" className="invoice-row__name">
                    {f.name}
                  </a>
                  <span>
                    {fileSize(f.size)} · added {formatDate(f.createdAt)}
                    {f.uploadedBy ? ` by ${f.uploadedBy.name}` : ""}
                  </span>
                </span>
                {b.can.attach && b.status !== "Paid" && (
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={() => remove.mutate(f.id)}
                    disabled={remove.isPending}
                    aria-label={`Remove ${f.name}`}
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {b.can.attach && !full && (
          <>
            <input ref={input} type="file" accept={INVOICE_ACCEPT} onChange={pick} hidden />
            <button type="button" className="btn btn--ghost" onClick={() => input.current?.click()} disabled={busy}>
              <Upload {...ICON} />
              {busy ? "Uploading…" : b.attachments.length ? "Add another copy" : "Attach their invoice"}
            </button>
            <p className="form-hint">PDF, JPG, PNG or HEIC, up to {UPLOAD_MAX_MB} MB.</p>
          </>
        )}
        {b.can.attach && full && <p className="form-hint">That&apos;s {MAX_ATTACHMENTS} files — the most one bill can carry.</p>}
        {!b.can.attach && b.attachments.length === 0 && <p className="form-hint">Nothing attached, and you can&apos;t add to this bill.</p>}
        {error && <p className="form-error">{error}</p>}
      </div>
    </section>
  );
}

function Timeline({ bill: b }) {
  return (
    <section className="panel">
      <div className="panel__head">
        <h2>History</h2>
      </div>
      <ol className="timeline panel__body">
        {b.timeline.map((e) => (
          <li key={e.id}>
            <strong>{e.event}</strong>
            <span>
              {formatDateTime(e.eventTime)}
              {e.eventBy ? ` · ${e.eventBy.name}` : ""}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Actions({ bill: b }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState(PAYMENT_MODES[0]);
  const [ref, setRef] = useState("");
  const [error, setError] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["bills"] });

  const act = (path, body) => ({
    mutationFn: () => api(`/bills/${b.id}/${path}`, { method: "POST", body }),
    onSuccess: () => {
      setError("");
      setReason("");
      refresh();
    },
    onError: (err) => setError(err.message),
  });

  const submit = useMutation(act("submit"));
  const approve = useMutation(act("decide", { approve: true }));
  const sendBack = useMutation({
    mutationFn: () => api(`/bills/${b.id}/decide`, { method: "POST", body: { approve: false, reason } }),
    onSuccess: () => {
      setError("");
      setReason("");
      refresh();
    },
    onError: (err) => setError(err.message),
  });
  const pay = useMutation({
    mutationFn: () => api(`/bills/${b.id}/pay`, { method: "POST", body: { paymentMode: mode, paymentRef: ref || undefined } }),
    onSuccess: () => {
      setError("");
      setRef("");
      refresh();
    },
    onError: (err) => setError(err.message),
  });
  const cancel = useMutation({
    mutationFn: () => api(`/bills/${b.id}/cancel`, { method: "POST", body: { reason } }),
    onSuccess: () => {
      setError("");
      setReason("");
      refresh();
    },
    onError: (err) => setError(err.message),
  });

  const nothing = !b.can.edit && !b.can.submit && !b.can.approve && !b.can.pay && !b.can.cancel;
  if (nothing) return null;

  const busy = submit.isPending || approve.isPending || sendBack.isPending || pay.isPending || cancel.isPending;

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>What happens next</h2>
      </div>
      <div className="panel__body bill-act">
        {b.can.edit && (
          <Link to="/bills/new" search={{ bill: b.id }} className="btn btn--ghost">
            Change the lines
          </Link>
        )}

        {b.can.submit && (
          <>
            <p className="form-hint">Nothing is paid until somebody approves it. Send it on when the lines and the invoice copy are right.</p>
            <button type="button" className="btn" onClick={() => submit.mutate()} disabled={busy}>
              <BadgeCheck {...ICON} />
              Send for approval
            </button>
          </>
        )}

        {b.can.approve && (
          <>
            <p className="form-hint">
              {formatINR(b.grandTotal)} to {b.partyName}. Approving lets the accountant pay it.
            </p>
            <button type="button" className="btn" onClick={() => approve.mutate()} disabled={busy}>
              <BadgeCheck {...ICON} />
              Approve for payment
            </button>
            <label className="form-field">
              <span>Or send it back, and say why</span>
              <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The visit fee looks high…" maxLength={500} />
            </label>
            <button type="button" className="btn btn--ghost" onClick={() => sendBack.mutate()} disabled={busy || !reason.trim()}>
              Send back to accounts
            </button>
          </>
        )}

        {b.can.pay && (
          <>
            <label className="form-field">
              <span>How it was paid</span>
              <select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>Reference (optional)</span>
              <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="NEFT or UTR number, cheque no." maxLength={60} />
            </label>
            <button type="button" className="btn" onClick={() => pay.mutate()} disabled={busy}>
              <Banknote {...ICON} />
              Record payment of {formatINR(b.grandTotal)}
            </button>
          </>
        )}

        {b.can.cancel && !b.can.approve && (
          <details className="bill-cancel">
            <summary>Cancel this bill</summary>
            <label className="form-field">
              <span>Why</span>
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Raised twice by mistake" maxLength={500} />
            </label>
            <button type="button" className="btn btn--danger btn--sm" onClick={() => cancel.mutate()} disabled={busy}>
              Cancel bill
            </button>
            <p className="form-hint">The job goes back into the billing queue so it can be billed again.</p>
          </details>
        )}

        {error && <p className="form-error">{error}</p>}
      </div>
    </section>
  );
}
