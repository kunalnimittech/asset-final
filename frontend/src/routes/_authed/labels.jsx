import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { guard } from "../../lib/guard";
import { can } from "../../lib/access";
import { hardwareQuery } from "../../queries/assets";
import { AssetLabel } from "../../features/assets/AssetLabel";
import "../../features/requests/requests.css";
import "../../features/assets/assets.css";

// Labels for many assets at once (to stick on everything the first time).
// Asset staff only: it lists every asset.
export const Route = createFileRoute("/_authed/labels")({
  beforeLoad: (ctx) => {
    const result = guard("assets")(ctx);
    if (!can(ctx.context.user, "assets.labels")) throw redirect({ to: "/assets", replace: true });
    return result;
  },
  loader: ({ context }) => context.queryClient.prefetchQuery(hardwareQuery()),
  component: LabelsPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };
const FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "stock", label: "In stock", test: (a) => a.status === "In stock" },
  { id: "assigned", label: "With people", test: (a) => a.status === "Assigned" },
];

function LabelsPage() {
  const hardware = useQuery(hardwareQuery());
  const [filter, setFilter] = useState("all");
  const list = (hardware.data ?? []).filter((a) => a.barcode).filter(FILTERS.find((f) => f.id === filter).test);

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Asset labels</h1>
          <p>One QR label per asset, sized for 62 × 29 mm stickers. Scanning a label opens that asset.</p>
        </div>
        <button type="button" className="btn btn--primary" disabled={list.length === 0} onClick={() => window.print()}>
          <Printer {...ICON} />
          Print {list.length} label{list.length === 1 ? "" : "s"}
        </button>
      </div>

      <div className="chips asset-tabs" role="tablist" aria-label="Which labels">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className="chip" onClick={() => setFilter(f.id)}>
            {f.label}
            <span className="chip__count">{(hardware.data ?? []).filter((a) => a.barcode).filter(f.test).length}</span>
          </button>
        ))}
      </div>

      {hardware.isPending && <p className="muted">Loading…</p>}
      {hardware.isError && <p className="form-error">{hardware.error.message}</p>}
      <div className="label-sheet print-area">
        {list.map((a) => (
          <AssetLabel key={a.id} asset={a} />
        ))}
      </div>
    </>
  );
}
