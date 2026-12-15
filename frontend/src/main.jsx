import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./index.css";





const mutationCache = new MutationCache({
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["counts"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
    queryClient.invalidateQueries({ queryKey: ["activity"] });
    
    queryClient.invalidateQueries({ queryKey: ["team"] });
  },
});

const queryClient = new QueryClient({ mutationCache });

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
});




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





if (rootEl.hasAttribute("data-shell")) {
  rootEl.removeAttribute("data-shell");
  router.load().then(render, render);
} else {
  render();
}




if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      
    });
  });
}
