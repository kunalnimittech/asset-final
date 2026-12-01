import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppWindow, Laptop, PackageOpen, Search, Users } from "lucide-react";
import { formatDate } from "../../lib/format";
import { givenQuery, teamQuery } from "../../queries/assets";
import { StatusChip } from "../requests/StatusChip";
import { UserAvatar } from "../../components/UserAvatar";
import { Pager } from "../../components/Pager";
import { usePage } from "../../lib/use-page";
import { BlueprintTable } from "../../components/Blueprint";

// Two Assets tabs for managers (and asset staff):
//   Given out  - every asset / seat you handed out, returned ones included,
//                each opening its full history (the same page as a QR scan)
//   My team    - what the people who report to you hold right now
// Prices never come down to these lists.

const ICON = { size: 16, strokeWidth: 1.75 };

const STATES = [
  { id: "current", label: "Still with them" },
  { id: "returned", label: "Returned" },
  { id: "all", label: "All" },
];

const text = (s) => String(s ?? "").toLowerCase();

/** Search across ID, serial, product, person and request number. */
function matches(row, q, person) {
  if (!q) return true;
  return [row.assetNo, row.serialNumber, row.product.brand, row.product.productName, person?.name, row.request?.requestNo]
    .some((v) => text(v).includes(q));
}

