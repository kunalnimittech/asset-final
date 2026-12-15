import { statusTone } from "../../lib/format";


export function StatusChip({ status, tone }) {
  return (
    <span className="status-chip" data-tone={tone ?? statusTone(status)}>
      {status}
    </span>
  );
}
