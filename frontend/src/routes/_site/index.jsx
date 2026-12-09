import { lazy, Suspense } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { sessionQuery } from "../../queries/session";
import { pageHead } from "../../lib/seo";

// The features grid (and the illustration kit behind it) sits below the fold,
// so it loads on its own: the hero paints without waiting for it. Its import
// starts right away, so it's usually there before anyone scrolls to it.
const FeatureGrid = lazy(() => import("../../features/bento/FeatureGrid").then((m) => ({ default: m.FeatureGrid })));

// Public landing page. Signed-in users get a shortcut to the dashboard.
export const Route = createFileRoute("/_site/")({
  head: () =>
    pageHead({
      title: "NimitTech Assets | Asset Management Software",
      description:
        "Track company laptops, software licences and equipment from purchase to retirement. Manage requests, assignments, inventory, repairs and maintenance in one place.",
      path: "/",
    }),
  component: HomePage,
});

function HomePage() {
  const { data: session } = useQuery(sessionQuery());

  return (
    <div className="page">
      <section className="section hero">
        <p className="eyebrow">NimitTech Assets</p>
        <h1 className="display">
          Know where every
          <br />
          asset is.
        </h1>
        <p className="lede">
          Track laptops, licences and equipment from purchase to retirement — who has it, where it is, and when it's due
          for service.
        </p>
        <div className="hero-actions">
          {session ? (
            <Link to="/dashboard" className="btn btn--primary btn--lg">
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/signup" className="btn btn--primary btn--lg">
                Get started
              </Link>
              <Link to="/login" className="btn btn--lg">
                Sign in
              </Link>
            </>
          )}
        </div>
      </section>

      <div className="band" aria-hidden />

      <section className="section-head">
        <p className="eyebrow">Features</p>
        <h2 className="title">Built for the people who keep track.</h2>
      </section>

      {/* Reserve the grid's space while it loads, so the page below doesn't jump. */}
      <Suspense fallback={<div className="feature-grid-placeholder" aria-hidden />}>
        <FeatureGrid />
      </Suspense>

      <div className="band" aria-hidden />

      <section className="section cta">
        <h2 className="title">Ready to retire the spreadsheet?</h2>
        <div className="hero-actions">
          <Link to={session ? "/dashboard" : "/signup"} className="btn btn--primary btn--lg">
            {session ? "Open dashboard" : "Create your account"}
          </Link>
        </div>
      </section>
    </div>
  );
}
