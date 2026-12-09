import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen } from "lucide-react";
import { guard } from "../../../lib/guard";
import { topicsForUser } from "../../../features/docs/content";
import { roleLabel } from "../../../lib/access";
import { can } from "../../../lib/access";
import "../../../features/requests/requests.css";
import "../../../features/docs/docs.css";

export const Route = createFileRoute("/_authed/docs/")({
  beforeLoad: guard("docs"),
  component: DocsIndex,
});

/** The guide's front page: one card per part of the app. */
function DocsIndex() {
  const { user } = Route.useRouteContext();
  const topics = topicsForUser(user);

  return (
    <>
      <div className="page-head">
        <h1>Guide</h1>
        <p>
          {roleLabel(user.role)} ke liye guide — sirf un modules ki jo aap use kar sakte ho.
          <span className="doc__count">{topics.length} {topics.length === 1 ? "topic" : "topics"}</span>
        </p>
      </div>

      <div className="doc-grid">
        {topics.map(({ id, title, blurb, Icon, who }) => (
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
        {can(user, "permissions.manage") && (
          <>
            API aur technical detail <Link to="/developer">Developer</Link> page pe hai.
          </>
        )}
        {!can(user, "permissions.manage") && "Ye guide aapke role aur modules ke hisaab se dikhti hai."}
      </p>
    </>
  );
}
