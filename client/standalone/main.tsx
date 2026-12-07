// Standalone entry for the public static build (Cloudflare Pages).
//
// Mirrors client/src/main.tsx, except the QueryClient is created here
// instead of imported from the Muse SDK: the static site has no Muse
// runtime, and its data layer is the on-device one the bundler aliases
// in (see client/build-standalone.mjs). The App component itself is the
// exact same source the Muse build renders (client/src/App.tsx).

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../src/App";
import "../src/theme.css";
import "./host-badge-clearance.css";

const queryClient = new QueryClient();

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <div className="hatch-space-root" data-hatch-space-root>
        <App />
      </div>
      {/* Masks the viewport's bottom strip (where the host's floating
          "Powered by Netlify" badge sits) so no control or label is ever
          visible underneath the badge while scrolling. See
          host-badge-clearance.css. */}
      <div aria-hidden className="host-badge-guard" />
    </QueryClientProvider>
  </StrictMode>,
);
