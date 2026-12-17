import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PackageCheck } from "lucide-react";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";

const ICON = { size: 16, strokeWidth: 1.75 };

const today = () => new Date().toISOString().slice(0, 10);









export function ReceivePanel({ order, onDone }) {
  const queryClient = useQueryClient();
  const due = order.lines.filter((l) => l.due > 0);

  
  const open = order.deliveries.filter((d) => d.status === "Dispatched");

  const [deliveryId, setDeliveryId] = useState(open[0] ? String(open[0].id) : "");
  const [receivedOn, setReceivedOn] = useState(today());
  const [remarks, setRemarks] = useState("");
  const [rows, setRows] = useState(() =>
    Object.fromEntries(due.map((l) => [l.id, { accepted: String(l.due), rejected: "0", reason: "", serials: "", licenseKey: "" }])),
  );
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  const set = (lineId, patch) => setRows((r) => ({ ...r, [lineId]: { ...r[lineId], ...patch } }));

  const receive = useMutation({
    mutationFn: (body) => api(`/procurements/${order.id}/receive`, { method: "POST", body }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["procurement"] });
      queryClient.invalidateQueries({ queryKey: ["requests"] });
      queryClient.invalidateQueries({ queryKey: ["assets"] });
      queryClient.invalidateQueries({ queryKey: ["counts"] });
      setDone(result);
      onDone?.(result);
    },
    onError: (err) => setError(err.message),
  });

  const submit = (e) => {
    e.preventDefault();
    setError("");

    const lines = [];
    for (const l of due) {
      const r = rows[l.id];
      const accepted = Number(r.accepted) || 0;
      const rejected = Number(r.rejected) || 0;
      if (accepted + rejected === 0) continue;

      const software = l.product.category.kind === "SOFTWARE";
      const serials = software ? [] : r.serials.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
      if (!software && serials.length > 0 && serials.length !== accepted) {
        return setError(`Enter ${accepted} serial number${accepted === 1 ? "" : "s"} for ${l.label}, or leave them all blank.`);
      }
      lines.push({
        poLineId: l.id,
        qtyAccepted: accepted,
        qtyRejected: rejected,
        rejectReason: rejected > 0 ? r.reason : undefined,
        serialNumbers: serials.length ? serials : undefined,
        licenseKey: software && r.licenseKey ? r.licenseKey : undefined,
      });
    }
    if (!lines.length) return setError("Put a count against at least one line.");

    receive.mutate({ deliveryId: deliveryId ? Number(deliveryId) : undefined, receivedOn, remarks: remarks || undefined, lines });
  };

  if (done) {
    return (
      <section className="panel panel--act">
        <div className="panel__body grn-done">
          <h2>{done.grnNo}</h2>
          <p>
            {done.created > 0 && `${done.created} ${done.created === 1 ? "asset is" : "assets are"} in stock`}
            {done.created > 0 && done.seats > 0 && ", and "}
            {done.seats > 0 && `${done.seats} licence ${done.seats === 1 ? "seat is" : "seats are"} ready`}
            {done.spoiled > 0 && ` · ${done.spoiled} rejected`}
            {done.due > 0 ? ` · ${done.due} still due.` : " · nothing is still due."}
          </p>
          <p className="grn-done__next">
            Everyone waiting on a request behind this order has been told. Hand each one over from its request — the stock is sitting there now.
          </p>
        </div>
      </section>
    );
  }

  return (
    <form className="panel panel--act" onSubmit={submit}>
      <header className="panel__head">
        <h2>
          <PackageCheck {...ICON} />
          Receive the goods
        </h2>
        <p>
          Count each line and say what state it arrived in. Accepted units become stock with this order’s rate as their cost and the vendor’s warranty on them.
          Rejected units never enter stock, and we never pay for them.
        </p>
      </header>

      <div className="panel__body receive-form">
        <div className="dispatch-form__grid">
          {open.length > 0 && (
            <label className="form-field">
              <span>Against which dispatch</span>
              <select className="select select--field" value={deliveryId} onChange={(e) => setDeliveryId(e.target.value)}>
                <option value="">No dispatch on record</option>
                {open.map((d) => (
                  <option key={d.id} value={d.id}>
                    {[d.vehicleNo, d.transporter, d.lrNo && `LR ${d.lrNo}`].filter(Boolean).join(" · ") || `Sent ${formatDate(d.dispatchedOn)}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="form-field">
            <span>Received on</span>
            <input type="date" max={today()} value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} />
          </label>
        </div>

        <ul className="receive-lines">
          {due.map((l) => {
            const r = rows[l.id];
            const software = l.product.category.kind === "SOFTWARE";
            const accepted = Number(r.accepted) || 0;
            const rejected = Number(r.rejected) || 0;
            const over = accepted + rejected > l.due;
            return (
              <li key={l.id} className="receive-line">
                <div className="receive-line__head">
                  <span className="cell-2">
                    <strong>{l.label}</strong>
                    <span>
                      {l.due} still due of {l.quantity}
                      {l.qtyReceived > 0 ? ` · ${l.qtyReceived} already in` : ""}
                    </span>
                  </span>
                  <span className="receive-line__counts">
                    <label>
                      <span>Good</span>
                      <input type="number" min="0" max={l.due} value={r.accepted} onChange={(e) => set(l.id, { accepted: e.target.value })} />
                    </label>
                    <label>
                      <span>Rejected</span>
                      <input type="number" min="0" max={l.due} value={r.rejected} onChange={(e) => set(l.id, { rejected: e.target.value })} />
                    </label>
                  </span>
                </div>

                {over && <p className="form-error">That is more than the {l.due} still due on this line.</p>}

                {rejected > 0 && (
                  <label className="form-field">
                    <span>What is wrong with {rejected === 1 ? "it" : "them"}</span>
                    <input
                      type="text"
                      maxLength={300}
                      value={r.reason}
                      onChange={(e) => set(l.id, { reason: e.target.value })}
                      placeholder="Screen cracked in transit, wrong model, short count…"
                    />
                  </label>
                )}

                {!software && accepted > 0 && (
                  <label className="form-field">
                    <span>
                      Serial numbers <small>— one per line, or leave blank</small>
                    </span>
                    <textarea
                      rows={Math.min(6, Math.max(2, accepted))}
                      value={r.serials}
                      onChange={(e) => set(l.id, { serials: e.target.value })}
                      placeholder={`${accepted} serial number${accepted === 1 ? "" : "s"}, one per line`}
                    />
                  </label>
                )}

                {software && accepted > 0 && (
                  <label className="form-field">
                    <span>Licence key</span>
                    <input type="text" maxLength={200} value={r.licenseKey} onChange={(e) => set(l.id, { licenseKey: e.target.value })} />
                  </label>
                )}
              </li>
            );
          })}
        </ul>

        <label className="form-field">
          <span>Remarks</span>
          <textarea rows={2} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Anything worth noting about the delivery" />
        </label>

        {error && <p className="form-error">{error}</p>}

        <button type="submit" className="btn" disabled={receive.isPending}>
          <PackageCheck {...ICON} />
          {receive.isPending ? "Saving…" : "Receive and put into stock"}
        </button>
      </div>
    </form>
  );
}
