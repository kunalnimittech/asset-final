import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppWindow, ChevronDown, HandHelping, Laptop, PackageCheck, PackageOpen, Printer, Search, Wrench, KeyRound, Users, UserCheck, CalendarClock } from "lucide-react";
import { guard } from "../../lib/guard";
import { accessFor, can } from "../../lib/access";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { givenQuery, hardwareQuery, licensesQuery, mySoftwareQuery, peopleQuery, teamQuery } from "../../queries/assets";
import { StatusChip } from "../../features/requests/StatusChip";
import { GivenOutTab, TeamTab } from "../../features/assets/HandoutTabs";
import { UserAvatar } from "../../components/UserAvatar";
import { Pager } from "../../components/Pager";
import { usePage } from "../../lib/use-page";
import { SkeletonList, SkeletonTable } from "../../components/Skeleton";
import "../../features/requests/requests.css";
import "../../features/assets/assets.css";



const TABS = ["hardware", "software", "given", "team"];

export const Route = createFileRoute("/_authed/assets")({
  
  validateSearch: (search) => ({ tab: TABS.includes(search.tab) ? search.tab : "hardware" }),
  beforeLoad: guard("assets"),
  loader: ({ context }) => {
    const all = context.access !== "own";
    context.queryClient.prefetchQuery(hardwareQuery());
    context.queryClient.prefetchQuery(all ? licensesQuery() : mySoftwareQuery());
  },
  component: AssetsPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

function AssetsPage() {
  const { access, user } = Route.useRouteContext();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const own = access === "own";
  const canScan = Boolean(accessFor(user, "scan"));
  const manage = access === "full";
  const isManager = user?.role === "manager";
  const showGiven = isManager || !own;
  const showTeam = isManager;
  
  const active = (tab === "given" && !showGiven) || (tab === "team" && !showTeam) ? "hardware" : tab;

  const hardware = useQuery(hardwareQuery());
  const software = useQuery(own ? mySoftwareQuery() : licensesQuery());
  const given = useQuery({ ...givenQuery(), enabled: showGiven });
  const team = useQuery({ ...teamQuery(), enabled: showTeam });

  const tabs = [
    { id: "hardware", label: isManager ? "My hardware" : "Hardware", Icon: Laptop, count: hardware.data?.length },
    { id: "software", label: isManager ? "My software" : "Software", Icon: AppWindow, count: software.data?.length },
    showGiven && { id: "given", label: own ? "Given by me" : "Given out", Icon: HandHelping, count: given.data?.filter((r) => r.current).length },
    showTeam && { id: "team", label: "My team", Icon: Users, count: team.data?.length },
  ].filter(Boolean);

  return (
    <>
      <div className="page-head">
        <h1>Assets</h1>
        <p>
          {isManager
            ? "What you hold, what you've given out, and what your team has. Open any asset ID for its full history."
            : own
              ? "The laptops, devices and software assigned to you."
              : "Hardware in stock and with people, and every software licence with its seats."}
        </p>
      </div>

      <div className="asset-tabs-bar">
      <div className="chips asset-tabs" role="tablist" aria-label="Asset type">
        {tabs.map(({ id, label, Icon, count }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active === id}
            className="chip"
            onClick={() => navigate({ search: { tab: id }, replace: true })}
          >
            <Icon {...ICON} />
            {label}
            <span className="chip__count">{count ?? "–"}</span>
          </button>
        ))}
      </div>
      {can(user, "assets.labels") && active === "hardware" && (
        <Link to="/labels" className="btn btn--compact">
          <Printer {...ICON} />
          Print labels
        </Link>
      )}
      </div>

      {active === "given" ? (
        <GivenOutTab staff={!own} canScan={canScan} />
      ) : active === "team" ? (
        <TeamTab canScan={canScan} />
      ) : active === "hardware" ? (
        <HardwareTab query={hardware} own={own} manage={manage} canScan={canScan} />
      ) : own ? (
        <MySoftware query={software} />
      ) : (
        <Licenses query={software} manage={manage} />
      )}
    </>
  );
}



function HardwareTab({ query, own, manage, canScan }) {
  const queryClient = useQueryClient();
  const people = useQuery({ ...peopleQuery(), enabled: manage });
  const assign = useMutation({
    mutationFn: ({ id, assignedToId }) => api(`/assets/hardware/${id}`, { method: "PATCH", body: { assignedToId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["assets"] }),
  });

  const all = useMemo(() => query.data ?? [], [query.data]);
  const [search, setSearch] = useState("");

  /* The tallies above the table count everything, not the search: they are a
     summary of the stock, not of what you happen to be looking at. */
  const count = (status) => all.filter((a) => a.status === status).length;

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((a) =>
      `${a.assetNo ?? ""} ${a.serialNumber ?? ""} ${a.barcode ?? ""} ${a.product.brand} ${a.product.productName} ${a.product.subcategory?.name ?? ""} ${a.status} ${a.assignedTo?.name ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [all, search]);

  const page = usePage(list, { reset: search });

  return (
    <>
      {!own && (
        <section className="stats" aria-label="Hardware summary">
          <Stat label="All hardware" Icon={Laptop} value={query.data ? all.length : "—"} />
          <Stat label="With people" Icon={UserCheck} value={query.data ? count("Assigned") : "—"} />
          <Stat label="In stock" Icon={PackageCheck} value={query.data ? count("In stock") : "—"} />
          <Stat label="In repair" Icon={Wrench} value={query.data ? count("In repair") : "—"} />
        </section>
      )}

      <section className="panel" style={{ marginTop: own ? 0 : 20 }}>
        <Loading
          query={query}
          loading={
            <SkeletonTable
              what="hardware"
              className="table table--assets"
              cols={[
                { label: "Asset", className: "fit", kind: "two" },
                { label: "Product", kind: "two" },
                { label: "Status", className: "fit", kind: "chip" },
                !own && { label: "Assigned to", className: "col-holder", kind: manage ? "control" : "who" },
                { label: own ? "Since" : "Warranty", className: "fit", kind: "one" },
              ].filter(Boolean)}
            />
          }
        />
        {assign.isError && (
          <div className="panel__body">
            <p className="form-error">{assign.error.message}</p>
          </div>
        )}
        {all.length > 0 && (
          <div className="picker-bar">
            <div className="picker-bar__tools">
              <label className="search">
                <Search {...ICON} />
                <input
                  type="search"
                  placeholder="Asset no., serial, barcode, product, person"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search hardware"
                />
              </label>
            </div>
          </div>
        )}
        {query.data && all.length === 0 && (
          <Empty Icon={PackageOpen} title={own ? "No hardware assigned to you" : "No hardware yet"}>
            {own ? "When IT hands you a laptop, phone or monitor, it shows up here." : "Hardware appears here once it's bought and added to stock."}
          </Empty>
        )}
        {all.length > 0 && list.length === 0 && (
          <Empty Icon={PackageOpen} title="Nothing matches that">
            No hardware matches “{search}”. Try an asset number, a serial, or part of the product name.
          </Empty>
        )}
        {list.length > 0 && (
          <div className="table-wrap table-wrap--flush">
            <table className="table table--assets arrive">
              <thead>
                <tr>
                  <th className="fit">Asset</th>
                  <th>Product</th>
                  <th className="fit">Status</th>
                  {!own && <th className="col-holder">Assigned to</th>}
                  <th className="fit">{own ? "Since" : "Warranty"}</th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map((a) => {
                  const warrantyOver = a.warrantyTill && new Date(a.warrantyTill) < new Date();
                  return (
                    <tr key={a.id}>
                      <td className="fit">
                        <span className="cell-2">
                          
                          {a.barcode && canScan ? (
                            <Link to="/asset/$code" params={{ code: a.barcode }} className="mono-num asset-link">
                              <strong>{a.assetNo}</strong>
                            </Link>
                          ) : (
                            <strong className="mono-num">{a.assetNo}</strong>
                          )}
                          <span>{a.serialNumber ?? "No serial"}</span>
                        </span>
                      </td>
                      <td>
                        <span className="cell-2">
                          <strong>
                            {a.product.brand} {a.product.productName}
                          </strong>
                          <span>{a.product.subcategory.name}</span>
                        </span>
                      </td>
                      <td className="fit">
                        <StatusChip status={a.status} />
                      </td>
                      {!own && (
                        <td className="col-holder">
                          {manage && people.data && (a.status === "In stock" || a.status === "Assigned") ? (
                            <select
                              className="select select--holder"
                              value={a.assignedTo?.id ?? ""}
                              disabled={assign.isPending}
                              aria-label={`Who has ${a.assetNo}`}
                              onChange={(e) => assign.mutate({ id: a.id, assignedToId: e.target.value || null })}
                            >
                              <option value="">In stock (nobody)</option>
                              {people.data.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          ) : a.assignedTo ? (
                            <Holder user={a.assignedTo} />
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      )}
                      <td className="fit">
                        {own ? (
                          formatDate(a.assignedOn)
                        ) : (
                          <span className={warrantyOver ? "text-warn" : "muted"}>{a.warrantyTill ? `${warrantyOver ? "Ended " : ""}${formatDate(a.warrantyTill)}` : "—"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} noun="assets" />
      </section>
    </>
  );
}



function MySoftware({ query }) {
  const list = query.data ?? [];
  const page = usePage(list);
  return (
    <section className="panel">
      <Loading
        query={query}
        loading={
          <SkeletonTable
            what="software"
            className="table table--assets"
            cols={[
              { label: "Software", kind: "two" },
              { label: "Licence", className: "fit", kind: "one" },
              { label: "Renews", className: "fit", kind: "one" },
              { label: "Since", className: "fit", kind: "one" },
            ]}
          />
        }
      />
      {query.data && list.length === 0 && (
        <Empty Icon={AppWindow} title="No software assigned to you">
          Need Microsoft 365, Adobe or Zoom? Raise a request and pick it under Software.
        </Empty>
      )}
      {list.length > 0 && (
        <div className="table-wrap table-wrap--flush">
          <table className="table table--assets arrive">
            <thead>
              <tr>
                <th>Software</th>
                <th className="fit">Licence</th>
                <th className="fit">Renews</th>
                <th className="fit">Since</th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="cell-2">
                      <strong>
                        {s.license.product.brand} {s.license.product.productName}
                      </strong>
                      <span>{s.license.product.subcategory.name}</span>
                    </span>
                  </td>
                  <td className="fit muted">{s.license.type === "PERPETUAL" ? "Perpetual" : "Subscription"}</td>
                  <td className="fit">
                    <Expiry date={s.license.expiresOn} daysLeft={s.daysLeft} />
                  </td>
                  <td className="fit muted">{formatDate(s.assignedOn)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} noun="licences" />
    </section>
  );
}



function Licenses({ query, manage }) {
  const [open, setOpen] = useState(null);
  const list = query.data ?? [];
  const used = list.reduce((n, l) => n + l.seatsUsed, 0);
  const total = list.reduce((n, l) => n + l.totalSeats, 0);
  const expiring = list.filter((l) => l.daysLeft !== null && l.daysLeft <= 30).length;
  const page = usePage(list);

  return (
    <>
      <section className="stats" aria-label="Software summary">
        <Stat label="Licences" Icon={KeyRound} value={query.data ? list.length : "—"} />
        <Stat label="Seats in use" Icon={Users} value={query.data ? used : "—"} />
        <Stat label="Seats free" Icon={PackageCheck} value={query.data ? total - used : "—"} />
        <Stat label="Renew within 30 days" Icon={CalendarClock} value={query.data ? expiring : "—"} />
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <Loading query={query} loading={<SkeletonList what="licences" trail="num" />} />
        {query.data && list.length === 0 && (
          <Empty Icon={KeyRound} title="No licences yet">
            Software licences appear here once they're bought.
          </Empty>
        )}
        {list.length > 0 && (
          <ul className="licences arrive">
            {page.rows.map((l) => (
              <LicenseRow key={l.id} license={l} manage={manage} open={open === l.id} onToggle={() => setOpen(open === l.id ? null : l.id)} />
            ))}
          </ul>
        )}
        <Pager page={page} noun="licences" />
      </section>
    </>
  );
}

function LicenseRow({ license: l, manage, open, onToggle }) {
  const queryClient = useQueryClient();
  const people = useQuery({ ...peopleQuery(), enabled: manage && open });
  const [who, setWho] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["assets"] });

  const give = useMutation({
    mutationFn: () => api(`/assets/software/licenses/${l.id}/seats`, { method: "POST", body: { userId: who } }),
    onSuccess: () => {
      setWho("");
      refresh();
    },
  });
  const revoke = useMutation({
    mutationFn: (seatId) => api(`/assets/software/seats/${seatId}`, { method: "DELETE" }),
    onSuccess: refresh,
  });

  const full = l.seatsUsed >= l.totalSeats;
  const pct = Math.min(100, Math.round((l.seatsUsed / l.totalSeats) * 100));
  const holders = new Set(l.seats.map((s) => s.user.id));
  const error = give.error || revoke.error;

  return (
    <li className="licence" data-open={open || undefined}>
      <button type="button" className="licence__row" aria-expanded={open} onClick={onToggle}>
        <span className="cell-2 licence__name">
          <strong>
            {l.product.brand} {l.product.productName}
          </strong>
          <span>
            {l.type === "PERPETUAL" ? "Perpetual" : "Subscription"}
            {l.vendor && ` · ${l.vendor}`}
          </span>
        </span>
        <span className="seats" data-full={full || undefined}>
          <span className="seats__text">
            {l.seatsUsed} / {l.totalSeats} seats
          </span>
          <span className="seats__bar" aria-hidden>
            <span style={{ width: `${pct}%` }} />
          </span>
        </span>
        <span className="licence__expiry">
          <Expiry date={l.expiresOn} daysLeft={l.daysLeft} />
        </span>
        <ChevronDown {...ICON} className="licence__chevron" />
      </button>

      {open && (
        <div className="licence__body">
          {l.licenseKey && (
            <p className="licence__key">
              Key <code>{l.licenseKey}</code>
            </p>
          )}
          {error && <p className="form-error">{error.message}</p>}

          {l.seats.length === 0 ? (
            <p className="muted">Nobody has a seat yet.</p>
          ) : (
            <ul className="holders">
              {l.seats.map((s) => (
                <li key={s.id}>
                  <Holder user={s.user} />
                  <span className="muted holders__since">since {formatDate(s.assignedOn)}</span>
                  {manage && (
                    <button type="button" className="btn btn--compact btn--danger" disabled={revoke.isPending} onClick={() => revoke.mutate(s.id)}>
                      Take back
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {manage && (
            <form
              className="give-seat"
              onSubmit={(e) => {
                e.preventDefault();
                if (who) give.mutate();
              }}
            >
              <select className="select" value={who} onChange={(e) => setWho(e.target.value)} disabled={full || !people.data} aria-label="Give a seat to">
                <option value="">{full ? "No seats left" : "Give a seat to…"}</option>
                {(people.data ?? [])
                  .filter((p) => !holders.has(p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
              <button type="submit" className="btn btn--compact btn--primary" disabled={!who || full || give.isPending}>
                {give.isPending ? "Giving…" : "Give seat"}
              </button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}



function Stat({ label, Icon, value }) {
  return (
    <div className="stat">
      <span className="stat__label">
        <Icon {...ICON} />
        {label}
      </span>
      <div className="stat__value">{value}</div>
    </div>
  );
}

function Holder({ user }) {
  return (
    <span className="table__who">
      <UserAvatar user={user} size={24} />
      {user.name}
    </span>
  );
}


function Expiry({ date, daysLeft }) {
  if (!date) return <span className="muted">Never</span>;
  if (daysLeft < 0) return <span className="status-chip" data-tone="bad">Expired {formatDate(date)}</span>;
  if (daysLeft <= 30)
    return (
      <span className="status-chip" data-tone="wait">
        {daysLeft === 0 ? "Today" : `In ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`}
      </span>
    );
  return <span className="muted">{formatDate(date)}</span>;
}


function Loading({ query, loading }) {
  if (query.isPending) return loading;
  if (query.isError)
    return (
      <div className="panel__body">
        <p className="form-error">{query.error.message}</p>
      </div>
    );
  return null;
}

function Empty({ Icon, title, children }) {
  return (
    <div className="empty">
      <span className="empty__icon">
        <Icon size={20} strokeWidth={1.75} />
      </span>
      <strong>{title}</strong>
      <span>{children}</span>
    </div>
  );
}
