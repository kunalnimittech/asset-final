import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppWindow, ArrowLeft, Laptop, Paperclip, Printer, ReceiptIndianRupee, ScanQrCode, ShieldAlert, ShieldCheck } from "lucide-react";
import { guard } from "../../../lib/guard";
import { accessFor } from "../../../lib/access";
import { assetQuery } from "../../../queries/assets";
import { assetBillsQuery, STATUS_TONE as BILL_TONE } from "../../../queries/bills";
import { formatDate, formatDateTime, formatINR } from "../../../lib/format";
import { StatusChip } from "../../../features/requests/StatusChip";
import { UserAvatar } from "../../../components/UserAvatar";
import { AssetLabel } from "../../../features/assets/AssetLabel";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/bills/bills.css";

// What an asset's QR label opens: /asset/NT-XXXXXXXXXX (or /asset/AST-00012).
// Signed-out visitors go to the login page first and come straight back here.
// Only roles with Scan access (admin, manager, procurer, asset manager).
export const Route = createFileRoute("/_authed/asset/$code")({
  beforeLoad: guard("scan"),
  loader: ({ context, params }) => context.queryClient.prefetchQuery(assetQuery(params.code)),
  component: AssetPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

function AssetPage() {
  const { code } = Route.useParams();
  const { user } = Route.useRouteContext();
  const asset = useQuery(assetQuery(code));

  const back = (
    <Link to="/scan" className="back-link">
      <ArrowLeft {...ICON} />
      Scan another
    </Link>
  );

  if (asset.isPending) {
    return (
      <div className="page-head">
        {back}
        <p>Looking up {code}…</p>
      </div>
    );
  }
  if (asset.isError) {
    return (
      <div className="page-head">
        {back}
        <h1>Asset not found</h1>
        <p>No asset with the code {code} that you can open. Asset staff can open any asset; everyone else, the ones assigned to them.</p>
      </div>
    );
  }

  const a = asset.data;
  const software = a.product.category.kind === "SOFTWARE";
  const w = a.warranty;
  // "Came from": the request it was handed out for, or — when an admin handed
  // it over straight from the register — who did that, and when. The newest
  // history row is what put it where it is now.
  const last = a.history?.[a.history.length - 1];
  const handover =
    a.status === "Assigned" && last?.eventBy
      ? { who: last.eventBy.name, hint: `Handed over ${formatDate(last.eventTime)}` }
      : { who: null, hint: a.status === "Assigned" ? "Handed over directly" : "On the shelf" };

  return (
    <>
      <div className="page-head">
        {back}
        <div className="req-title">
          <h1>
            {a.product.brand} {a.product.productName}
          </h1>
          <StatusChip status={a.status} />
        </div>
        <p>
          {a.assetNo} · {a.product.subcategory.name}
          {a.serialNumber && ` · S/N ${a.serialNumber}`}
        </p>
      </div>

      <section className="stats asset-facts" aria-label="At a glance">
        <div className="stat">
          <span className="stat__label">
            {software ? <AppWindow {...ICON} /> : <Laptop {...ICON} />}
            With
          </span>
          <div className="asset-facts__value">
            {a.assignedTo ? (
              <span className="table__who">
                <UserAvatar user={a.assignedTo} size={28} />
                {a.assignedTo.name}
              </span>
            ) : (
              <span className="muted">In stock</span>
            )}
          </div>
          <div className="stat__hint">{a.assignedTo ? `Since ${formatDate(a.assignedOn)}` : "Nobody has it"}</div>
        </div>
        <div className="stat" data-warranty={w.state}>
          <span className="stat__label">
            {w.state === "ended" ? <ShieldAlert {...ICON} /> : <ShieldCheck {...ICON} />}
            Warranty
          </span>
          <div className="asset-facts__value">{w.state === "none" ? "—" : w.state === "ended" ? "Ended" : `${w.daysLeft} days left`}</div>
          <div className="stat__hint">{a.warrantyTill ? `${w.state === "ended" ? "Ended" : "Until"} ${formatDate(a.warrantyTill)}` : "Not recorded"}</div>
        </div>
        <div className="stat">
          <span className="stat__label">Bought</span>
          <div className="asset-facts__value">{formatDate(a.purchasedOn)}</div>
          <div className="stat__hint">{a.purchaseCost !== undefined && a.purchaseCost !== null ? formatINR(a.purchaseCost) : " "}</div>
        </div>
        <div className="stat">
          <span className="stat__label">Came from</span>
          <div className="asset-facts__value">
            {a.request ? (
              <Link to="/requests/$requestId" params={{ requestId: String(a.request.id) }} className="req-no">
                {a.request.requestNo}
              </Link>
            ) : (
              handover.who ?? <span className="muted">—</span>
            )}
          </div>
          <div className="stat__hint">{a.request ? "The request it was handed out for" : handover.hint}</div>
        </div>
      </section>

      <div className="split">
        <section className="panel">
          <div className="panel__head">
            <h2>History</h2>
            <p>Everything that happened to this {software ? "licence" : "asset"}, oldest first.</p>
          </div>
          <ol className="timeline panel__body">
            {a.history.map((h) => (
              <li key={h.id}>
                <strong>{h.event}</strong>
                <span>
                  {formatDateTime(h.eventTime)}
                  {h.eventBy && ` · by ${h.eventBy.name}`}
                  {h.request && (
                    <>
                      {" · "}
                      <Link to="/requests/$requestId" params={{ requestId: String(h.request.id) }}>
                        {h.request.requestNo}
                      </Link>
                    </>
                  )}
                </span>
              </li>
            ))}
            {a.history.length === 0 && <li data-pending>No history recorded yet.</li>}
          </ol>
        </section>

        <div className="stack">
          <section className="panel">
            <div className="panel__head">
              <h2>About it</h2>
            </div>
            <dl className="facts panel__body">
              <dt>Product</dt>
              <dd>
                {a.product.brand} {a.product.productName}
                {a.product.model && <span className="facts__sub">Model {a.product.model}</span>}
              </dd>
              <dt>Type</dt>
              <dd>
                {a.product.category.name} · {a.product.subcategory.name}
              </dd>
              {a.product.specifications && (
                <>
                  <dt>Specs</dt>
                  <dd>{a.product.specifications}</dd>
                </>
              )}
              <dt>Serial</dt>
              <dd>{a.serialNumber ?? "—"}</dd>
              <dt>Barcode</dt>
              <dd className="mono-num">{a.barcode ?? "—"}</dd>
            </dl>
          </section>

          {accessFor(user, "bills") && <RepairSpend assetId={a.id} />}

          {a.barcode && (
            <section className="panel">
              <div className="panel__head panel__head--row">
                <div>
                  <h2>Label</h2>
                  <p>Stick it on the {software ? "box" : "device"}. Scanning it opens this page.</p>
                </div>
                <button type="button" className="btn btn--compact" onClick={() => window.print()}>
                  <Printer {...ICON} />
                  Print
                </button>
              </div>
              <div className="panel__body label-preview print-area">
                <AssetLabel asset={a} />
              </div>
            </section>
          )}
        </div>
      </div>

      <p className="scan-tip muted">
        <ScanQrCode {...ICON} />
        Tip: point any phone camera at the label to open this page.
      </p>
    </>
  );
}

/**
 * What this one machine has cost in repairs, and the invoices behind it.
 * Purchase cost plus repairs is the number that says when a laptop has cost
 * more to keep than to replace.
 */
function RepairSpend({ assetId }) {
  const bills = useQuery(assetBillsQuery(assetId));
  const data = bills.data;
  if (!data || data.bills.length === 0) return null;

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Repairs and bills</h2>
        <p>
          {formatINR(data.paid)} paid
          {data.pending > 0 ? ` · ${formatINR(data.pending)} still to pay` : ""}
        </p>
      </div>
      <ul className="invoice-list panel__body">
        {data.bills.map((b) => (
          <li key={b.id} className="invoice-row">
            <span className="invoice-row__icon">
              <ReceiptIndianRupee {...ICON} />
            </span>
            <span className="cell-2">
              <Link to="/bills/$billId" params={{ billId: String(b.id) }} className="invoice-row__name">
                {b.billNo} · {formatINR(b.grandTotal)}
              </Link>
              <span>
                {b.partyName}
                {b.paidOn ? ` · paid ${formatDate(b.paidOn)}` : ""}
                {b.attachments > 0 && (
                  <span className="bill-clip" title={`${b.attachments} invoice ${b.attachments === 1 ? "copy" : "copies"}`}>
                    <Paperclip size={12} strokeWidth={2} />
                    {b.attachments}
                  </span>
                )}
              </span>
            </span>
            <StatusChip status={b.status} tone={BILL_TONE[b.status]} />
          </li>
        ))}
      </ul>
    </section>
  );
}
