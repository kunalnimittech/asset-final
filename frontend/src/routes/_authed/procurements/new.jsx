import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Store, Trash2 } from "lucide-react";
import { guard } from "../../../lib/guard";
import { api } from "../../../lib/api";
import { formatINR, formatINRExact } from "../../../lib/format";
import { productsQuery } from "../../../queries/requests";
import { GST_DEFAULT, TAX_MODES, TAX_MODE_LABEL, orderQuery, previewTotals, suggestTaxMode, vendorsQuery } from "../../../queries/procurement";
import "../../../features/requests/requests.css";
import "../../../features/assets/assets.css";
import "../../../features/bills/bills.css";
import "../../../features/procurement/procurement.css";

export const Route = createFileRoute("/_authed/procurements/new")({
  beforeLoad: guard("procurements"),
  validateSearch: (search) => ({
    want: typeof search.want === "string" ? search.want : undefined,
    
    edit: search.edit ? String(search.edit) : undefined,
  }),
  loaderDeps: ({ search }) => ({ edit: search.edit }),
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.prefetchQuery(vendorsQuery(true)),
      context.queryClient.prefetchQuery(productsQuery()),
      deps.edit ? context.queryClient.prefetchQuery(orderQuery(deps.edit)) : null,
    ]),
  component: NewOrderPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);




