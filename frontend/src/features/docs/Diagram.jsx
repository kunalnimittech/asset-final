import { ArrowRight } from "lucide-react";


// The guide's pictures: boxes joined by arrows, built from the app's own
// tokens. They read the same in both themes, the words stay selectable, and
// a chain never wraps mid-way — it runs down the page instead.

const ICON = { size: 14, strokeWidth: 2 };

/** One box. `tone` colours it: start, wait, ok, bad, or nothing for plain. */
function Node({ t, s, tone }) {
  return (
    <span className="dg-node" data-tone={tone}>
      <strong>{t}</strong>
      {s && <span>{s}</span>}
    </span>
  );
}

/** The arrow between two boxes, with the reason written under it. */
const Arrow = ({ label }) => (
  <span className="dg-arrow" aria-hidden>
    <ArrowRight {...ICON} />
    {label && <em>{label}</em>}
  </span>
);

/**
 * A chain: box, arrow, box, arrow, box. It runs down the page, so a long one
 * can never wrap and leave an arrow dangling at the start of a line.
 */
export function Flow({ steps }) {
  return (
    <div className="dg dg-flow">
      {steps.map((step, i) => (
        <span key={i} className="dg-step">
          {i > 0 && <Arrow label={step.via} />}
          <Node {...step} />
        </span>
      ))}
    </div>
  );
}

/** One question, then the ways it can go. Each way may be a little chain. */
export function Branch({ q, paths }) {
  return (
    <div className="dg dg-branch">
      {q && <span className="dg-q">{q}</span>}
      <div className="dg-paths">
        {paths.map((p, i) => (
          <div key={i} className="dg-path">
            <span className="dg-path__label">{p.label}</span>
            {p.steps?.map((step, j) => (
              <span key={j} className="dg-step">
                {j > 0 && <Arrow />}
                <Node {...step} />
              </span>
            ))}
            {p.note && <span className="dg-path__note">{p.note}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Two things side by side, so the difference is obvious. */
export function Compare({ sides }) {
  return (
    <div className="dg dg-compare">
      {sides.map((side, i) => (
        <div key={i} className="dg-side">
          <h4>{side.h}</h4>
          {side.sub && <p>{side.sub}</p>}
          <ul>
            {side.items.map((it, j) => (
              <li key={j}>{it}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** A sum written out: this + that - the other = what you get. */
export function Sum({ rows, result }) {
  return (
    <div className="dg dg-sum">
      {rows.map((r, i) => (
        <span key={i} className="dg-sum__row">
          <b data-sign={r.sign}>{r.sign ?? ""}</b>
          <span>{r.t}</span>
          {r.s && <em>{r.s}</em>}
        </span>
      ))}
      <span className="dg-sum__row dg-sum__row--total">
        <b>=</b>
        <span>{result}</span>
      </span>
    </div>
  );
}
