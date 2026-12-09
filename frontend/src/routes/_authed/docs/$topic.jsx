import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { guard } from "../../../lib/guard";
import { Blocks } from "../../../features/docs/Blocks";
import { topicsForUser, topicById, topicVisibleToUser } from "../../../features/docs/content";
import "../../../features/requests/requests.css";
import "../../../features/docs/docs.css";

export const Route = createFileRoute("/_authed/docs/$topic")({
  beforeLoad: ({ context, params }) => {
    const result = guard("docs")({ context });
    const topic = topicById(params.topic);
    if (!topic || !topicVisibleToUser(topic, context.user)) throw notFound();
    return result;
  },
  notFoundComponent: NotHere,
  component: TopicPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

function NotHere() {
  return (
    <div className="page-head">
      <Link to="/docs" className="back-link">
        <ArrowLeft {...ICON} />
        Guide
      </Link>
      <h1>Ye page nahi mila</h1>
      <p>Guide pe wapas jaake list me se chuno.</p>
    </div>
  );
}

/** One part of the app, explained. */
function TopicPage() {
  const { user } = Route.useRouteContext();
  const { topic } = Route.useParams();
  const t = topicById(topic);
  const visibleTopics = topicsForUser(user);
  const at = visibleTopics.findIndex((x) => x.id === topic);
  const next = visibleTopics[at + 1];
  const prev = visibleTopics[at - 1];

  return (
    <>
      <div className="page-head">
        <Link to="/docs" className="back-link">
          <ArrowLeft {...ICON} />
          Guide
        </Link>
        <h1>{t.title}</h1>
        <p>
          {t.blurb} <span className="doc__who">{t.who}</span>
        </p>
      </div>

      <article className="panel doc">
        <div className="panel__body">
          <Blocks blocks={t.blocks} />
        </div>
      </article>

      <nav className="doc__nav" aria-label="Aage peeche">
        {prev ? (
          <Link to="/docs/$topic" params={{ topic: prev.id }} className="btn">
            <ArrowLeft {...ICON} />
            {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link to="/docs/$topic" params={{ topic: next.id }} className="btn">
            {next.title}
            <ArrowRight {...ICON} />
          </Link>
        )}
      </nav>
    </>
  );
}
