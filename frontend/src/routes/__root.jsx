import { lazy, Suspense } from "react";
import { createRootRouteWithContext, HeadContent, Link, Outlet } from "@tanstack/react-router";
import { SiteFooter, SiteHeader } from "../components/SiteChrome";
import { pageHead } from "../lib/seo";

// Devtools only in development, and loaded on their own so they never sit on
// the path to the first paint. In a production build these are plain nulls.
const Devtools = import.meta.env.DEV
  ? lazy(async () => {
      const [{ TanStackRouterDevtools }, { ReactQueryDevtools }] = await Promise.all([
        import("@tanstack/react-router-devtools"),
        import("@tanstack/react-query-devtools"),
      ]);
      return {
        default: () => (
          <>
            <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
            <TanStackRouterDevtools position="bottom-right" />
          </>
        ),
      };
    })
  : () => null;

// The root only hosts the two layouts: _site (public pages) and _authed (the app).
export const Route = createRootRouteWithContext()({
  // The default title; each route below sets its own.
  head: () => pageHead({ title: "NimitTech Assets — Track every company asset" }),
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  return (
    <>
      {/* React 19 moves these <title>/<meta>/<link> tags into <head>. */}
      <HeadContent />
      <Outlet />
      <Suspense fallback={null}>
        <Devtools />
      </Suspense>
    </>
  );
}

function NotFound() {
  return (
    <div className="site">
      {/* A missing page should never be listed by search engines. */}
      <meta name="robots" content="noindex" />
      <SiteHeader />
      <main className="app-main">
        <section className="section hero">
          <p className="eyebrow">404</p>
          <h1 className="display display--sm">Page not found</h1>
          <div className="hero-actions">
            <Link to="/" className="btn btn--primary btn--lg">
              Go home
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
