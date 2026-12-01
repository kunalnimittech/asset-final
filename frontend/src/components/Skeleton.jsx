import "./paging.css";

// The loading state for lists: grey skeleton rows in the shape of the
// content about to arrive (the YouTube kind).
//
//  - Only the data loads. The table's real column heads show from the first
//    frame; just the rows are grey blocks.
//  - Each block sits where its words will sit, at about their size (avatar,
//    name and email, a status pill, a select), so nothing jumps when the rows
//    arrive.
//  - Flat grey with one soft, slow shimmer. With reduced motion, no shimmer.
//
// Cell kinds:
//   who     avatar + two lines      two   two lines        one   one line
//   chip    a status pill           num   a short number   control  a select
//   button  a small button

// Varied, repeatable widths, so rows don't look stamped out.
const W = [72, 58, 84, 64, 90, 52, 76, 68];
const width = (row, col, scale = 1) => Math.round(W[(row * 3 + col * 5) % W.length] * scale);

function Cell({ kind, row, col }) {
  switch (kind) {
    case "who":
      return (
        <span className="sk-who">
          <span className="sk sk--dot" />
          <span className="sk-two">
            <span className="sk" style={{ width: width(row, col, 1.4) }} />
            <span className="sk sk--sub" style={{ width: width(row, col + 1, 1.8) }} />
          </span>
        </span>
      );
    case "two":
      return (
        <span className="sk-two">
          <span className="sk" style={{ width: width(row, col, 1.6) }} />
          <span className="sk sk--sub" style={{ width: width(row, col + 2, 1.1) }} />
        </span>
      );
    case "chip":
      return <span className="sk sk--pill" style={{ width: width(row, col, 0.9) }} />;
    case "num":
      return <span className="sk" style={{ width: width(row, col, 0.5) }} />;
    case "control":
      return <span className="sk sk--control" />;
    case "button":
      return <span className="sk sk--button" />;
    default:
      return <span className="sk" style={{ width: width(row, col) }} />;
  }
}

/**
 * <SkeletonTable what="users" className="table" cols={[{ label: "Name", kind: "who" }, …]} />
 * `className` is the real table's class, `cols[].className` each real column's
 * (fit, num, col-holder), so the skeleton has the table's exact geometry.
 * `flush={false}` for a table inside .panel__body (it bleeds to the panel's edges).
 */
export function SkeletonTable({ what, cols, className = "table", rows = 6, flush = true }) {
  return (
    <div className={flush ? "sk-wrap" : "sk-wrap sk-wrap--bleed"} role="status" aria-live="polite" aria-busy="true">
      <span className="visually-hidden">Loading {what}…</span>
      <div className="table-wrap table-wrap--flush" aria-hidden>
        <table className={className}>
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th key={i} className={c.className}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, r) => (
              <tr key={r}>
                {cols.map((c, i) => (
                  <td key={i} className={c.className}>
                    <Cell kind={c.kind} row={r} col={i} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** For lists that aren't tables (licences, the stock queue, the product picker). */
export function SkeletonList({ what, rows = 5, trail = "chip", lead = false }) {
  return (
    <div className="sk-wrap" role="status" aria-live="polite" aria-busy="true">
      <span className="visually-hidden">Loading {what}…</span>
      <ul className="sk-list" aria-hidden>
        {Array.from({ length: rows }, (_, r) => (
          <li key={r} className="sk-list__row" data-lead={lead || undefined}>
            {lead && <span className="sk sk--square" />}
            <Cell kind="two" row={r} col={0} />
            <Cell kind={trail} row={r} col={3} />
          </li>
        ))}
      </ul>
    </div>
  );
}