export function GivenOutTab({ staff, canScan }) {
  const query = useQuery(givenQuery());
  const [state, setState] = useState("current");
  const [search, setSearch] = useState("");
  const [by, setBy] = useState("");

  const rows = useMemo(() => query.data ?? [], [query.data]);
  // Asset staff see everyone's handouts: let them narrow to one giver.
  const givers = useMemo(() => {
    const m = new Map();
    for (const r of rows) if (r.by) m.set(r.by.id, r.by.name);
    return [...m].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  const q = text(search.trim());
  const byGiver = rows.filter((r) => !by || r.by?.id === by);
  const counts = {
    current: byGiver.filter((r) => r.current).length,
    returned: byGiver.filter((r) => !r.current).length,
    all: byGiver.length,
  };
  const shown = byGiver.filter((r) => (state === "all" || (state === "current") === r.current) && matches(r, q, r.to));
  const page = usePage(shown, { reset: `${state}|${by}|${q}` });

  return (
    <section className="panel">
      {rows.length > 0 && (
        <div className="picker-bar">
          <div className="chips" role="tablist" aria-label="Filter handouts">
            {STATES.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={state === s.id} className="chip" onClick={() => setState(s.id)}>
                {s.label}
                <span className="chip__count">{counts[s.id]}</span>
              </button>
            ))}
          </div>
          <div className="picker-bar__tools">
            {staff && givers.length > 0 && (
              <select className="select" value={by} onChange={(e) => setBy(e.target.value)} aria-label="Given by">
                <option value="">Given by anyone</option>
                {givers.map(([id, name]) => (
                  <option key={id} value={id}>
                    Given by {name}
                  </option>
                ))}
              </select>
            )}
            <label className="search">
              <Search {...ICON} />
              <input type="search" placeholder="Asset ID, serial, name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search handouts" />
            </label>
          </div>
        </div>
      )}

      <Loading
        query={query}
        loading={
          <BlueprintTable
            what="handouts"
            className="table table--assets"
            cols={[
              { label: "Asset ID", className: "fit", kind: "two" },
              { label: "Item", kind: "two" },
              { label: "Given to", className: "col-holder", kind: "who" },
              staff && { label: "Given by", className: "col-holder", kind: "one" },
              { label: "Given on", className: "fit", kind: "one" },
              { label: "Request", className: "fit", kind: "one" },
              { label: "Status", className: "fit", kind: "chip" },
            ].filter(Boolean)}
          />
        }
      />
      {query.data && rows.length === 0 && (
        <Empty Icon={PackageOpen} title={staff ? "Nothing handed out yet" : "You haven't given out any assets yet"}>
          {staff
            ? "Laptops and software seats appear here once someone hands them out."
            : "When you assign a laptop or software seat on a request you review, it shows up here with its asset ID and history."}
        </Empty>
      )}
      {rows.length > 0 && shown.length === 0 && <p className="panel__body muted">Nothing matches. Try another filter or search.</p>}

      {shown.length > 0 && (
        <div className="table-wrap table-wrap--flush">
          <table className="table table--assets arrive">
            <thead>
              <tr>
                <th className="fit">Asset ID</th>
                <th>Item</th>
                <th className="col-holder">Given to</th>
                {staff && <th className="col-holder">Given by</th>}
                <th className="fit">Given on</th>
                <th className="fit">Request</th>
                <th className="fit">Status</th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((r) => (
                <tr key={r.key}>
                  <td className="fit">
                    <AssetId row={r} canScan={canScan} />
                  </td>
                  <td>
                    <Item row={r} />
                  </td>
                  <td className="col-holder">{r.to ? <Holder user={r.to} /> : <span className="muted">—</span>}</td>
                  {staff && <td className="col-holder">{r.by ? r.by.name : <span className="muted">—</span>}</td>}
                  <td className="fit muted">{formatDate(r.on)}</td>
                  <td className="fit">
                    <RequestLink request={r.request} />
                  </td>
                  <td className="fit">
                    <StatusChip status={r.state} tone={r.current ? "busy" : "muted"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} noun="handouts" />
    </section>
  );
}

export function TeamTab({ canScan }) {
  const query = useQuery(teamQuery());
  const [search, setSearch] = useState("");
  const rows = query.data ?? [];
  const q = text(search.trim());
  const shown = rows.filter((r) => matches(r, q, r.holder));
  const people = new Set(rows.map((r) => r.holder.id)).size;
  const page = usePage(shown, { reset: q });

  return (
    <section className="panel">
      {rows.length > 0 && (
        <div className="picker-bar">
          <p className="muted picker-bar__note">
            {rows.length} {rows.length === 1 ? "item" : "items"} with {people} {people === 1 ? "person" : "people"} who report to you
          </p>
          <label className="search">
            <Search {...ICON} />
            <input type="search" placeholder="Asset ID, serial, name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search team assets" />
          </label>
        </div>
      )}

      <Loading
        query={query}
        loading={
          <BlueprintTable
            what="team assets"
            className="table table--assets"
            cols={[
              { label: "Asset ID", className: "fit", kind: "two" },
              { label: "Item", kind: "two" },
              { label: "With", className: "col-holder", kind: "who" },
              { label: "Since", className: "fit", kind: "one" },
              { label: "Status", className: "fit", kind: "chip" },
            ]}
          />
        }
      />
      {query.data && rows.length === 0 && (
        <Empty Icon={Users} title="Your team has no assets yet">
          Laptops and software held by the people who report to you show up here.
        </Empty>
      )}
      {rows.length > 0 && shown.length === 0 && <p className="panel__body muted">Nothing matches that search.</p>}

      {shown.length > 0 && (
        <div className="table-wrap table-wrap--flush">
          <table className="table table--assets arrive">
            <thead>
              <tr>
                <th className="fit">Asset ID</th>
                <th>Item</th>
                <th className="col-holder">With</th>
                <th className="fit">Since</th>
                <th className="fit">Status</th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((r) => (
                <tr key={r.key}>
                  <td className="fit">
                    <AssetId row={r} canScan={canScan} />
                  </td>
                  <td>
                    <Item row={r} />
                  </td>
                  <td className="col-holder">
                    <Holder user={r.holder} />
                  </td>
                  <td className="fit muted">{formatDate(r.since)}</td>
                  <td className="fit">
                    <StatusChip status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} noun="items" />
    </section>
  );
}

// ---------------------------------------------------------------- Small parts

/** Hardware: its ID, opening the asset's page with full history. Software: a seat. */
function AssetId({ row, canScan }) {
  if (row.kind === "SOFTWARE") {
    return (
      <span className="cell-2">
        <span className="kind-tag">
          <AppWindow {...ICON} />
          Seat
        </span>
        <span>{row.licenseType === "PERPETUAL" ? "Perpetual" : "Subscription"}</span>
      </span>
    );
  }
  return (
    <span className="cell-2">
      {row.barcode && canScan ? (
        <Link to="/asset/$code" params={{ code: row.barcode }} className="mono-num asset-link" title="Open full history">
          <strong>{row.assetNo}</strong>
        </Link>
      ) : (
        <strong className="mono-num">{row.assetNo}</strong>
      )}
      <span>{row.serialNumber ?? "No serial"}</span>
    </span>
  );
}

function Item({ row }) {
  const Icon = row.kind === "SOFTWARE" ? AppWindow : Laptop;
  return (
    <span className="item-cell">
      <Icon {...ICON} className="item-cell__icon" aria-hidden />
      <span className="cell-2">
        <strong>
          {row.product.brand} {row.product.productName}
        </strong>
        <span>{row.product.subcategory.name}</span>
      </span>
    </span>
  );
}

function RequestLink({ request }) {
  if (!request) return <span className="muted">—</span>;
  return (
    <Link to="/requests/$requestId" params={{ requestId: String(request.id) }} className="mono-num asset-link">
      {request.requestNo ?? `#${request.id}`}
    </Link>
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

/** While loading: the list's blueprint. On failure: the error. */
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
