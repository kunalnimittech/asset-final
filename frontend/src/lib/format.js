

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dayTime = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });


export const formatINR = (value) => inr.format(Number(value) || 0);


const inrExact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatINRExact = (value) => inrExact.format(Number(value) || 0);


const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];

const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

const under1000 = (n) => {
  const out = [];
  if (n >= 100) out.push(`${ONES[Math.floor(n / 100)]} hundred`);
  const rest = n % 100;
  if (rest) out.push(rest < 20 ? ONES[rest] : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? `-${ONES[rest % 10]}` : ""}`);
  return out.join(" ");
};


function words(n) {
  if (n === 0) return "zero";
  const parts = [];
  const crore = Math.floor(n / 10_000_000);
  if (crore) parts.push(`${words(crore)} crore`);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  if (lakh) parts.push(`${under1000(lakh)} lakh`);
  const thousand = Math.floor((n % 100_000) / 1000);
  if (thousand) parts.push(`${under1000(thousand)} thousand`);
  const rest = n % 1000;
  if (rest) parts.push(under1000(rest));
  return parts.join(" ");
}


export function amountInWords(value) {
  const paise = Math.round((Number(value) || 0) * 100);
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  const said = `Rupees ${words(rupees)}${rest ? ` and ${words(rest)} paise` : ""} only`;
  return said.charAt(0).toUpperCase() + said.slice(1);
}

export const formatDate = (value) => (value ? day.format(new Date(value)) : "—");

export const formatDateTime = (value) => (value ? dayTime.format(new Date(value)) : "—");


export function statusTone(status) {
  switch (status) {
    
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
    
    case "In stock":
      return "ok";
    case "Assigned":
      return "busy";
    case "In repair":
      return "wait";
    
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


export function itemTone(status) {
  return { Pending: "muted", "Awaiting stock": "wait", Assigned: "ok" }[status] ?? "muted";
}


export const fileSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
