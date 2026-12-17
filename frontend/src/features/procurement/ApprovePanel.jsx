import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, IndianRupee, Undo2 } from "lucide-react";
import { api } from "../../lib/api";
import { formatINR } from "../../lib/format";
import { budgetsQuery } from "../../queries/procurement";

const ICON = { size: 16, strokeWidth: 1.75 };







export function ApprovePanel({ order }) {
  const queryClient = useQueryClient();
  const budgets = useQuery(budgetsQuery(true));

  const [budgetId, setBudgetId] = useState("");
  const [why, setWhy] = useState("");
  const [sendBack, setSendBack] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const chosen = useMemo(() => (budgets.data ?? []).find((b) => String(b.id) === budgetId) ?? null, [budgets.data, budgetId]);
  const short = chosen ? Math.round((order.grandTotal - chosen.left) * 100) / 100 : 0;
  const over = chosen ? short > 0 : false;

  const decide = useMutation({
    mutationFn: (body) => api(`/procurements/${order.id}/decide`, { method: "POST", body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["procurement"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["counts"] });
      setError("");
    },
    onError: (err) => setError(err.message),
  });

  const approve = () => {
    setError("");
    if (!budgetId) return setError("Pick the budget this order comes out of.");
    if (over && reasonTooShort(why)) return setError("This order is over its budget. Say why it should go through anyway.");
    decide.mutate({ approve: true, budgetId: Number(budgetId), overBudgetReason: over ? why.trim() : undefined });
  };

  const reject = () => {
    setError("");
    if (reasonTooShort(reason)) return setError("Say why you are sending it back — the people waiting on it are told.");
    decide.mutate({ approve: false, reason: reason.trim() });
  };

  return (
    <section className="panel panel--act">
      <header className="panel__head">
        <h2>
          <IndianRupee {...ICON} />
          Your approval
        </h2>
        <p>Pick the budget it comes out of. Nothing reaches the vendor until you approve it.</p>
      </header>

      <div className="panel__body po-approve">
        {!sendBack && (
          <>
            <label className="form-field">
              <span>Budget</span>
              <select className="select select--field" value={budgetId} onChange={(e) => setBudgetId(e.target.value)}>
                <option value="">Choose a budget…</option>
                {(budgets.data ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} — {formatINR(b.left)} left
                  </option>
                ))}
              </select>
              {budgets.data && budgets.data.length === 0 && (
                <small className="form-hint--after">No budget is open for today. Create one under Budgets first.</small>
              )}
            </label>

            {chosen && (
              <div className="po-budget" data-over={over || undefined}>
                <div>
                  <span>Allocated</span>
                  <strong className="mono-num">{formatINR(chosen.allocated)}</strong>
                </div>
                <div>
                  <span>Committed and spent</span>
                  <strong className="mono-num">{formatINR(chosen.used)}</strong>
                </div>
                <div>
                  <span>This order</span>
                  <strong className="mono-num">{formatINR(order.grandTotal)}</strong>
                </div>
                <div className="po-budget__left">
                  <span>{over ? "Over by" : "Left after this"}</span>
                  <strong className="mono-num">{formatINR(over ? short : chosen.left - order.grandTotal)}</strong>
                </div>
              </div>
            )}

            {over && (
              <label className="form-field">
                <span>Why it should go through anyway</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={why}
                  onChange={(e) => setWhy(e.target.value)}
                  placeholder="It still goes through — but the order is stamped over budget, with this reason on it."
                />
              </label>
            )}

            {error && <p className="form-error">{error}</p>}

            <div className="po-approve__acts">
              <button type="button" className="btn" onClick={approve} disabled={decide.isPending}>
                <Check {...ICON} />
                {decide.isPending ? "Saving…" : over ? "Approve over budget" : "Approve"}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setSendBack(true)} disabled={decide.isPending}>
                <Undo2 {...ICON} />
                Send it back
              </button>
            </div>
          </>
        )}

        {sendBack && (
          <>
            <label className="form-field">
              <span>Why you are sending it back</span>
              <textarea
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Everyone waiting behind this order is told, so their manager can tell them the truth."
              />
            </label>
            {error && <p className="form-error">{error}</p>}
            <div className="po-approve__acts">
              <button type="button" className="btn btn--danger" onClick={reject} disabled={decide.isPending}>
                <Undo2 {...ICON} />
                {decide.isPending ? "Sending…" : "Send it back"}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setSendBack(false)} disabled={decide.isPending}>
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

const reasonTooShort = (value) => (value ?? "").trim().length < 3;
