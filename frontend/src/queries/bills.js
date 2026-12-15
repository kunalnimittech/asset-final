import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";







export const billsQuery = () => queryOptions({ queryKey: ["bills", "list"], queryFn: () => api("/bills"), staleTime: 30_000 });

export const billQuery = (id) => queryOptions({ queryKey: ["bills", "one", String(id)], queryFn: () => api(`/bills/${id}`), staleTime: 30_000 });


export const billQueueQuery = () => queryOptions({ queryKey: ["bills", "queue"], queryFn: () => api("/bills/queue"), staleTime: 30_000 });


export const assetBillsQuery = (assetId) =>
  queryOptions({ queryKey: ["bills", "asset", String(assetId)], queryFn: () => api(`/bills/asset/${assetId}`), staleTime: 60_000 });


export const STATUSES = ["Draft", "Awaiting approval", "Approved", "Rejected", "Paid", "Cancelled"];

export const LIVE = ["Draft", "Awaiting approval", "Approved", "Rejected"];

export const STATUS_TONE = {
  Draft: "muted",
  "Awaiting approval": "wait",
  Approved: "busy",
  Rejected: "bad",
  Paid: "ok",
  Cancelled: "muted",
};

export const LINE_KINDS = ["visit", "labour", "parts", "transport", "other"];
export const LINE_LABEL = {
  visit: "Visit / conveyance",
  labour: "Labour",
  parts: "Parts",
  transport: "Transport",
  other: "Other",
};

export const TAX_MODES = ["intra", "inter", "none"];
export const TAX_MODE_LABEL = {
  intra: "CGST + SGST (same state)",
  inter: "IGST (other state)",
  none: "No GST (unregistered)",
};

export const TAX_MODE_SHORT = { intra: "CGST + SGST", inter: "IGST", none: "No GST" };

export const PAYMENT_MODES = ["Bank transfer", "UPI", "Cheque", "Cash", "Card"];


export const GST_DEFAULT = 18;
export const REPAIR_SAC = "998713";


export const UPLOAD_MAX_MB = 4;
export const MAX_ATTACHMENTS = 5;
export const INVOICE_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif";


export const lineAmount = (line) => Math.round(Number(line.quantity || 1) * Number(line.rate || 0) * 100) / 100;


export function previewTotals(lines, taxMode) {
  const paise = (v) => Math.round(Number(v || 0) * 100);
  let subTotal = 0;
  let tax = 0;
  for (const l of lines) {
    const amount = Math.round(Number(l.quantity || 1) * paise(l.rate));
    const rate = taxMode === "none" ? 0 : Number(l.gstRate ?? GST_DEFAULT);
    subTotal += amount;
    tax += Math.round((amount * rate) / 100);
  }
  const cgst = taxMode === "intra" ? Math.floor(tax / 2) : 0;
  const sgst = taxMode === "intra" ? tax - cgst : 0;
  const igst = taxMode === "inter" ? tax : 0;
  const out = (p) => Math.round(p) / 100;
  return { subTotal: out(subTotal), cgst: out(cgst), sgst: out(sgst), igst: out(igst), grandTotal: out(subTotal + cgst + sgst + igst) };
}
