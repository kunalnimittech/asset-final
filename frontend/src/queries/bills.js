import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api";

// Bills (backend/src/modules/bills): what the people who fixed something
// charged us, and what we paid them. Their invoice is the legal document; a
// bill is our record of it, with the copy attached.
//
// An in-house job never has one — our own people are on salary.

export const billsQuery = () => queryOptions({ queryKey: ["bills", "list"], queryFn: () => api("/bills"), staleTime: 30_000 });

export const billQuery = (id) => queryOptions({ queryKey: ["bills", "one", String(id)], queryFn: () => api(`/bills/${id}`), staleTime: 30_000 });

/** Finished outside jobs an admin sent to accounts, with no bill on them yet. */
export const billQueueQuery = () => queryOptions({ queryKey: ["bills", "queue"], queryFn: () => api("/bills/queue"), staleTime: 30_000 });

/** Everything one asset has cost in repairs, for its own page. */
export const assetBillsQuery = (assetId) =>
  queryOptions({ queryKey: ["bills", "asset", String(assetId)], queryFn: () => api(`/bills/asset/${assetId}`), staleTime: 60_000 });

// Mirrors bill.service.js.
export const STATUSES = ["Draft", "Awaiting approval", "Approved", "Rejected", "Paid", "Cancelled"];
/** Still needs somebody to do something. */
export const LIVE = ["Draft", "Awaiting approval", "Approved", "Rejected"];
// Tones the app already uses (lib/format.js statusTone): wait, busy, ok, bad, muted.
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
/** The short form, for a table cell. */
export const TAX_MODE_SHORT = { intra: "CGST + SGST", inter: "IGST", none: "No GST" };

export const PAYMENT_MODES = ["Bank transfer", "UPI", "Cheque", "Cash", "Card"];

/**
 * What a new line opens at. A DEFAULT, not the law: repair of computers and
 * peripherals (SAC 998713) is 18% today. Whatever the accountant settles on is
 * copied onto the line, so a rate change later can't move a bill already paid.
 */
export const GST_DEFAULT = 18;
export const REPAIR_SAC = "998713";

// Same limits as the backend (middleware/upload.js, bill.service.js).
export const UPLOAD_MAX_MB = 4;
export const MAX_ATTACHMENTS = 5;
export const INVOICE_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif";

/** What one line comes to, before tax. Mirrors the server, for a live preview. */
export const lineAmount = (line) => Math.round(Number(line.quantity || 1) * Number(line.rate || 0) * 100) / 100;

/**
 * The same arithmetic the server does, so the form can show a running total
 * without a round trip. The server's answer is still the one that is stored.
 */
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
