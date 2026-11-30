import { statusTone } from "../../lib/format";

/** A request's status as a small coloured pill (amber waits, green done, red rejected). */
export function StatusChip({ status }) {
  return (
    <span className="status-chip" data-tone={statusTone(status)}>
      {status}
    </span>
  );
}
