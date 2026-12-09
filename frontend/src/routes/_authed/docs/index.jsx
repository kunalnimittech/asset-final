import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen } from "lucide-react";
import { guard } from "../../../lib/guard";
import { TOPICS } from "../../../features/docs/content";
import "../../../features/requests/requests.css";
import "../../../features/docs/docs.css";

export const Route = createFileRoute("/_authed/docs/")({
  beforeLoad: guard("docs"),
  component: DocsIndex,
});

/** The guide's front page: one card per part of the app. */
function DocsIndex() {
  return (
    <>
      <div className="page-head">
        <h1>Guide</h1>
        <p>App kaise chalti hai — simple bhasha me, har hisse ka alag page. Jo aapke kaam ka hai wahi padh lo.</p>
      </div>

      <div className="doc-grid">
        {TOPICS.map(({ id, title, blurb, Icon, who }) => (
          <Link key={id} to="/docs/$topic" params={{ topic: id }} className="doc-card">
            <span className="doc-card__icon" aria-hidden>
              <Icon size={18} strokeWidth={1.75} />
            </span>
            <span className="doc-card__text">
              <strong>{title}</strong>
              <span className="doc-card__blurb">{blurb}</span>
              <span className="doc-card__who">{who}</span>
            </span>
          </Link>
        ))}
      </div>

      <p className="doc__foot">
        <BookOpen size={16} strokeWidth={1.75} />
        API ki detail dhoondh rahe ho? Wo <Link to="/developer">Developer</Link> page pe hai.
      </p>
    </>
  );
}
