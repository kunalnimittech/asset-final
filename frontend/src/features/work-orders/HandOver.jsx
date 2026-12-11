import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Phone, ShieldCheck, ShieldOff, Store, UserRound, Wrench } from "lucide-react";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { peopleQuery } from "../../queries/assets";
import { repairContactsQuery, KIND_LABEL } from "../../queries/repair";
import { ROUTE_KIND } from "../../queries/work-orders";

const ICON = { size: 16, strokeWidth: 1.75 };

/**
 * Hand a live job to somebody else — same job, new fixer. The two questions
 * are the ones on the complaint: in-house or outside, and which contact.
 *
 * The brand's own service is offered whenever the item is still in warranty,
 * even on a job that started in-house. Otherwise a contact added after the
 * complaint was raised could never be reached: raising the job is the only
 * other place that offers the warranty route, and that moment has passed.
 *
 * A lapsed warranty drops the option, and an authorised centre or local shop
 * stays available even while the warranty runs — the brand does sometimes
 * refuse, and somebody still has to get the thing fixed.
 */
export function HandOver({ job: w, onDone }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  // Read off the job's own asset, which the detail already carries.
  const inWarranty = Boolean(w.asset?.warrantyTill && new Date(w.asset.warrantyTill) > new Date());
  const brand = w.asset?.product?.brand ?? null;
  const [outside, setOutside] = useState(w.route !== "internal");
  const [kindRoute, setKindRoute] = useState(() => {
    if (w.route === "internal") return inWarranty ? "warranty" : "official";
    // On the brand's service with the warranty since lapsed: it has to move.
    if (w.route === "warranty" && !inWarranty) return "official";
    return w.route;
  });
  const [assigneeId, setAssigneeId] = useState("");
  const [contactId, setContactId] = useState("");

  const contacts = useQuery({ ...repairContactsQuery, enabled: open && outside });
  const people = useQuery({ ...peopleQuery(), enabled: open && !outside });

  const route = outside ? kindRoute : "internal";
  const wanted = ROUTE_KIND[route];
  // The brand's own people first when we know the make.
  const list = (contacts.data ?? [])
    .filter((t) => t.kind === wanted && t.status === "Active")
    .sort((a, b) => Number(b.brand === brand) - Number(a.brand === brand) || a.name.localeCompare(b.name));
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
        {/* Read it before choosing, not after: the warranty decides whether the
            brand's own service is even on the table. */}
        {w.asset &&
          (w.asset.warrantyTill ? (
            <p className="rep__warranty" data-under={inWarranty || undefined}>
              {inWarranty ? <ShieldCheck {...ICON} /> : <ShieldOff {...ICON} />}
              {inWarranty ? (
                <span>
                  <strong>Under warranty</strong> till {formatDate(w.asset.warrantyTill)} — {brand ?? "the maker"} covers this repair.
                </span>
              ) : (
                <span>
                  <strong>Out of warranty</strong> since {formatDate(w.asset.warrantyTill)} — the company pays for this one.
                </span>
              )}
            </p>
          ) : (
            <p className="rep__warranty">
              <ShieldOff {...ICON} />
              <span>
                <strong>No warranty on record</strong> for {w.asset.assetNo ?? "this item"} — treat it as out of warranty.
              </span>
            </p>
          ))}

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
                ...(inWarranty ? [{ id: "warranty", label: "Brand service", Icon: ShieldCheck }] : []),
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
                    {t.brand ? ` · ${t.brand}` : ""}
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
            {contacts.data && list.length === 0 && (
              <p className="form-hint">
                No {KIND_LABEL[wanted].toLowerCase()} on the list. Add one in <strong>Repair contacts</strong> and come back — it shows up here.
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
