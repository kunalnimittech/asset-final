import "./paging.css";

// The loading state for lists: a blueprint of the table about to arrive.
//
// Built the way the stageshow "loading" example does it:
//  - Only the data loads. The table's real column heads are drawn from the
//    first frame; just the rows are in blueprint.
//  - Each placeholder sits where its words will sit, at about their size
//    (avatar, name and email, a status pill, a select), so nothing jumps when
//    the rows arrive.
//  - A drafting grid under the rows, outlines in dashed accent ink, and one
//    slow scan line crossing the sheet. A small title block says what's being
//    drawn. With reduced motion, the scan line stays still.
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
        <span className="bp-who">
          <span className="bp-bar bp-bar--dot" />
          <span className="bp-two">
            <span className="bp-bar" style={{ width: width(row, col, 1.4) }} />
            <span className="bp-bar bp-bar--sub" style={{ width: width(row, col + 1, 1.8) }} />
          </span>
        </span>
      );
    case "two":
      return (
        <span className="bp-two">
          <span className="bp-bar" style={{ width: width(row, col, 1.6) }} />
          <span className="bp-bar bp-bar--sub" style={{ width: width(row, col + 2, 1.1) }} />
        </span>
      );
    case "chip":
      return <span className="bp-bar bp-bar--pill" style={{ width: width(row, col, 0.9) }} />;
    case "num":
      return <span className="bp-bar bp-bar--num" style={{ width: width(row, col, 0.5) }} />;
    case "control":
      return <span className="bp-bar bp-bar--control" />;
    case "button":
      return <span className="bp-bar bp-bar--button" />;
    default:
      return <span className="bp-bar" style={{ width: width(row, col) }} />;
  }
}

/**
 * <BlueprintTable what="users" className="table" cols={[{ label: "Name", kind: "who" }, …]} />
 * `className` is the real table's class, `cols[].className` each real column's
 * (fit, num, col-holder), so the blueprint has the table's exact geometry.
 * `flush={false}` for a table inside .panel__body (it bleeds to the panel's edges).
 */
export function BlueprintTable({ what, cols, className = "table", rows = 6, flush = true }) {
  return (
    <div className={flush ? "bp" : "bp bp--bleed"} role="status" aria-live="polite" aria-busy="true">
      <span className="visually-hidden">Loading {what}…</span>
      <div className="table-wrap table-wrap--flush" aria-hidden>
        <table className={`${className} bp-table`}>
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
              <tr key={r} style={{ "--r": r }}>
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
      <TitleBlock what={what} />
    </div>
  );
}

/** For lists that aren't tables (licences, the stock queue, the product picker). */
export function BlueprintList({ what, rows = 5, trail = "chip", lead = false }) {
  return (
    <div className="bp bp--list" role="status" aria-live="polite" aria-busy="true">
      <span className="visually-hidden">Loading {what}…</span>
      <ul className="bp-list" aria-hidden>
        {Array.from({ length: rows }, (_, r) => (
          <li key={r} className="bp-list__row" style={{ "--r": r }}>
            {lead && <span className="bp-bar bp-bar--square" />}
            <Cell kind="two" row={r} col={0} />
            <Cell kind={trail} row={r} col={3} />
          </li>
        ))}
      </ul>
      <TitleBlock what={what} />
    </div>
  );
}

/** The drawing's title block, bottom right: what is being drawn. */
function TitleBlock({ what }) {
  return (
    <span className="bp-title" aria-hidden>
      <span className="bp-title__dot" />
      Drawing {what}
    </span>
  );
}
