import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Phone, Store, UserRound, Wrench } from "lucide-react";
import { api } from "../../lib/api";
import { peopleQuery } from "../../queries/assets";
import { repairContactsQuery, KIND_LABEL } from "../../queries/repair";
import { ROUTE_KIND } from "../../queries/work-orders";

const ICON = { size: 16, strokeWidth: 1.75 };

/**
 * Hand a live job to somebody else — same job, new fixer. The two questions
 * are the ones on the complaint: in-house or outside, and which contact.
 *
 * Warranty isn't offered here: a job already out for repair is past that
 * decision, and the brand's service is chosen when the job is raised.
 */
export function HandOver({ job: w, onDone }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [outside, setOutside] = useState(w.route !== "internal");
  const [kindRoute, setKindRoute] = useState(w.route === "internal" ? "official" : w.route);
  const [assigneeId, setAssigneeId] = useState("");
  const [contactId, setContactId] = useState("");

  const contacts = useQuery({ ...repairContactsQuery, enabled: open && outside });
  const people = useQuery({ ...peopleQuery(), enabled: open && !outside });

  const route = outside ? kindRoute : "internal";
  const wanted = ROUTE_KIND[route];
  const list = (contacts.data ?? []).filter((t) => t.kind === wanted && t.status === "Active").sort((a, b) => a.name.localeCompare(b.name));
  const picked = list.find((t) => String(t.id) === contactId);
  const ready = outside ? Boolean(contactId) : Boolean(assigneeId);

  const send = useMutation({
    mutationFn: () =>
      api(`/work-orders/${w.id}/reassign`, {
        method: "POST",
        body: { route, ...(outside ? { repairContactId: Number(contactId) } : { assigneeId }) },
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["work-orders", String(w.id)], updated);
      setOpen(false);
      await onDone();
    },
  });

  if (!open) {
    return (
      <div className="wo-danger">
        <button type="button" className="btn btn--compact" onClick={() => setOpen(true)}>
          <Wrench {...ICON} />
          Hand it to someone else
        </button>
      </div>
    );
  }

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>Hand it over</h2>
        <p>Same job, somebody else on it. Both of them get told.</p>
      </div>
      <form
        className="form panel__body rep"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
      >
        <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="Who does the job now">
          {[
            { id: "in", label: "Someone in-house", Icon: UserRound },
            { id: "out", label: "Outside contact", Icon: Wrench },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={outside === (id === "out")}
              aria-selected={outside === (id === "out")}
              onClick={() => setOutside(id === "out")}
            >
              <Icon {...ICON} />
              {label}
            </button>
          ))}
        </div>

        {!outside && (
          <label className="form-field">
            <span>Who does it now</span>
            <select className="select select--field" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Pick a person…</option>
              {(people.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {outside && (
          <>
            <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="Where it goes">
              {[
                { id: "official", label: "Authorised centre", Icon: Building2 },
                { id: "unofficial", label: "Local shop", Icon: Store },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={kindRoute === id}
                  aria-selected={kindRoute === id}
                  onClick={() => {
                    setKindRoute(id);
                    setContactId("");
                  }}
                >
                  <Icon {...ICON} />
                  {label}
                </button>
              ))}
            </div>
            <label className="form-field">
              <span>{KIND_LABEL[wanted]}</span>
              <select className="select select--field" value={contactId} onChange={(e) => setContactId(e.target.value)} disabled={list.length === 0}>
                <option value="">{list.length ? "Pick a contact…" : "Nobody on the list yet"}</option>
                {list.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.company ? ` · ${t.company}` : ""}
                  </option>
                ))}
              </select>
            </label>
            {picked && (
              <p className="rep__phone">
                <Phone {...ICON} />
                <a href={`tel:${picked.phone.replace(/\s/g, "")}`}>{picked.phone}</a>
              </p>
            )}
          </>
        )}

        {send.isError && <p className="form-error">{send.error.message}</p>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={!ready || send.isPending}>
            {send.isPending ? "Handing over…" : "Hand it over"}
          </button>
        </div>
      </form>
    </section>
  );
}