function readWant(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function NewOrderPage() {
  const { want, edit } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const vendors = useQuery(vendorsQuery(true));
  const products = useQuery(productsQuery());
  
  const existing = useQuery({ ...orderQuery(edit), enabled: Boolean(edit) });
  const draft = edit ? existing.data : null;

  const wanted = useMemo(() => readWant(want), [want]);

  const [vendorId, setVendorId] = useState("");
  const [taxMode, setTaxMode] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [deliverTo, setDeliverTo] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  
  const catalogue = useMemo(() => products.data ?? [], [products.data]);
  const [lines, setLines] = useState(() =>
    wanted.map((w) => {
      return { productId: String(w.productId), quantity: String(w.quantity || 1), rate: "", gstRate: "", demands: w.demands ?? [] };
    }),
  );

  
  
  const filled = useRef(false);
  useEffect(() => {
    if (!draft || filled.current) return;
    filled.current = true;
    setVendorId(String(draft.vendor.id));
    setTaxMode(draft.taxMode);
    setExpectedDate(draft.expectedDate ? String(draft.expectedDate).slice(0, 10) : "");
    setDeliverTo(draft.deliverTo ?? "");
    setNotes(draft.notes ?? "");
    setLines(
      draft.lines.map((l) => ({
        productId: String(l.product.id),
        quantity: String(l.quantity),
        rate: String(l.rate),
        gstRate: String(l.gstRate),
        demands: l.demands.map((d) => ({ requestItemId: d.requestItemId, needed: d.quantity })),
      })),
    );
  }, [draft]);

  const vendor = (vendors.data ?? []).find((v) => String(v.id) === vendorId) ?? null;

  
  const mode = taxMode || (vendor ? suggestTaxMode(vendor, vendor.ourState) : "intra");

  const productById = useMemo(() => new Map(catalogue.map((p) => [String(p.id), p])), [catalogue]);

  
  const priced = lines.map((l) => {
    const p = productById.get(l.productId);
    return {
      ...l,
      quantity: Number(l.quantity) || 0,
      rate: l.rate === "" ? Number(p?.unitPrice ?? 0) : Number(l.rate),
      gstRate: l.gstRate === "" ? Number(p?.gstRate ?? GST_DEFAULT) : Number(l.gstRate),
    };
  });
  const totals = previewTotals(priced, mode);

  const setLine = (i, patch) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const addLine = () => setLines((ls) => [...ls, { productId: "", quantity: "1", rate: "", gstRate: "", demands: [] }]);
  const dropLine = (i) => setLines((ls) => ls.filter((_, n) => n !== i));

  const save = useMutation({
    mutationFn: (body) => (edit ? api(`/procurements/${edit}`, { method: "PATCH", body }) : api("/procurements", { method: "POST", body })),
    onSuccess: (po) => {
      queryClient.invalidateQueries({ queryKey: ["procurement"] });
      queryClient.invalidateQueries({ queryKey: ["requests"] });
      navigate({ to: "/procurements/$poId", params: { poId: String(edit ?? po.id) } });
    },
    onError: (err) => setError(err.message),
  });

  const submit = (e) => {
    e.preventDefault();
    setError("");
    if (!vendorId) return setError("Choose the vendor this order goes to.");
    const usable = priced.filter((l) => l.productId && l.quantity > 0);
    if (!usable.length) return setError("Put at least one product on the order.");

    save.mutate({
      vendorId: Number(vendorId),
      taxMode: mode,
      expectedDate: expectedDate || undefined,
      deliverTo: deliverTo || undefined,
      notes: notes || undefined,
      lines: usable.map((l) => ({
        productId: Number(l.productId),
        quantity: l.quantity,
        rate: l.rate,
        gstRate: l.gstRate,
        
        
        demands: shareOut(l.demands, l.quantity),
      })),
    });
  };

  const promised = priced.reduce((n, l) => n + shareOut(l.demands, l.quantity).reduce((m, d) => m + d.quantity, 0), 0);

  return (
    <>
      {edit ? (
        <Link to="/procurements/$poId" params={{ poId: String(edit) }} className="back-link">
          <ArrowLeft {...ICON} />
          Back to {draft?.poNo ?? "the order"}
        </Link>
      ) : (
        <Link to="/buy-list" className="back-link">
          <ArrowLeft {...ICON} />
          Back to the buy list
        </Link>
      )}

      <div className="page-head">
        <h1>{edit ? `Edit ${draft?.poNo ?? "order"}` : "New purchase order"}</h1>
        <p>
          One order goes to one vendor. {promised > 0
            ? `${promised} of these are promised to people already waiting, so their requests close on their own once the goods arrive.`
            : "Nothing on it is promised to a request yet — start from the buy list if it should be."}
        </p>
      </div>

      <form className="panel po-form" onSubmit={submit}>
        <div className="po-form__top">
          <label className="form-field">
            <span>Vendor</span>
            <select className="select select--field" value={vendorId} onChange={(e) => setVendorId(e.target.value)} required>
              <option value="">Choose a vendor…</option>
              {(vendors.data ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.company ?? v.name}
                  {v.gstin ? "" : " — no GSTIN"}
                </option>
              ))}
            </select>
            {vendor && (
              <small className="form-hint--after">
                {vendor.paymentTerms} · usually {vendor.leadTimeDays} days · {vendor.warrantyMonths} months warranty
                {vendor.gstin ? ` · GSTIN ${vendor.gstin}` : " · not GST registered, so this order carries no GST"}
              </small>
            )}
          </label>

          <label className="form-field">
            <span>Tax</span>
            <select className="select select--field" value={mode} onChange={(e) => setTaxMode(e.target.value)} disabled={!vendor?.gstin}>
              {TAX_MODES.map((m) => (
                <option key={m} value={m} disabled={m !== "none" && !vendor?.gstin}>
                  {TAX_MODE_LABEL[m]}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span>Wanted by</span>
            <input type="date" min={today()} value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} placeholder={inDays(7)} />
          </label>
          <label className="form-field po-form__full">
            <span>Deliver to</span>
            <input
              type="text"
              maxLength={500}
              value={deliverTo}
              onChange={(e) => setDeliverTo(e.target.value)}
              placeholder="Where the goods should arrive — leave blank for the usual office"
            />
          </label>
        </div>

        <div className="po-lines">
          <div className="po-lines__head">
            <h2>What we are buying</h2>
            <button type="button" className="btn btn--sm btn--ghost" onClick={addLine}>
              <Plus size={14} strokeWidth={2} />
              Add a line
            </button>
          </div>

          {lines.length === 0 && (
            <p className="po-lines__none">Nothing on this order yet. Add a line, or start from the buy list.</p>
          )}

          {lines.length > 0 && (
            <div className="table-wrap table-wrap--flush">
              <table className="table table--rows table--po-lines">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="fit num">Qty</th>
                    <th className="fit num">Rate</th>
                    <th className="fit num">GST %</th>
                    <th className="fit num">Amount</th>
                    <th className="fit" aria-label="Remove" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => {
                    const p = productById.get(l.productId);
                    const row = priced[i];
                    const forPeople = shareOut(l.demands, row.quantity);
                    return (
                      <tr key={i}>
                        <td>
                          <select className="select" value={l.productId} onChange={(e) => setLine(i, { productId: e.target.value, demands: [] })} aria-label="Product">
                            <option value="">Choose a product…</option>
                            {catalogue.map((prod) => (
                              <option key={prod.id} value={prod.id}>
                                {prod.brand} {prod.productName}
                              </option>
                            ))}
                          </select>
                          {forPeople.length > 0 && (
                            <small className="po-line__for">
                              {forPeople.reduce((n, d) => n + d.quantity, 0)} of these are for{" "}
                              {l.demands
                                .slice(0, 3)
                                .map((d) => d.requestItemId)
                                .length}{" "}
                              waiting request{forPeople.length === 1 ? "" : "s"}
                            </small>
                          )}
                        </td>
                        <td className="fit num">
                          <input type="number" min="1" max="500" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} aria-label="Quantity" />
                        </td>
                        <td className="fit num">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={l.rate}
                            onChange={(e) => setLine(i, { rate: e.target.value })}
                            placeholder={p ? String(p.unitPrice ?? 0) : ""}
                            aria-label="Rate the vendor quoted"
                          />
                        </td>
                        <td className="fit num">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            value={mode === "none" ? 0 : l.gstRate}
                            disabled={mode === "none"}
                            onChange={(e) => setLine(i, { gstRate: e.target.value })}
                            placeholder={String(p?.gstRate ?? GST_DEFAULT)}
                            aria-label="GST rate"
                          />
                        </td>
                        <td className="fit num mono-num">{formatINRExact(row.quantity * row.rate)}</td>
                        <td className="fit">
                          {lines.length > 1 && (
                            <button type="button" className="btn btn--sm btn--ghost po-line__drop" onClick={() => dropLine(i)} aria-label="Remove this line">
                              <Trash2 size={14} strokeWidth={1.75} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="po-form__foot">
          <label className="form-field">
            <span>Note for the vendor</span>
            <textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything they need to know" />
          </label>

          <div className="bill-totals">
            <div>
              <span>Sub-total</span>
              <strong className="mono-num">{formatINRExact(totals.subTotal)}</strong>
            </div>
            {mode === "intra" && (
              <>
                <div>
                  <span>CGST</span>
                  <strong className="mono-num">{formatINRExact(totals.cgst)}</strong>
                </div>
                <div>
                  <span>SGST</span>
                  <strong className="mono-num">{formatINRExact(totals.sgst)}</strong>
                </div>
              </>
            )}
            {mode === "inter" && (
              <div>
                <span>IGST</span>
                <strong className="mono-num">{formatINRExact(totals.igst)}</strong>
              </div>
            )}
            {mode === "none" && <p className="bill-totals__none">No GST — this vendor isn’t registered.</p>}
            <div className="bill-totals__grand">
              <span>Total</span>
              <strong className="mono-num">{formatINR(totals.grandTotal)}</strong>
            </div>
          </div>
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className="bill-save">
          <button type="submit" className="btn" disabled={save.isPending}>
            <Store {...ICON} />
            {save.isPending ? "Saving…" : edit ? "Save changes" : "Save as draft"}
          </button>
          <p className="bill-save__why">
            {edit
              ? "Any change keeps it a draft and clears a reason it was sent back for. Send it for approval from the order itself."
              : "It saves as a draft. Send it for approval from the order itself, once you have checked the rates."}
          </p>
        </div>
      </form>
    </>
  );
}





function shareOut(demands, quantity) {
  if (!Array.isArray(demands) || !demands.length) return [];
  let left = Number(quantity) || 0;
  const out = [];
  for (const d of demands) {
    if (left <= 0) break;
    const take = Math.min(Number(d.needed ?? d.quantity ?? 0), left);
    if (take > 0) {
      out.push({ requestItemId: d.requestItemId, quantity: take });
      left -= take;
    }
  }
  return out;
}
