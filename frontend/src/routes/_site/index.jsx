import { lazy, Suspense, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { sessionQuery } from "../../queries/session";
import { pageHead } from "../../lib/seo";




const FeatureGrid = lazy(() => import("../../features/bento/FeatureGrid").then((m) => ({ default: m.FeatureGrid })));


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

/* The only thing the session decides on this page is which button the hero
   shows, and signed out is the right first answer for a public page. Asking
   for it on mount put auth-client.js and /api/auth/get-session on the critical
   path of every anonymous visit, so it waits for an idle moment instead. */
function useIdle() {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const ric = window.requestIdleCallback;
    if (ric) {
      const id = ric(() => setIdle(true), { timeout: 2000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const id = setTimeout(() => setIdle(true), 300);
    return () => clearTimeout(id);
  }, []);
  return idle;
}

function HomePage() {
  const idle = useIdle();
  const { data: session } = useQuery({ ...sessionQuery(), enabled: idle });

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
