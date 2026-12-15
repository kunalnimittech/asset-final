import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate, notFound } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Building2, Plus, ReceiptIndianRupee, Store, Trash2, Wrench } from "lucide-react";
import { guard } from "../../../lib/guard";
import { can } from "../../../lib/access";
import { api } from "../../../lib/api";
import { formatINR } from "../../../lib/format";
import { billQuery, billQueueQuery, GST_DEFAULT, LINE_KINDS, LINE_LABEL, previewTotals, REPAIR_SAC, TAX_MODE_LABEL, TAX_MODES } from "../../../queries/bills";
import { repairContactsQuery } from "../../../queries/repair";
import { ROUTE_LABEL } from "../../../queries/work-orders";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/bills/bills.css";

export const Route = createFileRoute("/_authed/bills/new")({
  // `?workOrder=12` comes off the billing queue; `?bill=3` reopens one to change.
  validateSearch: (search) => ({
    workOrder: search.workOrder ? Number(search.workOrder) : undefined,
    bill: search.bill ? Number(search.bill) : undefined,
  }),
  beforeLoad: (opts) => {
    const ctx = guard("bills")(opts);
    // Seeing bills is one thing; raising one is another.
    if (!can(opts.context.user, "bills.manage")) throw notFound();
    return ctx;
  },
  component: NewBillPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const PartyIcon = ({ kind, ...rest }) => (kind === "unofficial" ? <Store {...rest} /> : <Building2 {...rest} />);

const blankLine = (kind = "other") => ({
  key: Math.random().toString(36).slice(2),
  kind,
  description: "",
  hsnSac: kind === "parts" ? "" : REPAIR_SAC,
  quantity: 1,
  rate: "",
  gstRate: GST_DEFAULT,
});

const back = (
  <Link to="/bills" className="back-link">
    <ArrowLeft {...ICON} />
    Bills
  </Link>
);

/**
 * Waits for whatever the form is being opened with, then hands it over as
 * props. The form reads them once, into its own state, so there is no effect
 * racing a refetch to overwrite what somebody has typed.
 */
function NewBillPage() {
  const { workOrder: fromJob, bill: editing } = Route.useSearch();
  const queue = useQuery({ ...billQueueQuery(), enabled: Boolean(fromJob) });
  const existing = useQuery({ ...billQuery(editing), enabled: Boolean(editing) });
  const job = useMemo(() => (queue.data ?? []).find((j) => j.id === fromJob), [queue.data, fromJob]);

  const loading = (editing && existing.isPending) || (fromJob && queue.isPending);
  if (loading) {
    return (
      <div className="page-head">
        {back}
        <p>Loading…</p>
      </div>
    );
  }
  if (editing && existing.isError) {
    return (
      <div className="page-head">
        {back}
        <h1>Bill not found</h1>
        <p>{existing.error.message}</p>
      </div>
    );
  }
  if (fromJob && !job) {
    return (
      <div className="page-head">
        {back}
        <h1>That job isn&apos;t waiting to be billed</h1>
        <p>It may already be on a bill, or it was never sent to accounts. Check the billing queue.</p>
      </div>
    );
  }

  return <BillForm key={`${editing ?? ""}-${fromJob ?? ""}`} editing={editing} fromJob={fromJob} bill={existing.data} job={job} />;
}

/** A warranty visit usually carries one charge: the technician getting there. */
const startingLines = (bill, job) => {
  if (bill) {
    return bill.lines.map((l) => ({
      key: `l${l.id}`,
      kind: l.kind,
      description: l.description,
      hsnSac: l.hsnSac ?? "",
      quantity: l.quantity,
      rate: l.rate,
      gstRate: l.gstRate,
    }));
  }
  if (job?.route === "warranty") return [{ ...blankLine("visit"), description: "Technician visit / conveyance charge" }];
  return [blankLine("visit")];
};

function BillForm({ editing, fromJob, bill, job }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const contacts = useQuery({ ...repairContactsQuery, enabled: !editing && !fromJob });

  const [contactId, setContactId] = useState("");
  const [taxMode, setTaxMode] = useState(() => bill?.taxMode ?? (job?.repairContact?.gstin ? "intra" : "none"));
  const [invoiceNo, setInvoiceNo] = useState(() => bill?.vendorInvoiceNo ?? "");
  const [invoiceDate, setInvoiceDate] = useState(() => (bill?.vendorInvoiceDate ? String(bill.vendorInvoiceDate).slice(0, 10) : ""));
  const [notes, setNotes] = useState(() => bill?.notes ?? "");
  const [lines, setLines] = useState(() => startingLines(bill, job));
  const [error, setError] = useState("");

  // Who the bill is from: the job's own contact, one the accountant picked, or
  // the party already written onto the bill being changed.
  const picked = useMemo(() => (contacts.data ?? []).find((c) => String(c.id) === contactId), [contacts.data, contactId]);
  const party = job?.repairContact ?? picked ?? (bill ? { name: bill.partyName, kind: bill.partyKind, gstin: bill.partyGstin, state: bill.partyState } : null);

  // A party with no GSTIN can't charge GST at all, so the choice disappears and
  // the mode is forced — derived, not stored, so it can never fall out of step.
  const registered = Boolean(party?.gstin);
  const mode = registered ? taxMode || "intra" : "none";

  const totals = previewTotals(lines, mode);
  const usable = lines.filter((l) => String(l.rate) !== "" && Number(l.rate) >= 0);
  const ready = usable.length > 0 && (editing || fromJob || contactId);

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        taxMode: mode,
        vendorInvoiceNo: invoiceNo || undefined,
        vendorInvoiceDate: invoiceDate || undefined,
        notes: notes || undefined,
        lines: usable.map((l) => ({
          kind: l.kind,
          description: l.description,
          hsnSac: l.hsnSac || undefined,
          quantity: l.quantity || 1,
          rate: l.rate,
          gstRate: l.gstRate,
        })),
      };
      if (editing) return api(`/bills/${editing}`, { method: "PATCH", body: payload });
      return api("/bills", { method: "POST", body: { ...payload, ...(fromJob ? { workOrderId: fromJob } : { repairContactId: Number(contactId) }) } });
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      navigate({ to: "/bills/$billId", params: { billId: String(editing ?? saved.id) } });
    },
    onError: (err) => setError(err.message),
  });

  const setLine = (key, patch) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <>
      <div className="page-head">
        {back}
        <h1>{editing ? `Change ${bill?.billNo ?? "this bill"}` : "New bill"}</h1>
        <p>
          {editing
            ? "Rewrite the lines and send it for approval again. Nothing is paid until an admin signs it off."
            : "What the repair contact charged us. Enter it from their invoice, line by line — the GST follows from their state and ours."}
        </p>
      </div>

      <form
        className="split"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          save.mutate();
        }}
      >
        {/* Pinned under the top bar: a long bill shouldn't need scrolling to
            find the one button that keeps it. */}
        <div className="bill-save">
          <p className="bill-save__why">
            <strong>{formatINR(totals.grandTotal)}</strong>
            <span className={error ? "bill-save__error" : undefined}>{error || "Saved as a draft. Attach their invoice copy, then send it for approval."}</span>
          </p>
          <button type="submit" className="btn" disabled={!ready || save.isPending}>
            <ReceiptIndianRupee {...ICON} />
            {save.isPending ? "Saving…" : editing ? "Save the changes" : "Save as draft"}
          </button>
        </div>
        <div className="stack">
          {job && (
            <section className="panel">
              <div className="panel__head">
                <h2>The job</h2>
              </div>
              <div className="panel__body bill-panel">
                <p className="item-cell">
                  <Wrench {...ICON} className="item-cell__icon" />
                  <span className="cell-2">
                    <strong>{job.title}</strong>
                    <span>
                      {job.workOrderNo} · {job.itemLabel} · {ROUTE_LABEL[job.route]}
                    </span>
                  </span>
                </p>
                {job.workNote && <p className="cmp-description">{job.workNote}</p>}
                {job.route === "warranty" && (
                  <p className="form-hint">
                    Under warranty, so the brand covers parts and labour. Usually only the visit is charged — that line is already here.
                  </p>
                )}
              </div>
            </section>
          )}

          {!job && !editing && (
            <section className="panel">
              <div className="panel__head">
                <h2>Who the bill is from</h2>
                <p>For something with no work order behind it, like a service contract.</p>
              </div>
              <div className="panel__body bill-panel">
                <label className="form-field">
                  <span>Repair contact</span>
                  <select className="select select--field" value={contactId} onChange={(e) => setContactId(e.target.value)} required>
                    <option value="">Choose…</option>
                    {(contacts.data ?? [])
                      .filter((c) => c.status === "Active")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.company ? `${c.name} (${c.company})` : c.name}
                          {c.gstin ? "" : " — no GSTIN"}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            </section>
          )}

          <section className="panel">
            <div className="panel__head">
              <h2>What they charged</h2>
              <p>One line per charge on their invoice.</p>
            </div>
            <div className="panel__body bill-lines">
              {lines.map((l) => (
                <div key={l.key} className="bill-line">
                  <label className="form-field">
                    <span>Charge</span>
                    <select
                      className="select select--field"
                      value={l.kind}
                      onChange={(e) => setLine(l.key, { kind: e.target.value, hsnSac: e.target.value === "parts" ? "" : REPAIR_SAC })}
                    >
                      {LINE_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {LINE_LABEL[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="form-field bill-line__desc">
                    <span>Description</span>
                    <input
                      value={l.description}
                      onChange={(e) => setLine(l.key, { description: e.target.value })}
                      placeholder={LINE_LABEL[l.kind]}
                      maxLength={200}
                    />
                  </label>
                  <label className="form-field bill-line__sm">
                    <span>HSN / SAC</span>
                    <input value={l.hsnSac} onChange={(e) => setLine(l.key, { hsnSac: e.target.value })} inputMode="numeric" placeholder="998713" maxLength={8} />
                  </label>
                  <label className="form-field bill-line__sm">
                    <span>Qty</span>
                    <input type="number" min="0.01" step="0.01" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
                  </label>
                  <label className="form-field bill-line__sm">
                    <span>Rate ₹</span>
                    <input type="number" min="0" step="0.01" value={l.rate} onChange={(e) => setLine(l.key, { rate: e.target.value })} placeholder="0.00" required />
                  </label>
                  <label className="form-field bill-line__sm">
                    <span>GST %</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={mode === "none" ? 0 : l.gstRate}
                      onChange={(e) => setLine(l.key, { gstRate: e.target.value })}
                      disabled={mode === "none"}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost bill-line__drop"
                    onClick={() => setLines((all) => (all.length > 1 ? all.filter((x) => x.key !== l.key) : all))}
                    disabled={lines.length === 1}
                    aria-label="Remove this line"
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setLines((all) => [...all, blankLine()])}>
                <Plus size={14} strokeWidth={1.75} />
                Add a line
              </button>
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="panel">
            <div className="panel__head">
              <h2>Their invoice</h2>
            </div>
            <div className="panel__body bill-panel">
              {party && (
                <p className="item-cell">
                  <PartyIcon kind={party.kind} {...ICON} className="item-cell__icon" />
                  <span className="cell-2">
                    <strong>{party.company ? `${party.name} (${party.company})` : party.name}</strong>
                    <span>{party.gstin ? `GSTIN ${party.gstin}` : "Not GST registered"}</span>
                  </span>
                </p>
              )}
              <label className="form-field">
                <span>Their invoice number</span>
                <input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="TSC/2026/0042" maxLength={40} />
              </label>
              <label className="form-field">
                <span>Their invoice date</span>
                <input type="date" value={invoiceDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setInvoiceDate(e.target.value)} />
              </label>
              <label className="form-field">
                <span>GST</span>
                <select className="select select--field" value={mode} onChange={(e) => setTaxMode(e.target.value)} disabled={!registered}>
                  {TAX_MODES.map((m) => (
                    <option key={m} value={m}>
                      {TAX_MODE_LABEL[m]}
                    </option>
                  ))}
                </select>
                <span className="form-hint">
                  {registered
                    ? party?.state
                      ? `They're in ${party.state}. The same state as us means CGST + SGST; another state means IGST.`
                      : "No state on their contact card, so check this before sending it on."
                    : "No GSTIN on their contact card, so this bill can't carry GST. Add their GSTIN in Repair contacts if they are registered."}
                </span>
              </label>
              <label className="form-field">
                <span>Notes (optional)</span>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
              </label>
            </div>
          </section>

          <section className="panel">
            <div className="panel__head">
              <h2>Total</h2>
            </div>
            <dl className="bill-totals">
              <div>
                <dt>Sub-total</dt>
                <dd className="mono-num">{formatINR(totals.subTotal)}</dd>
              </div>
              {mode === "intra" && (
                <>
                  <div>
                    <dt>CGST</dt>
                    <dd className="mono-num">{formatINR(totals.cgst)}</dd>
                  </div>
                  <div>
                    <dt>SGST</dt>
                    <dd className="mono-num">{formatINR(totals.sgst)}</dd>
                  </div>
                </>
              )}
              {mode === "inter" && (
                <div>
                  <dt>IGST</dt>
                  <dd className="mono-num">{formatINR(totals.igst)}</dd>
                </div>
              )}
              <div className="bill-totals__grand">
                <dt>Total payable</dt>
                <dd className="mono-num">{formatINR(totals.grandTotal)}</dd>
              </div>
            </dl>
          </section>
        </div>

      </form>
    </>
  );
}
