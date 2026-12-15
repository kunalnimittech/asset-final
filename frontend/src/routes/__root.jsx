import { lazy, Suspense } from "react";
import { createRootRouteWithContext, HeadContent, Link, Outlet } from "@tanstack/react-router";
import { SiteFooter, SiteHeader } from "../components/SiteChrome";
import { pageHead } from "../lib/seo";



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


export const Route = createRootRouteWithContext()({
  
  head: () => pageHead({ title: "NimitTech Assets — Track every company asset" }),
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  return (
    <>
      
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
