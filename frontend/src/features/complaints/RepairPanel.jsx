import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Phone, ShieldCheck, ShieldOff, Store, UserRound, Wrench } from "lucide-react";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { peopleQuery } from "../../queries/assets";
import { techniciansQuery, KIND_LABEL, ROUTE_LABEL } from "../../queries/technicians";

const ICON = { size: 16, strokeWidth: 1.75 };

// Which kind of technician each route needs (matches the backend).
const ROUTE_KIND = { warranty: "company", official: "official", unofficial: "unofficial" };

/**
 * "Who fixes this?" — the admin's two questions, in order:
 *
 *   1. in-house, or an outside technician?
 *   2. outside: in warranty -> the brand's service;
 *               out of warranty -> an authorised centre or a local shop.
 *
 * The warranty is read from the asset, so step 2 only ever offers what is
 * actually allowed.
 */
export function RepairPanel({ complaint: c, onDone }) {
  const queryClient = useQueryClient();
  const [choosing, setChoosing] = useState(!c.repairRoute);
  const [outside, setOutside] = useState(c.repairRoute ? c.repairRoute !== "internal" : true);
  const [kindRoute, setKindRoute] = useState(c.repairRoute && c.repairRoute !== "internal" ? c.repairRoute : "official");
  const [handlerId, setHandlerId] = useState(c.handler?.id ?? "");
  const [technicianId, setTechnicianId] = useState(c.technician?.id ? String(c.technician.id) : "");

  const technicians = useQuery({ ...techniciansQuery, enabled: outside });
  const people = useQuery({ ...peopleQuery(), enabled: !outside });

  const send = useMutation({
    mutationFn: () =>
      api(`/complaints/${c.id}/assign`, {
        method: "POST",
        body: outside ? { route, technicianId: Number(technicianId) } : { route: "internal", handlerId },
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["complaints", String(c.id)], updated);
      setChoosing(false);
      await onDone();
    },
  });

  // In warranty, the brand covers it, so that is the only outside route.
  const inWarranty = Boolean(c.warranty?.under);
  const route = outside ? (inWarranty ? "warranty" : kindRoute) : "internal";
  const wanted = ROUTE_KIND[route];
  const all = technicians.data ?? [];
  // The brand's own people first when we know the make.
  const list = all
    .filter((t) => t.kind === wanted && t.status === "Active")
    .sort((a, b) => Number(b.brand === c.warranty?.brand) - Number(a.brand === c.warranty?.brand) || a.name.localeCompare(b.name));
  const picked = list.find((t) => String(t.id) === technicianId);
  const ready = outside ? Boolean(technicianId) : Boolean(handlerId);

  if (!choosing && c.repairRoute) {
    return (
      <section className="panel">
        <div className="panel__head">
          <h2>Being fixed by</h2>
        </div>
        <div className="panel__body rep">
          <FixerCard complaint={c} />
          <button type="button" className="btn btn--compact" onClick={() => setChoosing(true)}>
            Hand it to someone else
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="panel">
      <div className="panel__head">
        <h2>{c.repairRoute ? "Hand it over" : "Send for repair"}</h2>
        <p>Pick who fixes it. They get added to the timeline.</p>
      </div>
      <form
        className="form panel__body rep"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
      >
        <div className="kind-switch kind-switch--full" role="radiogroup" aria-label="Who fixes this">
          {[
            { id: "in", label: "Someone in-house", Icon: UserRound },
            { id: "out", label: "Outside technician", Icon: Wrench },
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
            <span>Who's fixing it</span>
            <select className="select select--field" value={handlerId} onChange={(e) => setHandlerId(e.target.value)}>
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
            {c.warranty ? (
              <p className="rep__warranty" data-under={inWarranty || undefined}>
                {inWarranty ? <ShieldCheck {...ICON} /> : <ShieldOff {...ICON} />}
                {inWarranty ? (
                  <span>
                    <strong>Under warranty</strong> till {formatDate(c.warranty.till)} — {c.warranty.brand ?? "the maker"} covers this repair.
                  </span>
                ) : (
                  <span>
                    <strong>Out of warranty</strong>
                    {c.warranty.till ? ` since ${formatDate(c.warranty.till)}` : ""} — the company pays, so choose where it goes.
                  </span>
                )}
              </p>
            ) : (
              <p className="form-hint">No warranty on record for this one, so choose where it goes.</p>
            )}

            {!inWarranty && (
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
                      setTechnicianId("");
                    }}
                  >
                    <Icon {...ICON} />
                    {label}
                  </button>
                ))}
              </div>
            )}

            <label className="form-field">
              <span>{KIND_LABEL[wanted]}</span>
              <select className="select select--field" value={technicianId} onChange={(e) => setTechnicianId(e.target.value)} disabled={list.length === 0}>
                <option value="">{list.length ? "Pick a technician…" : "Nobody on the list yet"}</option>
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
                {picked.email && <span className="muted">· {picked.email}</span>}
              </p>
            )}
            {technicians.data && list.length === 0 && (
              <p className="form-hint">
                No {KIND_LABEL[wanted].toLowerCase()} on the list. Add one in <strong>Technicians</strong>.
              </p>
            )}
          </>
        )}

        {send.isError && <p className="form-error">{send.error.message}</p>}
        <div className="form-actions">
          {c.repairRoute && (
            <button type="button" className="btn" onClick={() => setChoosing(false)}>
              Cancel
            </button>
          )}
          <button type="submit" className="btn btn--primary" disabled={!ready || send.isPending}>
            {send.isPending ? "Sending…" : c.repairRoute ? "Hand over" : "Send for repair"}
          </button>
        </div>
      </form>
    </section>
  );
}

/** Who has it now: name, what kind they are, and how to reach them. */
function FixerCard({ complaint: c }) {
  const t = c.technician;
  return (
    <div className="rep__card">
      <span className="rep__icon" aria-hidden>
        {c.repairRoute === "internal" ? <UserRound {...ICON} /> : c.repairRoute === "unofficial" ? <Store {...ICON} /> : <Building2 {...ICON} />}
      </span>
      <span className="cell-2">
        <strong>{t ? t.name : (c.handler?.name ?? "Someone in-house")}</strong>
        <span>
          {ROUTE_LABEL[c.repairRoute]}
          {t?.company ? ` · ${t.company}` : ""}
          {!t && c.handler?.email ? ` · ${c.handler.email}` : ""}
        </span>
      </span>
      {t && (
        <a className="rep__call" href={`tel:${t.phone.replace(/\s/g, "")}`}>
          <Phone {...ICON} />
          {t.phone}
        </a>
      )}
    </div>
  );
}
