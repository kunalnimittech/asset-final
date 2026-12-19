import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { guard } from "../../lib/guard";
import { can } from "../../lib/access";
import { api } from "../../lib/api";
import { hardwareQuery } from "../../queries/assets";
import { AssetLabel } from "../../features/assets/AssetLabel";
import { formatDate } from "../../lib/format";
import "../../features/requests/requests.css";
import "../../features/assets/assets.css";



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

/* "Not printed yet" leads, so nobody runs off a second sticker for a device
   that already carries one. The other tabs still reprint on purpose. */
const FILTERS = [
  { id: "new", label: "Not printed yet", test: (a) => !a.labelPrintedAt },
  { id: "all", label: "All", test: () => true },
  { id: "stock", label: "In stock", test: (a) => a.status === "In stock" },
  { id: "assigned", label: "With people", test: (a) => a.status === "Assigned" },
];

function LabelsPage() {
  const qc = useQueryClient();
  const hardware = useQuery(hardwareQuery());
  const [filter, setFilter] = useState("new");
  const withCode = (hardware.data ?? []).filter((a) => a.barcode);
  const list = withCode.filter(FILTERS.find((f) => f.id === filter).test);
  const reprints = list.filter((a) => a.labelPrintedAt).length;

  const stamp = useMutation({
    mutationFn: (ids) => api("/assets/labels/printed", { method: "POST", body: { ids } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assets"] }),
  });

  function print() {
    const ids = list.map((a) => a.id);
    window.print();
    // The dialog blocks until it closes; stamping after it keeps a cancelled
    // print from marking anything, in every browser that waits.
    stamp.mutate(ids);
  }

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Asset labels</h1>
          <p>
            One QR label per asset, sized for 62 × 29 mm stickers. Scanning a label opens that asset. Each asset carries one code, and a printed
            one drops off this list.
          </p>
        </div>
        <button type="button" className="btn btn--primary" disabled={list.length === 0} onClick={print}>
          <Printer {...ICON} />
          Print {list.length} label{list.length === 1 ? "" : "s"}
        </button>
      </div>

      <div className="chips asset-tabs" role="tablist" aria-label="Which labels">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className="chip" onClick={() => setFilter(f.id)}>
            {f.label}
            <span className="chip__count">{withCode.filter(f.test).length}</span>
          </button>
        ))}
      </div>

      {reprints > 0 && (
        <p className="muted label-note">
          {reprints === 1 ? "1 of these has" : `${reprints} of these have`} been printed before — printing again makes a second sticker for the
          same asset.
        </p>
      )}

      {hardware.isPending && <p className="muted">Loading…</p>}
      {hardware.isError && <p className="form-error">{hardware.error.message}</p>}
      {!hardware.isPending && list.length === 0 && (
        <p className="muted">
          {filter === "new" ? "Every label has been printed. Pick another tab to print one again." : "No assets with a label code."}
        </p>
      )}
      <div className="label-sheet print-area">
        {list.map((a) => (
          <AssetLabel key={a.id} asset={a} />
        ))}
      </div>

      {filter !== "new" && list.some((a) => a.labelPrintedAt) && (
        <p className="muted label-note">
          Last printed: {formatDate(list.filter((a) => a.labelPrintedAt).sort((x, y) => new Date(y.labelPrintedAt) - new Date(x.labelPrintedAt))[0].labelPrintedAt)}
        </p>
      )}
    </>
  );
}
