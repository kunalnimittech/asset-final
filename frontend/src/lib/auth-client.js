import { createAuthClient } from "better-auth/react";
import { multiSessionClient } from "better-auth/client/plugins";

// Same origin as the page: in dev, Vite proxies /api/* to the Express backend,
// so the session cookie is first-party and no CORS setup is needed.
export const authClient = createAuthClient({
  baseURL: window.location.origin,
  basePath: "/api/auth",
  // More than one account signed in on this device: the account menu lists
  // them and switches without asking for the password again.
  plugins: [multiSessionClient()],
});
