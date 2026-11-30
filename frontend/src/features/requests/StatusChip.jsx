import { statusTone } from "../../lib/format";

/** A status as a small coloured pill (amber waits, green done, red rejected). `tone` overrides. */
export function StatusChip({ status, tone }) {
  return (
    <span className="status-chip" data-tone={tone ?? statusTone(status)}>
      {status}
    </span>
  );
}
