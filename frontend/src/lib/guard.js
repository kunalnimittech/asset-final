import { redirect } from "@tanstack/react-router";
import { accessFor } from "./access";

/**
 * Route guard: use in a page's beforeLoad. Sends someone with no access to
 * that module (no permission for it) back to their dashboard.
 *
 * This only protects the screens. Each backend module route must check the
 * permission too (requirePermission) — hiding a page is not security.
 */
export const guard =
  (moduleKey) =>
  ({ context }) => {
    const level = accessFor(context.user, moduleKey);
    if (!level) throw redirect({ to: "/dashboard", replace: true });
    return { access: level };
  };
