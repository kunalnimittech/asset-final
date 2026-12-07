// Display helpers shared by the request pages and the dashboard.

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dayTime = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** ₹1,14,900 — prices are INR (Decimal from the API arrives as a string). */
export const formatINR = (value) => inr.format(Number(value) || 0);

export const formatDate = (value) => (value ? day.format(new Date(value)) : "—");

export const formatDateTime = (value) => (value ? dayTime.format(new Date(value)) : "—");

/**
 * Colour family for a status. Waiting on someone (amber), being worked on
 * (accent), done (green), refused or ended (red).
 */
export function statusTone(status) {
  switch (status) {
    // Requests
    case "Submitted":
    case "Awaiting stock":
      return "wait";
    case "In review":
      return "busy";
    case "Fulfilled":
      return "ok";
    case "Rejected":
    case "Expired":
      return "bad";
    // Hardware: free to hand out (green), with someone (accent), being fixed (amber).
    case "In stock":
      return "ok";
    case "Assigned":
      return "busy";
    case "In repair":
      return "wait";
    // Complaints: waiting (amber), being worked on (accent), fixed (green), done (grey).
    case "Open":
      return "wait";
    case "In progress":
      return "busy";
    case "Resolved":
      return "ok";
    default:
      return "muted";
  }
}

/** A request line: still with the manager, waiting on stock, or handed over. */
export function itemTone(status) {
  return { Pending: "muted", "Awaiting stock": "wait", Assigned: "ok" }[status] ?? "muted";
}

/** 2.4 MB / 380 KB */
export const fileSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
