import { roleLabel } from "../../lib/access";
import "./dev-logins.css";





const PASSWORD = "password123";
const ACCOUNTS = [
  { name: "Asha Admin", email: "admin@dev.local", role: "admin" },
  { name: "Esha Employee", email: "esha@dev.local", role: "employee", note: "reports to Manoj" },
  { name: "Ravi Employee", email: "ravi@dev.local", role: "employee", note: "reports to Manoj" },
  { name: "Manoj Manager", email: "manager@dev.local", role: "manager", note: "Esha's & Ravi's manager" },
  { name: "Priya Procurer", email: "procurer@dev.local", role: "procurer" },
  { name: "Tara Technician", email: "technician@dev.local", role: "technician" },
  { name: "Arjun Asset Manager", email: "assets@dev.local", role: "asset_manager" },
  { name: "Nita Accountant", email: "accounts@dev.local", role: "accountant", note: "bills, but can't approve them" },
  { name: "Nita Accountant", email: "accounts@dev.local", role: "accountant", note: "bills, but can't approve them" },
  { name: "Vikram Vendor", email: "vendor@dev.local", role: "vendor" },
].map((a) => ({ ...a, password: PASSWORD }));


export default function DevLogins({ onPick, busy }) {
  return (
    <section className="dev-logins" aria-label="Development test accounts">
      <p className="dev-logins__head">
        <strong>Local dev only</strong> · test accounts, password <code>{PASSWORD}</code>
      </p>
      <div className="dev-logins__grid">
        {ACCOUNTS.map((a) => (
          <button key={a.email} type="button" className="dev-logins__btn" disabled={busy} onClick={() => onPick(a)} title={`Sign in as ${a.email}`}>
            <span className="dev-logins__role">{roleLabel(a.role)}</span>
            <span className="dev-logins__name">{a.name}</span>
            {a.note && <span className="dev-logins__note">{a.note}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
