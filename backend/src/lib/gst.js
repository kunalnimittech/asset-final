import { env } from "../config/env.js";








export const TAX_MODES = Object.freeze({ INTRA: "intra", INTER: "inter", NONE: "none" });

export const TAX_MODE_LABEL = Object.freeze({
  intra: "CGST + SGST (same state)",
  inter: "IGST (other state)",
  none: "No GST (unregistered)",
});


export const GST_DEFAULT = 18;

export const text = (v) => (typeof v === "string" ? v.trim() : "");
export const clean = (v) => text(v) || null;




export const toPaise = (v) => Math.round(Number(v) * 100);
export const toRupees = (p) => Number((p / 100).toFixed(2));

export const num = (v) => (v === null || v === undefined ? null : Number(v));







export function totals(lines, taxMode) {
  const priced = lines.map((l) => {
    const amountP = Math.round(Number(l.quantity) * toPaise(l.rate));
    const gstRate = taxMode === TAX_MODES.NONE ? 0 : Number(l.gstRate);
    return { ...l, amountP, gstRate, taxP: Math.round((amountP * gstRate) / 100) };
  });

  const subTotal = priced.reduce((sum, l) => sum + l.amountP, 0);
  const tax = priced.reduce((sum, l) => sum + l.taxP, 0);

  
  
  const cgst = taxMode === TAX_MODES.INTRA ? Math.floor(tax / 2) : 0;
  const sgst = taxMode === TAX_MODES.INTRA ? tax - cgst : 0;
  const igst = taxMode === TAX_MODES.INTER ? tax : 0;

  return { priced, subTotal, cgst, sgst, igst, grandTotal: subTotal + cgst + sgst + igst };
}




export function suggestTaxMode(party) {
  if (!text(party?.gstin)) return TAX_MODES.NONE;
  const ours = text(env.company.state).toLowerCase();
  const theirs = text(party?.state).toLowerCase();
  if (!ours || !theirs) return TAX_MODES.INTRA;
  return ours === theirs ? TAX_MODES.INTRA : TAX_MODES.INTER;
}


export const moneyFields = (t) => ({
  subTotal: toRupees(t.subTotal),
  cgst: toRupees(t.cgst),
  sgst: toRupees(t.sgst),
  igst: toRupees(t.igst),
  grandTotal: toRupees(t.grandTotal),
});




export function financialYear(on = new Date()) {
  const year = on.getFullYear();
  const start = on.getMonth() >= 3 ? year : year - 1;
  return { label: `${start}-${String((start + 1) % 100).padStart(2, "0")}`, short: `${String(start % 100)}${String((start + 1) % 100).padStart(2, "0")}` };
}
