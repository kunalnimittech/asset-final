import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Branch, Compare, Flow, Sum } from "./Diagram";
import "./diagram.css";

const ICON = { size: 16, strokeWidth: 1.75 };

/** Draws one topic's blocks. The shapes are listed in content.js. */
export function Blocks({ blocks }) {
  return blocks.map((b, i) => {
    if (b.h) return <h2 key={i}>{b.h}</h2>;
    if (b.p) return <p key={i}>{b.p}</p>;
    if (b.note)
      return (
        <p key={i} className="doc__note">
          {b.note}
        </p>
      );
    if (b.flow) return <Flow key={i} steps={b.flow} />;
    if (b.branch) return <Branch key={i} {...b.branch} />;
    if (b.compare) return <Compare key={i} {...b.compare} />;
    if (b.sum) return <Sum key={i} {...b.sum} />;
    if (b.steps)
      return (
        <ol key={i} className="doc__steps">
          {b.steps.map((s, j) => (
            <li key={j}>{s}</li>
          ))}
        </ol>
      );
    if (b.table)
      return (
        <div key={i} className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {b.table.head.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.table.rows.map((row, j) => (
                <tr key={j}>
                  {row.map((cell, k) => (
                    <td key={k}>{k === 0 ? <strong>{cell}</strong> : cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    if (b.links)
      return (
        <div key={i} className="doc__links">
          {b.links.map((l) => (
            <Link key={l.to} to={l.to} className="btn">
              {l.label}
              <ArrowRight {...ICON} />
            </Link>
          ))}
        </div>
      );
    return null;
  });
}
