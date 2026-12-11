import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
// Poppins, self-hosted (no request to Google): the weights the app uses.
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./index.css";

// Anything that changes data can change the numbers beside the menu (work
// waiting on you), the bell, and the dashboard's own feed of what you have
// been up to. Rather than remembering to refresh them at every button, one
// rule: after any successful change, ask for all three again.
const mutationCache = new MutationCache({
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["counts"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
    queryClient.invalidateQueries({ queryKey: ["activity"] });
    // A manager watching their team: the numbers beside each person.
    queryClient.invalidateQueries({ queryKey: ["team"] });
  },
});

const queryClient = new QueryClient({ mutationCache });

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  // Let React Query decide freshness; route loaders always run.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
});

// index.html carries a static <title> for crawlers that don't run JavaScript.
// Routes set their own title through <HeadContent />; with both present the
// browser would keep showing the static one, so it goes once the app starts.
document.querySelector("title[data-static]")?.remove();

const rootEl = document.getElementById("root");
const render = () =>
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );

// On "/", index.html already holds the home page as plain HTML (the
// pre-rendered shell), so it paints before any JavaScript runs. Load the
// route's code first, then render: React's first paint is the finished page
// and the shell never blinks to an empty screen in between.
if (rootEl.hasAttribute("data-shell")) {
  rootEl.removeAttribute("data-shell");
  router.load().then(render, render);
} else {
  render();
}

// PWA: offline shell and installability. Production only, so development is
// never served from a cache. Registered after load so it never competes with
// the first paint.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* no service worker: the app still works, just not offline */
    });
  });
}
