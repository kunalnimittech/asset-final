import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Truck } from "lucide-react";
import { api } from "../../lib/api";

const ICON = { size: 16, strokeWidth: 1.75 };

const today = () => new Date().toISOString().slice(0, 10);










export function DispatchForm({ order, basePath, onBehalf = false, onDone }) {
  const queryClient = useQueryClient();

  const due = order.lines.filter((l) => l.due > 0);
  const [qty, setQty] = useState(() => Object.fromEntries(due.map((l) => [l.id, String(l.due)])));
  const [form, setForm] = useState({
    transporter: "",
    vehicleNo: "",
    lrNo: "",
    boxes: "",
    challanNo: "",
    invoiceNo: "",
    invoiceDate: "",
    dispatchedOn: today(),
    expectedOn: "",
    contactPerson: "",
    contactPhone: "",
    notes: "",
  });
  const [error, setError] = useState("");

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const send = useMutation({
    mutationFn: (body) => api(`${basePath}/${order.id}/deliveries`, { method: "POST", body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["procurement"] });
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
      queryClient.invalidateQueries({ queryKey: ["counts"] });
      onDone?.();
    },
    onError: (err) => setError(err.message),
  });

  const submit = (e) => {
    e.preventDefault();
    setError("");
    const lines = due.map((l) => ({ poLineId: l.id, quantity: Number(qty[l.id]) || 0 })).filter((l) => l.quantity > 0);
    if (!lines.length) return setError("Put a quantity against at least one line.");
    send.mutate({
      ...Object.fromEntries(Object.entries(form).filter(([, v]) => v !== "")),
      lines,
    });
  };

  return (
    <form className="panel panel--act" onSubmit={submit}>
      <header className="panel__head">
        <h2>
          <Truck {...ICON} />
          {onBehalf ? "Record their dispatch" : "Tell us it has shipped"}
        </h2>
        <p>
          {onBehalf
            ? "This vendor isn’t on the portal, so fill in what they told you on the phone. It is saved in your name, marked as filled on their behalf."
            : "Fill in how it is coming to us, so whoever receives it knows what to expect. More than one dispatch per order is fine."}
        </p>
      </header>

      <div className="panel__body dispatch-form">
        <div className="dispatch-form__grid">
          <label className="form-field">
            <span>Transporter or courier</span>
            <input type="text" maxLength={120} value={form.transporter} onChange={(e) => set({ transporter: e.target.value })} placeholder="Gati, Delhivery, own van" />
          </label>
          <label className="form-field">
            <span>Vehicle number</span>
            <input
              type="text"
              maxLength={20}
              value={form.vehicleNo}
              onChange={(e) => set({ vehicleNo: e.target.value.toUpperCase() })}
              placeholder="UP32AB1234"
            />
          </label>
          <label className="form-field">
            <span>LR or docket number</span>
            <input type="text" maxLength={40} value={form.lrNo} onChange={(e) => set({ lrNo: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Boxes</span>
            <input type="number" min="1" max="9999" value={form.boxes} onChange={(e) => set({ boxes: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Challan number</span>
            <input type="text" maxLength={40} value={form.challanNo} onChange={(e) => set({ challanNo: e.target.value })} />
          </label>
          <label className="form-field">
            <span>{onBehalf ? "Their invoice number" : "Your invoice number"}</span>
            <input type="text" maxLength={40} value={form.invoiceNo} onChange={(e) => set({ invoiceNo: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Invoice date</span>
            <input type="date" max={today()} value={form.invoiceDate} onChange={(e) => set({ invoiceDate: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Sent on</span>
            <input type="date" max={today()} value={form.dispatchedOn} onChange={(e) => set({ dispatchedOn: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Arriving on</span>
            <input type="date" min={today()} value={form.expectedOn} onChange={(e) => set({ expectedOn: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Driver or contact</span>
            <input type="text" maxLength={120} value={form.contactPerson} onChange={(e) => set({ contactPerson: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Their number</span>
            <input type="tel" maxLength={20} value={form.contactPhone} onChange={(e) => set({ contactPhone: e.target.value })} />
          </label>
        </div>

        <div className="dispatch-form__lines">
          <h3>What is in the shipment</h3>
          <ul>
            {due.map((l) => (
              <li key={l.id}>
                <span className="cell-2">
                  <strong>{l.label}</strong>
                  <span>{l.due} still due</span>
                </span>
                <input
                  type="number"
                  min="0"
                  max={l.due}
                  value={qty[l.id] ?? ""}
                  onChange={(e) => setQty((q) => ({ ...q, [l.id]: e.target.value }))}
                  aria-label={`How many ${l.label}`}
                />
              </li>
            ))}
          </ul>
        </div>

        <label className="form-field">
          <span>Anything else</span>
          <textarea rows={2} maxLength={1000} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>

        {error && <p className="form-error">{error}</p>}

        <button type="submit" className="btn" disabled={send.isPending}>
          <Truck {...ICON} />
          {send.isPending ? "Saving…" : onBehalf ? "Record the dispatch" : "Confirm the dispatch"}
        </button>
      </div>
    </form>
  );
}
